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
  Color,
  Matrix,
  SegmentSelection,
  defaultSelectedColor,
  drawSelection
} from '../internal.ts'
import type { Point } from '../basic/Point.ts'
import type { Rectangle } from '../basic/Rectangle.ts'
import type { Item } from '../item/Item.ts'
import type { Project } from '../item/Project.ts'
import type { SelectionTarget } from '../item/draw.ts'
import type { Path } from '../path/Path.ts'

const { ceil, clz32, hypot, max, min, round, sqrt } = Math

// Each curve holds its four points, the two edges of its path's bounds, its
// color and its size class:
export const CURVE_STRIDE = 14
// Each marker holds its position, the center of its path's bounds and their two
// edges, its color and its shape:
export const MARKER_STRIDE = 10
// As many as getSizeClass() returns, rounded up to vectors of four:
export const SIZE_CLASS_COUNT = 36
export const MarkerShape = {
  POINT: 0,
  SELECTED_POINT: 1,
  CORNER: 2,
  HANDLE: 3,
  POSITION: 4,
  // Added for the first point of a path, which stands for all of it when the
  // path is smaller than the point:
  FIRST: 8
}

const MAX_PIECES = 1024
const defaultColor = new Color(defaultSelectedColor)
// The edges for what shows at any size:
const endlessEdges = [1e30, 0, 0, 1e30]

/**
 * A selection in the coordinates of its project. The curves are sorted by their
 * size class, to draw all of a class at once in the pieces that they need.
 */
export interface PackedSelection {
  curves: Float32Array<ArrayBuffer>
  classCounts: Uint32Array
  markers: Float32Array<ArrayBuffer>
  handleSize: number
  segmentSize: number
}

/**
 * Packs the selection of a project for renderers that draw it on the graphics
 * card, only when it changes, and not when the view does.
 */
export class SelectionSync {
  // Null when it has to be drawn on the overlay:
  selection: PackedSelection | null = null

  #packed: PackedSelection | null = null
  #isDirty = true
  // The selected items with their ancestors:
  #items = new Set<Item>()

  // Views pass no flags when they insert or remove an item, and no item when
  // all may have changed:
  invalidate(item?: Item, flags: number = ChangeFlag.STRUCTURE) {
    this.#isDirty ||= (
      !item ||
      !!(flags & ChangeFlag.SELECTION) ||
      this.#items.has(item) ||
      isInSelection(item) ||
      // Inserted groups can contain selected items:
      !!(flags & ChangeFlag.STRUCTURE && item._children)
    )
  }

  /**
   * Updates the selection, and returns whether there is something new to draw.
   */
  sync(project: Project, hasDrawHandlers: boolean): boolean {
    const previous = this.selection
    const items = Object.values(project._selectionItems)
    if (
      hasDrawHandlers ||
      items.some(item => item.responds('drawselection'))
    ) {
      this.selection = null
    } else {
      // The segment size is null by default, which falls back on handleSize:
      const { handleSize, segmentSize: size } = project._scope.settings
      const segmentSize = size ?? handleSize
      const packed = this.#packed
      if (
        this.#isDirty ||
        packed && (
          packed.handleSize !== handleSize ||
          packed.segmentSize !== segmentSize
        )
      ) {
        this.#isDirty = false
        this.#packed = this.#pack(items, handleSize, segmentSize)
      }
      this.selection = this.#packed
    }
    return this.selection !== previous
  }

  #pack(
    items: Item[],
    handleSize: number,
    segmentSize: number
  ): PackedSelection | null {
    this.#items.clear()
    const target = new PackedSelectionTarget(handleSize)
    const matrix = new Matrix()
    for (const item of items) {
      let owner: Item | null = item
      while (owner && !this.#items.has(owner)) {
        this.#items.add(owner)
        owner = owner._parent
      }
      drawSelection(item, target, matrix)
    }
    return target.isSolid
      ? { ...target.finish(), handleSize, segmentSize }
      : null
  }
}

