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

import { getContext, releaseCanvas } from '../internal.ts'
import type { View } from '../view/View.ts'
import type { Direction, Style } from '../style/Style.ts'

// Text is measured with a canvas context: the view's own, or one from the
// canvas provider, which also works in workers with an OffscreenCanvas.
// Without either, sizes are read as pixels, and text has no width.

// Returns the font of the style as canvas takes it, with letters of the size in
// pixels:
export function getCanvasFont(style: Style, size: number): string {
  const { fontStyle } = style
  // CSS reads unquoted families only as identifiers, which can't start with
  // digits, so quote all but single words and the ones that are quoted already:
  const families = style.fontFamily.split(',').map(family => {
    family = family.trim()
    return /^(["'].*|[a-z-]+)$/i.test(family)
      ? family
      : `"${family.replace(/["\\]/g, '\\$&')}"`
  })
  return (
    (fontStyle !== 'normal' ? fontStyle + ' ' : '') +
    (style.letterCase === 'small-caps' ? 'small-caps ' : '') +
    `${style.fontWeight} ${size}px ` +
    families.join(', ')
  )
}

// Converts a CSS size, in any unit, to pixels:
export function getPixelSize(view: View, size: string): number {
  return measure(
    view,
    `${size} serif`,
    ctx => parseFloat(ctx.font),
    parseFloat(size)
  )
}

export function getTextWidth(
  view: View,
  font: string,
  text: string,
  letterSpacing: string,
  direction: Direction = 'ltr'
): number {
  return measure(
    view,
    font,
    ctx => {
      ctx.letterSpacing = letterSpacing
      // Shaping can differ by direction, as with mirrored brackets:
      ctx.direction = direction
      return ctx.measureText(text).width
    },
    0
  )
}

export function getFontMetrics(
  view: View,
  font: string
): { ascent: number; descent: number } | null {
  return measure(
    view,
    font,
    ctx => {
      // Browsers tell the font's own ascent and descent, node-canvas those of
      // its em box:
      const measured = ctx.measureText('H') as TextMetrics & {
        emHeightAscent?: number
        emHeightDescent?: number
      }
      const [ascent, descent] =
        measured.fontBoundingBoxAscent !== undefined
          ? [measured.fontBoundingBoxAscent, measured.fontBoundingBoxDescent]
          : [measured.emHeightAscent, measured.emHeightDescent]
      // Both come from the same source, so they are there together:
      return ascent !== undefined ? { ascent, descent: descent! } : null
    },
    null
  )
}

// Measures with the font set on the view's context, or on one borrowed from
// the canvas provider, and leaves the context as it was:
function measure<T>(
  view: View,
  font: string,
  callback: (ctx: CanvasRenderingContext2D) => T,
  fallback: T
): T {
  const ctx = view.context ?? getContext({ width: 1, height: 1 })
  if (ctx) {
    ctx.save()
    ctx.font = font
    const result = callback(ctx)
    ctx.restore()
    if (ctx !== view.context) {
      releaseCanvas(ctx)
    }
    return result
  } else {
    return fallback
  }
}
