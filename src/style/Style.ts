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
  Base,
  ChangeFlag,
  Color,
  LinkedPoint,
  Point,
  cloneValue,
  equals,
  getFrozenCopy,
  getPixelSize,
  getScope,
  inject,
  isPlainObject,
  registerClasses
} from '../internal.ts'
import type { PointLike } from '../basic/Point.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { TransformOptions } from '../item/Item.ts'
import type { ColorLike } from './Color.ts'
import type { Project } from '../item/Project.ts'
import type { Props } from '../item/props.ts'
import type { View } from '../view/View.ts'
import type { FillRule } from '../values/region.ts'
import type {
  DashAlignment,
  StrokeAlignment,
  StrokeCap,
  StrokeJoin
} from '../values/path.ts'

// The values of the style properties that take one of a set of strings:
export type PaintOrder = 'fill' | 'stroke'
export type FontStyle = 'normal' | 'italic' | 'oblique'
export type BaselinePosition = 'normal' | 'superscript' | 'subscript'
export type LetterCase = 'normal' | 'uppercase' | 'small-caps'
export type Justification =
  | 'left'
  | 'right'
  | 'center'
  | 'start'
  | 'end'
  | 'justify'
export type LineWrap = 'normal' | 'balance' | 'paragraph'
export type Hyphenation = 'none' | 'manual' | 'auto'
export type Direction = 'ltr' | 'rtl'

// What a style paints, see Style#_getPaint(). Fills, strokes and shadows that
// aren't visible are null:
export type Paint = {
  fill: Color | null
  fillRule: FillRule
  paintOrder: PaintOrder
  stroke: {
    color: Color
    width: number
    join: StrokeJoin
    cap: StrokeCap
    miterLimit: number
    dashArray: readonly number[] | null
    dashOffset: number
    dashAlignment: DashAlignment
    scaling: boolean
  } | null
  shadow: { color: Color; blur: number; offset: Point } | null
}

// How far justification may change a spacing or scaling, in percent:
export type JustificationRange = {
  min?: number
  desired?: number
  max?: number
}

// A tab stop of a paragraph:
export type TabStop = {
  position: number
  alignment?: 'left' | 'center' | 'right' | 'decimal'
  leader?: string
}

// Defaults for items without text-styles (PathItem, Shape, Raster, ...):
export const itemStyleDefaults = {
  // Paths
  fillColor: null,
  fillRule: 'nonzero',
  strokeColor: null,
  strokeWidth: 1,
  strokeCap: 'butt',
  strokeJoin: 'miter',
  strokeAlignment: 'center',
  strokeScaling: true,
  miterLimit: 10,
  dashOffset: 0,
  dashArray: Object.freeze([]),
  dashAlignment: 'exact',
  paintOrder: 'fill',
  // Shadows
  shadowColor: null,
  shadowBlur: 0,
  shadowOffset: new Point(),
  // Selection
  selectedColor: null
}

// Defaults for Group, Layer and Project (any item that allows nesting
// needs to be able to pass down text styles as well):
export const groupStyleDefaults = {
  ...itemStyleDefaults,
  // Characters
  fontFamily: 'sans-serif',
  fontWeight: 'normal',
  fontStyle: 'normal',
  fontSize: 12,
  fontVariations: null,
  lineHeight: 'auto',
  letterTracking: 0,
  letterKerning: null,
  baselineShift: 0,
  baselinePosition: 'normal',
  letterScaling: 1,
  letterRotation: 0,
  letterCase: 'normal',
  underline: false,
  strikethrough: false,
  fontFeatures: null,
  // Paragraphs
  justification: 'start',
  justificationLast: 'start',
  justificationRanges: null,
  indentStart: 0,
  indentEnd: 0,
  indentFirstLine: 0,
  spaceBefore: 0,
  spaceAfter: 0,
  hyphenation: 'manual',
  lineWrap: 'normal',
  tabStops: null,
  direction: 'ltr'
}

// Defaults for TextItem (override default fillColor to black):
export const textStyleDefaults = {
  ...groupStyleDefaults,
  fillColor: new Color() // black
}

// The size of the letters in each baseline position, and how far they move up
// or down, of the font size, with Illustrator's and InDesign's defaults:
export const baselinePositions = {
  normal: { size: 1, position: 0 },
  superscript: { size: 0.583, position: 0.333 },
  subscript: { size: 0.583, position: 0.333 }
}
// The automatic line height, of the font size:
const autoLineHeight = 1.2

