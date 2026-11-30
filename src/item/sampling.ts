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
  Color,
  Matrix,
  Size,
  drawItem,
  getContext
} from '../internal.ts'
import type { Rectangle } from '../basic/Rectangle.ts'
import type { PathItem } from '../path/PathItem.ts'
import type { Raster } from './Raster.ts'

let sampleContext: CanvasRenderingContext2D | null = null

// Returns the average color of the raster within the bounds, and within the
// path if there is one, see Raster#getAverageColor():
export function getAverageColor(
  raster: Raster,
  bounds: Rectangle,
  path?: PathItem
): Color | null {
  // Use a sample size of max 32 x 32 pixels, into which the path is scaled
  // as a clipping path, and then the actual image is drawn in and sampled.
  const sampleSize = 32
  const width = Math.min(bounds.width, sampleSize)
  const height = Math.min(bounds.height, sampleSize)
  // Reuse the same sample context for speed. Memory consumption is low
  // since it's only 32 x 32 pixels.
  let ctx = sampleContext
  if (!ctx) {
    ctx = sampleContext = getContext(new Size(sampleSize))!
  } else {
    // Clear the sample canvas:
    ctx.clearRect(0, 0, sampleSize + 1, sampleSize + 1)
  }
  ctx.save()
  // Scale the context so that the bounds ends up at the given sample size
  const matrix = new Matrix()
    .scale(width / bounds.width, height / bounds.height)
    .translate(-bounds.x, -bounds.y)
  matrix.applyToContext(ctx)
  // If a path was passed, draw it as a clipping mask:
  if (path) {
    drawItem(path, ctx, { clip: true, matrices: [matrix] })
  }
  // Now draw the image clipped into it.
  raster._matrix.applyToContext(ctx)
  const { element } = raster
  const size = raster._size
  if (element) {
    ctx.drawImage(element, -size.width / 2, -size.height / 2)
  }
  ctx.restore()
  // Get pixel data from the context and calculate the average color value
  // from it, taking alpha into account.
  const pixels = ctx.getImageData(
    0.5,
    0.5,
    Math.ceil(width),
    Math.ceil(height)
  ).data
  const channels = [0, 0, 0]
  let total = 0
  for (let i = 0, l = pixels.length; i < l; i += 4) {
    let alpha = pixels[i + 3]
    total += alpha
    alpha /= 255
    channels[0] += pixels[i] * alpha
    channels[1] += pixels[i + 1] * alpha
    channels[2] += pixels[i + 2] * alpha
  }
  for (let i = 0; i < 3; i++) {
    channels[i] /= total
  }
  return total ? new Color(channels) : null
}
