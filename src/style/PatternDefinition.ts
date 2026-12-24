/*
 * Paper.js - The Swiss Army Knife of Vector Graphics Scripting.
 * http://paperjs.org/
 *
 * Copyright (c) 2011 - 2026, Jürg Lehni & Jonathan Puckey
 * http://juerglehni.com/ & https://puckey.studio/
 *
 * Distributed under the MIT license. See LICENSE file for details.
 *
 * All rights reserved.
 */

import {
  ChangeFlag,
  ColorUsers,
  EPSILON,
  GEOMETRIC_EPSILON,
  Group,
  ItemDefinition,
  Matrix,
  Point,
  Rectangle,
  Size,
  createDrawState,
  drawItem,
  equals,
  getCanvas,
  getWindow,
  registerClasses,
  serialize,
  transformItem
} from '../internal.ts'
import type { PointLike } from '../basic/Point.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { Item } from '../item/Item.ts'
import type { Color } from './Color.ts'
import type { Project } from '../item/Project.ts'
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts'

const { abs, ceil, floor, hypot, log2, max, round } = Math

// The resolutions per octave of scale that the tiles are drawn at:
const levelsPerOctave = 4
// The largest denominator of the fractions that shifts are taken to:
const maxDenominator = 24

/**
 * A pattern definition repeats an item as the tile of pattern colors, which
 * fill and stroke items with it, see {@link Color#pattern}: a {@link Raster}
 * for image patterns, or any other item for vector patterns. As with symbol
 * definitions, the item is removed from the scene graph, and all pattern
 * colors that use the pattern share it, so they change along with it.
 *
 * @classexample {@paperscript height=200}
 * // A dotted pattern, filling and stroking a circle:
 * var dot = Path.circle({
 *     center: [5, 5],
 *     radius: 3,
 *     fillColor: 'red'
 * });
 *
 * // Repeat the dot every 10 points, and every 12 points in the stroke's
 * // pattern, with 2 points of spacing:
 * var pattern = new PatternDefinition(dot, {
 *     size: [10, 10]
 * });
 * var spaced = new PatternDefinition(dot.clone(), {
 *     size: [10, 10],
 *     spacing: 2
 * });
 *
 * var circle = Path.circle({
 *     center: view.center,
 *     radius: 70,
 *     fillColor: { pattern: pattern },
 *     strokeColor: {
 *         pattern: spaced,
 *         matrix: new Matrix().rotate(45)
 *     },
 *     strokeWidth: 20
 * });
 */
export class PatternDefinition extends ItemDefinition {
  static {
    registerClasses({ PatternDefinition: this })
  }

  #size: Size | null = null
  #spacing: Size | null = null
  #pitch = new Size(1, 1)
  #shift = new Point()
  #rightInFront = false
  #bottomInFront = false
  #canvases: Record<number, HTMLCanvasElement | OffscreenCanvas> = {}
  // The colors that use the pattern:
  #users = new ColorUsers()

  /**
   * Creates a pattern definition.
   *
   * @param item the item to repeat, which is removed from the scene graph and
   *     becomes the pattern's tile content
   * @param options the tiles, their arrangement and the name of the pattern
   * @option [options.size] {Size} the size of the tiles without their spacing,
   *     that of the item's bounds by default
   * @option [options.spacing] {Size} the gap between the tiles
   * @option [options.pitch=[1, 1]] {Size} the distance between the columns and
   *     between the rows, in tiles
   * @option [options.shift=[0, 0]] {Point} the shift of each row or of each
   *     column, in tiles
   * @option [options.rightInFront=false] {Boolean} whether the tiles on the
   *     right lie over those on their left
   * @option [options.bottomInFront=false] {Boolean} whether the rows lie over
   *     the rows above them
   * @option [options.name] {String} the name of the pattern
   */
  constructor(
    item?: Item,
    options?: {
      size?: SizeLike | null
      spacing?: SizeLike | number | null
      pitch?: SizeLike | number
      shift?: PointLike
      rightInFront?: boolean
      bottomInFront?: boolean
      name?: string | null
    }
  ) {
    super()
    if (item) {
      this._setItem(item)
    }
    if (options) {
      this.set(options)
    }
  }

