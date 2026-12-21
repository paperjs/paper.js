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

import { getDocument, getWindow } from '../internal.ts'

type Canvas = HTMLCanvasElement | OffscreenCanvas
type Size = { width: number; height: number }
type Options = CanvasRenderingContext2DSettings & { minimum?: boolean }

// The released canvases, for getCanvas() to reuse, exported for the tests:
export const canvases: Canvas[] = []
// The area up to which released canvases keep their pixels, and how many
// canvases are kept:
export const maxKeptArea = 256 * 256
const maxCanvases = 8

/**
 * Creates a fresh canvas of the given size without acquiring a rendering
 * context, or returns null in workers without OffscreenCanvas.
 *
 * @private
 */
export function createCanvas(width: number, height: number): Canvas | null {
  const window = getWindow()
  // Web-workers have no DOM, but may support OffscreenCanvas:
  if (!window && !globalThis.OffscreenCanvas) return null
  if (window) {
    const canvas = getDocument()!.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return canvas
  }
  return new OffscreenCanvas(width, height)
}

/**
 * Returns a canvas of the given size, reusing one that was released if there
 * is one, or null in workers without OffscreenCanvas.
 *
 * @private
 * @option [options.minimum=false] {Boolean} reuse a released canvas that is at
 *     least as large, without resizing it, since resizing reallocates its
 *     pixels
 */
export function getCanvas(
  { width, height }: Size,
  options?: Options
): Canvas | null {
  const { minimum, ...settings } = options ?? {}
  const fits = (canvas: Canvas) =>
    minimum
      ? canvas.width >= width && canvas.height >= height
      : canvas.width === width && canvas.height === height
  // The contexts of released canvases keep the settings they were created
  // with, so reuse none when settings are asked for:
  let index = Object.keys(settings).length ? -1 : canvases.length - 1
  for (let i = index; i >= 0; i--) {
    if (fits(canvases[i])) {
      index = i
      break
    }
  }
  const canvas =
    index >= 0 ? canvases.splice(index, 1)[0] : createCanvas(width, height)
  if (!canvas) return null
  // The 2D contexts of canvases and offscreen canvases share what we use:
  const context = (canvas as HTMLCanvasElement).getContext('2d', settings)
  if (!context) {
    throw new Error('Unable to get the 2D context of a canvas.')
  }
  if (index >= 0) {
    if (fits(canvas)) {
      resetContext(context as CanvasRenderingContext2D)
    } else {
      // Resizing clears the pixels and resets the context's state.
      canvas.width = width
      canvas.height = height
    }
  }
  return canvas
}

/**
 * Clears the pixels of a canvas that is used again and resets the state of
 * its context, by hand on canvases without reset().
 *
 * @private
 */
export function resetContext(context: CanvasRenderingContext2D) {
  if (typeof context.reset === 'function') {
    context.reset()
  } else {
    const { width, height } = context.canvas
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, width, height)
    context.globalAlpha = 1
    context.globalCompositeOperation = 'source-over'
    context.filter = 'none'
    context.shadowColor = 'transparent'
    context.shadowBlur = context.shadowOffsetX = context.shadowOffsetY = 0
  }
}

/**
 * Returns the 2D context of a canvas of the given size, see getCanvas().
 *
 * @private
 */
export function getContext(
  size: Size, options?: Options
): CanvasRenderingContext2D | null {
  const canvas = getCanvas(size, options)
  return canvas ? (canvas.getContext('2d') as CanvasRenderingContext2D) : null
}

/**
 * Releases a canvas, or the canvas of a context, for getCanvas() to reuse.
 *
 * @private
 */
export function releaseCanvas(
  canvasOrContext: Canvas | CanvasRenderingContext2D | null
) {
  const canvas = (
    canvasOrContext &&
    ('canvas' in canvasOrContext ? canvasOrContext.canvas : canvasOrContext)
  )
  if (canvas) {
    // Keep small canvases at their size, so getCanvas() can reuse them without
    // reallocating their pixels, but free the pixels of larger ones right
    // away. Keep only a few, to bound the retained memory:
    if (canvas.width * canvas.height > maxKeptArea) {
      canvas.width = canvas.height = 0
    }
    if (canvases.length < maxCanvases) {
      canvases.push(canvas)
    }
  }
}