const flags: StyleValues<number> = {
  // Whether there is a stroke decides the stroke bounds, see hasStroke():
  strokeColor: ChangeFlag.STROKE | ChangeFlag.PAINT,
  strokeWidth: ChangeFlag.STROKE,
  strokeCap: ChangeFlag.STROKE,
  strokeJoin: ChangeFlag.STROKE,
  strokeAlignment: ChangeFlag.STROKE,
  // The dashes of strokes are their geometry too, see PathItem#dash():
  dashArray: ChangeFlag.STROKE,
  dashOffset: ChangeFlag.STROKE,
  dashAlignment: ChangeFlag.STROKE,
  // strokeScaling can change the coordinates of cached path items
  strokeScaling: ChangeFlag.STROKE | ChangeFlag.GEOMETRY,
  miterLimit: ChangeFlag.STROKE,
  // Aligned strokes are cut to the area that the fill covers:
  fillRule: ChangeFlag.STROKE | ChangeFlag.PAINT,
  // Shadows change the bounds as strokes do, see Item#previewBounds:
  shadowColor: ChangeFlag.STROKE | ChangeFlag.PAINT,
  shadowBlur: ChangeFlag.STROKE,
  shadowOffset: ChangeFlag.STROKE
}
const styleKeys = Object.keys(groupStyleDefaults) as StyleKey[]
// The keys of the color properties, which _getOwn() converts to colors:
const colorKeys = new Set(styleKeys.filter(key => key.endsWith('Color')))
// The keys of the properties that can be points, see _set() and _get():
const pointKeys = new Set<StyleKey>(['shadowOffset', 'letterScaling'])
// The keys of the properties that shape the outlines of strokes, and of all
// that symbol items can provide, see getInheritedKey():
export const strokeKeys = styleKeys.filter(
  key => /^(stroke|dash|miter|fillRule)/.test(key) && !colorKeys.has(key)
)
export const itemStyleKeys = Object.keys(itemStyleDefaults) as StyleKey[]

for (const key of styleKeys) {
  // All text properties but the decorations change the layout:
  if (
    !(key in itemStyleDefaults) &&
    key !== 'underline' &&
    key !== 'strikethrough'
  ) {
    flags[key] = ChangeFlag.GEOMETRY
  }
}

// What a style belongs to: an item, a text story or a text range.
interface StyleOwner {
  _project?: Project
  _changed(flags: number): void
  _getStyles(key: StyleKey): Style[] | null
  // Owners that split their styles where they are set, as text ranges do runs:
  _getStylesToSet?(key: StyleKey): Style[]
  _getStyleDefaults(): StyleValues
}

// Injects style getters and setters into the class, which redirect calls
// to the linked style object. This is the style that items are drawn in, which
// for the paths of a compound path is that of the compound path, see
// Path#style:
export function defineStyleAccessors(ctor: { prototype: { style: Style } }) {
  for (const key of Style.keys) {
    inject(ctor.prototype, {
      get [key]() {
        return this.style._get(key)
      },
      set [key](value: unknown) {
        this.style._set(key, value)
      }
    })
  }
}

// The styles of the symbol items that are being drawn, measured or hit-tested,
// the innermost last. They provide the values that the content of their
// definitions leaves unset, as the <use> elements of SVG do, see SymbolItem:
const inheritedStyles: Style[] = []

// The change flags of all the values that they set:
let inheritedFlags = 0

// The most results that an item keeps for different inherited values, as
// animated styles provide ever new ones:
const maxInherited = 1000

/**
 * Calls the callback with the style providing the values that the styles read
 * meanwhile leave unset, and returns its result.
 *
 * @private
 */
export function withInheritedStyle<T>(style: Style, callback: () => T): T {
  const styleFlags = getSetFlags(style)
  if (!styleFlags) {
    return callback()
  }
  const outerFlags = inheritedFlags
  inheritedStyles.push(style)
  inheritedFlags |= styleFlags
  try {
    return callback()
  } finally {
    inheritedStyles.pop()
    inheritedFlags = outerFlags
  }
}

/**
 * Returns whether styles read now may take unset values from a symbol item,
 * see {@link withInheritedStyle()}: any values, or only those whose changes
 * have one of the flags. What depends on these can't be kept on the items, as
 * all placements of a symbol share them.
 *
 * @private
 */
export function isInheritingStyle(flags = ~0): boolean {
  return (inheritedFlags & flags) !== 0
}

/**
 * Returns a key for what depends on the style of an item, which tells apart
 * the values that symbol items provide for the style keys. It is empty if
 * there are none, and `null` if a gradient or pattern is among them, as these
 * can change in place.
 *
 * @private
 */
export function getInheritedKey(keys: readonly StyleKey[]): string | null {
  let inheritedKey = ''
  if (isInheritingStyle()) {
    for (const key of keys) {
      const style = getInheritedStyle(key)
      if (style) {
        const valueKey = getValueKey(style._getOwn(key))
        if (valueKey === null) {
          return null
        }
        inheritedKey += `${key}:${valueKey};`
      }
    }
  }
  return inheritedKey
}

/**
 * Adds a result to those that an item keeps by their inherited values, see
 * {@link getInheritedKey()}, and returns it.
 *
 * @private
 */
export function keepInherited<T>(
  results: Map<string, T>,
  key: string,
  result: T
): T {
  if (results.size >= maxInherited) {
    results.clear()
  }
  results.set(key, result)
  return result
}

/**
 * Style is used for changing the visual styles of items
 * contained within a Paper.js project and is returned by
 * {@link Item#style} and {@link Project#currentStyle}.
 *
 * All properties of Style are also reflected directly in {@link Item},
 * i.e.: {@link Item#fillColor}.
 *
 * Styles set on a {@link Group} or {@link Layer} are applied to the children
 * that it contains at that moment. Items added to it later do not receive them.
 *
 * To set multiple style properties in one go, you can pass an object to
 * {@link Item#style}. This is a convenient way to define a style once and
 * apply it to a series of items:
 *
 * @classexample {@paperscript} // Styling paths
 *
 * var path = Path.circle(new Point(80, 50), 30);
 * path.style = {
 *     fillColor: new Color(1, 0, 0),
 *     strokeColor: 'black',
 *     strokeWidth: 5
 * };
 *
 * @classexample {@paperscript} // Styling text items
 * var text = new PointText(view.center);
 * text.content = 'Hello world.';
 * text.style = {
 *     fontFamily: 'Courier New',
 *     fontWeight: 'bold',
 *     fontSize: 20,
 *     fillColor: 'red',
 *     justification: 'center'
 * };
 *
 * @classexample {@paperscript} // Styling groups
 * var path1 = Path.circle({
 *     center: [100, 50],
 *     radius: 30
 * });
 *
 * var path2 = Path.rectangle({
 *     from: [170, 20],
 *     to: [230, 80]
 * });
 *
 * var group = new Group(path1, path2);
 *
 * // All styles set on a group are automatically
 * // set on the current children of the group:
 * group.style = {
 *     strokeColor: 'black',
 *     dashArray: [4, 10],
 *     strokeWidth: 4,
 *     strokeCap: 'round'
 * };
 */
