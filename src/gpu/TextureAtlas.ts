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
  clamp,
  createDrawState,
  getCanvas,
  getWindow,
  setShadow
} from '../internal.ts'
import type { Item } from '../item/Item.ts'
import type { Color } from '../style/Color.ts'
import type { TextItem } from '../text/TextItem.ts'

const { abs, ceil, floor, max, min } = Math

export interface AtlasRegion {
  u0: number
  v0: number
  uSpan: number
  vSpan: number
}

export interface AtlasPackInput {
  source: CanvasImageSource
  srcW: number
  srcH: number
  repeat: boolean
}

export interface RasterizedBitmap {
  canvas: HTMLCanvasElement | OffscreenCanvas
  bounds: Rectangle
  pixelW: number
  pixelH: number
}

interface LayoutTile {
  index: number
  source: CanvasImageSource
  srcW: number
  srcH: number
  w: number
  h: number
  repeat: boolean
}

/**
 * One-shot shelf-packed 2D texture atlas backed by a single canvas for WebGPU.
 * Packs Raster items, TextItem bitmaps, PatternDefinition tiles, and blurred
 * drop shadows tallest-first at full resolution, downscaling proportionally
 * only when the combined tiles exceed `maxDim x maxDim`.
 */
export class TextureAtlas {
  canvas: HTMLCanvasElement | OffscreenCanvas | null = null
  #ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null =
    null
  width = 0
  height = 0
  #maxDim = 4096
  dirty = false

  get maxDimension(): number {
    return this.#maxDim
  }

  setMaxDimension(maxTexDim: number) {
    this.#maxDim = clamp(maxTexDim, 512, 8192)
  }

  dispose() {
    this.canvas = null
    this.#ctx = null
    this.width = 0
    this.height = 0
    this.dirty = false
  }

  /**
   * Packs all input tiles in one pass with a 1-pixel border (clamped or
   * wrapped for repeating patterns) so bilinear filtering never bleeds across
   * neighbouring tiles.
   */
  packAll(items: readonly AtlasPackInput[]): (AtlasRegion | null)[] {
    const regions: (AtlasRegion | null)[] = new Array(items.length).fill(null)
    const maxDim = this.#maxDim
    const maxTile = maxDim - 4
    const tiles: LayoutTile[] = []

    for (let i = 0; i < items.length; i++) {
      const { source, srcW, srcH, repeat } = items[i]
      if (srcW > 0 && srcH > 0) {
        let w = max(1, ceil(srcW))
        let h = max(1, ceil(srcH))
        if (w > maxTile || h > maxTile) {
          const s = min(maxTile / w, maxTile / h)
          w = max(1, floor(w * s))
          h = max(1, floor(h * s))
        }
        tiles.push({ index: i, source, srcW, srcH, w, h, repeat })
      }
    }

    if (!tiles.length) {
      this.dirty = false
      return regions
    }

    tiles.sort((a, b) => b.h - a.h || b.w - a.w)

    let scale = 1
    let placed = tryShelfLayout(tiles, scale, maxDim)
    while (!placed) {
      scale *= 0.8
      if (scale < 1 / maxDim) {
        placed = tryShelfLayout(tiles, 1 / maxDim, maxDim)!
        break
      }
      placed = tryShelfLayout(tiles, scale, maxDim)
    }

    const newW = min(maxDim, max(512, nextPow2(placed.usedW)))
    const newH = min(maxDim, max(512, nextPow2(placed.usedH)))
    if (!this.canvas || this.width !== newW || this.height !== newH) {
      const created = createTempCanvas(newW, newH)
      this.canvas = created.canvas
      this.#ctx = created.ctx
      this.width = newW
      this.height = newH
    } else {
      this.#ctx!.clearRect(0, 0, newW, newH)
    }

    const ctx = this.#ctx!
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i]
      const { x, y, w, h } = placed.positions[i]
      drawTileWithBorder(
        ctx,
        tile.source,
        tile.srcW,
        tile.srcH,
        x,
        y,
        w,
        h,
        tile.repeat
      )
      regions[tile.index] = { u0: x, v0: y, uSpan: w, vSpan: h }
    }
    this.dirty = true
    return regions
  }

  /**
   * Normalizes pixel-space regions into [0..1] UVs once final atlas dimensions
   * are known.
   */
  normalizeRegion(r: AtlasRegion): [number, number, number, number] {
    const invW = this.width > 0 ? 1 / this.width : 0
    const invH = this.height > 0 ? 1 / this.height : 0
    return [r.u0 * invW, r.v0 * invH, r.uSpan * invW, r.vSpan * invH]
  }
}

