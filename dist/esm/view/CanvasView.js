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
import { Size, View, Rectangle, getCanvas, getContext, getInsets, getStyles, getWindow, hasPaperAttribute, registerClasses, releaseCanvas, splitClip, releaseLargeCanvases } from "../internal.js";
const { abs, ceil, floor, max, round } = Math;
// How far a shift may be from whole pixels, in pixels:
const shiftEpsilon = 1e-6;
// How far fast zooms scale a picture up before the view is drawn anew, as it
// shows its pixels beyond that:
const maxFastZoom = 1.25;
/**
 * @private
 */
export class CanvasView extends View {
    // The canvas that the active tool draws into, see #drawOverlay():
    _overlay = null;
    static {
        registerClasses({ CanvasView: this });
    }
    constructor(project, canvas) {
        let element;
        // Canvas views are only created with a window, see View.create():
        if (canvas instanceof getWindow().HTMLCanvasElement) {
            element = canvas;
        }
        else {
            // See if the arguments describe the view size:
            const size = Size.from(canvas);
            if (size.isZero()) {
                throw new Error(`Unable to create a CanvasView from '${canvas}'.`);
            }
            element = getCanvas(size);
        }
        // Save context right away, and restore in remove(). Also restore() and
        // save() again in _setElementSize() to prevent accumulation of scaling.
        element.getContext('2d').save();
        super(project, element);
        // We can't be sure the canvas is clear
        this._needsUpdate = true;
    }
    // @override
    remove() {
        this._context.restore();
        this.#releaseKept();
        this._overlay?.remove();
        this._overlay = null;
        return super.remove();
    }
    // @override
    _setElementSize(width, height) {
        const pixelRatio = this._pixelRatio;
        const element = this._element;
        // Upscale the canvas if the pixel ratio is more than 1.
        super._setElementSize(width * pixelRatio, height * pixelRatio);
        // Set the size of non-resizable canvases through their style, as they
        // would appear too big on HiDPI screens otherwise. Also at a pixel
        // ratio of 1, so they behave the same on every screen (#2088):
        if (!hasPaperAttribute(element, 'resize')) {
            // With border-box sizing, the style includes padding and border:
            const { style } = element;
            const insets = getStyles(element).boxSizing === 'border-box'
                ? getInsets(element).total
                : new Size();
            style.width = `${width + insets.width}px`;
            style.height = `${height + insets.height}px`;
        }
        if (pixelRatio !== 1) {
            // Scale the context to counter the fact that we've manually scaled
            // our canvas element.
            const ctx = this._context;
            ctx.restore();
            ctx.save();
            ctx.scale(pixelRatio, pixelRatio);
        }
    }
    get context() {
        return this._context;
    }
    /**
     * Updates the view if there are changes. Note that when using built-in
     * event handlers for interaction, animation and load events, this method is
     * invoked for you automatically at the end.
     *
     * @param [force=false] whether to redraw the view even if nothing
     * has changed, e.g. after a web font used by text items has finished
     * loading, also in buffered groups, see {@link Group#buffered}
     * @return {@true if the view was updated}
     */
    // @override
    update(force) {
        if (!this._needsUpdate && !force) {
            this.#drawOverlay(false);
            return false;
        }
        const project = this._project;
        // Hosts emit the change event after each unit of work instead, and what
        // its handlers change is drawn in this update:
        if (project && !project._hosting) {
            project.emitChange();
        }
        const ctx = this._context;
        const size = this._viewSize;
        // Only draw the area again in which items changed, where that's known:
        const update = project ? this._takeUpdate(force) : undefined;
        const clips = update?.clips;
        const isMoved = this.#isMoved;
        this.#isMoved = false;
        if (clips?.length === 0) {
            // All that changed lies outside of the view, or its picture moved and
            // covers it:
            this._needsUpdate = false;
            this.#drawOverlay(isMoved);
            return isMoved;
        }
        // Forced updates follow changes that the buffers don't know of:
        if (project && force) {
            project._bufferVersion++;
        }
        const matrix = this._matrix;
        const ratio = this._pixelRatio;
        let parts = clips;
        if (!clips) {
            ctx.clearRect(0, 0, size.width + 1, size.height + 1);
            this.#releaseKept();
            // Where the last draw had items larger than the canvases that drawing
            // keeps, draw all of the view in pieces that fit too:
            if (update && project._needsPieces) {
                parts = splitClip(new Rectangle(size), ratio);
            }
            if (project) {
                project._needsPieces = false;
            }
        }
        if (parts) {
            // Draw each part on its own, so that items only take canvases of the
            // size of the part that they cover:
            const { isMoved, padding } = update;
            const inverse = matrix.inverted();
            for (const clip of parts) {
                const { x, y, width, height } = clip;
                ctx.save();
                ctx.beginPath();
                ctx.rect(x, y, width, height);
                ctx.clip();
                if (clips) {
                    ctx.clearRect(x, y, width, height);
                }
                project.draw(ctx, matrix, ratio, this, {
                    areas: [inverse._transformBounds(clip)],
                    clip,
                    isMoved,
                    padding
                });
                ctx.restore();
            }
        }
        else {
            project?.draw(ctx, matrix, ratio, this, update);
        }
        if (!clips) {
            releaseLargeCanvases();
        }
        // Only now, as drawing can change items, e.g. in draw handlers:
        this._needsUpdate = false;
        this.#drawOverlay(true);
        return true;
    }
    // Whether the update that is under way moved the picture:
    #isMoved = false;
    #releaseKept() {
        if (this._kept) {
            releaseCanvas(this._kept.ctx);
            this._kept = null;
        }
    }
    // Shifts by whole pixels move the canvas itself, without a loss. Fast
    // zooms are drawn from a copy of the last full picture, scaled only once
    // however long the zoom goes on, as long as it isn't scaled up too far.
    // Both need the picture to cover half of what the view shows of the items:
    // @override
    _movePicture(matrix, drawn) {
        const ratio = this._pixelRatio;
        const element = this._element;
        const { width, height } = this._viewSize;
        const base = this._kept?.matrix ?? drawn;
        const { a, b, c, d, tx, ty } = matrix.appended(base.inverted());
        const isWhole = (value) => abs(value - round(value)) < shiftEpsilon;
        const isEven = b === 0 && c === 0 && abs(a - d) < shiftEpsilon;
        const isShift = (!this._kept &&
            isEven &&
            abs(a - 1) < shiftEpsilon &&
            isWhole(tx * ratio) &&
            isWhole(ty * ratio));
        if (!isShift &&
            !(this._fastZoom && isEven && a > 0 && a <= maxFastZoom)) {
            return null;
        }
        // The part of the view that the picture covers, on whole pixels. Its
        // edges inside of the view lose a pixel where scaling blends them with
        // nothing:
        const inset = isShift ? 0 : 1;
        const getStart = (value) => value > shiftEpsilon ? ceil(value - shiftEpsilon) + inset : 0;
        const getEnd = (value, size) => value < size - shiftEpsilon ? floor(value + shiftEpsilon) - inset : size;
        const left = getStart(tx * ratio);
        const top = getStart(ty * ratio);
        const right = getEnd((tx + a * width) * ratio, element.width);
        const bottom = getEnd((ty + a * height) * ratio, element.height);
        // Empty areas of the view don't count, so that a picture that has all
        // items is kept however small it gets:
        let content;
        for (const layer of this._project._children) {
            const bounds = layer.getPreviewBounds();
            if (!bounds.isEmpty()) {
                content = content?.unite(bounds) ?? bounds;
            }
        }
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
        let source = element;
        if (!isShift) {
            if (!this._kept) {
                const ctx = getContext({
                    width: element.width,
                    height: element.height
                });
                ctx.drawImage(element, 0, 0);
                this._kept = { ctx, matrix: drawn };
            }
            source = this._kept.ctx.canvas;
        }
        const ctx = this._context;
        ctx.save();
        ctx.globalCompositeOperation = 'copy';
        if (isShift) {
            ctx.setTransform(1, 0, 0, 1, round(tx * ratio), round(ty * ratio));
        }
        else {
            ctx.setTransform(a, 0, 0, a, tx * ratio, ty * ratio);
        }
        ctx.drawImage(source, 0, 0);
        ctx.restore();
        this.#isMoved = true;
        // The strips above, below, left and right of the picture, with a pixel
        // more on each side for antialiasing:
        return [
            new Rectangle(0, 0, element.width, top),
            new Rectangle(0, bottom, element.width, element.height - bottom),
            new Rectangle(0, top, left, bottom - top),
            new Rectangle(right, top, element.width - right, bottom - top)
        ]
            .filter(strip => strip.width > 0 && strip.height > 0)
            .map(({ x, y, width, height }) => new Rectangle(x - 1, y - 1, width + 2, height + 2).scale(1 / ratio, [0, 0]));
    }
    // Lets the active tool draw into a canvas of its own over the view's, see
    // Tool#onDraw, after the view was drawn or when the tool asks for it. What
    // it draws often follows the project, e.g. the handles of a selection:
    #drawOverlay(isViewDrawn) {
        const tool = this._project?._scope.tool;
        const shouldDraw = !!tool?.responds('draw');
        let overlay = this._overlay;
        if (shouldDraw && !overlay) {
            overlay = this._overlay =
                this._element.ownerDocument.createElement('canvas');
            Object.assign(overlay.style, {
                position: 'absolute',
                pointerEvents: 'none'
            });
            isViewDrawn = true;
        }
        if (overlay && (isViewDrawn || this._needsOverlay)) {
            if (shouldDraw) {
                // Follow the canvas, which may have moved or changed its size. This
                // follows its offset, but not CSS transforms, nor moves in the layout
                // until the next update:
                const element = this._element;
                if (overlay.previousElementSibling !== element) {
                    element.after(overlay);
                }
                const { start } = getInsets(element);
                const { width, height } = this._viewSize;
                const ratio = this._pixelRatio;
                Object.assign(overlay.style, {
                    left: `${element.offsetLeft + start.width}px`,
                    top: `${element.offsetTop + start.height}px`,
                    width: `${width}px`,
                    height: `${height}px`,
                    zIndex: getStyles(element).zIndex
                });
                const ctx = overlay.getContext('2d');
                const pixelWidth = width * ratio;
                const pixelHeight = height * ratio;
                if (overlay.width === pixelWidth && overlay.height === pixelHeight) {
                    ctx.setTransform(1, 0, 0, 1, 0, 0);
                    ctx.clearRect(0, 0, pixelWidth, pixelHeight);
                }
                else {
                    // Setting the size clears it too:
                    overlay.width = pixelWidth;
                    overlay.height = pixelHeight;
                }
                ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
                tool._draw(ctx, ratio, this);
            }
            else {
                overlay.remove();
                this._overlay = null;
            }
        }
        this._needsOverlay = false;
    }
}