export class Style extends Base {
  /**
   * The names of all style properties.
   *
   * @private
   */
  static keys = styleKeys

  // We keep values in a separate object that we can iterate over.
  _values: StyleValues = {}
  _defaults: StyleValues = groupStyleDefaults
  // The paint that the style resolves to, see #_getPaint():
  _paint: Paint | undefined
  #owner: StyleOwner | null = null
  #project: Project

  /**
   * Style objects don't need to be created directly. Just pass an object to
   * {@link Item#style} or {@link Project#currentStyle}, it will be converted
   * to a Style object internally.
   *
   * @param style
   */
  constructor(style?: Style | Props<Style> | null) {
    super()
    this.#project = getScope().project
    if (style) {
      this.set(style)
    }
  }

  // Creates the style of an item, a text story or range, or the current style
  // of a project:
  static _create(
    style: Style | null,
    owner: StyleOwner | null,
    project?: Project
  ): Style {
    const created = new Style()
    created.#owner = owner
    created.#project = owner?._project ?? project ?? created.#project
    // The owner knows its defaults, and styles without one can be applied
    // to groups, e.g. a project's current style:
    created._defaults = owner?._getStyleDefaults() ?? groupStyleDefaults
    return style ? created.set(style) : created
  }

  set(style: Style | Props<Style>): this {
    // If the passed style object is also a Style, clone its colors rather than
    // taking them over. Other values are copied where they are set.
    const isStyle = style instanceof Style
    // Use the other style's _values object for iteration
    const values: Record<string, unknown> = isStyle ? style._values : style
    for (const key in values) {
      if (key in this._defaults) {
        const value = values[key]
        // Delegate to setter, so Group styles work too.
        ;(this as Record<string, unknown>)[key] =
          isStyle && value instanceof Color ? value.clone() : value
      }
    }
    return this
  }

  // Takes over the values of the other style and unsets all others, which #set()
  // would keep:
  _copy(style: Style) {
    for (const key of Object.keys(this._values) as StyleKey[]) {
      if (style._values[key] === undefined) {
        this._set(key, undefined)
      }
    }
    this.set(style)
  }

  // Style values are handled like this:
  // - They are all stored in _values, which starts empty, with a fallback on
  //   _defaults in _get().
  // - Only the styles that are explicitly set on the object get defined in
  //   _values.
  // - Color values are not stored as converted colors immediately. The raw
  //   value is stored, and conversion only happens in _get().
  // - Points, lists and objects are stored as copies, so nobody else can change
  //   them. Points are changed through those that _get() returns, and lists and
  //   objects are frozen.
  _set(key: StyleKey, value: unknown) {
    const owner = this.#owner
    const isColor = colorKeys.has(key)
    if (!isColor) {
      value = getOwnValue(key, value)
    }
    // The styles the owner stands for, as a Group its children's:
    const styles = owner?._getStylesToSet?.(key) ?? owner?._getStyles(key)
    if (styles) {
      for (const style of styles) {
        style._set(key, value)
      }
    }
    // Always store selectedColor in item _values to make sure that group
    // selected bounds and position color is coherent whether it has children
    // or not when the value is set.
    if ((key === 'selectedColor' || !styles) && key in this._defaults) {
      const old = this._values[key]
      if (isColor ? old !== value : !equals(old, value)) {
        if (isColor) {
          // The old value may be a native string or other color description
          // that wasn't coerced to a color object yet
          if (old instanceof Color) {
            Color._setOwner(old, null)
            old._clearCache()
          }
          // Colors are converted once _get() is called, except those that use
          // swatches, gradients and patterns, which tell them of changes:
          if (isSharedColor(value)) {
            value = new Color(value as ColorLike)
          }
          if (value instanceof Color) {
            value = Color._setOwner(
              value,
              owner,
              key,
              // The owner sets the color again if the style is to be applied
              // to the children:
              !!styles,
              true
            )
          }
        }
        this._values[key] = value
        this._paint = undefined
        // Notify the owner of the style change, with the key's own flags,
        // such as STROKE or GEOMETRY, or else STYLE:
        owner?._changed(getChangeFlags(key))
      }
    }
  }

  _get<K extends StyleKey>(key: K): StyleProperties[K]
  _get(key: StyleKey): unknown {
    const owner = this.#owner
    const styles = owner?._getStyles(key)
    const value = styles ? getMergedValue(styles, key) : this._getOwn(key)
    // Color._setOwner() may clone the color if it already has a different
    // owner. The owner sets the merged color again on the children:
    return value instanceof Point
      ? new LinkedPoint(value.x, value.y, this as any, key)
      : styles && value && colorKeys.has(key)
        ? Color._setOwner(value as Color, owner, key, true)
        : value
  }

