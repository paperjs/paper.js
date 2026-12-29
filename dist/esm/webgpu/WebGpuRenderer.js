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
import { drawSceneOverlay, getRendererFactory, getWindow, resolveCanvasElement } from "../internal.js";
import { SceneSync } from "../gpu/SceneSync.js";
import { SelectionSync } from "../gpu/SelectionSync.js";
import { WebGpuPipeline } from "./WebGpuPipeline.js";
// With only one, each refresh of the display that comes before the GPU is done
// would be skipped. More would let input queue work faster than it drains:
const maxFramesInFlight = 2;
/**
 * Pure-JS + WGSL WebGPU renderer for {@link View}. Automatically
 * falls back to the Canvas 2D renderer if adapter acquisition or the GPU device
 * fails. Item `onDraw` handlers run on the 2D overlay above WebGPU geometry
 * and honour `event.preventDefault()`.
 */
export class WebGpuRenderer {
    name = 'webgpu';
    element;
    context = null;
    ready;
    #view;
    #sync = new SceneSync();
    #selectionSync = new SelectionSync();
    #overlay = null;
    #renderer = new WebGpuPipeline();
    #pixelWidth = 1;
    #pixelHeight = 1;
    #scaleClamp = 1;
    #needsRender = true;
    #preventedItems = new Set();
    #ready = false;
    #framesInFlight = 0;
    #removed = false;
    constructor(view, element) {
        this.#view = view;
        this.element = element;
        this.#pixelWidth = Math.max(1, element.width || 1);
        this.#pixelHeight = Math.max(1, element.height || 1);
        const handleFailure = (err) => {
            if (this.#removed) {
                return true;
            }
            const canvasFactory = getRendererFactory('canvas');
            if (canvasFactory?.isSupported()) {
                console.warn('Paper.js WebGPU renderer unavailable, falling back to Canvas 2D:', err);
                this.#view._setRenderer(canvasFactory);
                return true;
            }
            return false;
        };
        this.ready = this.#renderer
            .init(element, this.#pixelWidth, this.#pixelHeight, () => {
            handleFailure(new Error('WebGPU device was lost.'));
        })
            .then(() => {
            if (!this.#removed) {
                this.#sync.setMaxTextureDimension(this.#renderer.maxTextureDimension);
                const { width, height } = this.#view._viewSize;
                if (width > 0 && height > 0) {
                    this.resize(width, height, this.#view._pixelRatio);
                }
                else {
                    this.#renderer.resize(this.#pixelWidth, this.#pixelHeight);
                }
                this.#ready = true;
                if (this.#view._project) {
                    this.#view._needsUpdate = true;
                    this.update(this.#view._project, true);
                }
            }
        })
            .catch(err => {
            if (!handleFailure(err)) {
                throw err;
            }
        });
    }
    resize(width, height, pixelRatio) {
        const { element } = this;
        const rawW = Math.max(1, Math.floor(width * pixelRatio));
        const rawH = Math.max(1, Math.floor(height * pixelRatio));
        // Uniformly scale down the render target when either dimension exceeds
        // maxTextureDimension2D so the frame keeps its aspect ratio without crop:
        const maxDim = this.#renderer.maxTextureDimension;
        const scaleClamp = Math.min(1, maxDim / rawW, maxDim / rawH);
        const pixelWidth = Math.max(1, Math.floor(rawW * scaleClamp));
        const pixelHeight = Math.max(1, Math.floor(rawH * scaleClamp));
        this.#scaleClamp = scaleClamp;
        this.#pixelWidth = pixelWidth;
        this.#pixelHeight = pixelHeight;
        if (element.width !== pixelWidth) {
            element.width = pixelWidth;
        }
        if (element.height !== pixelHeight) {
            element.height = pixelHeight;
        }
        if (this.#renderer.isReady) {
            this.#renderer.resize(pixelWidth, pixelHeight);
        }
        this.#needsRender = true;
    }
    invalidate(item, flags) {
        this.#selectionSync.invalidate(item, flags);
        if (this.#sync.invalidate(item, flags)) {
            this.#needsRender = true;
        }
    }
    update(project, force) {
        const view = this.#view;
        if (!view._needsUpdate && !force) {
            this.#drawOverlays(project, false);
            return false;
        }
        const isReady = this.#ready && this.#renderer.isReady;
        if (!isReady || this.#framesInFlight === maxFramesInFlight) {
            if (isReady) {
                this.#renderer.checkIdle();
            }
            // Keep _needsUpdate true so ready.then() or the next finished frame
            // renders the latest state once the GPU is ready:
            view._needsUpdate = true;
            if (force) {
                this.#sync.reset();
                this.#needsRender = true;
            }
            return false;
        }
        if (project && !project._hosting) {
            project.emitChange();
        }
        if (project) {
            const hosting = project._hosting;
            if (!hosting || hosting.shouldDrawItems) {
                if (force) {
                    this.#sync.reset();
                }
                const effectiveRatio = view._pixelRatio * this.#scaleClamp;
                const scale = (Math.hypot(view._matrix._values[0], view._matrix._values[1]) *
                    effectiveRatio);
                const selectionSync = this.#selectionSync;
                if (selectionSync.sync(project)) {
                    this.#renderer.uploadSelection(selectionSync.selection);
                    this.#needsRender = true;
                }
                // Call the draw handlers before packing the scene, so that it leaves
                // out the items that they replace and has what else they change:
                const prevented = this.#drawOverlays(project, true);
                view._needsUpdate = false;
                if (!setsEqual(prevented, this.#preventedItems)) {
                    this.#preventedItems = prevented;
                    this.#sync.invalidate();
                }
                const delta = this.#sync.sync(project, scale, view.bounds, view._matrix, prevented, 
                // Views that are updated by hand may not be again for the next rows:
                view._autoUpdate);
                if (delta.kind === 'full') {
                    this.#renderer.uploadScene(delta.scene);
                }
                else if (delta.kind === 'patch') {
                    this.#renderer.patchScene(delta.patches);
                }
                else if (delta.kind === 'rows') {
                    this.#renderer.uploadAtlasRows(delta.rows);
                }
                // Also after the last rows, as the view may have changed since the
                // first ones, and until outdated text is drawn again:
                if (delta.kind === 'rows' || this.#sync.isTextOutdated) {
                    view._needsUpdate = true;
                    if (!view._requested) {
                        view.requestUpdate();
                    }
                }
                if (delta.kind !== 'none' || this.#needsRender) {
                    this.#needsRender = false;
                    if (this.#renderer.render(view._matrix._values, effectiveRatio)) {
                        this.#framesInFlight++;
                        const finish = () => {
                            this.#framesInFlight--;
                            // Draw what came in the meantime, unless the view does so with the
                            // next refresh of the display:
                            const isRequested = view._requested && view._autoUpdate;
                            if (!this.#removed && view._needsUpdate && !isRequested) {
                                this.update(view._project, false);
                            }
                        };
                        this.#renderer.waitIdle().then(finish, finish);
                    }
                }
                return true;
            }
        }
        view._needsUpdate = false;
        this.#drawOverlays(project, true);
        return true;
    }
    // Draws what the scene can't hold on the overlay: item draw handlers, the
    // selection if it can't be packed, and with hosts that draw their own items,
    // theirs:
    #drawOverlays(project, isViewDrawn) {
        const { overlay, prevented } = drawSceneOverlay(this.#view, this.element, this.#overlay, project, isViewDrawn, { isSelectionDrawn: !!this.#selectionSync.selection });
        this.#overlay = overlay;
        return prevented;
    }
    /**
     * Waits for WebGPU initialization and completion of all submitted GPU work.
     */
    async flush() {
        await this.ready;
        while (!this.#removed &&
            (this.#framesInFlight || this.#view._needsUpdate)) {
            if (!this.#framesInFlight) {
                this.update(this.#view._project, false);
            }
            await this.#renderer.waitIdle();
        }
        if (!this.#removed) {
            await this.#renderer.waitIdle();
        }
    }
    remove() {
        this.#removed = true;
        this.#ready = false;
        this.#needsRender = true;
        this.#overlay?.remove();
        this.#overlay = null;
        this.#preventedItems.clear();
        this.#renderer.destroy();
        this.#sync.reset();
    }
}
function setsEqual(a, b) {
    if (a.size !== b.size) {
        return false;
    }
    for (const item of a) {
        if (!b.has(item)) {
            return false;
        }
    }
    return true;
}
export function createWebGpuRenderer() {
    return {
        name: 'webgpu',
        isSupported() {
            return (!!getWindow() &&
                typeof navigator !== 'undefined' &&
                !!navigator.gpu);
        },
        create(view, target) {
            return new WebGpuRenderer(view, resolveCanvasElement(target));
        }
    };
}
export const webGpuRendererFactory = createWebGpuRenderer();
