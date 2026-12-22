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

/**
 * Text set with [fontkit](https://github.com/foliojs/fontkit), for
 * `use(fontkit)`, see the `use()` function in `paper/core`. Text in the fonts
 * added with {@link fonts.add()} is shaped by fontkit: it lays out the same
 * in every renderer, the WebGPU renderer draws its letters as paths, sharp at
 * any zoom, and {@link TextItem#createOutlines()} turns them into paths.
 * Text in other fonts is measured and drawn by the browser, as without it,
 * and so are runs that mix directions, such as Hebrew with numbers.
 * The `fontkit` package is a peer dependency of this entry.
 *
 * @example
 * import { use } from 'paper/core'
 * import { fontkit, fonts } from 'paper/fontkit'
 * use(fontkit)
 * await fonts.add('Inter', '/fonts/Inter-Regular.woff')
 * await fonts.add('Inter', '/fonts/Inter-Bold.woff', { weight: 'bold' })
 *
 * @module paper/fontkit
 */
import { create, registerFormat, registerShaper } from 'fontkit/core'
import type { Font, GlyphRun } from 'fontkit/core'
import { TTFFont } from 'fontkit/formats/TTFFont'
import { WOFFFont } from 'fontkit/formats/WOFFFont'
import { ArabicShaper } from 'fontkit/shapers/ArabicShaper'
import { HebrewShaper } from 'fontkit/shapers/HebrewShaper'
import { UniversalShaper } from 'fontkit/shapers/UniversalShaper'
import {
  ChangeFlag,
  PaperScope,
  Point,
  SymbolItem,
  TextItem,
  createPathBuilder,
  fetchBytes,
  getWindow
} from '../internal.ts'
import type { Item } from '../item/Item.ts'
import type { SymbolDefinition } from '../item/SymbolDefinition.ts'
import type { Direction, FontStyle, Style } from '../style/Style.ts'
import type { BuiltPath } from '../values/svg.ts'

const { abs } = Math

// The formats and the shapers of the scripts that most text needs, from
// fontkit's core, which leaves the rest out: register WOFF2 or the shapers of
// Indic, Hangul, Myanmar and Thai text through `fontkit/core` where needed:
registerFormat(TTFFont)
registerFormat(WOFFFont)
registerShaper(ArabicShaper)
registerShaper(HebrewShaper)
registerShaper(UniversalShaper)

/**
 * The weight and style of a font that {@link fonts.add()} adds, as
 * {@link Style#fontWeight} and {@link Style#fontStyle} take them.
 */
export type FontOptions = {
  weight?: string | number
  style?: FontStyle
}

// The letters that run from right to left, by the blocks of their scripts:
const rightToLeft =
  /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u

// What doesn't run or look the same from right to left: other letters, all
// numbers and parentheses:
const leftToRight = new RegExp(
  `\\p{N}|\\p{Bidi_Mirrored}|(?!${rightToLeft.source})\\p{L}`,
  'u'
)

// The most runs a typeface keeps, as edited text shapes ever new strings:
const maxRuns = 1000

/**
 * A font that fontkit shapes, with the runs it shaped and the outlines of its
 * glyphs kept, in the units of its em, so that text of any size and at any
 * zoom shapes and outlines each only once.
 *
 * @private
 */
export class Typeface {
  readonly font: Font
  readonly weight: number
  readonly style: FontStyle
  #runs = new Map<string, GlyphRun>()
  #outlines = new Map<number, BuiltPath[]>()

  constructor(font: Font, weight: number, style: FontStyle) {
    this.font = font
    this.weight = weight
    this.style = style
  }

  // Returns the font's ascent and descent at the size:
  getMetrics(size: number): { ascent: number; descent: number } {
    const { ascent, descent, unitsPerEm } = this.font
    return {
      ascent: ascent * size / unitsPerEm,
      descent: -descent * size / unitsPerEm
    }
  }

  // Returns whether all of the text runs in the direction. Fontkit sets the
  // glyphs of a run in one direction, but numbers run from left to right also
  // in Hebrew and Arabic text, and parentheses are mirrored there:
  canShape(text: string, direction: Direction): boolean {
    return (
      !/\p{Bidi_Control}/u.test(text) && (
        direction === 'rtl'
          ? !leftToRight.test(text)
          : !rightToLeft.test(text)
      )
    )
  }

  // Returns the glyphs of the text and their positions, in the direction:
  getRun(text: string, direction: Direction): GlyphRun {
    const key = `${direction}:${text}`
    let run = this.#runs.get(key)
    if (!run) {
      if (this.#runs.size >= maxRuns) {
        this.#runs.clear()
      }
      run = this.font.layout(text, undefined, undefined, undefined, direction)
      this.#runs.set(key, run)
    }
    return run
  }

