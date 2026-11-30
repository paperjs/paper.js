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
  Path,
  PathItem,
  Rectangle,
  TextItem,
  isPlainObject,
  layOutArea,
  registerClasses
} from '../internal.ts'
import type { ItemProps } from '../item/props.ts'
import type { TextLine } from './layout.ts'

import type { RectangleLike } from '../basic/Rectangle.ts'
import type { Project } from '../item/Project.ts'
import type { TextOrientation } from './TextItem.ts'

// Where the lines of area text sit in each column:
export type VerticalAlign = 'top' | 'center' | 'bottom'

// The fields that change the layout, with their defaults:
const fields = {
  columns: 1,
  rows: 1,
  gutter: 18,
  inset: 0,
  verticalAlign: 'top'
}

// How often fitHeight() doubles the height at most, and the precision that
// it finds the height to:
const maxDoublings = 32
const heightPrecision = 0.01

/**
 * An AreaText item represents text that flows inside an area, its
 * {@link #textPath}: any path, with holes too, divided into {@link #columns}
 * and {@link #rows}. Its lines break between words to fit the area's width
 * where they sit. What doesn't fit flows on into the next linked text item.
 */
export class AreaText extends TextItem {
  declare _columns: number
  declare _rows: number
  declare _gutter: number
  declare _inset: number
  declare _verticalAlign: VerticalAlign
  _textWrapVersion: number | undefined

  /**
   * Creates a text item that flows inside an area.
   *
   * @param area the path that the text flows inside
   * @param [orientation='horizontal'] the orientation of the text, see
   *     {@link #orientation}
   */
  constructor(area: PathItem, orientation?: TextOrientation)
  /**
   * Creates a text item that flows inside a rectangle.
   *
   * @param rectangle the rectangle that the text flows inside
   * @param [orientation='horizontal'] the orientation of the text, see
   *     {@link #orientation}
   *
   * @example {@paperscript}
   * var text = new AreaText(new Rectangle(20, 20, 160, 100));
   * text.content = 'Text in an area breaks into lines that fit it.';
   */
  constructor(rectangle: RectangleLike, orientation?: TextOrientation)
  /**
   * Creates a text item that flows inside an area, from the properties
   * described by an object literal.
   *
   * @param object an object containing properties describing the text's
   *     attributes
   */
  constructor(object: ItemProps<AreaText>)
  constructor(area: any, orientation?: TextOrientation) {
    super()
    const hasProps = isPlainObject(area) && area.width === undefined
    this._initialize(hasProps && area)
    if (!hasProps) {
      this.textPath =
        area instanceof PathItem
          ? area
          : Path.rectangle({
              rectangle: Rectangle.from(area),
              insert: false
            })
      if (orientation) {
        this.orientation = orientation
      }
    }
  }

  _initializeContent(project: Project) {
    super._initializeContent(project)
    this._children = []
  }

  copyContent(source: this) {
    super.copyContent(source)
    for (const name in fields) {
      const key = `_${name}`
      ;(this as Record<string, any>)[key] = (source as Record<string, any>)[key]
    }
  }

  // Its place among its layer's text wraps changes when it moves:
  _installEvents(install: boolean) {
    super._installEvents(install)
    this._layout = null
  }

  /**
   * Sets the area's height to the smallest that holds all of its text,
   * scaling its {@link #textPath} vertically from its top. An area without
   * a height, which holds nothing, becomes a rectangle as wide as it.
   *
   * @return this area text
   *
   * @example {@paperscript}
   * var text = new AreaText(new Rectangle(20, 20, 160, 0));
   * text.content = 'The area grows to hold all of its text.';
   * text.fitHeight();
   */
  fitHeight(): this {
    const { textPath } = this
    if (textPath) {
      const { bounds } = textPath
      const path = bounds.height
        ? textPath
        : Path.rectangle({
            rectangle: new Rectangle(bounds.x, bounds.y, bounds.width, 1),
            insert: false
          })
      if (path !== textPath) {
        this.textPath = path
      }
      const top = bounds.topCenter
      const fits = (height: number) => {
        path.scale(1, height / path.bounds.height, top)
        return this._getVisibleRange()[1] === this._story._content.length
      }
      let low = 0
      let high = path.bounds.height
      let count = 0
      // Double the height until all fits, then search between:
      while (!fits(high) && count++ < maxDoublings) {
        low = high
        high *= 2
      }
      if (count <= maxDoublings) {
        while (high - low > heightPrecision) {
          const height = (low + high) / 2
          if (fits(height)) {
            high = height
          } else {
            low = height
          }
        }
        fits(high)
      } else {
        // It never fits, as an area without a width:
        fits(bounds.height || 1)
      }
    }
    return this
  }

  // Lay out again when the layer's text wraps change:
  // @override
  _getLayout(): TextLine[] {
    const { layer } = this
    const version = layer?._textWrapVersion
    if (this._textWrapVersion !== version) {
      this._textWrapVersion = version
      this._layout = null
    }
    return super._getLayout()
  }

  // @override
  _layOut(): TextLine[] {
    return layOutArea(this)
  }

  /**
   * The number of columns that the area is divided into, from left to
   * right, which the text fills one after the other.
   *
   * @default 1
   */
  get columns(): number {
    return this._columns
  }

  set columns(columns: number) {
    this._setLayoutField('_columns', columns)
  }

  /**
   * The number of rows that the area is divided into, from top to bottom,
   * each with its columns.
   *
   * @default 1
   */
  get rows(): number {
    return this._rows
  }

  set rows(rows: number) {
    this._setLayoutField('_rows', rows)
  }

  /**
   * The space between the columns and between the rows.
   *
   * @default 18
   */
  get gutter(): number {
    return this._gutter
  }

  set gutter(gutter: number) {
    this._setLayoutField('_gutter', gutter)
  }

  /**
   * The space between the area's edges and the text.
   *
   * @default 0
   */
  get inset(): number {
    return this._inset
  }

  set inset(inset: number) {
    this._setLayoutField('_inset', inset)
  }

  /**
   * Where the lines sit in each column, from top to bottom.
   *
   * @values 'top', 'center', 'bottom'
   * @default 'top'
   */
  get verticalAlign(): VerticalAlign {
    return this._verticalAlign
  }

  set verticalAlign(verticalAlign: VerticalAlign) {
    this._setLayoutField('_verticalAlign', verticalAlign)
  }

  static {
    registerClasses({ AreaText: this })
    for (const [name, value] of Object.entries(fields)) {
      const key = `_${name}`
      ;(this.prototype as Record<string, any>)[key] = value
    }
    this.prototype._serializeFields = {
      ...TextItem.prototype._serializeFields,
      textPath: null,
      ...fields
    }
  }
}