function tryShelfLayout(tiles: LayoutTile[], scale: number, maxDim: number) {
  const pad = 1
  const maxTile = maxDim - pad * 2 - 2
  const positions: { x: number; y: number; w: number; h: number }[] = []
  const shelves: { x: number; y: number; h: number }[] = []
  let nextY = 1
  let usedW = 1
  for (const tile of tiles) {
    const tw = clamp(floor(tile.w * scale), 1, maxTile)
    const th = clamp(floor(tile.h * scale), 1, maxTile)
    const cellW = tw + pad * 2
    const cellH = th + pad * 2
    // Tiles are sorted tallest-first, so any existing shelf is already tall
    // enough; pick the first shelf with remaining horizontal room (FFDH):
    let shelf = shelves.find(s => s.x + cellW + 1 <= maxDim)
    if (!shelf) {
      if (nextY + cellH + 1 > maxDim) {
        return null
      }
      shelf = { x: 1, y: nextY, h: cellH }
      shelves.push(shelf)
      nextY += cellH + 1
    }
    positions.push({ x: shelf.x + pad, y: shelf.y + pad, w: tw, h: th })
    shelf.x += cellW + 1
    usedW = max(usedW, shelf.x)
  }
  return { positions, usedW, usedH: nextY }
}

function drawTileWithBorder(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: CanvasImageSource,
  sw: number,
  sh: number,
  x: number,
  y: number,
  w: number,
  h: number,
  repeat: boolean
) {
  ctx.drawImage(source, 0, 0, sw, sh, x, y, w, h)
  const sr = sw - 1
  const sb = sh - 1
  const lx = repeat ? sr : 0
  const rx = repeat ? 0 : sr
  const ty = repeat ? sb : 0
  const by = repeat ? 0 : sb
  ctx.drawImage(source, lx, 0, 1, sh, x - 1, y, 1, h)
  ctx.drawImage(source, rx, 0, 1, sh, x + w, y, 1, h)
  ctx.drawImage(source, 0, ty, sw, 1, x, y - 1, w, 1)
  ctx.drawImage(source, 0, by, sw, 1, x, y + h, w, 1)
  ctx.drawImage(source, lx, ty, 1, 1, x - 1, y - 1, 1, 1)
  ctx.drawImage(source, rx, ty, 1, 1, x + w, y - 1, 1, 1)
  ctx.drawImage(source, lx, by, 1, 1, x - 1, y + h, 1, 1)
  ctx.drawImage(source, rx, by, 1, 1, x + w, y + h, 1, 1)
}

function nextPow2(n: number): number {
  let p = 1
  while (p < n) {
    p <<= 1
  }
  return p
}

function createTempCanvas(
  w: number,
  h: number
): {
  canvas: HTMLCanvasElement | OffscreenCanvas
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
} {
  const Offscreen = getWindow()?.OffscreenCanvas
  const canvas = Offscreen
    ? new Offscreen(w, h)
    : (getCanvas({ width: w, height: h }) as HTMLCanvasElement)
  const ctx = canvas.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
  return { canvas, ctx }
}

/**
 * Renders a {@link TextItem} onto a tight canvas at `scale` via `item._draw()`
 * with `dontShadow: true` so the GPU shader applies opacity, blend mode, and
 * shadows without mutating any item properties, and `skipOutlined: true` as
 * the letters with known outlines are drawn as paths, see
 * TextItem#_getOutlines().
 */
