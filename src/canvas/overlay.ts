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
  CanvasSelectionTarget,
  callDrawHandlers,
  drawSelection,
  getInsets,
  getStyles
} from '../internal.ts'
import type { Item } from '../item/Item.ts'
import type { Project } from '../item/Project.ts'
import type { View } from '../view/View.ts'

// Places `layer` over `element`, sized to `width` x `height`, right after
// `anchor` (which defaults to `element`, or the `<svg>` element for the SVG
// renderer so the 2D overlay sits above it):
export function positionOverlay(
  element: HTMLCanvasElement,
  layer: HTMLElement | SVGElement,
  width: number,
  height: number,
  anchor: Element = element
) {
  if (element.parentNode && layer.previousElementSibling !== anchor) {
    anchor.after(layer)
  }
  const { start } = getInsets(element)
  const { style } = layer
  const nextStyle = {
    position: 'absolute',
    pointerEvents: 'none',
    left: `${element.offsetLeft + start.width}px`,
    top: `${element.offsetTop + start.height}px`,
    width: `${width}px`,
    height: `${height}px`,
    zIndex: getStyles(element)?.zIndex ?? ''
  }
  for (const [key, value] of Object.entries(nextStyle) as [
    keyof typeof nextStyle,
    string
  ][]) {
    if (style[key] !== value) {
      style[key] = value
    }
  }
}

// Draws the draw handler of the scope's tool on a canvas over the view's
// element, after what renderers that can't draw it themselves pass as `draw`,
// e.g. the selection. It creates the canvas when there is something to draw
// and removes it when there isn't, and returns it for the renderer to keep:
export function drawOverlay(
  view: View,
  element: HTMLCanvasElement,
  overlay: HTMLCanvasElement | null,
  isViewDrawn: boolean,
  draw?: ((ctx: CanvasRenderingContext2D) => void) | null,
  anchor: Element = element
): HTMLCanvasElement | null {
  const tool = view._project?._scope.tool
  const isToolDrawing = !!tool?.responds('draw')
  const shouldDraw = isToolDrawing || !!draw
  if (shouldDraw && !overlay) {
    overlay = element.ownerDocument.createElement('canvas')
    isViewDrawn = true
  }
  if (overlay && (isViewDrawn || view._needsOverlay)) {
    if (shouldDraw) {
      const { width, height } = view._viewSize
      const ratio = view._pixelRatio
      positionOverlay(element, overlay, width, height, anchor)
      const ctx = overlay.getContext('2d')!
      const pixelWidth = width * ratio
      const pixelHeight = height * ratio
      if (overlay.width === pixelWidth && overlay.height === pixelHeight) {
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, pixelWidth, pixelHeight)
      } else {
        overlay.width = pixelWidth
        overlay.height = pixelHeight
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw?.(ctx)
      if (isToolDrawing) {
        tool!._draw(ctx, view._matrix, ratio, view)
      }
    } else {
      overlay.remove()
      overlay = null
    }
  }
  view._needsOverlay = false
  return overlay
}

// Draws what non-2D renderers can't hold on the 2D overlay: item `onDraw`
// handlers, selection, and hosts that draw their own items. Pass
// `isSelectionDrawn` for renderers that draw the selection themselves. Returns
// the overlay canvas, and the items that their handlers replaced, or `null` if
// there was no need to draw:
export function drawSceneOverlay(
  view: View,
  element: HTMLCanvasElement,
  overlay: HTMLCanvasElement | null,
  project: Project | null,
  isViewDrawn: boolean,
  {
    isSelectionDrawn = false,
    anchor = element
  }: {
    isSelectionDrawn?: boolean
    anchor?: Element
  } = {}
): { overlay: HTMLCanvasElement | null; prevented: Set<Item> | null } {
  const { _matrix: matrix, _pixelRatio: pixelRatio } = view
  const hosting = project?._hosting
  let prevented: Set<Item> | null = isViewDrawn ? new Set() : null
  let draw: ((ctx: CanvasRenderingContext2D) => void) | null = null
  if (hosting && !hosting.shouldDrawItems) {
    draw = ctx => hosting.draw(ctx, matrix, pixelRatio, false)
  } else if (project) {
    const hasSelection = !isSelectionDrawn && project._selectionCount > 0
    if (hasSelection || project._hasDrawHandlers()) {
      draw = ctx => {
        prevented = callDrawHandlers(project, ctx, matrix, pixelRatio, view)
        if (hasSelection) {
          const target = new CanvasSelectionTarget(
            ctx,
            project._scope.settings.handleSize,
            pixelRatio,
            view._viewSize
          )
          ctx.save()
          ctx.lineWidth = 1
          for (const item of Object.values(project._selectionItems)) {
            drawSelection(item, target, matrix)
          }
          ctx.restore()
        }
      }
    }
  }
  overlay = drawOverlay(view, element, overlay, isViewDrawn, draw, anchor)
  return { overlay, prevented }
}
