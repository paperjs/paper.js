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

import type { Point } from '../basic/Point.ts'
import type { Rectangle } from '../basic/Rectangle.ts'
import type { Size } from '../basic/Size.ts'

// The blend modes of items, see Item#blendMode:
const blendModes = [
  'normal', 'multiply', 'screen', 'overlay', 'soft-light', 'hard-light',
  'color-dodge', 'color-burn', 'darken', 'lighten', 'difference', 'exclusion',
  'hue', 'saturation', 'luminosity', 'color', 'add', 'subtract', 'average',
  'pin-light', 'negation', 'source-over', 'source-in', 'source-out',
  'source-atop', 'destination-over', 'destination-in', 'destination-out',
  'destination-atop', 'lighter', 'darker', 'copy', 'xor'
] as const

export type BlendMode = (typeof blendModes)[number]

const { abs, ceil, floor, min, max } = Math
// The channels of the source, backdrop and destination:
let sr: number
let sg: number
let sb: number
let sa: number
let br: number
let bg: number
let bb: number
let ba: number
let dr: number
let dg: number
let db: number

// Emulate Paper.js's own blend modes, which canvas doesn't have:
const modes: Partial<Record<BlendMode, () => void>> = {
  'add'() {
    dr = min(br + sr, 255)
    dg = min(bg + sg, 255)
    db = min(bb + sb, 255)
  },

  'subtract'() {
    dr = max(br - sr, 0)
    dg = max(bg - sg, 0)
    db = max(bb - sb, 0)
  },

  'average'() {
    dr = (br + sr) / 2
    dg = (bg + sg) / 2
    db = (bb + sb) / 2
  },

  'pin-light'() {
    dr = sr < 128 ? min(br, 2 * sr) : max(br, 2 * sr - 255)
    dg = sg < 128 ? min(bg, 2 * sg) : max(bg, 2 * sg - 255)
    db = sb < 128 ? min(bb, 2 * sb) : max(bb, 2 * sb - 255)
  },

  'negation'() {
    dr = 255 - abs(255 - sr - br)
    dg = 255 - abs(255 - sg - bg)
    db = 255 - abs(255 - sb - bb)
  }
}

/**
 * The blend modes by name, `true` for those that canvas supports natively.
 * Canvas supports its composite modes and the CSS blend modes, and draws modes
 * it doesn't support as 'normal', so only our own modes are emulated.
 *
 * @private
 */
export const nativeBlendModes = Object.fromEntries(
  blendModes.map(mode => [mode, !(mode in modes)])
) as Record<BlendMode, boolean>

/**
 * Composites the part of the source canvas that size covers, from its origin,
 * onto the destination at the offset, with the blend mode and alpha.
 *
 * @private
 */
export function blend(
  mode: BlendMode,
  srcContext: CanvasRenderingContext2D,
  dstContext: CanvasRenderingContext2D,
  alpha: number,
  offset: Point,
  size: Size,
  clip?: Rectangle,
  origin?: { x: number; y: number }
) {
  const ox = origin?.x ?? 0
  const oy = origin?.y ?? 0
  const process = modes[mode]
  if (process) {
    // The pixels are written past the clip of the context, so only process
    // integer pixels inside both the source and destination canvases and clip:
    const dstCanvas = dstContext.canvas
    const srcCanvas = srcContext.canvas
    const offsetX = floor(offset.x)
    const offsetY = floor(offset.y)
    let left = max(offsetX, 0)
    let top = max(offsetY, 0)
    let right = min(
      ceil(offset.x + size.width),
      dstCanvas.width,
      srcCanvas.width - ox + offsetX
    )
    let bottom = min(
      ceil(offset.y + size.height),
      dstCanvas.height,
      srcCanvas.height - oy + offsetY
    )
    if (clip) {
      left = max(left, floor(clip.left))
      top = max(top, floor(clip.top))
      right = min(right, ceil(clip.right))
      bottom = min(bottom, ceil(clip.bottom))
    }
    const width = right - left
    const height = bottom - top
    if (width > 0 && height > 0) {
      const dstData = dstContext.getImageData(left, top, width, height)
      const dst = dstData.data
      const src = srcContext.getImageData(
        left - offsetX + ox, top - offsetY + oy, width, height
      ).data
      for (let i = 0, l = dst.length; i < l; i += 4) {
        sr = src[i]
        br = dst[i]
        sg = src[i + 1]
        bg = dst[i + 1]
        sb = src[i + 2]
        bb = dst[i + 2]
        sa = src[i + 3]
        ba = dst[i + 3]
        process()
        const a1 = sa * alpha / 255
        const a2 = 1 - a1
        dst[i] = a1 * dr + a2 * br
        dst[i + 1] = a1 * dg + a2 * bg
        dst[i + 2] = a1 * db + a2 * bb
        dst[i + 3] = sa * alpha + a2 * ba
      }
      dstContext.putImageData(dstData, left, top)
    }
  } else {
    const { width, height } = size
    // Leave all modes but our own to canvas:
    dstContext.save()
    // Reset transformations, since we're blitting at pixel scale and with a
    // given offset.
    dstContext.setTransform(1, 0, 0, 1, 0, 0)
    dstContext.globalAlpha = alpha
    if (mode !== 'normal') {
      dstContext.globalCompositeOperation = mode as GlobalCompositeOperation
    }
    dstContext.drawImage(
      srcContext.canvas,
      ox,
      oy,
      width,
      height,
      offset.x,
      offset.y,
      width,
      height
    )
    dstContext.restore()
  }
}