  // @override
  _serializeDefinition(options: JsonOptions, dictionary: JsonDictionary) {
    return dictionary.add(this, () => {
      const json: unknown[] = [this._item]
      // Leave out the options that are the defaults:
      const defaults = new PatternDefinition()._getOptions()
      const props: Record<string, unknown> = Object.fromEntries(
        Object.entries(this._getOptions()).filter(
          ([key, value]) =>
            !equals(value, defaults[key as keyof typeof defaults])
        )
      )
      if (this._name) {
        props.name = this._name
      }
      if (Object.keys(props).length) {
        json.push(props)
      }
      return serialize(json, options, false, dictionary)
    })
  }

  // Returns the options of the pattern's tiles, as its constructor takes them:
  _getOptions() {
    return {
      size: this.#size,
      spacing: this.#spacing,
      pitch: this.#pitch,
      shift: this.#shift,
      rightInFront: this.#rightInFront,
      bottomInFront: this.#bottomInFront
    }
  }

  // @override
  _changed(flags: number) {
    super._changed(flags)
    if (flags & ~ChangeFlag.METADATA) {
      // Draw the tiles again at each resolution that they're needed in, and
      // the items whose colors use them:
      this.#canvases = {}
      this._notifyUsers(() => {
        for (const color of this.#users) {
          color._sourceChanged()
        }
      })
    }
  }

  // Called by the pattern colors, to pass on _changed() notifications:
  _addUser(color: Color) {
    this.#users.add(color)
  }

  _removeUser(color: Color) {
    this.#users.delete(color)
  }

  /**
   * The size of the tiles, without their {@link #spacing}. The item isn't
   * clipped by its tile: parts that reach beyond it lie over the tiles around
   * it, see {@link #rightInFront} and {@link #bottomInFront}.
   *
   * @default the size of the bounds of the pattern's item
   */
  get size(): Size {
    return this.#size ?? this._item.bounds.size
  }

  set size(size: SizeLike | null) {
    this.#size = size == null ? null : new Size(size)
    this._changed(ChangeFlag.PAINT)
  }

  /**
   * The gap between the tiles, horizontally and vertically, e.g. to leave
   * space around the item while the tiles follow its size. Negative values
   * move the tiles into each other.
   *
   * @default null
   */
  get spacing(): Size | null {
    return this.#spacing
  }

  set spacing(spacing: SizeLike | number | null) {
    this.#spacing = spacing == null ? null : new Size(spacing)
    this._changed(ChangeFlag.PAINT)
  }

  /**
   * The distance between the columns and between the rows of tiles, in tiles
   * with their spacing, e.g. `[0.75, 1]` for the columns of hexagons, which
   * lie a quarter into each other.
   *
   * @default [1, 1]
   */
  get pitch(): Size {
    return this.#pitch
  }

  set pitch(pitch: SizeLike | number) {
    this.#pitch = new Size(pitch)
    this._changed(ChangeFlag.PAINT)
  }

  /**
   * The shift of each row of tiles against the row above it, as `x`, or of
   * each column against the column to its left, as `y`, in tiles with their
   * spacing, e.g. `[0.5, 0]` for the rows of a brick wall, and `[0, 0.5]`
   * for the columns of hexagons. Only rows or columns can be shifted, not
   * both. Shifts are taken to the closest fractions of the distance between
   * the columns or rows, with denominators of up to 24.
   *
   * @default [0, 0]
   */
  get shift(): Point {
    return this.#shift
  }

  set shift(shift: PointLike) {
    const point = new Point(shift)
    if (point.x && point.y) {
      throw new Error(
        `Invalid shift: '${point}', rows and columns can't both be shifted.`
      )
    }
    this.#shift = point
    this._changed(ChangeFlag.PAINT)
  }

  /**
   * Specifies whether the tiles on the right lie over the tiles on their left
   * where the item reaches beyond its tile, or below them. Tiles are drawn row
   * by row, and the tiles that columns shift down by less than a row, as
   * hexagons do, stay in the row of their height.
   *
   * @default false
   */
  get rightInFront(): boolean {
    return this.#rightInFront
  }

  set rightInFront(rightInFront: boolean) {
    this.#rightInFront = rightInFront
    this._changed(ChangeFlag.PAINT)
  }

  /**
   * Specifies whether the rows of tiles lie over the rows above them where
   * the item reaches beyond its tile, or below them, see
   * {@link #rightInFront}.
   *
   * @default false
   */
  get bottomInFront(): boolean {
    return this.#bottomInFront
  }