  // Returns the style's own value, without merging those of the styles that
  // its owner stands for, as a Group its children's:
  _getOwn<K extends StyleKey>(key: K): StyleProperties[K]
  _getOwn(key: StyleKey): unknown {
    const defaults = this._defaults
    let value = this._values[key]
    if (value === undefined) {
      if (!(key in defaults)) return undefined
      // An unset value comes from the symbol items around the style, if
      // one of them sets it, as their own:
      const style = getInheritedStyle(key)
      if (style) {
        return style._getOwn(key)
      }
      const def = defaults[key]
      if (def === null || typeof def !== 'object') return def
      value = cloneValue(def)
    } else if (
      value !== null &&
      colorKeys.has(key) &&
      value.constructor !== Color
    ) {
      // Convert to a color, and store the result of the conversion.
      this._values[key] = value = new Color(value as ColorLike)
    }
    // Color._setOwner() may clone the color if it already has a different
    // owner:
    return value instanceof Color
      ? Color._setOwner(value, this.#owner, key)
      : value
  }

  // Returns what the style paints, resolved from its own values once until
  // they change, or their colors, see Item#_changed(). Symbol items lend their
  // values while their content is drawn, so the paint resolved with them
  // isn't kept:
  _getPaint(): Paint {
    return isInheritingStyle()
      ? resolvePaint(this)
      : (this._paint ??= resolvePaint(this))
  }

  // Transforms the gradients and patterns among the style's own fill and
  // stroke colors, see Item#transform():
  _transformColors(matrix: Matrix, options?: TransformOptions) {
    for (const key of ['fillColor', 'strokeColor'] as const) {
      const value = this._values[key]
      // Colors are stored as they are set, owned by the style's item, and
      // descriptions of them become colors in _get():
      const color = value ? this._getOwn(key) : null
      const type = color?.type
      if (
        /^(gradient|freeform)$/.test(type!) && options?.gradients !== false ||
        type === 'pattern' && options?.patterns !== false
      ) {
        color!.transform(matrix)
      }
    }
  }

  equals(style: Style | null | undefined): boolean
  equals(style: unknown): boolean {
    // Since we're dealing with defaults, compare the values set in either
    // style with those of the other, falling back on its defaults:
    const isEqual = (style1: Style, style2: Style, key: StyleKey) => {
      const value2 = style2._values[key]
      return equals(
        style1._values[key],
        value2 === undefined ? style2._defaults[key] : value2
      )
    }
    const { _values: values } = this
    return (
      style === this || (
        style instanceof Style &&
        (Object.keys(values) as StyleKey[]).every(
          key => isEqual(this, style, key)
        ) &&
        // Only compare the keys that this style doesn't set itself:
        (Object.keys(style._values) as StyleKey[]).every(
          key => key in values || isEqual(style, this, key)
        )
      )
    )
  }

  _dispose() {
    for (const key of colorKeys) {
      const value = this._values[key]
      if (value instanceof Color) {
        value._clearCache()
      }
    }
  }

  /**
   * Checks whether the style has a visible fill: a fill color that isn't
   * fully transparent.
   *
   * @return {@true if the style has a visible fill}
   */
  hasFill(): boolean {
    const color = this.fillColor
    return !!color && color.alpha > 0
  }

  /**
   * Checks whether the style has a visible stroke: a stroke color that isn't
   * fully transparent, and a stroke width above 0.
   *
   * @return {@true if the style has a visible stroke}
   */
  hasStroke(): boolean {
    const color = this.strokeColor
    return !!color && color.alpha > 0 && this.strokeWidth > 0
  }

  /**
   * Checks whether the style has a visible shadow: a shadow color that isn't
   * fully transparent, with a blur or an offset.
   *
   * @return {@true if the style has a visible shadow}
   */
  hasShadow(): boolean {
    const color = this.shadowColor
    return (
      !!color &&
      color.alpha > 0 &&
      (this.shadowBlur > 0 || !this.shadowOffset.isZero())
    )
  }

  /**
   * The view that this style belongs to.
   */
  get view(): View {
    return this.#project.view
  }

  // Returns the font as canvas takes it, at the font size in pixels:
  _getCanvasFont(fontSize: number): string {
    const { fontStyle } = this
    // CSS reads unquoted families only as identifiers, which can't start with
    // digits, so quote all but single words and the ones that are quoted
    // already:
    const families = this.fontFamily.split(',').map(family => {
      family = family.trim()
      return /^(["'].*|[a-z-]+)$/i.test(family)
        ? family
        : `"${family.replace(/["\\]/g, '\\$&')}"`
    })
    // Superscripts and subscripts are set smaller:
    const { size } = baselinePositions[this.baselinePosition]
    return (
      (fontStyle !== 'normal' ? fontStyle + ' ' : '') +
      (this.letterCase === 'small-caps' ? 'small-caps ' : '') +
      `${this.fontWeight} ${fontSize * size}px ` +
      families.join(', ')
    )
  }

  // Returns the letter tracking as canvas takes it: in thousandths of an em,
  // which canvas resolves through the font of the context:
  _getCanvasLetterSpacing(): string {
    return `${this.letterTracking / 1000}em`
  }

  // Returns the font size in pixels, which it can be given in other units:
  _getFontSize(): number {
    const { fontSize } = this
    return hasUnit(fontSize)
      ? getPixelSize(this.view, fontSize as string)
      : +fontSize
  }

  // Returns the line height in pixels: automatic ('auto', 1.2, or another
  // factor) of the font size in pixels, or fixed, with units as the font size
  // takes them:
  _getLineHeight(fontSize: number): number {
    const { lineHeight } = this
    return lineHeight === 'auto'
      ? autoLineHeight * fontSize
      : hasUnit(lineHeight)
        ? getPixelSize(this.view, lineHeight as string)
        : +lineHeight * fontSize
  }

  static {
    registerClasses({ Style: this })
    // Iterate over all style properties to inject their getters and setters:
    for (const key of Style.keys) {
      inject(this.prototype, {
        get [key]() {
          return this._get(key)
        },
        set [key](value: unknown) {
          this._set(key, value)
        }
      })
    }
  }
}

/**
 * The style properties of all items, which Style, Item and TextRange have as
 * accessors, see defineStyleAccessors().
 */
export interface ItemStyleProperties {
  /**
   * {@grouptitle Stroke Style}
   *
   * The color of the stroke.
   *
   * @example {@paperscript}
   * // Setting the stroke color of a path:
   *
   * // Create a circle shaped path at { x: 80, y: 50 }
   * // with a radius of 35:
   * var circle = Path.circle({
   *     center: [80, 50],
   *     radius: 35
   * });
   *
   * // Set its stroke color to RGB red:
   * circle.strokeColor = new Color(1, 0, 0);
   */
  get strokeColor(): Color | null
  set strokeColor(color: ColorLike | null)

  /**
   * The width of the stroke.
   *
   * @default 1
   *
   * @example {@paperscript}
   * // Setting an item's stroke width:
   *
   * // Create a circle shaped path at { x: 80, y: 50 }
   * // with a radius of 35:
   * var circle = Path.circle({
   *     center: [80, 50],
   *     radius: 35,
   *     strokeColor: 'red'
   * });
   *
   * // Set its stroke width to 10:
   * circle.strokeWidth = 10;
   */
  strokeWidth: number

  /**
   * The shape to be used at the beginning and end of open {@link Path} items,
   * when they have a stroke.
   *
   * @values 'round', 'square', 'butt'
   * @default 'butt'
   *
   * @example {@paperscript height=200}
   * // A look at the different stroke caps:
   *
   * var line = new Path({
   *     segments: [[80, 50], [420, 50]],
   *     strokeColor: 'black',
   *     strokeWidth: 20,
   *     selected: true
   * });
   *
   * // Set the stroke cap of the line to be round:
   * line.strokeCap = 'round';
   *
   * // Copy the path and set its stroke cap to be square:
   * var line2 = line.clone();
   * line2.position.y += 50;
   * line2.strokeCap = 'square';
   *
   * // Make another copy and set its stroke cap to be butt:
   * var line3 = line.clone();
   * line3.position.y += 100;
   * line3.strokeCap = 'butt';
   */
  strokeCap: StrokeCap

  /**
   * The shape to be used at the segments and corners of {@link Path} items
   * when they have a stroke.
   *
   * @values 'miter', 'round', 'bevel'
   * @default 'miter'
   *
   * @example {@paperscript height=120}
   * // A look at the different stroke joins:
   * var path = new Path({
   *     segments: [[80, 100], [120, 40], [160, 100]],
   *     strokeColor: 'black',
   *     strokeWidth: 20,
   *     // Select the path, in order to see where the stroke is formed:
   *     selected: true
   * });
   *
   * var path2 = path.clone();
   * path2.position.x += path2.bounds.width * 1.5;
   * path2.strokeJoin = 'round';
   *
   * var path3 = path2.clone();
   * path3.position.x += path3.bounds.width * 1.5;
   * path3.strokeJoin = 'bevel';
   */
  strokeJoin: StrokeJoin

  /**
   * Where the stroke sits on closed paths, compound paths and shapes:
   * `'center'` centres it on the path, `'inside'` and `'outside'` place its
   * whole width inside or outside the area the fill covers, following the
   * {@link #fillRule}. Strokes of open paths and of text are always centred.
   *
   * Outside strokes are drawn clipped to the outside of the path under the
   * `'evenodd'` rule, also in SVG, so on `'nonzero'` paths that overlap
   * themselves, they also show inside the areas that the path winds around
   * twice. Their outlines are exact.
   *
   * @values 'center', 'inside', 'outside'
   * @default 'center'
   *
   * @example {@paperscript height=120}
   * // A look at the different stroke alignments:
   * var path = Path.rectangle({
   *     point: [40, 30],
   *     size: [60, 60],
   *     strokeColor: 'black',
   *     strokeWidth: 10,
   *     selected: true
   * });
   *
   * var path2 = path.clone();
   * path2.position.x += 100;
   * path2.strokeAlignment = 'inside';
   *
   * var path3 = path2.clone();
   * path3.position.x += 100;
   * path3.strokeAlignment = 'outside';
   */
  strokeAlignment: StrokeAlignment

  /**
   * The dash offset of the stroke.
   *
   * @default 0
   */
  dashOffset: number

  /**
   * Specifies whether the stroke is to be drawn taking the current affine
   * transformation into account (the default behavior), or whether it should
   * appear as a non-scaling stroke. On text, non-scaling strokes are exact for
   * uniform scaling only, as the glyphs are always stroked through the
   * transformation.
   *
   * @default true
   */
  strokeScaling: boolean

  /**
   * Specifies an array containing the dash and gap lengths of the stroke.
   * The array is read-only: to change it, set a new one.
   *
   * @example {@paperscript}
   * var path = Path.circle({
   *     center: [80, 50],
   *     radius: 40,
   *     strokeWidth: 2,
   *     strokeColor: 'black'
   * });
   *
   * // Set the dashed stroke to [10pt dash, 4pt gap]:
   * path.dashArray = [10, 4];
   *
   * @default []
   */
  dashArray: readonly number[]

  /**
   * How the dashes sit along the stroke: `'exact'` draws the dash array as
   * it is, from the {@link #dashOffset}. `'corners'` aligns the dashes to
   * the corners and ends of each path: it stretches the dash array slightly,
   * so that each run between them holds a whole number of its lengths, and
   * centres a dash on each corner and end, ignoring the dash offset. Text
   * draws its dashes as they are.
   *
   * Compound paths stroke each of their paths on its own then, so their
   * shadows fall on each other's strokes. In SVG, one element can't fit
   * the dashes to each of its paths, so compound paths of several paths are
   * exported with the dash array as it is.
   *
   * @example {@paperscript}
   * var path = Path.rectangle({
   *     point: [20, 20],
   *     size: [120, 60],
   *     strokeColor: 'black',
   *     strokeWidth: 4,
   *     dashArray: [16, 8]
   * });
   *
   * // Centre a dash on each corner:
   * path.dashAlignment = 'corners';
   *
   * @default 'exact'
   */
  dashAlignment: DashAlignment

  /**
   * The miter limit of the stroke.
   * When two line segments meet at a sharp angle and miter joins have been
   * specified for {@link Item#strokeJoin}, it is possible for the miter to
   * extend far beyond the {@link Item#strokeWidth} of the path. The
   * miterLimit imposes a limit on the ratio of the miter length to the
   * {@link Item#strokeWidth}.
   *
   * @default 10
   */
  miterLimit: number

  /**
   * The order in which the fill and the stroke are painted, as in SVG's
   * `paint-order`, named after what is painted first: `'fill'` paints the
   * fill first, `'stroke'` paints the stroke first, so the fill covers its
   * inner half.
   *
   * @values 'fill', 'stroke'
   * @default 'fill'
   */
  paintOrder: PaintOrder

  /**
   * {@grouptitle Fill Style}
   *
   * The fill color of the item.
   *
   * @example {@paperscript}
   * // Setting the fill color of a path to red:
   *
   * // Create a circle shaped path at { x: 80, y: 50 }
   * // with a radius of 35:
   * var circle = Path.circle({
   *     center: [80, 50],
   *     radius: 35
   * });
   *
   * // Set the fill color of the circle to RGB red:
   * circle.fillColor = new Color(1, 0, 0);
   */
  get fillColor(): Color | null
  set fillColor(color: ColorLike | null)

  /**
   * The fill-rule with which the shape gets filled.
   *
   * @values 'nonzero', 'evenodd'
   * @default 'nonzero'
   */
  fillRule: FillRule

  /**
   * {@grouptitle Shadow Style}
   *
   * The shadow color.
   *
   * @example {@paperscript}
   * // Creating a circle with a black shadow:
   *
   * var circle = Path.circle({
   *     center: [80, 50],
   *     radius: 35,
   *     fillColor: 'white',
   *     // Set the shadow color of the circle to RGB black:
   *     shadowColor: new Color(0, 0, 0),
   *     // Set the shadow blur radius to 12:
   *     shadowBlur: 12,
   *     // Offset the shadow by { x: 5, y: 5 }
   *     shadowOffset: new Point(5, 5)
   * });
   */
  get shadowColor(): Color | null
  set shadowColor(color: ColorLike | null)

  /**
   * The shadow's blur radius.
   *
   * @default 0
   */
  shadowBlur: number

  /**
   * The shadow's offset.
   *
   * @default [0, 0]
   */
  get shadowOffset(): Point
  set shadowOffset(point: PointLike)

  /**
   * {@grouptitle Selection Style}
   *
   * The color the item is highlighted with when selected. If the item does
   * not specify its own color, the color defined by its layer is used instead.
   */
  get selectedColor(): Color | null
  set selectedColor(color: ColorLike | null)
}

/**
 * The style properties of text, which Style, TextItem, Group and TextRange
 * have as accessors, see defineStyleAccessors().
 */
export interface TextStyleProperties {
  /**
   * {@grouptitle Character Style}
   *
   * The font-family to be used in text content.
   *
   * @default 'sans-serif'
   */
  fontFamily: string

  /**
   * The font-weight to be used in text content.
   *
   * @default 'normal'
   */
  fontWeight: string | number

  /**
   * The font size of text content, as a number in pixels, or as a string with
   * optional units `'px'`, `'pt'` and `'em'`.
   *
   * @default 12
   */
  fontSize: number | string

  /**
   * The line height of text content: the distance from one line's baseline
   * to the next. Automatic, as `'auto'` (1.2) or another factor of the
   * letters' font size, each line moving down by its largest letters'; or
   * fixed, as a length with units as the font size takes them (`'18px'`,
   * `'12pt'`).
   *
   * @default 'auto'
   */
  lineHeight: number | string

  /**
   * The letter tracking of text content: the space added after each letter,
   * along the line, in thousandths of an em, as in Adobe Illustrator and
   * InDesign. A tracking of 100 adds a tenth of the font size.
   *
   * @default 0
   */
  letterTracking: number

  /**
   * The letter kerning of text content: the space added after a letter,
   * along the line, in thousandths of an em, in place of the font's own
   * kerning pair; `null` for the font's kerning.
   *
   * @default null
   */
  letterKerning: number | null

  /**
   * The font style of text content, as in CSS: upright or slanted. Together
   * with the {@link #fontWeight}, it says what a font's style name says, e.g.
   * `'Bold Italic'`.
   *
   * @values 'normal', 'italic', 'oblique'
   * @default 'normal'
   */
  fontStyle: FontStyle

  /**
   * The settings of a variable font's axes, by their tags: `{ wght: 600,
   * wdth: 80 }`. Kept for hosts that lay text out with its fonts; canvas
   * doesn't draw them.
   *
   * @default null
   */
  fontVariations: Readonly<Record<string, number>> | null

  /**
   * How far the letters move up from the baseline, in pixels.
   *
   * @default 0
   */
  baselineShift: number

  /**
   * Whether the letters are set as superscripts or subscripts: smaller, and
   * above or below the baseline.
   *
   * @values 'normal', 'superscript', 'subscript'
   * @default 'normal'
   */
  baselinePosition: BaselinePosition

  /**
   * How much the letters are scaled, as {@link Item#scaling}: one factor for
   * both directions, or a point with the horizontal and vertical ones.
   *
   * @default 1
   */
  get letterScaling(): number | Point
  set letterScaling(scaling: number | PointLike)

  /**
   * The rotation of each letter about its origin on the baseline, in degrees.
   *
   * @default 0
   */
  letterRotation: number

  /**
   * The case the letters are drawn in: as written, as capitals, or with the
   * lowercase letters as small capitals, the font's own where it has them
   * (`fontFeatures: { smcp: true }`). The text itself keeps its case.
   *
   * @values 'normal', 'uppercase', 'small-caps'
   * @default 'normal'
   */
  letterCase: LetterCase

  /**
   * Whether the letters are underlined.
   *
   * @default false
   */
  underline: boolean

  /**
   * Whether the letters are struck through.
   *
   * @default false
   */
  strikethrough: boolean

  /**
   * The font's OpenType features, by their tags: `true` or `false` to turn
   * one on or off, a number to choose among alternates: `{ dlig: true, liga:
   * false, salt: 2 }`. Canvas doesn't draw them yet.
   *
   * @default null
   */
  fontFeatures: Readonly<Record<string, boolean | number>> | null

  /**
   * {@grouptitle Paragraph Style}
   *
   * The justification of text paragraphs.
   *
   * @values 'left', 'right', 'center', 'start', 'end', 'justify'
   * @default 'start'
   */
  justification: Justification

  /**
   * How the last line of a justified paragraph is aligned; `'justify'`
   * justifies it too.
   *
   * @values 'left', 'right', 'center', 'start', 'end', 'justify'
   * @default 'start'
   */
  justificationLast: Justification

  /**
   * How far justification may change the word spacing, the letter spacing
   * and the scaling of the glyphs, each as `{ min, desired, max }` in
   * percent: `{ wordSpacing: { min: 80, desired: 100, max: 133 } }`. Canvas
   * justifies by the word spacing alone.
   *
   * @default null
   */
  justificationRanges: Readonly<{
    wordSpacing?: Readonly<JustificationRange>
    letterSpacing?: Readonly<JustificationRange>
    glyphScaling?: Readonly<JustificationRange>
  }> | null

  /**
   * The indent where the paragraph's lines start: left in left-to-right text,
   * right in right-to-left text.
   *
   * @default 0
   */
  indentStart: number

  /**
   * The indent where the paragraph's lines end.
   *
   * @default 0
   */
  indentEnd: number

  /**
   * The indent of the paragraph's first line, added to its start indent.
   *
   * @default 0
   */
  indentFirstLine: number

  /**
   * The space above the paragraph. Between two paragraphs, the larger of this
   * one's and the space after the one before it is used.
   *
   * @default 0
   */
  spaceBefore: number

  /**
   * The space below the paragraph.
   *
   * @default 0
   */
  spaceAfter: number

  /**
   * Whether words are hyphenated at the ends of lines, as CSS `hyphens`:
   * `'none'` never, `'manual'` only at soft hyphens, `'auto'` wherever the
   * language allows, which canvas doesn't do yet. An object hyphenates
   * automatically with its options: the shortest word to hyphenate, the
   * fewest letters before and after a hyphen, whether words that mix capitals
   * and lowercase letters are hyphenated, the most hyphenated lines in a row,
   * and the zone at the end of ragged lines: `{ minWordLength, minBefore,
   * minAfter, mixedCase, maxLines, zone }`.
   *
   * @values 'none', 'manual', 'auto'
   * @default 'manual'
   */
  hyphenation:
    | Hyphenation
    | {
        minWordLength?: number
        minBefore?: number
        minAfter?: number
        mixedCase?: boolean
        maxLines?: number
        zone?: number
      }

  /**
   * How the lines of a paragraph in an area are broken: `'normal'` fills
   * each line as far as it goes, `'balance'` makes them all about as long,
   * and `'paragraph'` chooses the breaks over the whole paragraph, for the
   * most even lines. `'balance'` and `'paragraph'` keep the paragraph's
   * number of lines. Canvas does `'paragraph'` by evening out the last four
   * lines, when the last one is shorter than a third of the one before.
   *
   * @values 'normal', 'balance', 'paragraph'
   * @default 'normal'
   */
  lineWrap: LineWrap

  /**
   * The paragraph's tab stops: `[{ position, alignment, leader }]`, with
   * `alignment` one of `'left'`, `'center'`, `'right'` and `'decimal'`.
   * Canvas doesn't set tabs yet.
   *
   * @default null
   */
  tabStops: readonly Readonly<TabStop>[] | null

  /**
   * The direction the paragraph's lines run in, which `'start'` and `'end'`
   * follow, and from which side their pieces are placed. Lines that mix
   * directions across styles aren't reordered by the Unicode bidirectional
   * algorithm: their pieces follow the paragraph's direction, and canvas
   * orders only the letters within each piece.
   *
   * @values 'ltr', 'rtl'
   * @default 'ltr'
   */
  direction: Direction
}

// The members defined at runtime rather than in the class body:
export interface Style extends ItemStyleProperties, TextStyleProperties {}

export type StyleProperties = ItemStyleProperties & TextStyleProperties
export type StyleKey = keyof StyleProperties
// The values that a style keeps, as they were set:
export type StyleValues<T = unknown> = Partial<Record<StyleKey, T>>

// Checks whether a size has a unit, as a string that isn't a number:
function hasUnit(size: number | string): boolean {
  return isNaN(+size)
}

// Returns whether the description of a color uses a swatch, gradient or
// pattern, which keep the colors that use them, see Color#_changed(), or the
// colors of a freeform gradient, which can refer to swatches:
function isSharedColor(value: unknown): boolean {
  const [first] = Array.isArray(value) ? value : [value]
  return (
    first instanceof Base && !(first instanceof Color) ||
    /^(swatch|gradient|freeform|pattern)$/.test(first as string) ||
    isPlainObject(first) && !!(
      first.swatch ||
      first.gradient ||
      first.pattern ||
      first.points ||
      first.stops
    )
  )
}

// Returns the value as a style keeps it, see Style#_set():
function getOwnValue(key: StyleKey, value: unknown): unknown {
  return (
    pointKeys.has(key) &&
    value != null &&
    !(key === 'letterScaling' && typeof value === 'number')
  )
    ? new Point(value as PointLike)
    : getFrozenCopy(value)
}

// Returns the value that all styles share for key, or undefined if they
// differ:
function getMergedValue(styles: Style[], key: StyleKey): unknown {
  const value = styles[0]?._get(key)
  return styles.slice(1).every(style => equals(style._get(key), value))
    ? value
    : undefined
}

// Returns the change flags of the values that the style sets:
function getSetFlags(style: Style): number {
  const values = style._values
  let setFlags = 0
  for (const key in values) {
    if (values[key as StyleKey] !== undefined) {
      setFlags |= getChangeFlags(key as StyleKey)
    }
  }
  return setFlags
}

// Returns the style of the innermost symbol item that sets the value:
function getInheritedStyle(key: StyleKey): Style | null {
  for (let i = inheritedStyles.length - 1; i >= 0; i--) {
    const style = inheritedStyles[i]
    if (style._values[key] !== undefined) {
      return style
    }
  }
  return null
}

function getValueKey(value: unknown): string | null {
  if (value instanceof Color) {
    return value._isSolid() ? `${value.type},${value.components}` : null
  } else {
    return value instanceof Point ? `${value.x},${value.y}` : `${value}`
  }
}

function getChangeFlags(key: StyleKey): number {
  return flags[key] || ChangeFlag.PAINT
}

function resolvePaint(style: Style): Paint {
  const fill = style._getOwn('fillColor')
  const strokeColor = style._getOwn('strokeColor')
  const strokeWidth =
    strokeColor && strokeColor.alpha > 0 ? style._getOwn('strokeWidth') : 0
  let stroke: Paint['stroke'] = null
  if (strokeColor && strokeWidth > 0) {
    const dashArray = style._getOwn('dashArray')
    stroke = {
      color: strokeColor,
      width: strokeWidth,
      join: style._getOwn('strokeJoin'),
      cap: style._getOwn('strokeCap'),
      miterLimit: style._getOwn('miterLimit'),
      dashArray: dashArray?.length ? dashArray : null,
      dashOffset: style._getOwn('dashOffset'),
      dashAlignment: style._getOwn('dashAlignment'),
      scaling: style._getOwn('strokeScaling')
    }
  }
  const shadowColor = style._getOwn('shadowColor')
  let shadow: Paint['shadow'] = null
  if (shadowColor && shadowColor.alpha > 0) {
    const shadowBlur = style._getOwn('shadowBlur')
    const shadowOffset = style._getOwn('shadowOffset')
    if (shadowBlur > 0 || !shadowOffset.isZero()) {
      shadow = { color: shadowColor, blur: shadowBlur, offset: shadowOffset }
    }
  }
  return {
    fill: fill && fill.alpha > 0 ? fill : null,
    fillRule: style._getOwn('fillRule'),
    paintOrder: style._getOwn('paintOrder'),
    stroke,
    shadow
  }
}
