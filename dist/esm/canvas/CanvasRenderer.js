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
import { CompoundPath, Matrix, Point, Rectangle, Size, createCanvas, getContext, drawOverlay, getDrawnBounds, getWindow, maxPageSize, releaseCanvas, releaseLargeCanvases, resetContext } from "../internal.js";
const { abs, ceil, floor, max, min, round, sqrt } = Math;
// Updates that change more items than this are drawn in full, which is faster
// than tracking the changes one by one:
const maxTrackedChanges = 250;
// The part of the area of each layer that the view has to cover for such
// updates to not skip the items outside of it either:
const minCoveredArea = 0.75;
// The most areas that an update draws apart from each other:
const maxUpdateAreas = 32;
// How far a shift may be from whole pixels, in pixels:
const shiftEpsilon = 1e-6;
// How long fast zooms draw at the next picture in each update, in
// milliseconds, and how many children of a layer they draw between looking
// at the time:
const sliceTime = 5;
const sliceCount = 32;
// How far ahead of a zoom its pictures are drawn at most, as a factor of the
// zoom, as they would be too coarse beyond that:
const maxAhead = 0.125;
/**
 * The Canvas 2D renderer for {@link View}. Owns the 2D rendering
 * context, partial dirty-rect updates, fast-zoom picture caching, and tool
 * overlay canvas.
 */