class PackedSelectionTarget implements SelectionTarget {
  // Whether all colors are solid, as gradients and patterns can't be packed:
  isSolid = true

  #handleSize: number
  #curves = new PackedList(CURVE_STRIDE)
  #markers = new PackedList(MARKER_STRIDE)
  #classCounts = new Uint32Array(SIZE_CLASS_COUNT)
  #color: Color | null | undefined
  #packedColor = 0

  constructor(handleSize: number) {
    this.#handleSize = handleSize
  }

  startItem(): boolean {
    return true
  }

  addPath(path: Path, matrix: Matrix, color: Color | null) {
    const { _segments: segments, _closed: closed } = path
    const { length } = segments
    const { x, y, width, height } = path.internalBounds
    const [a, b, c, d] = matrix._values
    const hasSelectedSegments = path._segmentSelection > 0
    // Paths with selected segments are being edited, and show all their parts:
    const edges = hasSelectedSegments
      ? endlessEdges
      : [a * width, b * width, c * height, d * height]
    const center = matrix._transformCoordinates(
      [x + width / 2, y + height / 2], [], 1
    )
    const coords = new Array<number>(6)
    let startX = 0
    let startY = 0
    let outX = 0
    let outY = 0
    this.#setColor(color)
    for (let i = 0, count = closed ? length + 1 : length; i < count; i++) {
      const segment = segments[i % length]
      segment._getCoordinates(matrix, coords)
      const [pX, pY, inX, inY] = coords
      if (i) {
        this.#addCurve(startX, startY, outX, outY, inX, inY, pX, pY, edges)
      }
      startX = pX
      startY = pY
      outX = coords[4]
      outY = coords[5]
      if (i < length) {
        const selection = segment._selection
        if (hasSelectedSegments && this.#handleSize > 0) {
          if (selection & SegmentSelection.HANDLE_IN) {
            this.#addHandle(pX, pY, inX, inY)
          }
          if (selection & SegmentSelection.HANDLE_OUT) {
            this.#addHandle(pX, pY, outX, outY)
          }
        }
        const shape =
          selection & SegmentSelection.POINT
            ? MarkerShape.SELECTED_POINT
            : MarkerShape.POINT
        this.#addMarker(
          pX, pY, i ? shape : shape | MarkerShape.FIRST, edges, center
        )
      }
    }
  }

  addBounds(bounds: Rectangle, matrix: Matrix, color: Color | null) {
    const corners = matrix._transformCorners(bounds)
    this.#setColor(color)
    for (let i = 0; i < 8; i += 2) {
      const x = corners[i]
      const y = corners[i + 1]
      this.#addLine(x, y, corners[(i + 2) % 8], corners[(i + 3) % 8])
      this.#addMarker(x, y, MarkerShape.CORNER)
    }
  }

  addPosition({ x, y }: Point, color: Color | null) {
    this.#setColor(color)
    this.#addMarker(x, y, MarkerShape.POSITION)
  }

  finish() {
    // Sort the curves by their size class:
    const classCounts = this.#classCounts
    const { length, uints } = this.#curves
    const curves = new Float32Array(length)
    const sorted = new Uint32Array(curves.buffer)
    const starts = new Uint32Array(SIZE_CLASS_COUNT)
    for (let i = 1; i < SIZE_CLASS_COUNT; i++) {
      starts[i] = starts[i - 1] + classCounts[i - 1]
    }
    for (let i = 0; i < length; i += CURVE_STRIDE) {
      const index = starts[uints[i + 13]]++
      sorted.set(uints.subarray(i, i + CURVE_STRIDE), index * CURVE_STRIDE)
    }
    const markers = this.#markers.floats.subarray(0, this.#markers.length)
    return { curves, classCounts, markers }
  }

  #addHandle(pX: number, pY: number, hX: number, hY: number) {
    if (pX !== hX || pY !== hY) {
      this.#addLine(pX, pY, hX, hY)
      this.#addMarker(hX, hY, MarkerShape.HANDLE)
    }
  }

  #addLine(x1: number, y1: number, x2: number, y2: number) {
    this.#addCurve(x1, y1, x1, y1, x2, y2, x2, y2, endlessEdges)
  }

  #addCurve(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    x4: number,
    y4: number,
    edges: number[]
  ) {
    const curves = this.#curves
    const i = curves.grow()
    const { floats, uints } = curves
    floats[i] = x1
    floats[i + 1] = y1
    floats[i + 2] = x2
    floats[i + 3] = y2
    floats[i + 4] = x3
    floats[i + 5] = y3
    floats[i + 6] = x4
    floats[i + 7] = y4
    floats.set(edges, i + 8)
    uints[i + 12] = this.#packedColor
    const isLine = x1 === x2 && y1 === y2 && x3 === x4 && y3 === y4
    const sizeClass = isLine
      ? 0
      : getSizeClass(
          max(
            hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3),
            hypot(x2 - 2 * x3 + x4, y2 - 2 * y3 + y4)
          )
        )
    uints[i + 13] = sizeClass
    this.#classCounts[sizeClass]++
  }

  #addMarker(
    x: number,
    y: number,
    shape: number,
    edges = endlessEdges,
    center = [x, y]
  ) {
    const markers = this.#markers
    const i = markers.grow()
    const { floats, uints } = markers
    floats[i] = x
    floats[i + 1] = y
    floats[i + 2] = center[0]
    floats[i + 3] = center[1]
    floats.set(edges, i + 4)
    uints[i + 8] = this.#packedColor
    uints[i + 9] = shape
  }

  // Packs the color with premultiplied alpha, once for all parts that share it:
  #setColor(color: Color | null) {
    if (color !== this.#color) {
      this.#color = color
      if (color?.type === 'gradient' || color?.type === 'pattern') {
        this.isSolid = false
      } else {
        const { red, green, blue, alpha } = color ?? defaultColor
        this.#packedColor = [red, green, blue, 1].reduce(
          (packed, value, i) => (
            packed | (round(value * alpha * 255) << (i * 8))
          ),
          0
        )
      }
    }
  }
}

