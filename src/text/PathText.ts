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
  PathFlattener,
  Rectangle,
  TextItem,
  clamp,
  getTextBox,
  getJustificationSide,
  isPlainObject,
  measureLine,
  mirrorPieces,
  registerClasses
} from '../internal.ts'
import type { ItemProps } from '../item/props.ts'
import type { TextLine, TextPiece } from './layout.ts'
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

  copyContent(source: this) {
    super.copyContent(source)
    for (const name in fields) {
      const key = `_${name}`
      ;(this as Record<string, any>)[key] = (source as Record<string, any>)[key]
    }
  }

  // The layout of the story's part that fits along the path, see
  // measureLine(): one line of letters, each turned to the path where its
  // middle sits, found by flatteners that walk the paths one after the
  // other:
  // @override
  _layOut(): TextLine[] {
    const path = this.textPath
    const story = this._story
    const start = this._getStart()
    const flatteners = (path?._getPaths() ?? []).map(
      child =>
        // In the text's coordinates, through the compound path's matrix too:
        new PathFlattener(
          child,
          undefined,
          undefined,
          false,
          child === path ? path._matrix : path!._matrix.appended(child._matrix)
        )
    )
    const lengths = flatteners.map(flattener => flattener.length)
    const length = lengths.reduce((sum, length) => sum + length, 0)
    const from = clamp(this._startOffset, 0, length)
    const to =
      this._endOffset == null
        ? length
        : clamp(this._endOffset, from, length)
    const spacing = this._spacing
    const paragraph = story._getParagraph(start).style
    const measured = measureLine(
      this,
      start,
      story._content.length,
      paragraph.direction,
      true
    )
    const letters = measured.pieces
    const pieces: TextPiece[] = []
    let width = 0
    // 1. The letters that fit, each spaced on from the one before, from the
    // right in a right-to-left first paragraph:
    for (let i = 0, l = letters.length; i < l; i++) {
      const piece = letters[i]
      if (width + piece.width > to - from) break
      piece.x = width
      pieces.push(piece)
      width += piece.width + spacing
    }
    width -= pieces.length ? spacing : 0
    if (paragraph.direction === 'rtl') {
      mirrorPieces(pieces, width)
    }
    // 2. Placed along the paths by the first paragraph's justification, with
    // the part of the letters that sits on them:
    const side = getJustificationSide(
      paragraph.justification,
      paragraph.direction
    )
    const offset =
      side === 'right'
        ? to - width
        : side === 'center'
          ? from + (to - from - width) / 2
          : from
    const alignment = this._alignment
    const below =
      alignment === 'ascender'
        ? measured.ascent
        : alignment === 'descender'
          ? -measured.descent
          : alignment === 'center'
            ? (measured.ascent - measured.descent) / 2
            : 0
    for (let i = 0, l = pieces.length; i < l; i++) {
      const piece = pieces[i]
      let middle = offset + piece.x + piece.width / 2
      let index = 0
      while (index < lengths.length - 1 && middle > lengths[index]) {
        middle -= lengths[index]
        index++
      }
      const flattener = flatteners[index]
      const tangent = flattener.getTangentAt(middle).normalize()
      const point = flattener
        .getPointAt(middle)
        .add(tangent.rotate(90).multiply(below + piece.y))
      piece.x = point.x
      piece.y = point.y
      piece.dx = -piece.width / 2
      piece.rotation += tangent.angle
    }
    const last = pieces.at(-1)
    this._visibleEnd = last?.end ?? start
    return [
      Object.assign(measured, {
        pieces,
        end: this._visibleEnd,
        width
      })
    ]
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