export function rasterizeTextItem(
  item: TextItem,
  rect: Rectangle,
  scale: number
): RasterizedBitmap | null {
  if (!item._story._content) {
    return null
  }
  const pixelW = max(1, ceil(rect.width * scale))
  const pixelH = max(1, ceil(rect.height * scale))
  const { canvas, ctx } = createTempCanvas(pixelW, pixelH)
  const mx = new Matrix().scale(scale, scale).translate(-rect.x, -rect.y)
  ctx.save()
  mx.applyToContext(ctx as CanvasRenderingContext2D)
  item._draw(ctx as CanvasRenderingContext2D, {
    state: createDrawState(item._project._updateVersion),
    matrices: [mx],
    updateMatrix: false,
    pixelRatio: scale,
    dontShadow: true,
    skipOutlined: true
  })
  ctx.restore()
  return { canvas, bounds: rect, pixelW, pixelH }
}

/**
 * Renders an item's blurred drop shadow onto a tight canvas via `item._draw()`
 * with `dontShadow: true` and core's `setShadow()`, returning the shadow bitmap
 * and its world-space rectangle without mutating the item. The shadow is drawn
 * in black, as the shader gives it its color.
 */
export function rasterizeShadowBitmap(
  item: Item,
  worldMatrix: Matrix,
  blur: number,
  offsetX: number,
  offsetY: number,
  scale: number
): RasterizedBitmap | null {
  const localBounds = item.getBounds({ internal: true, stroke: true })
  if (!(localBounds.width > 0 && localBounds.height > 0)) {
    return null
  }
  const worldBounds = worldMatrix._transformBounds(localBounds)
  const pad = ceil(abs(blur) * 2.5) + 4
  const worldRect = new Rectangle(
    worldBounds.x + offsetX - pad,
    worldBounds.y + offsetY - pad,
    worldBounds.width + pad * 2,
    worldBounds.height + pad * 2
  )
  const s = clamp(scale, 1, 2)
  const pixelW = max(1, ceil(worldRect.width * s))
  const pixelH = max(1, ceil(worldRect.height * s))
  const { canvas, ctx } = createTempCanvas(pixelW, pixelH)

  const shapeW = max(1, ceil(worldBounds.width * s) + 2)
  const shapeH = max(1, ceil(worldBounds.height * s) + 2)
  const { canvas: shapeCanvas, ctx: shapeCtx } = createTempCanvas(
    shapeW,
    shapeH
  )
  const shapeMx = new Matrix()
    .translate(1, 1)
    .scale(s, s)
    .translate(-worldBounds.x, -worldBounds.y)
    .append(worldMatrix)
  const drawParam = {
    state: createDrawState(item._project._updateVersion),
    matrices: [shapeMx],
    updateMatrix: false,
    pixelRatio: s,
    dontShadow: true
  }
  shapeCtx.save()
  shapeMx.applyToContext(shapeCtx as CanvasRenderingContext2D)
  item._draw(shapeCtx as CanvasRenderingContext2D, drawParam)
  shapeCtx.restore()

  // Draw the rasterized silhouette far off-canvas so only a single unified
  // Gaussian-blurred shadow lands inside the shadow canvas:
  const farShift = (
    max(0, worldBounds.x - worldRect.x) +
    worldBounds.width +
    pad * 2 +
    100
  )
  ctx.save()
  setShadow(item, ctx as CanvasRenderingContext2D, drawParam, worldMatrix)
  ctx.shadowColor = 'black'
  ctx.shadowOffsetX += farShift * s
  ctx.drawImage(
    shapeCanvas as CanvasImageSource,
    (worldBounds.x - worldRect.x - farShift) * s - 1,
    (worldBounds.y - worldRect.y) * s - 1
  )
  ctx.restore()
  return { canvas, bounds: worldRect, pixelW, pixelH }
}

/**
 * Returns whether all that is drawn in the bitmap has the given color, leaving
 * out faint pixels, whose colors aren't exact.
 */
export function hasSingleColor(
  { canvas, pixelW, pixelH }: RasterizedBitmap,
  color: Color
): boolean {
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D
  const { data } = ctx.getImageData(0, 0, pixelW, pixelH)
  const rgb = color._convert('rgb').map(value => value * 255)
  const minAlpha = color.alpha * 128
  for (let i = 0; i < data.length; i += 4) {
    if (
      data[i + 3] > minAlpha &&
      rgb.some((value, j) => abs(data[i + j] - value) > 4)
    ) {
      return false
    }
  }
  return true
}
