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
import { Matrix, Rectangle, clamp, createDrawState, getCanvas, getWindow, setShadow, withInheritedStyles } from "../internal.js";
const { abs, ceil, floor, max, min } = Math;
// Browsers move upright lines of text to whole pixels, by which they would jump
// when they are drawn again for another zoom. This is the least that stops it:
const TEXT_TILT = 0.0005;
/**
 * One-shot shelf-packed 2D texture atlas backed by a single canvas for WebGPU.
 * Packs Raster items, TextItem drawings, PatternDefinition tiles, and blurred
 * drop shadows tallest-first at full resolution, downscaling proportionally
 * only when the combined tiles exceed `maxDim x maxDim`.
 */
export class TextureAtlas {
    #canvas = null;
    #tiles = [];
    width = 0;
    height = 0;
    // The part that holds tiles:
    usedWidth = 0;
    usedHeight = 0;
    #maxDim = 4096;
    dirty = false;
    get maxDimension() {
        return this.#maxDim;
    }
    setMaxDimension(maxTexDim) {
        this.#maxDim = clamp(maxTexDim, 512, 8192);
    }
    dispose() {
        this.#canvas = null;
        this.#tiles = [];
        this.width = 0;
        this.height = 0;
        this.usedWidth = 0;
        this.usedHeight = 0;
        this.dirty = false;
    }
    /**
     * Packs all input tiles in one pass with a 1-pixel border (clamped or
     * wrapped for repeating patterns) so bilinear filtering never bleeds across
     * neighbouring tiles.
     */
    packAll(items) {
        const regions = new Array(items.length).fill(null);
        const maxDim = this.#maxDim;
        const maxTile = maxDim - 4;
        const tiles = [];
        for (let i = 0; i < items.length; i++) {
            const { source, srcW, srcH, repeat } = items[i];
            if (srcW > 0 && srcH > 0) {
                let w = max(1, ceil(srcW));
                let h = max(1, ceil(srcH));
                if (w > maxTile || h > maxTile) {
                    const s = min(maxTile / w, maxTile / h);
                    w = max(1, floor(w * s));
                    h = max(1, floor(h * s));
                }
                tiles.push({ index: i, source, srcW, srcH, w, h, repeat });
            }
        }
        if (!tiles.length) {
            this.dispose();
            return regions;
        }
        tiles.sort((a, b) => b.h - a.h || b.w - a.w);
        let scale = 1;
        let placed = tryShelfLayout(tiles, scale, maxDim);
        while (!placed) {
            scale *= 0.8;
            if (scale < 1 / maxDim) {
                placed = tryShelfLayout(tiles, 1 / maxDim, maxDim);
                break;
            }
            placed = tryShelfLayout(tiles, scale, maxDim);
        }
        this.width = min(maxDim, getAtlasSize(placed.usedW));
        this.height = min(maxDim, getAtlasSize(placed.usedH));
        this.usedWidth = min(this.width, placed.usedW);
        this.usedHeight = min(this.height, placed.usedH);
        this.#tiles = tiles.map((tile, i) => ({ ...tile, ...placed.positions[i] }));
        for (const { index, x, y, w, h } of this.#tiles) {
            regions[index] = { u0: x, v0: y, uSpan: w, vSpan: h };
        }
        this.dirty = true;
        return regions;
    }
    /** Draws all packed tiles onto one canvas. */
    draw() {
        return this.drawRows(0, this.usedHeight);
    }
    /**
     * Draws the packed tiles in the given rows onto a canvas of that size, as
     * Safari reads all of a canvas even if only a part of it is sent.
     */
    drawRows(top, height) {
        const width = this.usedWidth;
        if (this.#canvas?.canvas.width !== width ||
            this.#canvas.canvas.height !== height) {
            this.#canvas = createTempCanvas(width, height);
        }
        const { canvas, ctx } = this.#canvas;
        ctx.clearRect(0, 0, width, height);
        for (const { source, srcW, srcH, x, y, w, h, repeat } of this.#tiles) {
            if (y - 1 < top + height && y + h + 1 > top) {
                if ('item' in source) {
                    // A canvas for each text would take far longer than drawing it:
                    drawText(ctx, source, x, y - top, w, h);
                }
                else {
                    drawTileWithBorder(ctx, source, srcW, srcH, x, y - top, w, h, repeat);
                }
            }
        }
        return canvas;
    }
    /**
     * Normalizes pixel-space regions into [0..1] UVs once final atlas dimensions
     * are known.
     */
    normalizeRegion(r) {
        const invW = this.width > 0 ? 1 / this.width : 0;
        const invH = this.height > 0 ? 1 / this.height : 0;
        return [r.u0 * invW, r.v0 * invH, r.uSpan * invW, r.vSpan * invH];
    }
}
function tryShelfLayout(tiles, scale, maxDim) {
    const pad = 1;
    const maxTile = maxDim - pad * 2 - 2;
    const positions = [];
    const shelves = [];
    let nextY = 1;
    let usedW = 1;
    for (const tile of tiles) {
        const tw = clamp(floor(tile.w * scale), 1, maxTile);
        const th = clamp(floor(tile.h * scale), 1, maxTile);
        const cellW = tw + pad * 2;
        const cellH = th + pad * 2;
        // Tiles are sorted tallest-first, so any existing shelf is already tall
        // enough; pick the first shelf with remaining horizontal room (FFDH):
        let shelf = shelves.find(s => s.x + cellW + 1 <= maxDim);
        if (!shelf) {
            if (nextY + cellH + 1 > maxDim) {
                return null;
            }
            shelf = { x: 1, y: nextY, h: cellH };
            shelves.push(shelf);
            nextY += cellH + 1;
        }
        positions.push({ x: shelf.x + pad, y: shelf.y + pad, w: tw, h: th });
        shelf.x += cellW + 1;
        usedW = max(usedW, shelf.x);
    }
    return { positions, usedW, usedH: nextY };
}
function drawTileWithBorder(ctx, source, sw, sh, x, y, w, h, repeat) {
    ctx.drawImage(source, 0, 0, sw, sh, x, y, w, h);
    const sr = sw - 1;
    const sb = sh - 1;
    const lx = repeat ? sr : 0;
    const rx = repeat ? 0 : sr;
    const ty = repeat ? sb : 0;
    const by = repeat ? 0 : sb;
    ctx.drawImage(source, lx, 0, 1, sh, x - 1, y, 1, h);
    ctx.drawImage(source, rx, 0, 1, sh, x + w, y, 1, h);
    ctx.drawImage(source, 0, ty, sw, 1, x, y - 1, w, 1);
    ctx.drawImage(source, 0, by, sw, 1, x, y + h, w, 1);
    ctx.drawImage(source, lx, ty, 1, 1, x - 1, y - 1, 1, 1);
    ctx.drawImage(source, rx, ty, 1, 1, x + w, y - 1, 1, 1);
    ctx.drawImage(source, lx, by, 1, 1, x - 1, y + h, 1, 1);
    ctx.drawImage(source, rx, by, 1, 1, x + w, y + h, 1, 1);
}
// Returns the size of an atlas that holds the given one, doubling up to 2048,
// and growing in smaller steps from there to save memory:
function getAtlasSize(size) {
    let result = 512;
    while (result < size) {
        result += min(result, 1024);
    }
    return result;
}
function createTempCanvas(w, h) {
    const Offscreen = getWindow()?.OffscreenCanvas;
    const canvas = Offscreen
        ? new Offscreen(w, h)
        : getCanvas({ width: w, height: h });
    const ctx = canvas.getContext('2d');
    return { canvas, ctx };
}
/**
 * Draws a part of a {@link TextItem} into the given tile and its 1-pixel border
 * via `item._draw()`, with `dontShadow: true` so the GPU shader applies opacity,
 * blend mode, and shadows without mutating any item properties, and
 * `skipOutlined: true` as the letters with known outlines are drawn as paths,
 * see TextItem#_getOutlines().
 */
