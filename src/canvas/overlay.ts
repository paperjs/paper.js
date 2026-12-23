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
  DrawEvent,
  Group,
  Item,
  Matrix,
  drawSelection,
  getInsets,
  getStyles
} from '../internal.ts'
import type { Project } from '../item/Project.ts'
import type { View } from '../view/View.ts'

export interface DrawHandlerEntry {
  item: Item
  worldMatrix: Matrix
}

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
        tool!._draw(ctx, ratio, view)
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
// handlers, selection, and hosts that draw their own items. Pass `handlers`
// when already collected (e.g. from SceneSync), or omit to walk visible items
// when draw handlers exist, and `isSelectionDrawn` for renderers that draw the
// selection themselves. Returns the overlay canvas and prevented items:
export function drawSceneOverlay(
  view: View,
  element: HTMLCanvasElement,
  overlay: HTMLCanvasElement | null,
  project: Project | null,
  isViewDrawn: boolean,
  {
    handlers,
    isSelectionDrawn = false,
    anchor = element
  }: {
    handlers?: DrawHandlerEntry[]
    isSelectionDrawn?: boolean
    anchor?: Element
  } = {}
): { overlay: HTMLCanvasElement | null; prevented: Set<Item> } {
  const hosting = project?._hosting
  const hasSelection = (
    !!project &&
    !isSelectionDrawn &&
    project._selectionCount > 0
  )
  const prevented = new Set<Item>()
  let draw: ((context: CanvasRenderingContext2D) => void) | null = null

  if (hosting && !hosting.shouldDrawItems) {
    draw = context =>
      hosting.draw(context, view._matrix, view._pixelRatio, false)
  } else {
    const drawHandlers = (
      handlers ?? (
        project && (project._drawCount > 0 || Item._drawCount > 0)
          ? collectDrawHandlers(project._children)
          : []
      )
    )
    if (drawHandlers.length || hasSelection) {
      draw = context => {
        for (const { item, worldMatrix } of drawHandlers) {
          const matrix = view._matrix.appended(worldMatrix)
          const event = new DrawEvent({
            item,
            context,
            matrix,
            pixelRatio: view._pixelRatio,
            view
          })
          context.save()
          matrix.applyToContext(context)
          item.emit('draw', event)
          context.restore()
          if (event.prevented) {
            prevented.add(item)
          }
        }
        if (hasSelection) {
          const target = new CanvasSelectionTarget(
            context, project!._scope.settings.handleSize, view._viewSize
          )
          context.save()
          context.lineWidth = 1
          for (const item of Object.values(project!._selectionItems)) {
            drawSelection(item, target, view._matrix)
          }
          context.restore()
        }
      }
    }
  }

  return {
    overlay: drawOverlay(view, element, overlay, isViewDrawn, draw, anchor),
    prevented
  }
}

function collectDrawHandlers(
  items: Item[],
  parentMatrix = new Matrix(),
  result: DrawHandlerEntry[] = []
): DrawHandlerEntry[] {
  for (const item of items) {
    if (!item._visible || item._clipMask) {
      continue
    }
    const worldMatrix = parentMatrix.appended(item._matrix)
    if (item.responds('draw')) {
      result.push({ item, worldMatrix })
    }
    if (item instanceof Group) {
      collectDrawHandlers(item._children, worldMatrix, result)
    }
  }
  return result
}
