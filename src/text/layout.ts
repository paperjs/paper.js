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
  Point,
  Rectangle,
  findFeature,
  getCanvasFont,
  getFontMetrics,
  getPixelSize,
  getTextWidth
} from '../internal.ts'
import type { TextItem } from './TextItem.ts'
import type { Typeface } from '../fontkit/index.ts'
import type { Direction, Justification, Style } from '../style/Style.ts'
import type { TextRange } from './TextRange.ts'

const { min, max } = Math

// How a style sets its letters, see getTextSetting():
export type TextSetting = {
  style: Style
  font: string
  shaping: TextShaping | null
  tracking: string
  size: number
  ascent: number
  descent: number
  lineHeight: number
  y: number
  scale: Point
  rotation: number
  isUppercase: boolean
}

// The typeface that fontkit shapes the letters with, see paper/fontkit, the
// size of the letters, and the space after each:
export type TextShaping = {
  typeface: Typeface
  size: number
  spacing: number
}

// A setting placed on a line: its content, where it is in the story, and its
// place and extent:
export type TextPiece = TextSetting & {
  content: string
  start: number
  end: number
  x: number
  // The offset of the letters from x, see layOutPath():
  dx: number
  width: number
}

// A line of the text's layout, see measureLine():
export type TextLine = {
  pieces: TextPiece[]
  start: number
  end: number
  x: number
  y: number
  width: number
  lineHeight: number
  ascent: number
  descent: number
  region?: number
}

// Lays the story out from `start` to `end` along a straight baseline from
// x = 0: the pieces of its runs, each with its style, place and extent,
// the width, and the line height, the largest of the runs'. Neighboring
// pieces of one font are measured as one string, so each advance holds the
// font's kerning with the letter before it, in the paragraph's
// `direction`, as shaping can differ by it. With `byLetter`, and in runs
// with manual kerning or rotated letters, each letter is a piece:
export function measureLine(
  item: TextItem,
  start: number,
  end: number,
  direction: Direction,
  { byLetter }: { byLetter?: boolean } = {}
): TextLine {
  const { view } = item
  const story = item._story
  const content = story._content
  const runs = story._runs
  let letters: TextRange[] | null = null
  let index = 0
  const pieces: TextPiece[] = []
  let total = 0
  let lineHeight = 0
  let ascent = 0
  let descent = 0
  let group = ''
  let groupWidth = 0
  let previous: TextPiece | null = null

  // Returns the advance of `text` after the group measured so far:
  function advance(piece: TextSetting, text: string): number {
    if (
      !(
        previous?.font === piece.font &&
        !previous.shaping === !piece.shaping &&
        previous.tracking === piece.tracking &&
        previous.scale.equals(piece.scale) &&
        previous.y === piece.y
      )
    ) {
      group = ''
      groupWidth = 0
    }
    const before = groupWidth
    group += text
    groupWidth = getWidth(piece, group) * piece.scale.x
    return groupWidth - before
  }

  // Returns the width of `text`, as fontkit shapes it where it can, else as
  // the browser does:
  function getWidth({ shaping, font, tracking }: TextSetting, text: string) {
    if (shaping) {
      const { typeface, size, spacing } = shaping
      const run = typeface.getRun(text, direction)
      return (
        run.advanceWidth * size / typeface.font.unitsPerEm +
        spacing * run.glyphs.length
      )
    } else {
      return getTextWidth(view, font, text, tracking, direction)
    }
  }

  // Adds the piece of `text`, from `from` to `to` in the story, with
  // `extra` space after it:
  function add(
    piece: TextSetting,
    text: string,
    from: number,
    to: number,
    extra: number
  ) {
    const shown = formatPieceText(text, piece.isUppercase)
    const width = advance(piece, shown) + extra
    pieces.push(
      (previous = {
        ...piece,
        content: shown,
        start: from,
        end: to,
        x: total,
        dx: 0,
        width
      })
    )
    total += width
  }

  let pos = 0
  for (const run of runs) {
    const next = pos + run.length
    const from = max(pos, start)
    const to = min(next, end)
    // An empty line takes its line height from the run it's in:
    if (from < to || start === end && from === to && !lineHeight) {
      const { style } = run
      const piece = getTextSetting(item, style)
      const text = content.slice(from, to)
      if (!piece.shaping?.typeface.canShape(text, direction)) {
        piece.shaping = null
      }
      const kerning = style.letterKerning
      if (byLetter || kerning != null || piece.rotation) {
        // Walk the letters once, through all the runs:
        letters ??= story._getLetters()
        while (index < letters.length && letters[index]._start < to) {
          const letter = letters[index++]
          if (letter._start >= from) {
            if (kerning != null) {
              // Manual kerning replaces the font's pair:
              previous = null
            }
            add(
              piece,
              letter.content,
              letter._start,
              letter._end,
              (kerning || 0) / 1000 * piece.size
            )
          }
        }
      } else {
        add(piece, text, from, to, 0)
      }
      lineHeight = max(lineHeight, piece.lineHeight)
      ascent = max(ascent, piece.ascent - piece.y)
      descent = max(descent, piece.descent + piece.y)
    }
    pos = next
  }
  return {
    pieces,
    start,
    end,
    x: 0,
    y: 0,
    width: total,
    lineHeight,
    ascent,
    descent
  }
}