  set bottomInFront(bottomInFront: boolean) {
    this.#bottomInFront = bottomInFront
    this._changed(ChangeFlag.PAINT)
  }

  /**
   * Returns a copy of the pattern, with a copy of its item and its name.
   */
  clone(): PatternDefinition {
    return new PatternDefinition(this._item.clone(false), {
      ...this._getOptions(),
      name: this._name
    })
  }

  /**
   * Checks whether the pattern is equal to the supplied pattern.
   *
   * @param pattern the pattern to compare with
   * @return {@true if they are equal}
   */
  equals(pattern: PatternDefinition): boolean {
    return (
      pattern === this || (
        pattern instanceof PatternDefinition &&
        this._item.equals(pattern._item) &&
        equals(this._getOptions(), pattern._getOptions())
      )
    )
  }

  // Returns the cached tile canvas for the given device scale (rounded up to
  // quarter octaves), shared by Canvas 2D and WebGPU renderers and cleared
  // automatically by _changed() whenever the pattern or its item changes:
  _getTileCanvas(scale: number): {
    canvas: HTMLCanvasElement | OffscreenCanvas
    bounds: Rectangle
    size: Size
  } | null {
    const repeat = this._getRepeat()
    if (!repeat) {
      return null
    }
    const level = ceil(log2(max(scale, EPSILON)) * levelsPerOctave - EPSILON)
    const { bounds } = repeat
    const size = bounds.size
      .multiply(2 ** (level / levelsPerOctave))
      .ceil()
    let canvas = this.#canvases[level]
    if (!canvas) {
      // The tiles are kept for as long as the pattern doesn't change, so
      // they're never released to the canvas provider's pool, as with the
      // buffers of groups, see Item#draw():
      const OffscreenCanvas = getWindow()?.OffscreenCanvas
      canvas = this.#canvases[level] = OffscreenCanvas
        ? new OffscreenCanvas(size.width, size.height)
        : getCanvas(size)!
      const tileCtx = canvas.getContext('2d') as CanvasRenderingContext2D
      const tileMatrix = new Matrix()
        .scale(size.divide(bounds.size))
        .translate(bounds.point.negate())
      for (const offset of this._getOffsets(bounds)) {
        const matrix = tileMatrix.appended(new Matrix().translate(offset))
        tileCtx.save()
        matrix.applyToContext(tileCtx)
        // The item is shared by all colors of the pattern, so don't let them
        // set its global matrix, as in SymbolItem#_draw():
        drawItem(this._item, tileCtx, {
          state: createDrawState(this._item._project._updateVersion),
          matrices: [matrix],
          updateMatrix: false
        })
        tileCtx.restore()
      }
    }
    return { canvas, bounds, size }
  }

  // Returns a CanvasPattern of the tiles, placed through the matrix from the
  // pattern's coordinates to those of the context. The tiles are drawn at
  // the context's resolution, rounded up to quarter octaves, so that items
  // at nearby scales share them. See Color#_toCanvasStyle():
  _toCanvasStyle(
    ctx: CanvasRenderingContext2D,
    matrix: Matrix
  ): CanvasPattern | string {
    const transform = ctx.getTransform()
    const device = new Matrix(
      transform.a, transform.b,
      transform.c, transform.d,
      0, 0
    ).append(matrix)
    const scale = max(hypot(device.a, device.b), hypot(device.c, device.d))
    const tile = this._getTileCanvas(scale)
    if (!tile) {
      return 'rgba(0,0,0,0)'
    }
    const { canvas, bounds, size } = tile
    // The canvas isn't empty, see above:
    const pattern = ctx.createPattern(canvas, 'repeat')!
    const placement = matrix.appended(
      new Matrix().translate(bounds.point).scale(bounds.size.divide(size))
    )
    // Reuse the context's DOMMatrix, as node-canvas only takes its own:
    transform.a = placement.a
    transform.b = placement.b
    transform.c = placement.c
    transform.d = placement.d
    transform.e = placement.tx
    transform.f = placement.ty
    pattern.setTransform(transform)
    return pattern
  }

