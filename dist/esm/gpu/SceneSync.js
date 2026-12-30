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
import { ChangeFlag, GEOMETRIC_EPSILON, Color, CompoundPath, Group, Matrix, Path, Raster, Rectangle, Shape, SymbolItem, TextItem, clamp, createOutlinePath, getCurveLength, getCurveValues, getDashRuns, getPathSegments, getStrokeAlignment, getStrokeCurves, hasHandles, isDashing, transformSegments, withInheritedStyle, withInheritedStyles } from "../internal.js";
import { TextureAtlas, hasSingleColor, rasterizeShadowBitmap } from "./TextureAtlas.js";
const { PI, abs, ceil, floor, hypot, max, min, sqrt } = Math;
export const INVALID_U32 = 0xffffffff;
export const PAINT_STRIDE = 20;
export const PAINT_BYTES = PAINT_STRIDE * 4;
export const DOT_MAX_PX = 2;
export const DOT_MAX_AREA = 1.5;
// Paint flag bit positions (shared with WGSL shaders):
export const PAINT_EVEN_ODD = 1 << 0;
export const PAINT_HAS_FILL = 1 << 1;
export const PAINT_HAS_STROKE = 1 << 2;
export const PAINT_STROKE_SCALING = 1 << 3;
export const PAINT_STROKE_FIRST = 1 << 4;
export const PAINT_CAP_SHIFT = 5; // 2 bits: 0=butt, 1=round, 2=square
export const PAINT_JOIN_SHIFT = 7; // 2 bits: 0=miter, 1=round, 2=bevel
// The kinds of gradients in the shaders:
const GRADIENT_LINEAR = 0;
const GRADIENT_RADIAL = 1;
const GRADIENT_FREEFORM = 2;
export const PAINT_FILL_GRAD = 1 << 9;
export const PAINT_STROKE_GRAD = 1 << 10;
export const PAINT_BLEND_SHIFT = 11; // 5 bits: blend/composite mode (0..31)
export const PAINT_IS_CLIP = 1 << 16;
export const PAINT_FILL_TEX = 1 << 17;
export const PAINT_STROKE_TEX = 1 << 18;
export const PAINT_STROKE_CLIP_INVERT = 1 << 19;
export const PAINT_PUSH_LAYER = 1 << 20;
export const PAINT_POP_LAYER = 1 << 21;
export const PAINT_IS_STROKE_CLIP = 1 << 22;
export const PAINT_FULL_RECT = 1 << 23;
export const PAINT_AS_DOT = 1 << 24;
export const PAINT_DASHED = 1 << 25;
export const PAINT_DASH_CORNERS = 1 << 26;
// Fills with the alpha of the texture, in the color in place of the stroke's:
export const PAINT_FILL_TINT = 1 << 27;
// CubicRef info flag bits (top 4 bits of u32; bottom 28 bits = itemIdx):
export const CUBIC_START_CAP = 1 << 28;
export const CUBIC_END_CAP = 1 << 29;
export const CUBIC_FILL_ONLY = 1 << 30;
export const CUBIC_ITEM_MASK = 0x0fffffff;
// Shapes that are drawn at several places, such as the letters of text, pack
// their curves once, with CUBIC_ITEM_MASK in place of an item, and an instance
// for each place: the matrix that places the shape in its item (a, c, tx, b, d,
// ty), then the first of its curves, their number and the item, as u32. Shapes
// of many curves take several, to share the work among the shader's threads:
export const INSTANCE_STRIDE = 9;
export const INSTANCE_BYTES = INSTANCE_STRIDE * 4;
const maxInstanceCurves = 32;
// All 33 Paper.js blend & Porter-Duff composite modes (5-bit index 0..31):
export const BLEND_MODE_INDEX = {
    'normal': 0,
    'source-over': 0,
    'multiply': 1,
    'screen': 2,
    'overlay': 3,
    'darken': 4,
    'lighten': 5,
    'color-dodge': 6,
    'color-burn': 7,
    'hard-light': 8,
    'soft-light': 9,
    'difference': 10,
    'exclusion': 11,
    'subtract': 12,
    'add': 13,
    'negation': 14,
    'average': 15,
    'pin-light': 16,
    'hue': 17,
    'saturation': 18,
    'color': 19,
    'luminosity': 20,
    'destination-out': 21,
    'destination-in': 22,
    'destination-over': 23,
    'destination-atop': 24,
    'source-in': 25,
    'source-out': 26,
    'source-atop': 27,
    'lighter': 28,
    'darker': 29,
    'copy': 30,
    'xor': 31
};
// Porter-Duff modes that clear destination pixels where source coverage is 0:
export function isClearingBlend(mode) {
    return (mode === 22 ||
        mode === 24 ||
        mode === 25 ||
        mode === 26 ||
        mode === 30);
}
const CAP_INDEX = {
    butt: 0,
    round: 1,
    square: 2
};
const JOIN_INDEX = {
    miter: 0,
    round: 1,
    bevel: 2
};
// Strokes are only patched if they are dashed, for animated dashes:
const PATCHABLE_FLAGS = (ChangeFlag.TRANSFORM |
    ChangeFlag.STROKE |
    ChangeFlag.GEOMETRY |
    ChangeFlag.PAINT);
// Repack when more than a fifth of a large scene's slots update gradients or
// patterns separately, where per-item writeBuffer() calls outweigh packing:
const MAX_RESOURCE_PATCH_RATIO = 0.2;
// Draw only the visible parts of texts once their bitmaps have more pixels than
// a quarter of the largest atlas together:
const MAX_TEXT_PIXELS = 4096 * 4096;
// How far these parts reach beyond the view on each side, as a share of it:
const TEXT_MARGIN = 0.25;
// How much of an atlas to send in one frame when it doesn't need to be complete
// at once. Safari takes longer than a frame for much more:
const MAX_ROWS_PIXELS = 2 * 1024 * 1024;
// By how much the zoom changes in one sync when new text would be outdated
// before all of its rows are sent, and how much text is stretched meanwhile:
const FAST_ZOOM = 1.05;
const MAX_STRETCH = 2;
/**
 * Tracks Paper.js scene graph invalidations and packs the project into flat
 * GPU-ready typed arrays, emitting surgical buffer patches when only
 * transforms, solid paints, or same-length path segments change.
 */