export class CanvasRenderer {
    name = 'canvas';
    element;
    context;
    #view;
    #overlay = null;
    #updateAll = true;
    #bufferVersion = 0;
    #updateAreas = [];
    #updateItems = new Set();
    #drawnMatrix = null;
    #kept = null;
    #isMoved = false;
    #next = null;
    #overview = null;
    #updates = 8;
    #shown = null;
    #spares = [];
    constructor(view, element) {
        this.#view = view;
        this.element = element;
        // Save context right away, and restore in remove(). Also restore() and
        // save() again in resize() to prevent accumulation of scaling.
        const ctx = element.getContext('2d');
        ctx.save();
        this.context = ctx;
    }
    get kept() {
        return this.#kept;
    }
    resize(width, height, pixelRatio) {
        const { element } = this;
        const pixelWidth = width * pixelRatio;
        const pixelHeight = height * pixelRatio;
        if (element.width !== pixelWidth) {
            element.width = pixelWidth;
        }
        if (element.height !== pixelHeight) {
            element.height = pixelHeight;
        }
        if (pixelRatio !== 1) {
            const ctx = this.context;
            ctx.restore();
            ctx.save();
            ctx.scale(pixelRatio, pixelRatio);
        }
        this.#updateAll = true;
    }
    invalidate(item, flags) {
        if (!item) {
            // Changes that no item reports make all buffers stale too:
            this.#updateAll = true;
            this.#bufferVersion++;
            return;
        }
        const items = this.#updateItems;
        const isTracked = items.size <= maxTrackedChanges;
        // The picture that fast zooms are drawn from doesn't show the change:
        if (!isTracked || this.#kept) {
            this.#updateAll = true;
        }
        if (this.#updateAll) {
            item._drawnBounds = null;
            if (isTracked) {
                items.add(item);
            }
        }
        else {
            // Clip items, the content of items with effects and the paths of compound
            // paths change all of what these draw:
            let owner = (item._clipMask && item._parent) || item;
            for (let parent = owner._parent; parent; parent = parent._parent) {
                if (parent._effects?.length || parent instanceof CompoundPath) {
                    owner = parent;
                }
            }
            const bounds = owner._drawnBounds;
            if (bounds) {
                this.#updateAreas.push(bounds);
            }
            item._drawnBounds = owner._drawnBounds = null;
            items.add(owner);
        }
    }
    onFastZoomChange(fastZoom) {
        const view = this.#view;
        if (!fastZoom && this.#kept) {
            view._needsUpdate = true;
            if (!view._requested && view._autoUpdate) {
                view.requestUpdate();
            }
        }
    }
    update(project, force) {
        const view = this.#view;
        if (!view._needsUpdate && !force) {
            this.#overlay = drawOverlay(this.#view, this.element, this.#overlay, false);
            return false;
        }
        // Hosts emit the change event after each unit of work instead, and what
        // its handlers change is drawn in this update:
        if (project && !project._hosting) {
            project.emitChange();
        }
        const hasChanges = (!!force ||
            this.#updateAll ||
            this.#updateItems.size > 0 ||
            this.#updateAreas.length > 0);
        if (project &&
            view._fastZoom &&
            view._partialUpdate &&
            !hasChanges &&
            (this.#kept || this.#drawnMatrix)) {
            return this.#updateFast(project);
        }
        this.#dropNext();
        if (hasChanges) {
            this.#dropOverview();
        }
        // The picture of a fast zoom that ended is scaled, so draw in full:
        this.#updateAll ||= !!this.#kept;
        const ctx = this.context;
        const size = view._viewSize;
        const update = project ? this.#takeUpdate(project, force) : undefined;
        const clips = update?.clips;
        const isMoved = this.#isMoved;
        this.#isMoved = false;
        if (clips?.length === 0) {
            view._needsUpdate = false;
            this.#overlay = drawOverlay(this.#view, this.element, this.#overlay, isMoved);
            return isMoved;
        }
        if (!clips) {
            ctx.clearRect(0, 0, size.width + 1, size.height + 1);
            this.#releaseKept();
        }
        if (project) {
            if (force) {
                this.#bufferVersion++;
            }
            const steps = this.#drawSteps(project, ctx, view._matrix, update);
            while (!steps.next().done) {
                // All in one go.
            }
        }
        if (!clips) {
            releaseLargeCanvases();
        }
        view._needsUpdate = false;
        this.#overlay = drawOverlay(this.#view, this.element, this.#overlay, true);
        return true;
    }
    remove() {
        this.context.restore();
        this.#dropOverview();
        this.#releaseKept();
        this.#spares.splice(0).forEach(releaseCanvas);
        this.#overlay?.remove();
        this.#overlay = null;
    }
    #getPadding(matrix) {
        const [a, b, c, d] = matrix._values;
        const { handleSize } = this.#view._project._scope.settings;
        return (handleSize + 2) / sqrt(abs(a * d - b * c));
    }
    #takeUpdate(project, force) {
        const view = this.#view;
        const matrix = view._matrix;
        const [a, b, c, d] = matrix._values;
        let isAll = this.#updateAll || force || !view._partialUpdate;
        const hosting = project._hosting;
        const isPlain = (!!hosting && !hosting.shouldDrawItems ||
            project._hasDrawHandlers() ||
            this.#updateItems.size > maxTrackedChanges &&
                project._children.every(layer => {
                    const bounds = layer._drawnBounds;
                    const viewBounds = view.bounds;
                    return bounds
                        ? (viewBounds.intersects(bounds)
                            ? viewBounds.intersect(bounds).area
                            : 0) >= bounds.area * minCoveredArea
                        : !layer._visible;
                }));
        let update;
        if (!isPlain) {
            const padding = this.#getPadding(matrix);
            let clips;
            const drawn = this.#drawnMatrix;
            const uncovered = isAll || !drawn
                ? null
                : matrix.equals(drawn)
                    ? []
                    : this.#movePicture(matrix, drawn);
            isAll = !uncovered;
            if (uncovered) {
                const areas = this.#updateAreas;
                for (const item of this.#updateItems) {
                    if (item._visible && item._project === project && item.isInserted()) {
                        areas.push(getDrawnBounds(item, item._parent?._getGlobalMatrix() ?? new Matrix(), padding));
                    }
                }
                const ratio = view._pixelRatio;
                const { width, height } = view._viewSize;
                clips = [];
                for (const area of areas) {
                    const { left, top, right, bottom } = matrix._transformBounds(area);
                    const x1 = max((floor(left * ratio) - 1) / ratio, 0);
                    const y1 = max((floor(top * ratio) - 1) / ratio, 0);
                    const x2 = min((ceil(right * ratio) + 1) / ratio, width);
                    const y2 = min((ceil(bottom * ratio) + 1) / ratio, height);
                    if (x2 > x1 && y2 > y1) {
                        addClip(clips, new Rectangle(x1, y1, x2 - x1, y2 - y1));
                    }
                }
                clips.push(...uncovered);
                clips = clips.flatMap(clip => splitClip(clip, ratio));
            }
            const values = drawn?._values;
            const inverse = clips && matrix.inverted();
            update = {
                areas: clips
                    ? clips.map(clip => inverse._transformBounds(clip))
                    : [view.bounds],
                clips,
                padding,
                isMoved: !(values &&
                    a === values[0] &&
                    b === values[1] &&
                    c === values[2] &&
                    d === values[3])
            };
        }
        this.#drawnMatrix = isPlain ? null : matrix.clone();
        this.#updateAll = isPlain;
        this.#updateAreas = [];
        this.#updateItems.clear();
        return update;
    }
    #updateFast(project) {
        const view = this.#view;
        const matrix = view._matrix;
        let kept = (this.#kept ??= this.#copyPicture());
        const overview = (this.#overview ??= this.#startOverview(project));
        if (!overview?.steps && !this.#next && !matrix.equals(kept.matrix)) {
            this.#next = this.#startPicture(project, this.#getNextMatrix(kept));
        }
        const drawing = overview?.steps ? overview : this.#next;
        let isChanged = !this.#shown?.equals(matrix);
        if (drawing) {
            const end = performance.now() + sliceTime;
            let isDone;
            do {
                isDone = !!drawing.steps.next().done;
            } while (!isDone && performance.now() < end);
            drawing.updates++;
            if (isDone) {
                drawing.steps = null;
                if (drawing === this.#next) {
                    this.#spares.push(kept.ctx);
                    kept = this.#kept = drawing;
                    this.#updates = drawing.updates;
                    this.#next = null;
                }
                isChanged = true;
            }
        }
        if (isChanged) {
            this.#showPictures(kept, overview);
            this.#shown = matrix.clone();
        }
        const isPending = (!!this.#next ||
            !!overview?.steps ||
            !matrix.equals(kept.matrix));
        view._needsUpdate = isPending;
        if (isPending && !view._requested && view._autoUpdate) {
            view.requestUpdate();
        }
        this.#overlay = drawOverlay(this.#view, this.element, this.#overlay, isChanged);
        return isChanged;
    }
    #getNextMatrix(kept) {
        const matrix = this.#view._matrix;
        const { a, tx, ty } = matrix.appended(kept.from.inverted());
        return a < 1 - shiftEpsilon
            ? matrix
                .clone()
                .scale(max(a ** (2 * this.#updates / kept.updates), maxAhead), matrix.inverseTransform(new Point(tx / (1 - a), ty / (1 - a))))
            : matrix.clone();
    }
    #startPicture(project, matrix) {
        const view = this.#view;
        const ctx = this.#takeCanvas();
        ctx.scale(view._pixelRatio, view._pixelRatio);
        const update = {
            areas: [
                matrix.inverted()._transformBounds(new Rectangle(view._viewSize))
            ],
            isMoved: true,
            padding: this.#getPadding(matrix)
        };
        return {
            ctx,
            matrix,
            from: view._matrix.clone(),
            updates: 0,
            steps: this.#drawSteps(project, ctx, matrix, update, sliceCount)
        };
    }
    #showPictures(kept, overview) {
        const view = this.#view;
        const ratio = view._pixelRatio;
        const matrix = view._matrix;
        const ctx = this.context;
        const getPlace = (picture) => {
            const { a, tx, ty } = matrix.appended(picture.matrix.inverted());
            return { a, x: tx * ratio, y: ty * ratio };
        };
        const draw = (picture) => {
            const { a, x, y } = getPlace(picture);
            ctx.setTransform(a, 0, 0, a, x, y);
            ctx.drawImage(picture.ctx.canvas, 0, 0);
        };
        ctx.save();
        ctx.globalCompositeOperation = 'copy';
        const { width, height } = this.element;
        const { a, x, y } = getPlace(kept);
        const left = ceil(x);
        const top = ceil(y);
        const right = floor(x + a * width);
        const bottom = floor(y + a * height);
        const isCovered = (left <= 0 &&
            top <= 0 &&
            right >= width &&
            bottom >= height);
        if (overview && !overview.steps && !isCovered) {
            draw(overview);
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(left, top, right - left, bottom - top);
            ctx.globalCompositeOperation = 'source-over';
        }
        draw(kept);
        ctx.restore();
    }
    *#drawSteps(project, ctx, matrix, update, count) {
        const view = this.#view;
        const ratio = view._pixelRatio;
        const bufferVersion = this.#bufferVersion;
        let parts = update?.clips;
        if (!parts) {
            if (update && project._needsPieces) {
                parts = splitClip(new Rectangle(view._viewSize), ratio);
            }
            project._needsPieces = false;
        }
        if (parts) {
            const { isMoved, padding } = update;
            const inverse = matrix.inverted();
            for (const clip of parts) {
                const { x, y, width, height } = clip;
                ctx.save();
                ctx.beginPath();
                ctx.rect(x, y, width, height);
                ctx.clip();
                ctx.clearRect(x, y, width, height);
                yield* project._drawSteps(ctx, matrix, ratio, view, {
                    areas: [inverse._transformBounds(clip)],
                    clip,
                    isMoved,
                    padding,
                    bufferVersion
                }, count);
                ctx.restore();
            }
        }
        else {
            yield* project._drawSteps(ctx, matrix, ratio, view, { ...update, bufferVersion }, count);
        }
    }
    #startOverview(project) {
        const view = this.#view;
        const { width, height } = view._viewSize;
        const content = this.#getContent(project);
        if (content) {
            const scale = min(width / content.width, height / content.height, view._matrix.a);
            const { x, y } = content.center;
            const matrix = view._matrix
                .clone()
                .set(scale, 0, 0, scale, width / 2 - scale * x, height / 2 - scale * y);
            return this.#startPicture(project, matrix);
        }
        return null;
    }
    #getContent(project) {
        let content;
        for (const layer of project._children) {
            const bounds = layer.getPreviewBounds();
            if (!bounds.isEmpty()) {
                content = content?.unite(bounds) ?? bounds;
            }
        }
        return content;
    }
    #copyPicture() {
        const ctx = this.#takeCanvas();
        ctx.drawImage(this.element, 0, 0);
        const matrix = this.#drawnMatrix;
        return { ctx, matrix, from: matrix, updates: 1, steps: null };
    }
    #takeCanvas() {
        const { width, height } = this.element;
        const ctx = this.#spares.pop();
        const canvas = ctx?.canvas;
        if (canvas?.width === width && canvas.height === height) {
            resetContext(ctx);
            return ctx;
        }
        releaseCanvas(ctx ?? null);
        return getContext({ width, height });
    }
    #dropNext() {
        this.#dropPicture(this.#next);
        this.#next = null;
        if (this.#overview?.steps) {
            this.#dropOverview();
        }
        this.#shown = null;
    }
    #dropOverview() {
        this.#dropPicture(this.#overview);
        this.#overview = null;
    }
    #dropPicture(picture) {
        if (picture) {
            picture.steps?.return(undefined);
            this.#spares.push(picture.ctx);
        }
    }
    #releaseKept() {
        this.#dropNext();
        this.#dropPicture(this.#kept);
        this.#kept = null;
        this.#spares.splice(3).forEach(releaseCanvas);
    }
    #movePicture(matrix, drawn) {
        const view = this.#view;
        const ratio = view._pixelRatio;
        const { element } = this;
        const { width, height } = view._viewSize;
        const { a, b, c, d, tx, ty } = matrix.appended(drawn.inverted());
        const isWhole = (value) => abs(value - round(value)) < shiftEpsilon;
        const isShift = (b === 0 &&
            c === 0 &&
            abs(a - 1) < shiftEpsilon &&
            abs(d - 1) < shiftEpsilon &&
            isWhole(tx * ratio) &&
            isWhole(ty * ratio));
        if (!isShift) {
            return null;
        }
        const getStart = (value) => value > shiftEpsilon ? ceil(value - shiftEpsilon) : 0;
        const getEnd = (value, size) => value < size - shiftEpsilon ? floor(value + shiftEpsilon) : size;
        const left = getStart(tx * ratio);
        const top = getStart(ty * ratio);
        const right = getEnd((tx + width) * ratio, element.width);
        const bottom = getEnd((ty + height) * ratio, element.height);
        const content = this.#getContent(view._project);
        if (content) {
            const getArea = ({ width, height }) => (max(width, 0) * max(height, 0));
            const shown = matrix
                ._transformBounds(content)
                .scale(ratio, [0, 0])
                .intersect(0, 0, element.width, element.height);
            const covered = shown.intersect(left, top, right - left, bottom - top);
            if (getArea(covered) < getArea(shown) / 2) {
                return null;
            }
        }
        const ctx = this.context;
        ctx.save();
        ctx.globalCompositeOperation = 'copy';
        ctx.setTransform(1, 0, 0, 1, round(tx * ratio), round(ty * ratio));
        ctx.drawImage(element, 0, 0);
        ctx.restore();
        this.#isMoved = true;
        return [
            new Rectangle(0, 0, element.width, top),
            new Rectangle(0, bottom, element.width, element.height - bottom),
            new Rectangle(0, top, left, bottom - top),
            new Rectangle(right, top, element.width - right, bottom - top)
        ]
            .filter(strip => strip.width > 0 && strip.height > 0)
            .map(({ x, y, width, height }) => new Rectangle(x - 1, y - 1, width + 2, height + 2).scale(1 / ratio, [0, 0]));
    }
}
export function resolveCanvasElement(target) {
    const window = getWindow();
    if (window && target instanceof window.HTMLCanvasElement) {
        return target;
    }
    const size = Size.from(target);
    const canvas = !size.isZero()
        ? createCanvas(size.width, size.height)
        : null;
    if (!canvas) {
        throw new Error(`Unable to create a CanvasView from '${target}'.`);
    }
    return canvas;
}
export const canvasRendererFactory = {
    name: 'canvas',
    isSupported() {
        return !!getWindow();
    },
    create(view, target) {
        return new CanvasRenderer(view, resolveCanvasElement(target));
    }
};
function splitClip(clip, pixelRatio) {
    const { x, y, width, height } = clip;
    const size = floor(maxPageSize - 6 * pixelRatio) / pixelRatio;
    const pieces = [];
    for (let top = 0; top < height; top += size) {
        for (let left = 0; left < width; left += size) {
            pieces.push(new Rectangle(x + left, y + top, min(size, width - left), min(size, height - top)));
        }
    }
    return pieces;
}
function addClip(clips, clip) {
    for (let i = clips.length - 1; i >= 0; i--) {
        if (clip.intersects(clips[i])) {
            clip = clip.unite(clips.splice(i, 1)[0]);
            i = clips.length;
        }
    }
    if (clips.length < maxUpdateAreas) {
        clips.push(clip);
    }
    else {
        let nearest = 0;
        let least = Infinity;
        clips.forEach((other, index) => {
            const growth = clip.unite(other).area - other.area;
            if (growth < least) {
                least = growth;
                nearest = index;
            }
        });
        addClip(clips, clip.unite(clips.splice(nearest, 1)[0]));
    }
}