// The size of the letters in each baseline position, and how far they move up
// or down, of the font size, with Illustrator's and InDesign's defaults:
const baselinePositions = {
  normal: { size: 1, position: 0 },
  superscript: { size: 0.583, position: 0.333 },
  subscript: { size: 0.583, position: 0.333 }
}
// The automatic line height, of the font size:
const autoLineHeight = 1.2
// The ascent and descent of a font without metrics, of its size:
const fallbackAscent = 0.75
const fallbackDescent = 0.25

// Returns how a style sets its letters: its canvas font and tracking, its size,
// the font's ascent and descent and the line height, how far it moves them
// from the baseline, its scaling and rotation:
export function getTextSetting(item: TextItem, style: Style): TextSetting {
  const { view } = item
  const { fontSize, lineHeight, letterTracking } = style
  // The font size and fixed line heights can be given in units:
  const size = hasUnit(fontSize)
    ? getPixelSize(view, fontSize as string)
    : +fontSize
  const position = style.baselinePosition
  const scale = Point.coerce(style._getOwn('letterScaling'))
  const typeface = findFeature('fontkit')?.findTypeface(style)
  // Superscripts and subscripts are set smaller:
  const letterSize = size * baselinePositions[position].size
  const font = getCanvasFont(style, letterSize)
  const shaping = typeface
    ? {
        typeface,
        size: letterSize,
        spacing: letterTracking / 1000 * letterSize
      }
    : null
  // The font's metrics, kept until the text changes, as its layout, or
  // guessed from its size without them:
  const cache = (item._fontMetrics ??= {})
  const metrics = (cache[font] ??= (
    typeface?.getMetrics(letterSize) ??
    getFontMetrics(view, font) ??
    {
      ascent: fallbackAscent * size,
      descent: fallbackDescent * size
    }
  ))
  return {
    style,
    font,
    shaping,
    // In thousandths of an em, which canvas resolves through its font:
    tracking: `${letterTracking / 1000}em`,
    size,
    ascent: metrics.ascent * scale.y,
    descent: metrics.descent * scale.y,
    lineHeight:
      lineHeight === 'auto'
        ? autoLineHeight * size
        : hasUnit(lineHeight)
          ? getPixelSize(view, lineHeight as string)
          : +lineHeight * size,
    y: (
      -style.baselineShift -
      (position === 'subscript' ? -1 : 1) *
      size *
      baselinePositions[position].position
    ),
    scale,
    rotation: style.letterRotation,
    isUppercase: style.letterCase === 'uppercase'
  }
}

// Checks whether a size has a unit, as a string that isn't a number:
function hasUnit(size: number | string): boolean {
  return isNaN(+size)
}

// Returns the box of a line or a piece with its baseline at `x`, `y`: as high
// as its line height, which leaves the same leading above its ascent as
// below its descent:
export function getTextBox(
  entry: TextLine | TextPiece,
  x: number,
  y: number
): Rectangle {
  const leading = (entry.lineHeight - entry.ascent - entry.descent) / 2
  return new Rectangle(
    x,
    y - entry.ascent - leading,
    entry.width,
    entry.lineHeight
  )
}

// Returns the room between `left` and `right` that the paragraph's indents
// leave a line, with the first line's indent on its first:
export function getIndentRoom(
  paragraph: Style,
  left: number,
  right: number,
  { isFirst }: { isFirst: boolean }
): [number, number] {
  const isRightToLeft = paragraph.direction === 'rtl'
  const start = (
    paragraph.indentStart +
    (isFirst ? paragraph.indentFirstLine : 0)
  )
  const end = paragraph.indentEnd
  return [
    left + (isRightToLeft ? end : start),
    right - (isRightToLeft ? start : end)
  ]
}

