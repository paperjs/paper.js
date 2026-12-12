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
import { Size, View, getCanvas, getInsets, getStyles, getWindow, hasPaperAttribute, registerClasses } from "../internal.js";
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
        if (clips?.length === 0) {
            // All that changed lies outside of the view:
            this._needsUpdate = false;
            this.#drawOverlay(false);
            return false;
        }
        if (clips) {
            ctx.save();
            ctx.beginPath();
            for (const { x, y, width, height } of clips) {
                ctx.rect(x, y, width, height);
                ctx.clearRect(x, y, width, height);
            }
            ctx.clip();
        }
        else {
            ctx.clearRect(0, 0, size.width + 1, size.height + 1);
        }
        if (project) {
            // Forced updates follow changes that the buffers don't know of:
            if (force) {
                project._bufferVersion++;
            }
            project.draw(ctx, this._matrix, this._pixelRatio, this, update);
        }
        if (clips) {
            ctx.restore();
        }
        // Only now, as drawing can change items, e.g. in draw handlers:
        this._needsUpdate = false;
        this.#drawOverlay(true);
        return true;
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