// Numbers of 32 bits in entries of the same length, some of them integers:
class PackedList {
  length = 0
  floats: Float32Array<ArrayBuffer>
  uints: Uint32Array<ArrayBuffer>

  #stride: number

  constructor(stride: number) {
    this.#stride = stride
    this.floats = new Float32Array(stride * 64)
    this.uints = new Uint32Array(this.floats.buffer)
  }

  // Adds an entry, and returns where it starts:
  grow(): number {
    const start = this.length
    this.length += this.#stride
    if (this.length > this.floats.length) {
      const { floats } = this
      this.floats = new Float32Array(floats.length * 2)
      this.floats.set(floats)
      this.uints = new Uint32Array(this.floats.buffer)
    }
    return start
  }
}

// Returns whether the item or a parent shows its outline, bounds or position,
// which all depend on what is in it:
function isInSelection(item: Item): boolean {
  for (let owner: Item | null = item; owner; owner = owner._parent) {
    if (owner._selection) {
      return true
    }
  }
  return false
}

// Returns the class of curves whose control points are up to this far from
// evenly spaced ones on a line. Each class reaches twice as far as the one
// before, and the first is for lines:
function getSizeClass(bend: number): number {
  return bend > 0 ? 33 - clz32(min(ceil(bend * 256), 0xffffffff)) : 0
}

/**
 * Returns in how many pieces to draw the curves of a size class at this scale,
 * for lines that are at most a tenth of a pixel off.
 */
export function getCurvePieces(sizeClass: number, scale: number): number {
  const bend = sizeClass ? 2 ** (sizeClass - 1) / 256 : 0
  return min(max(ceil(sqrt(0.75 * bend * scale / 0.1)), 1), MAX_PIECES)
}