function drawText(ctx, { item, styles, bounds }, x, y, w, h) {
    const scale = w / bounds.width;
    const scaleY = h / bounds.height;
    const mx = new Matrix(scale, TEXT_TILT, 0, scaleY, x - bounds.x * scale, y - bounds.y * scaleY - bounds.center.x * TEXT_TILT);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 1, y - 1, w + 2, h + 2);
    ctx.clip();
    mx.applyToContext(ctx);
    withInheritedStyles(styles, () => item._draw(ctx, {
        state: createDrawState(item._project._updateVersion),
        matrices: [mx],
        updateMatrix: false,
        pixelRatio: scale,
        dontShadow: true,
        skipOutlined: true
    }));
    ctx.restore();
}
/**
 * Renders an item's blurred drop shadow onto a tight canvas via `item._draw()`
 * with `dontShadow: true` and core's `setShadow()`, returning the shadow bitmap
 * and its world-space rectangle without mutating the item. The shadow is drawn
 * in black, as the shader gives it its color.
 */
export function rasterizeShadowBitmap(item, worldMatrix, blur, offsetX, offsetY, scale, maxTexDim) {
    const localBounds = item.getBounds({ internal: true, stroke: true });
    if (!(localBounds.width > 0 && localBounds.height > 0)) {
        return null;
    }
    const worldBounds = worldMatrix._transformBounds(localBounds);
    const pad = ceil(abs(blur) * 2.5) + 4;
    const worldRect = new Rectangle(worldBounds.x + offsetX - pad, worldBounds.y + offsetY - pad, worldBounds.width + pad * 2, worldBounds.height + pad * 2);
    // Draw large shadows coarser, as the atlas would scale them down anyway, and
    // browsers can't create canvases of any size:
    const s = min(clamp(scale, 1, 2), (maxTexDim - 4) / max(worldRect.width, worldRect.height));
    const pixelW = max(1, ceil(worldRect.width * s));
    const pixelH = max(1, ceil(worldRect.height * s));
    const { canvas, ctx } = createTempCanvas(pixelW, pixelH);
    const shapeW = max(1, ceil(worldBounds.width * s) + 2);
    const shapeH = max(1, ceil(worldBounds.height * s) + 2);
    const { canvas: shapeCanvas, ctx: shapeCtx } = createTempCanvas(shapeW, shapeH);
    const shapeMx = new Matrix()
        .translate(1, 1)
        .scale(s, s)
        .translate(-worldBounds.x, -worldBounds.y)
        .append(worldMatrix);
    const drawParam = {
        state: createDrawState(item._project._updateVersion),
        matrices: [shapeMx],
        updateMatrix: false,
        pixelRatio: s,
        dontShadow: true
    };
    shapeCtx.save();
    shapeMx.applyToContext(shapeCtx);
    item._draw(shapeCtx, drawParam);
    shapeCtx.restore();
    // Draw the rasterized silhouette far off-canvas so only a single unified
    // Gaussian-blurred shadow lands inside the shadow canvas:
    const farShift = (max(0, worldBounds.x - worldRect.x) +
        worldBounds.width +
        pad * 2 +
        100);
    ctx.save();
    setShadow(item, ctx, drawParam, worldMatrix);
    ctx.shadowColor = 'black';
    ctx.shadowOffsetX += farShift * s;
    ctx.drawImage(shapeCanvas, (worldBounds.x - worldRect.x - farShift) * s - 1, (worldBounds.y - worldRect.y) * s - 1);
    ctx.restore();
    return { canvas, bounds: worldRect, pixelW, pixelH };
}
/**
 * Returns whether all that is drawn of the text has the given color, leaving
 * out faint pixels, whose colors aren't exact.
 */
export function hasSingleColor(source, width, height, color) {
    const { ctx } = createTempCanvas(width, height);
    drawText(ctx, source, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    const rgb = color._convert('rgb').map(value => value * 255);
    const minAlpha = color.alpha * 128;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > minAlpha &&
            rgb.some((value, j) => abs(data[i + j] - value) > 4)) {
            return false;
        }
    }
    return true;
}