// Places the line in the room by the paragraph's justification, by its
// justificationLast on the last line of a justified paragraph:
export function placeLine(
  item: TextItem,
  line: TextLine,
  paragraph: Style,
  room: [number, number],
  { isLast }: { isLast: boolean }
) {
  const { justification, justificationLast, direction } = paragraph
  const side = getJustificationSide(
    justification === 'justify' && isLast && justificationLast !== 'justify'
      ? justificationLast
      : justification,
    direction
  )
  const [left, right] = room
  if (side === 'justify') {
    justifyLine(item, line, right - left, direction)
  }
  if (direction === 'rtl') {
    mirrorPieces(line.pieces, line.width)
  }
  // Move the line and its pieces to their place:
  const x = getJustifiedOffset(side, left, right, line.width)
  line.x += x
  for (const piece of line.pieces) {
    piece.x += x
  }
}

// Spreads the line's extra width between its words, by moving each piece
// by the spaces before it:
function justifyLine(
  item: TextItem,
  line: TextLine,
  width: number,
  direction: Direction
) {
  const { pieces } = line
  const content = item._story._content
  const trimmedEnd = (
    line.start +
    content.slice(line.start, line.end).trimEnd().length
  )
  const spaces = (
    content.slice(line.start, trimmedEnd).match(/\s+/g)?.length ?? 0
  )
  if (spaces && width > line.width) {
    // Trailing whitespace isn't drawn at the end of a justified line, so
    // measure up to the last word before distributing the extra width:
    const trimmedWidth =
      trimmedEnd < line.end
        ? measureLine(item, line.start, trimmedEnd, direction).width
        : line.width
    const extra = (width - trimmedWidth) / spaces
    let moved = 0
    const result: TextPiece[] = []
    for (const piece of pieces) {
      // Split pieces at their spaces, so each word can move. Pieces
      // without any, as a soft hyphen's, move whole:
      const parts = content.slice(piece.start, piece.end).split(/(\s+)/)
      let from = piece.start
      let { x } = piece
      if (parts.length === 1) {
        result.push({ ...piece, x: x + moved })
      } else {
        for (const part of parts) {
          if (part) {
            const advance = measureLine(
              item,
              from,
              from + part.length,
              direction
            ).width
            if (/^\s+$/.test(part)) {
              // White space split across pieces is one gap, moved once:
              if (from === line.start || /\S/.test(content[from - 1])) {
                moved += extra
              }
            } else {
              result.push({
                ...piece,
                content: formatPieceText(part, piece.isUppercase),
                start: from,
                end: from + part.length,
                x: x + moved,
                width: advance
              })
            }
            x += advance
            from += part.length
          }
        }
      }
    }
    line.pieces = result
    line.width = width
  }
}

// Soft hyphens only break lines with a visible '-' at the break, never
// inside measured or drawn pieces:
function formatPieceText(text: string, isUppercase: boolean): string {
  return (isUppercase ? text.toUpperCase() : text).replace(/\u00ad/g, '')
}

// Places the pieces of a line as wide as `width`, laid out from the left
// in reading order, from the right, as right-to-left paragraphs read:
export function mirrorPieces(pieces: TextPiece[], width: number) {
  for (const piece of pieces) {
    piece.x = width - piece.x - piece.width
  }
}

// Returns where lines align by `justification`, 'start' and 'end' resolved by
// the paragraph's `direction`:
export function getJustificationSide(
  justification: Justification,
  direction: Direction
): Exclude<Justification, 'start' | 'end'> {
  const isRightToLeft = direction === 'rtl'
  return justification === 'start'
    ? isRightToLeft
      ? 'right'
      : 'left'
    : justification === 'end'
      ? isRightToLeft
        ? 'left'
        : 'right'
      : justification
}

// Returns where something `width` wide starts between `left` and `right`,
// aligned to the justification `side`:
export function getJustifiedOffset(
  side: Exclude<Justification, 'start' | 'end'>,
  left: number,
  right: number,
  width: number
): number {
  return side === 'right'
    ? right - width
    : side === 'center'
      ? (left + right - width) / 2
      : left
}

// Finds where `isAbove(value)` turns true between `low` and `high`, as the
// values on either side of it, to `precision`:
export function bisect(
  low: number,
  high: number,
  precision: number,
  isAbove: (value: number) => boolean
): [number, number] {
  while (high - low > precision) {
    const value = (low + high) / 2
    if (isAbove(value)) {
      high = value
    } else {
      low = value
    }
  }
  return [low, high]
}