  // Returns the rectangle that the pattern repeats in as a whole, and the
  // matrix that places the tiles of the columns and rows in it. Patterns whose
  // tiles have no area have none:
  _getRepeat(): { bounds: Rectangle; matrix: Matrix } | null {
    const { size, spacing } = this
    const tile = spacing ? size.add(spacing) : size
    const { width, height } = tile.multiply(this.#pitch)
    if (!(width > 0 && height > 0)) {
      return null
    }
    // A shift by a fraction repeats after as many rows or columns as its
    // denominator:
    const [rowShift, rows] = getFraction(this.#shift.x / this.#pitch.width)
    const [columnShift, columns] = getFraction(
      this.#shift.y / this.#pitch.height
    )
    return {
      bounds: new Rectangle(0, 0, width * columns, height * rows),
      matrix: new Matrix(
        width, height * columnShift / columns,
        width * rowShift / rows, height,
        0, 0
      )
    }
  }

  // Returns the offsets of the tiles whose items reach into the rectangle with
  // what they draw, in the order in which they are drawn, see #rightInFront.
  _getOffsets(rect: Rectangle): Point[] {
    const offsets: Point[] = []
    const repeat = this._getRepeat()
    const bounds = this._item.previewBounds
    if (repeat && !bounds.isEmpty()) {
      const { matrix } = repeat
      // The offsets at which the item reaches into the rectangle, and the
      // columns and rows of the tiles that may lie there:
      const area = new Rectangle(
        rect.topLeft.subtract(bounds.bottomRight).add(GEOMETRIC_EPSILON),
        rect.bottomRight.subtract(bounds.topLeft).subtract(GEOMETRIC_EPSILON)
      )
      const range = matrix.inverted()!._transformBounds(area)
      for (let y = floor(range.top); y <= ceil(range.bottom); y++) {
        for (let x = floor(range.left); x <= ceil(range.right); x++) {
          const offset = matrix._transformPoint(new Point(x, y))
          if (area.contains(offset)) {
            offsets.push(offset)
          }
        }
      }
      // Draw row by row, with the tiles that shifted columns move down by less
      // than a row in the row of their height, and the ones in front last:
      const getRow = (offset: Point) =>
        floor(offset.y / matrix.d + GEOMETRIC_EPSILON)
      const rowOrder = this.#bottomInFront ? 1 : -1
      const columnOrder = this.#rightInFront ? 1 : -1
      offsets.sort(
        (a, b) => (
          (getRow(a) - getRow(b)) * rowOrder || (a.x - b.x) * columnOrder
        )
      )
    }
    return offsets
  }

  // Returns copies of the item as the tiles that cover the bounds, placed
  // through the matrix as a pattern color places them, see Item#expand():
  _getTiles(bounds: Rectangle, matrix: Matrix): Group {
    const inverse = matrix.inverted()
    const tiles = new Group({ insert: false })
    // Patterns that are drawn as nothing expand to nothing:
    if (inverse) {
      for (const offset of this._getOffsets(inverse._transformBounds(bounds))) {
        tiles.addChild(this._item.clone(false).translate(offset))
      }
      transformItem(tiles, matrix)
    }
    return tiles
  }

  /**
   * Returns the passed pattern if it is one already, or else a new pattern
   * that repeats the passed item.
   *
   * @param pattern the pattern, or the item to repeat
   */
  static from(pattern: PatternDefinition | Item): PatternDefinition {
    return pattern instanceof PatternDefinition
      ? pattern
      : new PatternDefinition(pattern)
  }
}

// The members that Definition and ItemDefinition define:
export interface PatternDefinition {
  /**
   * The project that this pattern belongs to.
   *
   * @readonly
   */
  readonly project: Project

  /**
   * The name of the pattern.
   */
  get name(): string | null
  set name(name: string | null)

  /**
   * The item that the pattern repeats. Unlike the items of symbols, it isn't
   * moved to 0, 0, so the tiles are at its own coordinates.
   */
  get item(): Item
  set item(item: Item)
}

// Returns the closest fraction to the value, with a denominator of up to
// maxDenominator, as its numerator and denominator:
function getFraction(value: number): [number, number] {
  let fraction: [number, number] = [0, 1]
  let closest = Infinity
  for (let denominator = 1; denominator <= maxDenominator; denominator++) {
    const numerator = round(value * denominator)
    const distance = abs(value - numerator / denominator)
    if (distance < closest - EPSILON) {
      fraction = [numerator, denominator]
      closest = distance
    }
  }
  return fraction
}
