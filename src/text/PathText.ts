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
  Matrix,
  Rectangle,
  TextItem,
  defineLayoutFields,
  getTextBox,
  isPlainObject,
  layOutPath,
  registerClasses
} from '../internal.ts'
import type { ItemProps } from '../item/props.ts'
import type { TextLine } from './layout.ts'
import type { PathItem } from '../path/PathItem.ts'
import type { Project } from '../item/Project.ts'
import type { TextOrientation } from './TextItem.ts'

// The parts of the letters that can sit on the path:
export type PathTextAlignment = 'baseline' | 'ascender' | 'descender' | 'center'

// The layout fields with their defaults, which the prototype,
// copyContent() and serialization share:
const fields = {
  startOffset: 0,
  endOffset: null,
  alignment: 'baseline',
  spacing: 0
}

/**
 * A PathText item represents text that runs along a path, its
 * {@link #textPath}, each letter turned to the path's direction where it
 * sits. On a compound path, the text runs along one of its paths after the
 * other. What doesn't fit between {@link #startOffset} and
 * {@link #endOffset} flows on into the next linked text item. When its first
 * paragraph runs right to left, its letters follow each other backwards
 * along the path. Each letter is drawn on its own, so scripts that join their
 * letters, as Arabic, lose their joined forms.
 */
export class PathText extends TextItem {
  declare _startOffset: number
  declare _endOffset: number | null
  declare _alignment: PathTextAlignment
  declare _spacing: number

  /**
   * Creates a text item that runs along a path.
   *
   * @param path the path that the text runs along
   * @param [orientation='horizontal'] the orientation of the text, see
   *     {@link #orientation}
   *
   * @example {@paperscript}
   * var path = Path.circle({ center: [80, 80], radius: 60 });
   * var text = new PathText(path);
   * text.content = 'Around and around and around';
   * text.fontSize = 16;
   */
  constructor(path: PathItem, orientation?: TextOrientation)
  /**
   * Creates a text item that runs along a path, from the properties
   * described by an object literal.
   *
   * @param object an object containing properties describing the text's
   *     attributes
   */
  constructor(object: ItemProps<PathText>)
  constructor(path: any, orientation?: TextOrientation) {
    super()
    const hasProps = isPlainObject(path)
    this._initialize(hasProps && path)
    if (!hasProps) {
      this.textPath = path
      if (orientation) {
        this.orientation = orientation
      }
    }
  }

  _initializeContent(project: Project) {
    super._initializeContent(project)
    this._children = []
  }

  // @override
  _layOut(): TextLine[] {
    return layOutPath(this)
  }

  // The letters' boxes, turned with them:
  _getBounds(matrix: Matrix | null /* , options */): Rectangle {
    const { pieces } = this._getLayout()[0]
    let bounds: Rectangle | null = null
    for (let i = 0, l = pieces.length; i < l; i++) {
      const piece = pieces[i]
      let rect = getTextBox(piece, piece.dx ?? 0, 0)
      const local = new Matrix()
        .translate(piece.x, piece.y)
        .rotate(piece.rotation)
      if (matrix) {
        local.prepend(matrix)
      }
      rect = local._transformBounds(rect, rect)
      bounds = bounds ? bounds.unite(rect) : rect
    }
    return bounds ?? new Rectangle()
  }

  /**
   * The length along the path where the text starts.
   *
   * @default 0
   */
  get startOffset(): number {
    return this._startOffset
  }

  set startOffset(startOffset: number) {
    this._setLayoutField('_startOffset', startOffset)
  }

  /**
   * The length along the path where the text ends, or `null` for its end.
   *
   * @default null
   */
  get endOffset(): number | null {
    return this._endOffset
  }

  set endOffset(endOffset: number | null) {
    this._setLayoutField('_endOffset', endOffset)
  }

  /**
   * Which part of the letters sits on the path.
   *
   * @values 'baseline', 'ascender', 'descender', 'center'
   * @default 'baseline'
   */
  get alignment(): PathTextAlignment {
    return this._alignment
  }

  set alignment(alignment: PathTextAlignment) {
    this._setLayoutField('_alignment', alignment)
  }

  /**
   * The space added between the letters, which keeps them apart where the
   * path bends tightly.
   *
   * @default 0
   */
  get spacing(): number {
    return this._spacing
  }

  set spacing(spacing: number) {
    this._setLayoutField('_spacing', spacing)
  }

  static {
    registerClasses({ PathText: this })
    defineLayoutFields(this, fields)
  }
}