export class SceneSync {
    #dirtyFull = true;
    #dirtyItems = new Map();
    // Maps each scene-graph item to its patchable slot(s), or null if unpatchable:
    #itemSlots = new Map();
    #slotCount = 0;
    #dirtyResourceSlots = 0;
    #atlas = new TextureAtlas();
    #atlasDirty = true;
    #lastAtlasPacks = [];
    #lastAtlasUvs = [];
    #textCache = new WeakMap();
    #shadowCache = new WeakMap();
    #lastViewScale = 1;
    #viewMatrix = null;
    #hasScaledBitmaps = false;
    #maxScaledBitmapCap = 1;
    #hasEffects = false;
    #hasViewportClearing = false;
    #hasUnscaledDashes = false;
    // The area in which text is drawn, if only its visible parts are:
    #textArea = null;
    #isTextTooLarge = false;
    // The share of its scale at which text is drawn, and whether it waits to be
    // drawn sharp until the view zooms slower:
    #textShare = 1;
    #isTextOutdated = false;
    // The next scene while its atlas is sent, and the text area of the one shown:
    #nextScene = null;
    #nextRow = 0;
    #shownTextArea = null;
    setMaxTextureDimension(maxTexDim) {
        this.#atlas.setMaxDimension(maxTexDim);
        this.#atlasDirty = true;
    }
    invalidate(item, flags) {
        // The selection is drawn over the scene, see SelectionSync:
        if (flags === ChangeFlag.SELECTION) {
            return false;
        }
        if (!item) {
            this.#dirtyFull = true;
            return true;
        }
        if (flags === undefined || (flags & ChangeFlag.PIXELS)) {
            this.#atlasDirty = true;
        }
        // Moving an item draws the same bitmaps:
        const isMoved = flags === ChangeFlag.TRANSFORM;
        if (flags === undefined ||
            flags & (ChangeFlag.CONTENT |
                ChangeFlag.PAINT |
                ChangeFlag.STROKE |
                ChangeFlag.GEOMETRY)) {
            if (item instanceof SymbolItem) {
                this.#textCache = new WeakMap();
            }
            else if (item instanceof TextItem) {
                // Text in one color can be drawn in others:
                const cached = this.#textCache.get(item);
                if (flags !== ChangeFlag.PAINT ||
                    cached && ![...cached.values()].every(({ paint }) => paint)) {
                    this.#textCache.delete(item);
                }
            }
        }
        let owner = isMoved ? item._parent : item;
        for (; owner; owner = owner._parent) {
            if (!this.#shadowCache.get(owner)?.shape.isComplete) {
                this.#shadowCache.delete(owner);
            }
        }
        if (this.#dirtyFull) {
            return true;
        }
        // Detached items (e.g. inside a SymbolDefinition or PatternDefinition)
        // notify their inserted placements directly; ignore them unless removed:
        if (flags !== undefined &&
            !(flags & ChangeFlag.STRUCTURE) &&
            !item.isInserted()) {
            return false;
        }
        const raw = this.#itemSlots.get(item);
        if (flags !== undefined &&
            !(flags & ~PATCHABLE_FLAGS) &&
            raw !== null) {
            const prev = this.#dirtyItems.get(item);
            if (prev === undefined && raw) {
                this.#dirtyResourceSlots += Array.isArray(raw)
                    ? raw.filter(slot => slot.fillRef || slot.strokeRef).length
                    : raw.fillRef || raw.strokeRef
                        ? 1
                        : 0;
                if (this.#dirtyResourceSlots >
                    max(64, this.#slotCount * MAX_RESOURCE_PATCH_RATIO)) {
                    this.#dirtyFull = true;
                    return true;
                }
            }
            this.#dirtyItems.set(item, (prev ?? 0) | flags);
        }
        else {
            this.#dirtyFull = true;
        }
        return true;
    }
    reset() {
        this.#dirtyFull = true;
        this.#dirtyItems.clear();
        this.#dirtyResourceSlots = 0;
        this.#itemSlots.clear();
        this.#slotCount = 0;
        this.#textCache = new WeakMap();
        this.#shadowCache = new WeakMap();
        this.#atlasDirty = true;
        this.#lastAtlasPacks.length = 0;
        this.#lastAtlasUvs.length = 0;
        this.#hasScaledBitmaps = false;
        this.#maxScaledBitmapCap = 1;
        this.#hasEffects = false;
        this.#hasViewportClearing = false;
        this.#hasUnscaledDashes = false;
        this.#textArea = null;
        this.#isTextTooLarge = false;
        this.#shownTextArea = null;
        this.#textShare = 1;
        this.#isTextOutdated = false;
        this.#nextScene = null;
        this.#atlas.dispose();
    }
    // Whether to keep syncing, so that text gets sharp once the view rests:
    get isTextOutdated() {
        return this.#isTextOutdated;
    }
    #collectGroupTransforms(group, targets) {
        if (this.#itemSlots.get(group) === null) {
            return false;
        }
        for (const child of group._children) {
            if (child instanceof Group) {
                if (!this.#collectGroupTransforms(child, targets)) {
                    return false;
                }
            }
            else if (this.#itemSlots.get(child)) {
                targets.set(child, (targets.get(child) ?? 0) | ChangeFlag.TRANSFORM);
            }
            else if (child._visible && clamp(child._opacity, 0, 1) > 0) {
                return false;
            }
        }
        return true;
    }
    #tryPatch(renderScale) {
        const targets = new Map();
        for (const [item, flags] of this.#dirtyItems) {
            if (item instanceof Group) {
                if (flags !== ChangeFlag.TRANSFORM ||
                    !this.#collectGroupTransforms(item, targets)) {
                    return null;
                }
            }
            else {
                targets.set(item, (targets.get(item) ?? 0) | flags);
            }
        }
        const identity = new Matrix();
        const patches = [];
        for (const [item, flags] of targets) {
            const raw = this.#itemSlots.get(item);
            // SymbolDefinition#_changed maps all non-PAINT changes (visibility,
            // opacity, blend, clipMask, effects, strokes) to GEOMETRY on placements,
            // so SymbolItem GEOMETRY always repacks:
            if (!raw ||
                (item instanceof SymbolItem && (flags & ChangeFlag.GEOMETRY))) {
                return null;
            }
            const hasTransform = !!(flags & ChangeFlag.TRANSFORM);
            const hasStroke = !!(flags & ChangeFlag.STROKE);
            const hasPaint = hasStroke || !!(flags & ChangeFlag.PAINT);
            const global = item._getGlobalMatrix();
            const count = Array.isArray(raw) ? raw.length : 1;
            for (let i = 0; i < count; i++) {
                const entry = Array.isArray(raw) ? raw[i] : raw;
                if (hasStroke && !entry.dashes) {
                    return null;
                }
                const worldMatrix = entry.localMatrix
                    ? global.appended(entry.localMatrix)
                    : global;
                if (hasTransform) {
                    if (!worldMatrix.isInvertible()) {
                        return null;
                    }
                    const [a, b, c, d, tx, ty] = worldMatrix._values;
                    patches.push({
                        buf: 'transforms',
                        offsetBytes: entry.slot * 32,
                        data: new Float32Array([a, c, tx, 0, b, d, ty, 0])
                    });
                }
                if (flags & ChangeFlag.GEOMETRY) {
                    const { target } = entry;
                    if (entry.segStart == null ||
                        !(target instanceof Path) ||
                        target._segments.length !== entry.segCount ||
                        target._closed !== entry.isClosed) {
                        return null;
                    }
                    const segData = new Float32Array(entry.segCount * 6);
                    writePathSegments(segData, 0, target._segments);
                    patches.push({
                        buf: 'segs',
                        offsetBytes: entry.segStart * 24,
                        data: segData
                    });
                    if (entry.paintAsDot) {
                        const dotBuf = new ArrayBuffer(24);
                        writeDotMetrics(new Float32Array(dotBuf), 0, target, entry.hasFill, entry.hasStroke);
                        patches.push({
                            buf: 'paints',
                            offsetBytes: entry.slot * PAINT_BYTES + 56,
                            data: new Uint32Array(dotBuf)
                        });
                    }
                }
                if (hasPaint ||
                    hasTransform && entry.dashes ||
                    // Also when only the geometry changes, as gradients can fit it:
                    entry.fillRef ||
                    entry.strokeRef) {
                    const parentMatrix = entry.localParentMatrix
                        ? global.appended(entry.localParentMatrix)
                        : item._parent?._getGlobalMatrix() ?? identity;
                    if (!patchSlotPaint(entry, parentMatrix, worldMatrix, renderScale, this.#viewMatrix, hasPaint, this.#lastAtlasUvs, patches)) {
                        return null;
                    }
                }
            }
        }
        return patches;
    }
    // With `sendRows`, a large atlas that only changes with the view is sent over
    // several frames, during which the previous scene stays:
    sync(project, renderScale = 1, viewportWorld, viewMatrix, preventedItems, sendRows = false) {
        // Hosts that draw their own nodes only run hosting.draw() on the overlay
        // and never ask Paper to pack or render the scene graph:
        if (project._hosting && !project._hosting.shouldDrawItems) {
            return { kind: 'none' };
        }
        const isNeededNow = (this.#dirtyFull ||
            this.#atlasDirty ||
            this.#dirtyItems.size > 0);
        const isZoomingFast = (sendRows &&
            !!viewMatrix &&
            !!this.#viewMatrix &&
            getFactor(getScale(viewMatrix), getScale(this.#viewMatrix)) > FAST_ZOOM);
        // Avoid pointless repacks past the limits of the scaled bitmaps. Only text
        // has none, and is also drawn smaller than its size:
        const [lastScale, nextScale] = [this.#lastViewScale, renderScale].map(scale => this.#maxScaledBitmapCap < Infinity
            ? clamp(scale, 1, this.#maxScaledBitmapCap)
            : scale);
        // The view is ahead of the text by showing what isn't drawn, or by zooming:
        const isTextMissing = (sendRows && ([this.#shownTextArea, this.#textArea].some(area => viewportWorld && area?.contains(viewportWorld) === false) ||
            this.#hasScaledBitmaps &&
                getFactor(nextScale * this.#textShare, lastScale) > MAX_STRETCH));
        if (this.#nextScene) {
            if (sendRows && !isNeededNow && !isTextMissing) {
                this.#viewMatrix = viewMatrix?.clone() ?? null;
                return this.#getNextRows(this.#nextScene);
            }
            this.#nextScene = null;
            this.#dirtyFull = true;
            this.#atlasDirty = true;
        }
        // The view leaves the drawn parts of text by moving or by getting larger.
        // Start before that if sending the next ones takes a while:
        const neededArea = viewportWorld && sendRows
            ? expandView(viewportWorld, TEXT_MARGIN / 2)
            : viewportWorld;
        const isTextAreaLeft = (!!neededArea &&
            this.#textArea?.contains(neededArea) === false);
        // Re-rasterize cached text/pattern/shadow bitmaps when zoom changes enough:
        this.#isTextOutdated = (isTextAreaLeft ||
            this.#hasScaledBitmaps && !isScaleFresh(lastScale, nextScale));
        if (this.#isTextOutdated && (!isZoomingFast || isTextMissing)) {
            this.#dirtyFull = true;
        }
        // Effects and what clears the viewport draw differently when the view
        // moves, and so do dashes that don't scale if it isn't scaled evenly:
        let viewMoved = false;
        if (viewMatrix && !viewMatrix.equals(this.#viewMatrix)) {
            const isEven = [viewMatrix, this.#viewMatrix].every(isEvenlyScaled);
            this.#viewMatrix = viewMatrix.clone();
            viewMoved = true;
            if (this.#hasEffects ||
                this.#hasViewportClearing ||
                this.#hasUnscaledDashes && !isEven) {
                this.#dirtyFull = true;
            }
        }
        if (!this.#dirtyFull) {
            if (!this.#dirtyItems.size) {
                return viewMoved ? { kind: 'view' } : { kind: 'none' };
            }
            const patches = this.#tryPatch(renderScale);
            this.#dirtyItems.clear();
            this.#dirtyResourceSlots = 0;
            if (patches) {
                return { kind: 'patch', patches };
            }
        }
        this.#dirtyFull = false;
        this.#dirtyItems.clear();
        const pack = () => {
            this.#textArea =
                this.#isTextTooLarge && viewportWorld
                    ? getTextArea(viewportWorld, isTextAreaLeft || isTextMissing ? null : this.#textArea)
                    : null;
            return this.#packFull(project, renderScale, viewportWorld ?? null, viewMatrix ?? null, preventedItems ?? null, isTextMissing && !isNeededNow);
        };
        const scene = pack() ?? pack();
        // Text that is drawn coarser is drawn sharp later:
        this.#isTextOutdated = this.#textShare < 1;
        if (scene.hasNewAtlas &&
            sendRows &&
            !isNeededNow &&
            !isTextMissing &&
            !this.#isRedrawnOnMove) {
            const { usedWidth, usedHeight } = this.#atlas;
            if (usedWidth * usedHeight > MAX_ROWS_PIXELS) {
                this.#lastViewScale = renderScale;
                this.#nextScene = scene;
                this.#nextRow = 0;
                return this.#getNextRows(scene);
            }
        }
        this.#lastViewScale = renderScale * this.#textShare;
        this.#shownTextArea = this.#textArea;
        if (scene.hasNewAtlas) {
            scene.atlasCanvas = this.#atlas.draw();
        }
        return { kind: 'full', scene };
    }
    // Whether moving the view changes more than where the scene is drawn:
    get #isRedrawnOnMove() {
        return (this.#hasEffects ||
            this.#hasViewportClearing ||
            this.#hasUnscaledDashes);
    }
    #getNextRows(scene) {
        const { usedWidth, usedHeight } = this.#atlas;
        const y = this.#nextRow;
        const height = min(max(1, floor(MAX_ROWS_PIXELS / usedWidth)), usedHeight - y);
        this.#nextRow += height;
        const isLast = this.#nextRow >= usedHeight;
        if (isLast) {
            this.#nextScene = null;
            this.#shownTextArea = this.#textArea;
        }
        return {
            kind: 'rows',
            rows: {
                canvas: this.#atlas.drawRows(y, height),
                y,
                height,
                scene,
                isLast
            }
        };
    }
    // Returns null if it finds that text needs to be drawn in parts, or no longer
    // does, and has to start again:
    #packFull(project, renderScale, viewportWorld, viewMatrix, preventedItems, sendAtOnce) {
        const hadDirtyResources = this.#dirtyResourceSlots > 0;
        this.#dirtyResourceSlots = 0;
        this.#itemSlots.clear();
        this.#hasScaledBitmaps = false;
        this.#maxScaledBitmapCap = 1;
        this.#hasEffects = false;
        this.#hasViewportClearing = false;
        this.#hasUnscaledDashes = false;
        // Each sync draws its textures with a draw state of its own, see
        // createDrawState():
        project._updateVersion++;
        const maxTexDim = this.#atlas.maxDimension;
        let approxItems = 0;
        for (const layer of project._children) {
            approxItems += layer._children.length;
        }
        approxItems = max(64, approxItems, this.#slotCount);
        let segBuf = new Float32Array(max(4096, approxItems * 24));
        let segLen = 0;
        let cubicBuf = new Uint32Array(max(4096, approxItems * 16));
        let cubicLen = 0;
        let instF = new Float32Array(1024);
        let instU = new Uint32Array(instF.buffer);
        let instLen = 0;
        let trBuf = new Float32Array(max(1024, approxItems * 8));
        let trLen = 0;
        let paintCap = max(128, approxItems);
        let paintBuf = new ArrayBuffer(paintCap * PAINT_BYTES);
        let paintF = new Float32Array(paintBuf);
        let paintU = new Uint32Array(paintBuf);
        let itemCount = 0;
        let textPixels = 0;
        const texts = new Map();
        this.#isTextTooLarge = false;
        const ensureSeg = (extra) => {
            segBuf = growTypedArray(segBuf, segLen, segLen + extra);
        };
        const ensureCubic = (extra) => {
            cubicBuf = growTypedArray(cubicBuf, cubicLen, cubicLen + extra);
        };
        const allocSlot = (a, b, c, d, tx, ty) => {
            const idx = itemCount++;
            trBuf = growTypedArray(trBuf, trLen, trLen + 8);
            trBuf[trLen] = a;
            trBuf[trLen + 1] = c;
            trBuf[trLen + 2] = tx;
            trBuf[trLen + 3] = 0;
            trBuf[trLen + 4] = b;
            trBuf[trLen + 5] = d;
            trBuf[trLen + 6] = ty;
            trBuf[trLen + 7] = 0;
            trLen += 8;
            if (itemCount > paintCap) {
                paintCap *= 2;
                const nextBuf = new ArrayBuffer(paintCap * PAINT_BYTES);
                new Uint32Array(nextBuf).set(paintU);
                paintBuf = nextBuf;
                paintF = new Float32Array(paintBuf);
                paintU = new Uint32Array(paintBuf);
            }
            return idx;
        };
        const gradCap = hadDirtyResources ? max(16, approxItems) : 16;
        let gradF = new Float32Array(gradCap * 12);
        let gradU = new Uint32Array(gradF.buffer);
        let gradLen = 0;
        let gradStopBuf = new Float32Array(gradCap * 24);
        let gradStopLen = 0;
        const pendingPacks = [];
        const texEntries = [];
        const packedPatterns = new Map();
        const queueAtlasPack = (source, srcW, srcH, repeat) => {
            if (!(srcW > 0 && srcH > 0)) {
                return -1;
            }
            const idx = pendingPacks.length;
            pendingPacks.push({ source, srcW, srcH, repeat });
            return idx;
        };
        const addPaintRef = (item, color, parentMatrix, worldMatrix) => {
            const sources = getSources(item, color);
            if (sources || color?.type === 'gradient' && color.gradient) {
                const idx = gradLen / 12;
                const grown = growTypedArray(gradF, gradLen, gradLen + 12);
                if (grown !== gradF) {
                    gradF = grown;
                    gradU = new Uint32Array(gradF.buffer);
                }
                const stopStart = gradStopLen / 8;
                const stopCount = sources
                    ? sources.length / 8
                    : color.gradient.stops.length;
                const stopWords = stopCount * 8;
                gradStopBuf = growTypedArray(gradStopBuf, gradStopLen, gradStopLen + stopWords);
                writeGradient(gradF, gradU, gradLen, item, color, parentMatrix, stopStart, stopCount);
                writeGradientStops(gradStopBuf, gradStopLen, color, sources);
                gradLen += 12;
                gradStopLen += stopWords;
                return { kind: 'gradient', idx, stopStart, stopCount };
            }
            if (color?.type === 'pattern' && color.pattern) {
                const { pattern } = color;
                this.#hasScaledBitmaps = true;
                const itemScale = hypot(worldMatrix._values[0], worldMatrix._values[1]);
                const repeat = pattern._getRepeat();
                const maxScale = repeat
                    ? max(1, min(16, (maxTexDim - 4) /
                        max(repeat.bounds.width, repeat.bounds.height, 1)))
                    : 16;
                this.#maxScaledBitmapCap = max(this.#maxScaledBitmapCap, itemScale > 0 ? maxScale / itemScale : maxScale);
                const scale = clamp(max(renderScale, 1) * itemScale, 1, maxScale);
                const tile = pattern._getTileCanvas(scale);
                if (!tile) {
                    return undefined;
                }
                let packIdx = packedPatterns.get(pattern);
                if (packIdx === undefined) {
                    packIdx = queueAtlasPack(tile.canvas, tile.size.width, tile.size.height, true);
                    if (packIdx < 0) {
                        return undefined;
                    }
                    packedPatterns.set(pattern, packIdx);
                }
                const worldToLocal = getPatternWorldToLocal(color, parentMatrix, tile.bounds);
                if (!worldToLocal) {
                    return undefined;
                }
                const idx = texEntries.length;
                texEntries.push({ packIdx, worldToLocal, repeat: true });
                return {
                    kind: 'pattern',
                    idx,
                    packIdx,
                    pattern,
                    canvas: tile.canvas,
                    bounds: tile.bounds,
                    scale,
                    maxScale
                };
            }
            return undefined;
        };
        const pushRectQuad = (rect, itemIdx) => {
            const segBase = segLen / 6;
            const { left, top, right, bottom } = rect;
            ensureSeg(24);
            segBuf.set([
                left,
                top,
                0,
                0,
                0,
                0,
                right,
                top,
                0,
                0,
                0,
                0,
                right,
                bottom,
                0,
                0,
                0,
                0,
                left,
                bottom,
                0,
                0,
                0,
                0
            ], segLen);
            segLen += 24;
            ensureCubic(16);
            const meta = (itemIdx | CUBIC_FILL_ONLY) >>> 0;
            for (let i = 0; i < 4; i++) {
                cubicBuf[cubicLen] = segBase + i;
                cubicBuf[cubicLen + 1] = segBase + ((i + 1) % 4);
                cubicBuf[cubicLen + 2] = INVALID_U32;
                cubicBuf[cubicLen + 3] = meta;
                cubicLen += 4;
            }
        };
        // Expands drawBbox to cover an enclosing rect for clearing Porter-Duff
        // modes without contributing any winding/area:
        const pushBboxAnchor = (rect, worldMatrix, itemIdx) => {
            const inv = worldMatrix.inverted();
            if (inv) {
                const local = inv._transformBounds(rect);
                const segBase = segLen / 6;
                ensureSeg(12);
                segBuf.set([
                    local.left,
                    local.top,
                    0,
                    0,
                    0,
                    0,
                    local.right,
                    local.bottom,
                    0,
                    0,
                    0,
                    0
                ], segLen);
                segLen += 12;
                ensureCubic(8);
                const meta = (itemIdx | CUBIC_FILL_ONLY) >>> 0;
                cubicBuf[cubicLen] = segBase;
                cubicBuf[cubicLen + 1] = segBase;
                cubicBuf[cubicLen + 2] = INVALID_U32;
                cubicBuf[cubicLen + 3] = meta;
                cubicBuf[cubicLen + 4] = segBase + 1;
                cubicBuf[cubicLen + 5] = segBase + 1;
                cubicBuf[cubicLen + 6] = INVALID_U32;
                cubicBuf[cubicLen + 7] = meta;
                cubicLen += 8;
            }
        };
        const emitCurveRefs = (segBase, count, closed, itemIdx, hasFill, extraMetaFlags) => {
            const curveCount = closed ? count : count - 1;
            const needsClose = !closed && hasFill;
            ensureCubic((curveCount + (needsClose ? 1 : 0)) * 4);
            const baseMeta = (itemIdx | extraMetaFlags) >>> 0;
            if (closed) {
                for (let i = 0; i < curveCount; i++) {
                    cubicBuf[cubicLen] = segBase + i;
                    cubicBuf[cubicLen + 1] = segBase + (i + 1 === count ? 0 : i + 1);
                    cubicBuf[cubicLen + 2] = segBase + ((i + 2) % count);
                    cubicBuf[cubicLen + 3] = baseMeta;
                    cubicLen += 4;
                }
            }
            else {
                for (let i = 0; i < curveCount; i++) {
                    let meta = baseMeta;
                    if (i === 0) {
                        meta = (meta | CUBIC_START_CAP) >>> 0;
                    }
                    if (i === curveCount - 1) {
                        meta = (meta | CUBIC_END_CAP) >>> 0;
                    }
                    cubicBuf[cubicLen] = segBase + i;
                    cubicBuf[cubicLen + 1] = segBase + i + 1;
                    cubicBuf[cubicLen + 2] = i + 2 < count ? segBase + i + 2 : INVALID_U32;
                    cubicBuf[cubicLen + 3] = meta;
                    cubicLen += 4;
                }
            }
            if (needsClose) {
                const lastBase = (segBase + count - 1) * 6;
                const firstBase = segBase * 6;
                const closeBase = segLen / 6;
                ensureSeg(12);
                segBuf.set([
                    segBuf[lastBase],
                    segBuf[lastBase + 1],
                    0,
                    0,
                    0,
                    0,
                    segBuf[firstBase],
                    segBuf[firstBase + 1],
                    0,
                    0,
                    0,
                    0
                ], segLen);
                segLen += 12;
                cubicBuf[cubicLen] = closeBase;
                cubicBuf[cubicLen + 1] = closeBase + 1;
                cubicBuf[cubicLen + 2] = INVALID_U32;
                cubicBuf[cubicLen + 3] = (itemIdx | CUBIC_FILL_ONLY) >>> 0;
                cubicLen += 4;
            }
        };
        const pushCurveSegments = (count, closed, itemIdx, hasFill, extraMetaFlags, write) => {
            if (count >= 2) {
                const segBase = segLen / 6;
                ensureSeg(count * 6);
                write(segBuf, segLen);
                segLen += count * 6;
                emitCurveRefs(segBase, count, closed, itemIdx, hasFill, extraMetaFlags);
            }
        };
        const pushPathDirect = (path, itemIdx, hasFill) => {
            const segments = path._segments;
            pushCurveSegments(segments.length, path._closed, itemIdx, hasFill, 0, (buf, off) => writePathSegments(buf, off, segments));
        };
        const pushSubpath = (pathValues, itemIdx, hasFill, extraMetaFlags) => {
            const segments = getPathSegments(pathValues);
            pushCurveSegments(segments.length, pathValues.closed, itemIdx, hasFill, extraMetaFlags, (buf, off) => {
                for (let i = 0; i < segments.length; i++) {
                    const [pt, hIn, hOut] = segments[i];
                    const o = off + i * 6;
                    buf[o] = pt[0];
                    buf[o + 1] = pt[1];
                    buf[o + 2] = hIn[0];
                    buf[o + 3] = hIn[1];
                    buf[o + 4] = hOut[0];
                    buf[o + 5] = hOut[1];
                }
            });
        };
        // Places the shape of the key in the item, with its curves packed by the
        // function when it is first placed:
        const shapes = new Map();
        const pushInstance = (key, matrix, itemIdx, pack) => {
            let shape = shapes.get(key);
            if (!shape) {
                const start = cubicLen / 4;
                pack();
                shape = { start, end: cubicLen / 4 };
                shapes.set(key, shape);
            }
            const [a, b, c, d, tx, ty] = matrix._values;
            for (let i = shape.start; i < shape.end; i += maxInstanceCurves) {
                const grown = growTypedArray(instF, instLen, instLen + INSTANCE_STRIDE);
                if (grown !== instF) {
                    instF = grown;
                    instU = new Uint32Array(instF.buffer);
                }
                instF[instLen] = a;
                instF[instLen + 1] = c;
                instF[instLen + 2] = tx;
                instF[instLen + 3] = b;
                instF[instLen + 4] = d;
                instF[instLen + 5] = ty;
                instU[instLen + 6] = i;
                instU[instLen + 7] = min(shape.end - i, maxInstanceCurves);
                instU[instLen + 8] = itemIdx;
                instLen += INSTANCE_STRIDE;
            }
        };
        const markClearing = (blendIndex, enclosingRect) => {
            const clearing = isClearingBlend(blendIndex);
            if (clearing && enclosingRect === viewportWorld) {
                this.#hasViewportClearing = true;
            }
            return clearing;
        };
        const pushLayerMarker = (kind, worldRect, opacity, blendIndex, clipSlot, fullRect = false) => {
            const idx = allocSlot(1, 0, 0, 1, 0, 0);
            const off = idx * PAINT_STRIDE;
            paintF.fill(0, off, off + 9);
            paintF[off + 9] = 10;
            paintF[off + 10] = opacity;
            let flags = PAINT_HAS_FILL | ((blendIndex & 31) << PAINT_BLEND_SHIFT);
            flags |= kind === 'push' ? PAINT_PUSH_LAYER : PAINT_POP_LAYER;
            if (fullRect) {
                flags |= PAINT_FULL_RECT;
            }
            paintU[off + 11] = flags >>> 0;
            paintU[off + 12] = clipSlot >>> 0;
            paintU[off + 13] = INVALID_U32;
            paintF.fill(0, off + 14, off + PAINT_STRIDE);
            pushRectQuad(worldRect, idx);
        };
        const pushTexturedQuad = (source, srcW, srcH, localRect, worldMatrix, opacity, blendIndex, clipSlot, enclosingRect, tint = null) => {
            const packIdx = queueAtlasPack(source, srcW, srcH, false);
            if (packIdx >= 0) {
                const localToWorld = worldMatrix.appended(new Matrix()
                    .translate(localRect.x, localRect.y)
                    .scale(localRect.width, localRect.height));
                const worldToLocal = localToWorld.inverted();
                if (worldToLocal) {
                    const texIdx = texEntries.length;
                    texEntries.push({ packIdx, worldToLocal, repeat: false });
                    const [a, b, c, d, tx, ty] = worldMatrix._values;
                    const idx = allocSlot(a, b, c, d, tx, ty);
                    const off = idx * PAINT_STRIDE;
                    paintF[off] = texIdx;
                    paintF[off + 1] = 0;
                    paintF[off + 2] = 0;
                    paintF[off + 3] = tint?.alpha ?? 1;
                    paintF.fill(0, off + 4, off + 9);
                    paintF[off + 9] = 10;
                    paintF[off + 10] = opacity;
                    let flags = (PAINT_HAS_FILL |
                        PAINT_FILL_TEX |
                        ((blendIndex & 31) << PAINT_BLEND_SHIFT));
                    if (tint) {
                        paintF.set(tint._convert('rgb'), off + 4);
                        flags |= PAINT_FILL_TINT;
                    }
                    const clearing = markClearing(blendIndex, enclosingRect);
                    if (clearing) {
                        flags |= PAINT_FULL_RECT;
                    }
                    paintU[off + 11] = flags >>> 0;
                    paintU[off + 12] = clipSlot >>> 0;
                    paintU[off + 13] = INVALID_U32;
                    paintF.fill(0, off + 14, off + PAINT_STRIDE);
                    pushRectQuad(localRect, idx);
                    if (clearing && enclosingRect) {
                        pushBboxAnchor(enclosingRect, worldMatrix, idx);
                    }
                }
            }
        };
        const identity = new Matrix();
        let slotOwner = null;
        let slotOwnerInv = null;
        const symStyles = [];
        const trackSlot = (owner, parentMatrix, worldMatrix, entry) => {
            if (!entry) {
                this.#itemSlots.set(owner, null);
            }
            else if (!slotOwner) {
                this.#itemSlots.set(owner, entry);
            }
            else {
                const existing = this.#itemSlots.get(owner);
                if (existing !== null) {
                    if (slotOwnerInv) {
                        entry.localMatrix = slotOwnerInv.appended(worldMatrix);
                        entry.localParentMatrix = slotOwnerInv.appended(parentMatrix);
                    }
                    if (symStyles.length) {
                        entry.styles = symStyles.slice();
                    }
                    if (Array.isArray(existing)) {
                        existing.push(entry);
                    }
                    else {
                        this.#itemSlots.set(owner, existing ? [existing, entry] : entry);
                    }
                }
            }
        };
        const emitItemGeometry = (item, itemIdx, worldMatrix, hasFill, hasStroke) => {
            const stroke = hasStroke ? item._style._getPaint().stroke : null;
            const hasDashes = hasStrokeDashes(stroke);
            // The placements of a symbol share the geometry of its definition, but
            // dashes follow the style that each gives it:
            if (symStyles.length && !hasDashes && itemIdx !== CUBIC_ITEM_MASK) {
                pushInstance(item, identity, itemIdx, () => emitItemGeometry(item, CUBIC_ITEM_MASK, worldMatrix, true, false));
            }
            else if (hasDashes) {
                const segStart = segLen / 6;
                const paths = getDashedPaths(item);
                for (const path of paths) {
                    pushSubpath(path, itemIdx, hasFill, 0);
                }
                if (!stroke.scaling) {
                    this.#hasUnscaledDashes = true;
                }
                const data = getDashData(paths, stroke, worldMatrix, viewMatrix, hasFill);
                // Segments start at multiples of their size:
                const size = ceil(data.length / 6) * 6;
                ensureSeg(size);
                segBuf.fill(0, segLen, segLen + size);
                segBuf.set(data, segLen);
                const dashes = { start: segLen, length: data.length, segStart };
                segLen += size;
                writeDashes(paintF, paintU, itemIdx * PAINT_STRIDE, stroke, dashes);
                return dashes;
            }
            else if (item instanceof Path) {
                pushPathDirect(item, itemIdx, hasFill);
            }
            else if (item instanceof CompoundPath) {
                for (const child of item._children) {
                    if (child instanceof Path && child._matrix.isIdentity()) {
                        pushPathDirect(child, itemIdx, hasFill);
                    }
                    else {
                        for (const path of child._getPathValues(child._matrix.isIdentity() ? null : child._matrix)) {
                            pushSubpath(path, itemIdx, hasFill, 0);
                        }
                    }
                }
            }
            else if (item instanceof Shape) {
                for (const path of item._getPathValues(null)) {
                    pushSubpath(path, itemIdx, hasFill, 0);
                }
            }
        };
        const emitStrokeAlignmentClip = (item, worldMatrix) => {
            const alignment = getStrokeAlignment(item);
            if (alignment === 'center') {
                return { slot: INVALID_U32, invert: false, widthMult: 1 };
            }
            const [a, b, c, d, tx, ty] = worldMatrix._values;
            const slot = allocSlot(a, b, c, d, tx, ty);
            writeStylePaint(paintF, paintU, slot * PAINT_STRIDE, item._style, {
                opacity: 1,
                clipSlot: INVALID_U32,
                isClip: true,
                isStrokeClip: true
            });
            emitItemGeometry(item, slot, worldMatrix, true, false);
            return { slot, invert: alignment === 'outside', widthMult: 2 };
        };
        const maybeEmitShadow = (item, worldMatrix, opacity, clipSlot, blendIndex, inSymbol) => {
            const { fill, stroke, shadow } = item._style._getPaint();
            if (!shadow) {
                return;
            }
            const { color: shadowColor, offset: rawOffset } = shadow;
            const [ma, mb, mc, md] = worldMatrix._values;
            const worldScale = hypot(ma, mb);
            const offsetX = ma * rawOffset.x + mc * rawOffset.y;
            const offsetY = mb * rawOffset.x + md * rawOffset.y;
            const blur = abs(shadow.blur) * worldScale;
            const hasFill = !!fill;
            const hasStroke = !!stroke;
            // Vector fast path for sharp shadows without fill+stroke overlap; items
            // with both fill and stroke rasterize as one silhouette so translucent
            // shadow alpha does not double in the overlap region:
            if (blur <= 0.1 &&
                !(hasFill && hasStroke) && (item instanceof Path ||
                item instanceof CompoundPath ||
                item instanceof Shape)) {
                if (hasFill || hasStroke) {
                    const [r, g, b] = shadowColor._convert('rgb');
                    const shadowWorld = new Matrix()
                        .translate(offsetX, offsetY)
                        .append(worldMatrix);
                    const align = hasStroke
                        ? emitStrokeAlignmentClip(item, shadowWorld)
                        : { slot: INVALID_U32, invert: false, widthMult: 1 };
                    const [a, b2, c, d, tx, ty] = shadowWorld._values;
                    const idx = allocSlot(a, b2, c, d, tx, ty);
                    const rgba = [
                        r,
                        g,
                        b,
                        shadowColor.alpha
                    ];
                    writeStylePaint(paintF, paintU, idx * PAINT_STRIDE, item._style, {
                        opacity,
                        clipSlot,
                        strokeClipSlot: align.slot,
                        strokeClipInvert: align.invert,
                        blendIndex,
                        strokeWidthMult: align.widthMult,
                        overrideFillColor: hasFill ? rgba : undefined,
                        overrideStrokeColor: hasStroke ? rgba : undefined,
                        overrideHasFill: hasFill,
                        overrideHasStroke: hasStroke
                    });
                    emitItemGeometry(item, idx, shadowWorld, hasFill, hasStroke);
                }
            }
            else {
                this.#hasScaledBitmaps = true;
                this.#maxScaledBitmapCap = max(this.#maxScaledBitmapCap, 2);
                const effScale = clamp(renderScale, 1, 2);
                const shape = getShadowShape(item, worldScale);
                let cached = inSymbol ? undefined : this.#shadowCache.get(item);
                let placement = cached
                    ? getShadowPlacement(cached, shape, worldMatrix, effScale)
                    : null;
                if (!placement) {
                    const bmp = rasterizeShadowBitmap(item, worldMatrix, blur, offsetX, offsetY, effScale, maxTexDim);
                    cached = bmp
                        ? { scale: effScale, matrix: worldMatrix.clone(), shape, bmp }
                        : undefined;
                    placement = new Matrix();
                    if (cached && !inSymbol) {
                        this.#shadowCache.set(item, cached);
                    }
                }
                if (cached) {
                    const { bmp } = cached;
                    pushTexturedQuad(bmp.canvas, bmp.pixelW, bmp.pixelH, bmp.bounds, placement, opacity, blendIndex, clipSlot, null, shadowColor);
                }
            }
        };
        const pushDrawable = (item, parentMatrix, worldMatrix, opacity, blendIndex, clipSlot, isClip, inSymbol, inIsolated, enclosingRect) => {
            const owner = slotOwner ?? item;
            // Clips fill their geometry, with no paint of their own:
            const paint = item._style._getPaint();
            const fill = isClip ? null : paint.fill;
            const stroke = isClip ? null : paint.stroke;
            const hasFill = isClip || !!fill;
            const hasStroke = !!stroke;
            if (!hasFill && !hasStroke) {
                if (slotOwner) {
                    this.#itemSlots.set(slotOwner, null);
                }
                return INVALID_U32;
            }
            const effOpacity = isClip ? 1 : opacity;
            const effBlend = isClip ? 0 : blendIndex;
            const clearing = !isClip && markClearing(effBlend, enclosingRect);
            const needsItemIsolation = (!isClip &&
                !item._canComposite() &&
                (effOpacity < 1 || effBlend !== 0));
            if (!isClip) {
                maybeEmitShadow(item, worldMatrix, effOpacity, clipSlot, effBlend, inSymbol);
            }
            const align = hasStroke && !isClip
                ? emitStrokeAlignmentClip(item, worldMatrix)
                : { slot: INVALID_U32, invert: false, widthMult: 1 };
            let isoRect = null;
            if (needsItemIsolation) {
                const bounds = item.getBounds({ internal: true, stroke: true });
                const worldRect = worldMatrix._transformBounds(bounds).expand(16);
                isoRect =
                    clearing && enclosingRect ? enclosingRect.unite(worldRect) : worldRect;
                pushLayerMarker('push', isoRect, 1, 0, INVALID_U32, clearing);
            }
            const fillRef = addPaintRef(item, fill, parentMatrix, worldMatrix);
            const strokeRef = addPaintRef(item, stroke?.color, parentMatrix, worldMatrix);
            const paintAsDot = (!isClip &&
                !inIsolated &&
                !needsItemIsolation &&
                !clearing &&
                effBlend === 0 &&
                clipSlot === INVALID_U32 &&
                align.slot === INVALID_U32 &&
                !fillRef &&
                !strokeRef &&
                !hasStrokeDashes(stroke) &&
                !paint.shadow && (item instanceof Path && item._segments.length >= 2 ||
                item instanceof CompoundPath && item._children.length > 0 ||
                item instanceof Shape));
            const [a, b, c, d, tx, ty] = worldMatrix._values;
            const itemIdx = allocSlot(a, b, c, d, tx, ty);
            const itemClip = needsItemIsolation ? INVALID_U32 : clipSlot;
            const itemFullRect = clearing && !needsItemIsolation;
            writeStylePaint(paintF, paintU, itemIdx * PAINT_STRIDE, item._style, {
                opacity: needsItemIsolation ? 1 : effOpacity,
                clipSlot: itemClip,
                strokeClipSlot: align.slot,
                strokeClipInvert: align.invert,
                isClip,
                blendIndex: needsItemIsolation ? 0 : effBlend,
                fillRef,
                strokeRef,
                strokeWidthMult: align.widthMult,
                fullRect: itemFullRect,
                paintAsDot
            });
            if (paintAsDot) {
                const off = itemIdx * PAINT_STRIDE + 14;
                writeDotMetrics(paintF, off, item, hasFill, hasStroke);
            }
            const segStart = segLen / 6;
            const dashes = emitItemGeometry(item, itemIdx, worldMatrix, hasFill, hasStroke);
            const isOpenWithFill = item instanceof Path && !item._closed && hasFill;
            // The segments of symbol definitions and text outlines aren't patched:
            const hasSegs = (!slotOwner &&
                !dashes &&
                item instanceof Path &&
                item._segments.length >= 2);
            trackSlot(owner, parentMatrix, worldMatrix, (inIsolated ||
                isClip ||
                needsItemIsolation ||
                clearing ||
                isOpenWithFill ||
                align.slot !== INVALID_U32 ||
                !!paint.shadow ||
                !matchesColorRef(fill, fillRef) ||
                !matchesColorRef(stroke?.color, strokeRef))
                ? null
                : {
                    slot: itemIdx,
                    target: item,
                    style: item._style,
                    clipSlot,
                    hasFill,
                    hasStroke,
                    fillRef,
                    strokeRef,
                    segStart: hasSegs ? segStart : undefined,
                    segCount: hasSegs ? item._segments.length : 0,
                    isClosed: item instanceof Path ? item._closed : true,
                    paintAsDot,
                    dashes
                });
            if (itemFullRect && enclosingRect) {
                pushBboxAnchor(enclosingRect, worldMatrix, itemIdx);
            }
            if (needsItemIsolation && isoRect) {
                pushLayerMarker('pop', isoRect, effOpacity, effBlend, clipSlot, clearing);
            }
            return itemIdx;
        };
        // Draws the letters of the outline as one item, so that they don't blend
        // with each other where they overlap:
        const pushGlyphs = (text, { style, glyphs, fillOnly }, parentMatrix, worldMatrix, clipSlot, inIsolated) => {
            const owner = slotOwner ?? text;
            const paint = style._getPaint();
            const { fill } = paint;
            const stroke = fillOnly ? null : paint.stroke;
            const fillRef = addPaintRef(text, fill, parentMatrix, worldMatrix);
            const strokeRef = addPaintRef(text, stroke?.color, parentMatrix, worldMatrix);
            const [a, b, c, d, tx, ty] = worldMatrix._values;
            const itemIdx = allocSlot(a, b, c, d, tx, ty);
            writeStylePaint(paintF, paintU, itemIdx * PAINT_STRIDE, style, {
                opacity: 1,
                clipSlot,
                fillRef,
                strokeRef,
                overrideHasStroke: !fillOnly
            });
            for (const { outline, matrix } of glyphs) {
                pushInstance(outline, matrix, itemIdx, () => {
                    for (const path of outline) {
                        pushSubpath(path, CUBIC_ITEM_MASK, true, 0);
                    }
                });
            }
            trackSlot(owner, parentMatrix, worldMatrix, (inIsolated ||
                !!paint.shadow ||
                !matchesColorRef(fill, fillRef) ||
                !matchesColorRef(stroke?.color, strokeRef))
                ? null
                : {
                    slot: itemIdx,
                    target: text,
                    style,
                    clipSlot,
                    hasFill: !!fill,
                    hasStroke: !!stroke,
                    fillRef,
                    strokeRef,
                    fillOnly,
                    runCount: text._story._runs.length,
                    hasUnderline: !!style.underline,
                    hasStrikethrough: !!style.strikethrough
                });
        };
        const maybeIsolate = (isolate, boundsItem, worldMatrix, opacity, blendIndex, clipSlot, enclosingRect, body) => {
            if (isolate) {
                const clearing = markClearing(blendIndex, enclosingRect);
                const bounds = boundsItem.getBounds({
                    internal: true,
                    stroke: true,
                    shadow: true
                });
                const rawRect = worldMatrix._transformBounds(bounds).expand(16);
                const worldRect = clearing && enclosingRect ? enclosingRect.unite(rawRect) : rawRect;
                pushLayerMarker('push', worldRect, 1, 0, INVALID_U32, clearing);
                body(INVALID_U32, worldRect);
                pushLayerMarker('pop', worldRect, opacity, blendIndex, clipSlot, clearing);
            }
            else {
                body(clipSlot, enclosingRect);
            }
        };
        const walk = (item, parentMatrix, clipSlot, placementKey, inIsolated, enclosingRect) => {
            const inSymbol = placementKey.length > 0;
            const owner = slotOwner ?? item;
            const opacity = clamp(item._opacity, 0, 1);
            if (!item._visible || opacity === 0) {
                if (slotOwner) {
                    this.#itemSlots.set(slotOwner, null);
                }
                return;
            }
            const matrix = item._matrix;
            const worldMatrix = matrix.isIdentity()
                ? parentMatrix
                : parentMatrix.isIdentity()
                    ? matrix
                    : parentMatrix.appended(matrix);
            if (!worldMatrix.isInvertible()) {
                this.#itemSlots.set(owner, null);
                return;
            }
            if (preventedItems?.has(item)) {
                this.#itemSlots.set(owner, null);
                return;
            }
            const blendIndex = BLEND_MODE_INDEX[item._blendMode] ?? 0;
            const hasBlendOrAlpha = opacity < 1 || blendIndex !== 0;
            if (item._hasEffects()) {
                this.#hasEffects = true;
                const effectMatrix = viewMatrix
                    ? viewMatrix.appended(worldMatrix)
                    : worldMatrix;
                const output = item._getEffectOutput(effectMatrix);
                if (output) {
                    this.#itemSlots.set(owner, null);
                    maybeIsolate(hasBlendOrAlpha, output, worldMatrix, opacity, blendIndex, clipSlot, enclosingRect, (nextClip, nextEnclosing) => walk(output, worldMatrix, nextClip, placementKey, true, nextEnclosing));
                    return;
                }
            }
            if (item instanceof Group) {
                const clipItem = item._getClipItem();
                const needsIso = (item._children.length > 0 &&
                    (item._isolated || hasBlendOrAlpha));
                const childIso = inIsolated || needsIso;
                if (clipItem || childIso) {
                    this.#itemSlots.set(item, null);
                    if (slotOwner) {
                        this.#itemSlots.set(slotOwner, null);
                    }
                }
                let nextClip = needsIso ? INVALID_U32 : clipSlot;
                if (clipItem && clipItem._visible) {
                    const clipWorld = clipItem._matrix.isIdentity()
                        ? worldMatrix
                        : worldMatrix.appended(clipItem._matrix);
                    if (clipItem instanceof Path ||
                        clipItem instanceof CompoundPath ||
                        clipItem instanceof Shape) {
                        nextClip = pushDrawable(clipItem, worldMatrix, clipWorld, 1, 0, nextClip, true, inSymbol, true, enclosingRect);
                    }
                }
                maybeIsolate(needsIso, item, worldMatrix, opacity, blendIndex, clipSlot, enclosingRect, (_isoClip, nextEnclosing) => {
                    for (const child of item._children) {
                        if (child !== clipItem) {
                            walk(child, worldMatrix, nextClip, placementKey, childIso, nextEnclosing);
                        }
                    }
                });
            }
            else if (item instanceof SymbolItem) {
                const defItem = item._definition?._item;
                if (defItem) {
                    const childIso = inIsolated || hasBlendOrAlpha;
                    if (childIso || !isSimpleSolidPaint(item._style._getPaint())) {
                        this.#itemSlots.set(owner, null);
                    }
                    const nextKey = placementKey
                        ? `${placementKey}/${item._id}`
                        : String(item._id);
                    const prevOwner = slotOwner;
                    const prevInv = slotOwnerInv;
                    if (!slotOwner) {
                        slotOwner = item;
                        slotOwnerInv = worldMatrix.inverted();
                    }
                    symStyles.push(item._style);
                    try {
                        maybeIsolate(hasBlendOrAlpha, item, worldMatrix, opacity, blendIndex, clipSlot, enclosingRect, (nextClip, nextEnclosing) => withInheritedStyle(item._style, () => walk(defItem, worldMatrix, nextClip, nextKey, childIso, nextEnclosing)));
                    }
                    finally {
                        symStyles.pop();
                        slotOwner = prevOwner;
                        slotOwnerInv = prevInv;
                    }
                }
                else if (slotOwner) {
                    this.#itemSlots.set(slotOwner, null);
                }
            }
            else if (item instanceof Raster || item instanceof TextItem) {
                let source = null;
                let srcW = 0;
                let srcH = 0;
                let localRect = null;
                let tint = null;
                if (item instanceof Raster) {
                    this.#itemSlots.set(owner, null);
                    const element = getRasterElement(item);
                    srcW =
                        element && 'naturalWidth' in element && element.naturalWidth
                            ? element.naturalWidth
                            : element?.width ?? 0;
                    srcH =
                        element && 'naturalHeight' in element && element.naturalHeight
                            ? element.naturalHeight
                            : element?.height ?? 0;
                    if (element && srcW > 0 && srcH > 0) {
                        const { width, height } = item._size;
                        source = element;
                        localRect = new Rectangle(-width / 2, -height / 2, width, height);
                    }
                }
                else {
                    // Letters with known outlines draw as paths, sharp at any zoom, and
                    // only the others as a bitmap:
                    const outlines = item._getOutlines();
                    const isOutlined = item._isOutlined();
                    const childIso = inIsolated || hasBlendOrAlpha;
                    if (!isOutlined || childIso) {
                        this.#itemSlots.set(owner, null);
                    }
                    if (outlines.length) {
                        const prevOwner = slotOwner;
                        if (!slotOwner) {
                            slotOwner = item;
                        }
                        maybeIsolate(hasBlendOrAlpha, item, worldMatrix, opacity, blendIndex, clipSlot, enclosingRect, (nextClip, nextEnclosing) => {
                            for (const outline of outlines) {
                                if (canPlaceGlyphs(outline)) {
                                    pushGlyphs(item, outline, parentMatrix, worldMatrix, nextClip, childIso);
                                }
                                else {
                                    // Outlines drawn as paths copy their style, so repainting
                                    // or changing bars on the text can't patch them in place:
                                    this.#itemSlots.set(owner, null);
                                    if (!outline.path) {
                                        outline.path = createOutlinePath(outline, item);
                                        // Share the text's matrix, as gradients and patterns
                                        // are placed in the coordinates of its parent:
                                        outline.path._matrix = item._matrix;
                                    }
                                    walk(outline.path, parentMatrix, nextClip, placementKey, childIso, nextEnclosing);
                                }
                            }
                        });
                        slotOwner = prevOwner;
                    }
                    const bounds = item.getBounds({ internal: true, stroke: true });
                    if (!isOutlined && bounds.width > 0 && bounds.height > 0) {
                        this.#hasScaledBitmaps = true;
                        const whole = bounds.expand(4);
                        const itemScale = hypot(worldMatrix._values[0], worldMatrix._values[1]);
                        const maxTile = maxTexDim - 4;
                        const wantedScale = renderScale * itemScale;
                        textPixels += whole.width * whole.height * wantedScale ** 2;
                        this.#isTextTooLarge ||= (!!viewportWorld && (textPixels > MAX_TEXT_PIXELS ||
                            max(whole.width, whole.height) * wantedScale > maxTile));
                        this.#maxScaledBitmapCap = Infinity;
                        const area = this.#textArea;
                        const worldToItem = area && worldMatrix.inverted();
                        const rect = worldToItem
                            ? whole.intersect(worldToItem._transformBounds(area))
                            : whole;
                        const effScale = min(wantedScale, max(maxTile / max(rect.width, rect.height, 1), 1));
                        let byPlacement = this.#textCache.get(item);
                        if (!byPlacement) {
                            byPlacement = new Map();
                            this.#textCache.set(item, byPlacement);
                        }
                        const paint = getTextPaint(item);
                        let text = byPlacement.get(placementKey);
                        if (text &&
                            text.bounds.equals(rect) &&
                            isScaleFresh(text.scale, effScale) &&
                            canDrawText(text, paint)) {
                            if (text.paint && !paint.color.equals(text.paint.color)) {
                                // The alpha is part of what is drawn:
                                tint = paint.color.clone();
                                tint.alpha = 1;
                            }
                        }
                        else {
                            text = {
                                item,
                                styles: symStyles.slice(),
                                bounds: rect,
                                scale: effScale,
                                width: max(1, ceil(rect.width * effScale)),
                                height: max(1, ceil(rect.height * effScale)),
                                paint
                            };
                            byPlacement.set(placementKey, text);
                        }
                        if (item._story._content && rect.width > 0 && rect.height > 0) {
                            source = text;
                            srcW = text.width;
                            srcH = text.height;
                            localRect = rect;
                            texts.set(text, paint);
                        }
                    }
                }
                if (source && localRect) {
                    maybeEmitShadow(item, worldMatrix, opacity, clipSlot, blendIndex, inSymbol);
                    pushTexturedQuad(source, srcW, srcH, localRect, worldMatrix, opacity, blendIndex, clipSlot, enclosingRect, tint);
                }
            }
            else if (item instanceof Path ||
                item instanceof CompoundPath ||
                item instanceof Shape) {
                pushDrawable(item, parentMatrix, worldMatrix, opacity, blendIndex, clipSlot, false, inSymbol, inIsolated, enclosingRect);
            }
        };
        for (const layer of project._children) {
            walk(layer, identity, INVALID_U32, '', false, viewportWorld);
        }
        if (viewportWorld && this.#isTextTooLarge !== !!this.#textArea) {
            return null;
        }
        this.#slotCount = itemCount;
        const cubicCount = cubicLen / 4;
        const segs = segBuf.slice(0, segLen);
        const cubics = cubicBuf.slice(0, cubicLen);
        const instances = instF.buffer.slice(0, instLen * 4);
        const transforms = trBuf.slice(0, trLen);
        const paints = paintBuf.slice(0, max(itemCount, 1) * PAINT_BYTES);
        const gradientCount = gradLen / 12;
        const gradients = gradF.buffer.slice(0, max(gradientCount, 1) * 48);
        const gradStops = gradStopBuf.slice(0, max(gradStopLen, 8));
        this.#textShare = 1;
        if (sendAtOnce && !this.#isRedrawnOnMove) {
            // Draw text as coarse as needed to send it at once, with the gaps that
            // the atlas leaves between tiles:
            const packs = pendingPacks.filter(({ source }) => 'item' in source);
            const pixels = packs.reduce((sum, { srcW, srcH }) => sum + (srcW + 3) * (srcH + 3), 0);
            const share = sqrt(MAX_ROWS_PIXELS / pixels);
            if (share < 1 && !isScaleFresh(share, 1)) {
                this.#textShare = share;
                for (const pack of packs) {
                    // Draw a copy, to keep the cached text for when it is sharp again:
                    pack.source = { ...pack.source };
                    pack.srcW = max(1, ceil(pack.srcW * share));
                    pack.srcH = max(1, ceil(pack.srcH * share));
                }
            }
        }
        // Reuse existing atlas contents and skip GPU upload whenever the sequence
        // of packed sources is identical to the previous frame:
        let atlasChanged = (this.#atlasDirty ||
            pendingPacks.length !== this.#lastAtlasPacks.length);
        if (!atlasChanged) {
            for (let i = 0; i < pendingPacks.length; i++) {
                const cur = pendingPacks[i];
                const prev = this.#lastAtlasPacks[i];
                if (cur.source !== prev.source ||
                    cur.srcW !== prev.srcW ||
                    cur.srcH !== prev.srcH ||
                    cur.repeat !== prev.repeat) {
                    atlasChanged = true;
                    break;
                }
            }
        }
        if (atlasChanged) {
            this.#lastAtlasPacks = pendingPacks;
            this.#lastAtlasUvs = this.#atlas
                .packAll(pendingPacks)
                .map(region => (region ? this.#atlas.normalizeRegion(region) : null));
            this.#atlasDirty = false;
            // All text is drawn again, in its present colors:
            for (const [text, paint] of texts) {
                text.paint = paint;
            }
        }
        const texCount = texEntries.length;
        const texInfos = new Float32Array(max(texCount, 1) * 12);
        for (let i = 0; i < texCount; i++) {
            const entry = texEntries[i];
            const uv = this.#lastAtlasUvs[entry.packIdx];
            if (uv) {
                writeTexInfo(texInfos, i * 12, uv, entry.worldToLocal, entry.repeat);
            }
        }
        return {
            segs,
            cubics,
            instances,
            transforms,
            paints,
            gradients,
            gradStops,
            texInfos,
            hasNewAtlas: atlasChanged && this.#atlas.dirty,
            atlasCanvas: null,
            atlasWidth: this.#atlas.width,
            atlasHeight: this.#atlas.height,
            atlasUsedWidth: this.#atlas.usedWidth,
            atlasUsedHeight: this.#atlas.usedHeight,
            itemCount,
            cubicCount,
            instanceCount: instLen / INSTANCE_STRIDE,
            gradientCount,
            stopCount: gradStopLen / 8,
            texCount
        };
    }
}
function writePathSegments(dest, offset, segments) {
    for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const o = offset + i * 6;
        dest[o] = seg._point._x;
        dest[o + 1] = seg._point._y;
        dest[o + 2] = seg._handleIn._x;
        dest[o + 3] = seg._handleIn._y;
        dest[o + 4] = seg._handleOut._x;
        dest[o + 5] = seg._handleOut._y;
    }
}
function isSimpleSolidPaint({ fill, stroke, shadow }) {
    return (!shadow &&
        fill?._isSolid() !== false &&
        stroke?.color._isSolid() !== false);
}
// Returns whether the glyphs of the outline can be placed as they are, or need
// their path for dashes, shadows and aligned strokes:
function canPlaceGlyphs({ style }) {
    const paint = style._getPaint();
    return (!paint.shadow &&
        !paint.stroke?.dashArray &&
        style.strokeAlignment === 'center');
}
function writeGradient(gradF, gradU, off, item, color, parentMatrix, stopStart, stopCount) {
    gradU[off + 6] = stopStart;
    gradU[off + 7] = stopCount;
    if (color.type === 'freeform') {
        // The matrix from the project to the item's parent, where the points are:
        const inverse = parentMatrix.inverted();
        gradF.set(inverse?._values ?? [0, 0, 0, 0, 0, 0], off);
        gradU[off + 8] = GRADIENT_FREEFORM;
    }
    else {
        const [gradient, o, d, highlight, aspect] = color
            ._toPaint(item)
            ._getCanvasComponents(null, parentMatrix.isIdentity() ? null : parentMatrix);
        const h = highlight ?? o;
        gradF.set([o.x, o.y, d.x, d.y, h.x, h.y], off);
        gradU[off + 8] = gradient.radial ? GRADIENT_RADIAL : GRADIENT_LINEAR;
        gradF[off + 9] = aspect ?? 1;
    }
}
// Writes the stops of a gradient, or the sources of a freeform one:
function writeGradientStops(dest, off, color, sources) {
    if (sources) {
        dest.set(sources, off);
    }
    else {
        const { stops } = color.gradient;
        for (let s = 0; s < stops.length; s++) {
            const stop = stops[s];
            const stopColor = stop.color;
            const o = off + s * 8;
            if (stopColor.type === 'rgb') {
                dest[o] = stopColor.red;
                dest[o + 1] = stopColor.green;
                dest[o + 2] = stopColor.blue;
            }
            else {
                const [r, g, b] = stopColor._convert('rgb');
                dest[o] = r;
                dest[o + 1] = g;
                dest[o + 2] = b;
            }
            dest[o + 3] = stopColor.alpha;
            dest[o + 4] = (stop.offset ??
                (stops.length > 1 ? s / (stops.length - 1) : 0));
        }
    }
}
// Returns the numbers that freeform gradients are mixed from in the shader,
// which take the place of stops, and `null` for other colors:
function getSources(item, color) {
    return color?.type === 'freeform' ? color._getFreeformSources(item) : null;
}
function getPatternWorldToLocal(color, parentMatrix, bounds) {
    return parentMatrix
        .appended(color.matrix ?? new Matrix())
        .append(new Matrix()
        .translate(bounds.point)
        .scale(bounds.width, bounds.height))
        .inverted();
}
function writeTexInfo(dest, off, uv, worldToLocal, repeat) {
    const [a, b, c, d, tx, ty] = worldToLocal._values;
    dest[off] = uv[0];
    dest[off + 1] = uv[1];
    dest[off + 2] = uv[2];
    dest[off + 3] = uv[3];
    dest[off + 4] = a;
    dest[off + 5] = c;
    dest[off + 6] = tx;
    dest[off + 7] = repeat ? 1 : 0;
    dest[off + 8] = b;
    dest[off + 9] = d;
    dest[off + 10] = ty;
    dest[off + 11] = 0;
}
function matchesColorRef(color, ref) {
    return !ref
        ? color?._isSolid() !== false
        : ref.kind === 'gradient'
            ? color?.type === 'freeform' ||
                color?.gradient?.stops.length === ref.stopCount
            : color?.type === 'pattern' && color.pattern === ref.pattern;
}
function patchSlotPaint(entry, parentMatrix, worldMatrix, renderScale, viewMatrix, hasPaint, atlasUvs, patches) {
    const push = (buf, offsetBytes, data) => patches.push({ buf, offsetBytes, data });
    const apply = () => {
        const { target, style } = entry;
        const paint = style._getPaint();
        const strokeColor = entry.fillOnly ? null : paint.stroke?.color;
        const { dashes } = entry;
        if (hasPaint) {
            if (paint.shadow ||
                !!paint.fill !== entry.hasFill ||
                !!strokeColor !== entry.hasStroke ||
                !matchesColorRef(paint.fill, entry.fillRef) ||
                !matchesColorRef(strokeColor, entry.strokeRef) ||
                hasStrokeDashes(paint.stroke) !== !!dashes ||
                dashes && getStrokeAlignment(target) !== 'center' || (target instanceof TextItem && (target._story._runs.length !== entry.runCount ||
                !!style.underline !== entry.hasUnderline ||
                !!style.strikethrough !== entry.hasStrikethrough))) {
                return false;
            }
            // Patch only the first 14 words (56 bytes) so dot metrics at 14..19 stay
            // intact while preserving PAINT_AS_DOT in flags. Dashes are written anew:
            const buf = new ArrayBuffer(dashes ? PAINT_BYTES : 56);
            const paintF = new Float32Array(buf);
            const paintU = new Uint32Array(buf);
            writeStylePaint(paintF, paintU, 0, style, {
                opacity: clamp(target._opacity, 0, 1),
                clipSlot: entry.clipSlot,
                blendIndex: BLEND_MODE_INDEX[target._blendMode] ?? 0,
                fillRef: entry.fillRef,
                strokeRef: entry.strokeRef,
                paintAsDot: entry.paintAsDot,
                overrideHasStroke: !entry.fillOnly
            });
            if (dashes) {
                writeDashes(paintF, paintU, 0, paint.stroke, dashes);
            }
            push('paints', entry.slot * PAINT_BYTES, paintU);
        }
        // Moving an item leaves dashes that scale with it as they are:
        if (dashes && (hasPaint || !paint.stroke.scaling)) {
            const data = getDashData(getDashedPaths(target), paint.stroke, worldMatrix, viewMatrix, entry.hasFill);
            if (data.length !== dashes.length) {
                return false;
            }
            push('segs', dashes.start * 4, new Float32Array(data));
        }
        for (const [ref, color] of [
            [entry.fillRef, paint.fill],
            [entry.strokeRef, strokeColor]
        ]) {
            if (ref) {
                if (ref.kind === 'gradient') {
                    const buf = new ArrayBuffer(48);
                    const gradF = new Float32Array(buf);
                    const gradU = new Uint32Array(buf);
                    writeGradient(gradF, gradU, 0, target, color, parentMatrix, ref.stopStart, ref.stopCount);
                    push('gradients', ref.idx * 48, gradU);
                    // The points of freeform gradients move along with their item:
                    const sources = getSources(target, color);
                    if (hasPaint || sources) {
                        if (sources && sources.length !== ref.stopCount * 8) {
                            return false;
                        }
                        const stops = new Float32Array(ref.stopCount * 8);
                        writeGradientStops(stops, 0, color, sources);
                        push('gradStops', ref.stopStart * 32, stops);
                    }
                }
                else {
                    const [a, b] = worldMatrix._values;
                    const nextScale = clamp(max(renderScale, 1) * hypot(a, b), 1, ref.maxScale);
                    const uv = atlasUvs[ref.packIdx];
                    const worldToLocal = uv
                        ? getPatternWorldToLocal(color, parentMatrix, ref.bounds)
                        : null;
                    if (!uv ||
                        !worldToLocal ||
                        !isScaleFresh(ref.scale, nextScale) ||
                        ref.pattern._getTileCanvas(ref.scale)?.canvas !== ref.canvas) {
                        return false;
                    }
                    const data = new Float32Array(12);
                    writeTexInfo(data, 0, uv, worldToLocal, true);
                    push('texInfos', ref.idx * 48, data);
                }
            }
        }
        return true;
    };
    return entry.styles ? withInheritedStyles(entry.styles, apply) : apply();
}
function getShadowShape(item, worldScale) {
    const { fill, fillRule, paintOrder, stroke, shadow } = item._style._getPaint();
    const geometry = [];
    let originX = 0;
    let originY = 0;
    const isPath = (item instanceof Path ||
        item instanceof CompoundPath ||
        item instanceof Shape);
    if (isPath) {
        for (const path of item._getPathValues(null)) {
            const segments = getPathSegments(path);
            if (!geometry.length && segments.length) {
                ;
                [originX, originY] = segments[0][0];
            }
            geometry.push(segments.length, path.closed ? 1 : 0);
            for (const [[x, y], handleIn, handleOut] of segments) {
                geometry.push(x - originX, y - originY, ...handleIn, ...handleOut);
            }
        }
    }
    const isComplete = (isPath &&
        fill?._isSolid() !== false &&
        stroke?.color._isSolid() !== false);
    return {
        style: JSON.stringify([
            isComplete,
            shadow.blur,
            shadow.offset.x,
            shadow.offset.y,
            fill?.alpha,
            fillRule,
            paintOrder,
            getStrokeAlignment(item),
            stroke && {
                ...stroke,
                color: stroke.color.alpha,
                scaling: stroke.scaling || worldScale
            }
        ]),
        geometry,
        originX,
        originY,
        isComplete
    };
}
// Returns the matrix that places the shadow where its item is now, or null if
// it needs to be drawn again. Blurs look the same when they are rotated:
function getShadowPlacement({ scale, matrix, shape }, { style, geometry, originX, originY }, worldMatrix, targetScale) {
    if (style === shape.style &&
        geometry.length === shape.geometry.length &&
        geometry.every((value, i) => abs(value - shape.geometry[i]) <= GEOMETRIC_EPSILON)) {
        const placement = worldMatrix
            .clone()
            .translate(originX - shape.originX, originY - shape.originY)
            .append(matrix.inverted());
        const [a, b] = placement._values;
        if (isEvenlyScaled(placement) &&
            isScaleFresh(scale, targetScale * hypot(a, b))) {
            return placement;
        }
    }
    return null;
}
// Returns the paint of text that is filled in a single color, or null:
function getTextPaint(item) {
    const styles = item
        ._getLayout()
        .flatMap(({ pieces }) => pieces.map(({ style }) => style));
    const color = styles[0]?._getPaint().fill;
    return (color?._isSolid() &&
        styles.every(style => {
            const { fill, stroke } = style._getPaint();
            return !stroke && color.equals(fill);
        }))
        ? {
            color: color.clone(),
            style: JSON.stringify([
                color.alpha,
                styles.map(style => [style.underline, style.strikethrough])
            ])
        }
        : null;
}
// Returns whether the cached text can be drawn with the given paint. Letters can
// have colors of their own, such as emoji, which is only looked up once the
// color changes, as reading pixels is slow:
function canDrawText(cached, paint) {
    return (!cached.paint ||
        !!paint && paint.style === cached.paint.style && (paint.color.equals(cached.paint.color) ||
            (cached.isTintable ??= hasSingleColor(cached, cached.width, cached.height, paint.color))));
}
// Returns the area around the view in which text is drawn, which stays the same
// until the view leaves it or gets much smaller, to keep the bitmaps:
function getTextArea(view, area) {
    return area?.contains(view) && area.width < view.width * 2
        ? area
        : expandView(view, TEXT_MARGIN);
}
function expandView(view, margin) {
    return view.expand(view.width * margin * 2, view.height * margin * 2);
}
function getScale({ _values: [a, b] }) {
    return hypot(a, b);
}
// Returns how many times larger one scale is than the other:
function getFactor(scale1, scale2) {
    return max(scale1 / scale2, scale2 / scale1);
}
function isScaleFresh(cachedScale, targetScale) {
    return cachedScale >= targetScale * 0.74 && cachedScale <= targetScale * 1.35;
}
function growTypedArray(buf, len, need) {
    if (need <= buf.length) {
        return buf;
    }
    let cap = buf.length * 2;
    while (cap < need) {
        cap *= 2;
    }
    const next = new buf.constructor(cap);
    next.set(buf.subarray(0, len));
    return next;
}
function getRasterElement(raster) {
    try {
        return raster.element;
    }
    catch {
        return null;
    }
}
function writeColorSlot(paintF, off, color, active, texIdx, gradIdx, override) {
    if (override) {
        paintF[off] = override[0];
        paintF[off + 1] = override[1];
        paintF[off + 2] = override[2];
        paintF[off + 3] = override[3];
    }
    else if (texIdx >= 0 || gradIdx >= 0) {
        paintF[off] = texIdx >= 0 ? texIdx : gradIdx;
        paintF[off + 1] = 0;
        paintF[off + 2] = 0;
        paintF[off + 3] = color?.alpha ?? 1;
    }
    else if (active &&
        color &&
        color.alpha > 0 &&
        color._isSolid()) {
        if (color.type === 'rgb') {
            paintF[off] = color.red;
            paintF[off + 1] = color.green;
            paintF[off + 2] = color.blue;
        }
        else {
            const [r, g, b] = color._convert('rgb');
            paintF[off] = r;
            paintF[off + 1] = g;
            paintF[off + 2] = b;
        }
        paintF[off + 3] = color.alpha;
    }
    else {
        paintF[off] = 0;
        paintF[off + 1] = 0;
        paintF[off + 2] = 0;
        paintF[off + 3] = 0;
    }
}
function writeStylePaint(paintF, paintU, off, style, opts) {
    const { fill, fillRule, paintOrder, stroke } = style._getPaint();
    const { fillRef, strokeRef } = opts;
    const isClip = !!opts.isClip;
    const fillGradIdx = fillRef?.kind === 'gradient' ? fillRef.idx : -1;
    const strokeGradIdx = strokeRef?.kind === 'gradient' ? strokeRef.idx : -1;
    const fillTexIdx = fillRef?.kind === 'pattern' ? fillRef.idx : -1;
    const strokeTexIdx = strokeRef?.kind === 'pattern' ? strokeRef.idx : -1;
    const hasFill = opts.overrideHasFill !== false && (isClip || !!fill);
    const hasStroke = !isClip && opts.overrideHasStroke !== false && !!stroke;
    const strokeWidth = hasStroke
        ? stroke.width * (opts.strokeWidthMult ?? 1)
        : 0;
    writeColorSlot(paintF, off, fill, hasFill, fillTexIdx, fillGradIdx, opts.overrideFillColor);
    writeColorSlot(paintF, off + 4, stroke?.color ?? null, hasStroke, strokeTexIdx, strokeGradIdx, opts.overrideStrokeColor);
    const cap = stroke ? CAP_INDEX[stroke.cap] ?? 0 : 0;
    const join = stroke ? JOIN_INDEX[stroke.join] ?? 0 : 0;
    let flags = 0;
    if (fillRule === 'evenodd') {
        flags |= PAINT_EVEN_ODD;
    }
    if (hasFill) {
        flags |= PAINT_HAS_FILL;
    }
    if (hasStroke) {
        flags |= PAINT_HAS_STROKE;
    }
    if (stroke?.scaling !== false) {
        flags |= PAINT_STROKE_SCALING;
    }
    if (paintOrder === 'stroke') {
        flags |= PAINT_STROKE_FIRST;
    }
    flags |= (cap & 3) << PAINT_CAP_SHIFT;
    flags |= (join & 3) << PAINT_JOIN_SHIFT;
    if (fillGradIdx >= 0) {
        flags |= PAINT_FILL_GRAD;
    }
    if (strokeGradIdx >= 0) {
        flags |= PAINT_STROKE_GRAD;
    }
    if (fillTexIdx >= 0) {
        flags |= PAINT_FILL_TEX;
    }
    if (strokeTexIdx >= 0) {
        flags |= PAINT_STROKE_TEX;
    }
    flags |= ((opts.blendIndex ?? 0) & 31) << PAINT_BLEND_SHIFT;
    if (isClip) {
        flags |= PAINT_IS_CLIP;
    }
    if (opts.isStrokeClip) {
        flags |= PAINT_IS_STROKE_CLIP;
    }
    if (opts.strokeClipInvert) {
        flags |= PAINT_STROKE_CLIP_INVERT;
    }
    if (opts.fullRect) {
        flags |= PAINT_FULL_RECT;
    }
    if (opts.paintAsDot) {
        flags |= PAINT_AS_DOT;
    }
    paintF[off + 8] = strokeWidth;
    paintF[off + 9] = stroke?.miterLimit ?? 10;
    paintF[off + 10] = opts.opacity;
    paintU[off + 11] = flags >>> 0;
    paintU[off + 12] = opts.clipSlot >>> 0;
    paintU[off + 13] = (opts.strokeClipSlot ?? INVALID_U32) >>> 0;
    // The metrics of dots, see writeDotMetrics():
    paintF.fill(0, off + 14, off + PAINT_STRIDE);
}
function getFastPathLength(path) {
    if (path._length != null) {
        return path._length;
    }
    const segments = path._segments;
    const n = segments.length;
    if (n < 2) {
        return 0;
    }
    let len = 0;
    const count = path._closed ? n : n - 1;
    for (let i = 0; i < count; i++) {
        len += getCurveLength(getCurveValues(segments[i], segments[(i + 1) % n]));
    }
    return len;
}
function writeDotMetrics(dest, off, item, hasFill, hasStroke) {
    let fillArea = 0;
    let pathLength = 0;
    let cx = 0;
    let cy = 0;
    let hx = 0;
    let hy = 0;
    if (item instanceof Shape) {
        const w = abs(item._size.width);
        const h = abs(item._size.height);
        hx = w * 0.5;
        hy = h * 0.5;
        if (item._type === 'circle') {
            const r = hx;
            if (hasFill) {
                fillArea = PI * r * r;
            }
            if (hasStroke) {
                pathLength = 2 * PI * r;
            }
        }
        else if (item._type === 'ellipse') {
            if (hasFill) {
                fillArea = PI * hx * hy;
            }
            if (hasStroke) {
                const s = 3 * (hx + hy) - sqrt((3 * hx + hy) * (hx + 3 * hy));
                pathLength = PI * max(s, 0);
            }
        }
        else {
            const rad = item._radius;
            const rx = typeof rad === 'number' ? min(rad, hx) : min(rad.width, hx);
            const ry = typeof rad === 'number' ? min(rad, hy) : min(rad.height, hy);
            if (hasFill) {
                fillArea = max(0, w * h - (4 - PI) * rx * ry);
            }
            if (hasStroke) {
                const cornerPerim = rx > 0 || ry > 0
                    ? PI * max(3 * (rx + ry) - sqrt((3 * rx + ry) * (rx + 3 * ry)), 0)
                    : 0;
                pathLength = 2 * (w - 2 * rx + h - 2 * ry) + cornerPerim;
            }
        }
    }
    else {
        const bounds = item.getBounds({ internal: true, stroke: false });
        cx = bounds.x + bounds.width * 0.5;
        cy = bounds.y + bounds.height * 0.5;
        hx = bounds.width * 0.5;
        hy = bounds.height * 0.5;
        if (item instanceof Path) {
            if (hasFill) {
                fillArea = abs(item.area);
            }
            if (hasStroke) {
                pathLength = getFastPathLength(item);
            }
        }
        else if (item instanceof CompoundPath) {
            if (hasFill) {
                fillArea = abs(item.area);
            }
            if (hasStroke) {
                if (item._children.every(child => child._matrix.isIdentity())) {
                    for (const child of item._children) {
                        pathLength += getFastPathLength(child);
                    }
                }
                else {
                    pathLength = item.length;
                }
            }
        }
    }
    dest[off] = fillArea;
    dest[off + 1] = pathLength;
    dest[off + 2] = cx;
    dest[off + 3] = cy;
    dest[off + 4] = hx;
    dest[off + 5] = hy;
}
// Checks whether the view only moves, rotates and evenly scales:
function isEvenlyScaled(matrix) {
    if (!matrix)
        return true;
    const [a, b, c, d] = matrix._values;
    const size = a * a + b * b;
    const tolerance = size * 1e-9;
    return (abs(a * c + b * d) <= tolerance &&
        abs(c * c + d * d - size) <= tolerance);
}
function hasStrokeDashes(stroke) {
    return !!stroke?.dashArray && isDashing(stroke.dashArray);
}
// Returns the paths of the item without curves that have no length, as those
// have no direction for the dashes that end on them:
function getDashedPaths(item) {
    const paths = [];
    for (const { closed, segments } of item._getPathValues(null)) {
        const list = [];
        for (const segment of getPathSegments({ closed, segments })) {
            const previous = list.at(-1);
            if (previous && isEmptyCurve(previous, segment)) {
                list[list.length - 1] = [previous[0], previous[1], segment[2]];
            }
            else {
                list.push(segment);
            }
        }
        if (closed && list.length > 1 && isEmptyCurve(list.at(-1), list[0])) {
            const [, handleIn] = list.pop();
            list[0] = [list[0][0], handleIn, list[0][2]];
        }
        if (list.length > 1) {
            paths.push({ closed, segments: list });
        }
    }
    return paths;
}
function isEmptyCurve(segment1, segment2) {
    const [[x1, y1]] = segment1;
    const [[x2, y2]] = segment2;
    return (hypot(x2 - x1, y2 - y1) <= GEOMETRIC_EPSILON &&
        !hasHandles(segment1, segment2));
}
// Returns what the shaders need to dash the paths, as they are packed: where
// each length of the pattern starts, and then for each segment, where the curve
// after it starts and ends in its run (see getDashRuns()), how long the run is,
// and whether it may join the ones before (1) and after it (2). Lengths are in
// the item's coordinates, or in the project's for dashes that don't scale:
function getDashData(paths, stroke, worldMatrix, viewMatrix, hasFill) {
    const data = [];
    let start = 0;
    for (const length of getDashLengths(stroke)) {
        data.push(start);
        start += length;
    }
    let matrix = null;
    if (!stroke.scaling) {
        matrix = worldMatrix;
        if (!isEvenlyScaled(viewMatrix)) {
            // Measure in the view, as the shaders only scale by its first axis:
            const [a, b] = viewMatrix._values;
            matrix = new Matrix()
                .scale(1 / hypot(a, b))
                .append(viewMatrix)
                .append(worldMatrix);
        }
    }
    for (const path of paths) {
        const curves = getStrokeCurves(matrix ? transformPathValues(path, matrix) : path);
        const { closed, segments } = path;
        const records = segments.map(() => [0, 0, 0, 0]);
        for (const run of getDashRuns(curves, closed, stroke.dashAlignment)) {
            let length = 0;
            for (const i of run) {
                const start = length;
                length += getCurveLength(curves[i]);
                records[i] = [start, length, 0, 0];
            }
            const first = run[0];
            const last = run.at(-1);
            for (const i of run) {
                records[i][2] = length;
            }
            records[first][3] += closed || first > 0 ? 1 : 0;
            records[last][3] += closed || last < curves.length - 1 ? 2 : 0;
        }
        if (hasFill && !closed) {
            // The two segments that close the fill, see emitCurveRefs():
            records.push([0, 0, 0, 0], [0, 0, 0, 0]);
        }
        data.push(...records.flat());
    }
    return data;
}
// Returns the lengths of the dashes and gaps, of which an odd number repeats to
// alternate them:
function getDashLengths({ dashArray }) {
    return dashArray.length % 2 ? [...dashArray, ...dashArray] : dashArray;
}
// Writes the dashes to where dots have their metrics, as dashed items are never
// drawn as dots:
function writeDashes(paintF, paintU, off, stroke, { start, segStart }) {
    const lengths = getDashLengths(stroke);
    const period = lengths.reduce((sum, length) => sum + length, 0);
    const isAligned = stroke.dashAlignment === 'corners';
    // Runs between corners start in the middle of a dash:
    const offset = isAligned ? lengths[0] / 2 : stroke.dashOffset;
    paintU[off + 11] |= PAINT_DASHED | (isAligned ? PAINT_DASH_CORNERS : 0);
    paintU[off + 14] = start;
    paintU[off + 15] = lengths.length;
    paintU[off + 16] = segStart;
    paintF[off + 17] = offset - floor(offset / period) * period;
    paintF[off + 18] = period;
    paintF[off + 19] = 0;
}
function transformPathValues(path, matrix) {
    return {
        ...path,
        segments: transformSegments(getPathSegments(path), matrix)
    };
}