  // Returns the contours of the glyph, with cubic curves for the quadratic
  // ones of TrueType fonts:
  getOutline(id: number): BuiltPath[] {
    let outline = this.#outlines.get(id)
    if (!outline) {
      outline = []
      const builder = createPathBuilder(outline)
      for (const { command, args } of this.font.getGlyph(id).path.commands) {
        const point = (i: number) => new Point(args[i], args[i + 1])
        switch (command) {
          case 'moveTo':
            builder.moveTo(point(0))
            break
          case 'lineTo':
            builder.lineTo(point(0))
            break
          case 'quadraticCurveTo':
            builder.quadraticCurveTo(point(0), point(2))
            break
          case 'bezierCurveTo':
            builder.cubicCurveTo(point(0), point(2), point(4))
            break
          case 'closePath':
            // Join the ends only where they are the same point:
            builder.closePath(0)
            break
        }
      }
      this.#outlines.set(id, outline)
    }
    return outline
  }
}

const typefacesByFamily = new Map<string, Typeface[]>()

/**
 * The fonts that fontkit shapes.
 */
export const fonts = {
  /**
   * Adds the font to the family, for the text that sets its
   * {@link Style#fontFamily} to it, and to the browser's fonts, so that
   * canvas and SVG draw the same letters. Text that is set in the family
   * already is laid out again.
   *
   * @param family the name of the family
   * @param source the URL of the font file, or its bytes: OpenType, TrueType
   *     or WOFF, see the formats above
   * @param options the font's `weight` and `style` in its family, `'normal'`
   *     by default
   */
  async add(
    family: string,
    source: string | ArrayBuffer | Uint8Array<ArrayBuffer>,
    options: FontOptions = {}
  ): Promise<void> {
    const bytes =
      typeof source === 'string'
        ? await fetchBytes(source)
        : new Uint8Array(source)
    const font = create(bytes)
    if (!('layout' in font)) {
      throw new Error(`Unsupported font collection for '${family}'.`)
    }
    const weight = getWeight(options.weight ?? 'normal')
    const style = options.style ?? 'normal'
    const window = getWindow()
    if (window?.FontFace) {
      const face = new window.FontFace(family, bytes, {
        weight: String(weight),
        style
      })
      window.document.fonts.add(await face.load())
    }
    const key = family.toLowerCase()
    // Fonts replace those of the same weight and style:
    typefacesByFamily.set(key, [
      ...(typefacesByFamily.get(key) ?? []).filter(
        typeface => typeface.weight !== weight || typeface.style !== style
      ),
      new Typeface(font, weight, style)
    ])
    // Lay out again the text set in the family before, also in the symbols:
    const definitions = new Set<SymbolDefinition>()
    const update = (item: Item) => {
      if (item instanceof TextItem) {
        if (item._story._runs.some(({ style }) => getFamily(style) === key)) {
          item._changed(ChangeFlag.GEOMETRY)
        }
      } else if (item instanceof SymbolItem) {
        const definition = item._definition
        if (!definitions.has(definition)) {
          definitions.add(definition)
          update(definition._item)
        }
      } else {
        item._children?.forEach(update)
      }
    }
    for (const scope of PaperScope._getScopes()) {
      for (const project of scope.projects) {
        project._children.forEach(update)
      }
    }
  }
}

// Returns the typeface that sets the style's letters: of its first family,
// as the browser takes the first family it has, the one closest to its
// weight in its style. Small caps are left to the browser, which makes them:
function findTypeface(style: Style): Typeface | null {
  const typefaces = typefacesByFamily.get(getFamily(style))
  if (!typefaces || style.letterCase === 'small-caps') {
    return null
  }
  const weight = getWeight(style.fontWeight)
  const isItalic = style.fontStyle !== 'normal'
  let result: Typeface | null = null
  let closest = Infinity
  for (const typeface of typefaces) {
    const distance = (
      abs(typeface.weight - weight) +
      ((typeface.style !== 'normal') !== isItalic ? 1000 : 0)
    )
    if (distance < closest) {
      result = typeface
      closest = distance
    }
  }
  return result
}

// Returns the first family of the style, unquoted, in lower case:
function getFamily(style: Style): string {
  return style.fontFamily
    .split(',')[0]
    .trim()
    .replace(/^(["'])(.*)\1$/, '$2')
    .toLowerCase()
}

function getWeight(weight: string | number): number {
  return weight === 'normal' ? 400 : weight === 'bold' ? 700 : +weight
}

/**
 * The fontkit text setting, for `use(fontkit)` with `paper/core`, see the
 * `use()` function there.
 */
export const fontkit = {
  feature: {
    name: 'fontkit' as const,
    findTypeface
  }
}
