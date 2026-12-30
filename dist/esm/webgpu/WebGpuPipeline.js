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
import { MAX_WORK_PER_TILE, SHADER_ALLOC_TILES, SHADER_CLEAR, SHADER_COARSE, SHADER_FLATTEN, SHADER_TILE_SEGS, createFineShader } from "./shaders.js";
import { CUBIC_END_CAP, CUBIC_FILL_ONLY, CUBIC_ITEM_MASK, CUBIC_START_CAP, DOT_MAX_AREA, DOT_MAX_PX, INSTANCE_BYTES, INSTANCE_STRIDE, INVALID_U32, PAINT_AS_DOT, PAINT_BYTES, PAINT_DASHED, PAINT_DASH_CORNERS, PAINT_HAS_FILL, PAINT_HAS_STROKE, PAINT_STRIDE, PAINT_STROKE_FIRST, PAINT_STROKE_SCALING } from "../gpu/SceneSync.js";
import { SelectionPipeline } from "./SelectionPipeline.js";
export { MAX_WORK_PER_TILE };
const { abs, ceil, floor, hypot, max, min, PI, sqrt, SQRT2 } = Math;
// The segments that close the outlines of a curve and of its join:
const EDGE_SEGS = 4;
// The size of the blocks in which changes to the scene are sent, as 4 KB:
const BLOCK_WORDS = 1024;
const SCENE_BUF_SPECS = [
    ['segs', 24],
    ['cubics', 16],
    ['instances', INSTANCE_BYTES],
    ['transforms', 32],
    ['paints', PAINT_BYTES],
    ['gradients', 48],
    ['gradStops', 32],
    ['texInfos', 48]
];
/**
 * Self-contained WebGPU compute pipeline that renders the vector scene. Sizes all working
 * storage buffers from CPU upper bounds before each submit so frames present
 * directly into the swapchain texture with no counter readback and no partial
 * frames; scenes exceeding device buffer limits fall back to Canvas 2D.
 */
export class WebGpuPipeline {
    #device = null;
    #context = null;
    #onDeviceLost = null;
    #format = 'rgba8unorm';
    #atlasTex = null;
    #nextAtlasTex = null;
    #atlasView = null;
    #atlasSamp = null;
    #maxBindBytes = 256 * 1024 * 1024;
    #maxTexDim = 8192;
    #width = 1;
    #height = 1;
    #tilesX = 1;
    #tilesY = 1;
    #numTiles = 1;
    #sceneBufs = {
        segs: { buf: null, cap: 0 },
        cubics: { buf: null, cap: 0 },
        instances: { buf: null, cap: 0 },
        transforms: { buf: null, cap: 0 },
        paints: { buf: null, cap: 0 },
        gradients: { buf: null, cap: 0 },
        gradStops: { buf: null, cap: 0 },
        texInfos: { buf: null, cap: 0 }
    };
    #cpuScene = null;
    // The scene's local curve sums, computed again when its curves change:
    #itemStats = null;
    #numCubics = 0;
    #numInstances = 0;
    #numDraws = 0;
    #uniformBuf = null;
    #countersBuf = null;
    #bindGroupsDirty = true;
    #drawBboxBuf = null;
    #drawMetaBuf = null;
    #flatSegsBuf = null;
    #pathTileHeadBuf = null;
    #pathTileBackdropBuf = null;
    #tiledSegsBuf = null;
    #tileCmdOffsetBuf = null;
    #tileCmdCountBuf = null;
    #tileCmdsBuf = null;
    #warnedTileCap = false;
    #maxFlatSegs = 0;
    #maxPathTiles = 0;
    #maxTiledSegs = 0;
    #maxTileCmds = 0;
    #allocatedDraws = 0;
    #selection = null;
    #pClear;
    #pFlatten;
    #pAllocTiles;
    #pTileSegs;
    #pCoarse;
    #pFine;
    #bgClear = null;
    #bgFlatten = null;
    #bgAllocTiles = null;
    #bgTileSegs = null;
    #bgCoarse = null;
    #bgFine = null;
    #uniformAB = new ArrayBuffer(112);
    #uniformF = new Float32Array(this.#uniformAB);
    #uniformU = new Uint32Array(this.#uniformAB);
    #destroyed = false;
    async init(canvas, width, height, onDeviceLost) {
        const gpu = typeof navigator !== 'undefined' ? navigator.gpu : null;
        if (!gpu) {
            throw new Error('WebGPU is not available in this environment.');
        }
        const adapter = await gpu.requestAdapter();
        if (!adapter) {
            throw new Error('Unable to acquire a WebGPU adapter.');
        }
        if (this.#destroyed) {
            return;
        }
        this.#maxBindBytes = min(adapter.limits.maxStorageBufferBindingSize, adapter.limits.maxBufferSize, 512 * 1024 * 1024);
        this.#maxTexDim = adapter.limits.maxTextureDimension2D ?? 8192;
        const preferred = gpu.getPreferredCanvasFormat();
        const useBgraStorage = (preferred === 'bgra8unorm' &&
            adapter.features.has('bgra8unorm-storage'));
        this.#format = useBgraStorage ? 'bgra8unorm' : 'rgba8unorm';
        const device = await adapter.requestDevice({
            requiredFeatures: useBgraStorage ? ['bgra8unorm-storage'] : [],
            requiredLimits: {
                maxStorageBufferBindingSize: this.#maxBindBytes,
                maxBufferSize: min(adapter.limits.maxBufferSize, 512 * 1024 * 1024)
            }
        });
        if (this.#destroyed) {
            device.destroy();
            return;
        }
        this.#device = device;
        this.#onDeviceLost = onDeviceLost ?? null;
        device.onuncapturederror = ev => {
            const err = ev.error;
            const msg = err?.message ?? String(err);
            // Only OOM and device loss fall back to Canvas 2D; validation errors log:
            if (err?.constructor?.name === 'GPUOutOfMemoryError') {
                this.#handleFatalError(`Out of memory: ${msg}`);
            }
            else {
                console.error('Paper.js WebGPU error:', msg);
            }
        };
        device.lost?.then(info => {
            if (this.#device === device) {
                this.#device = null;
                this.#context = null;
                if (!this.#destroyed && info.reason !== 'destroyed') {
                    this.#onDeviceLost?.();
                }
            }
        });
        const context = canvas.getContext('webgpu');
        if (!context) {
            throw new Error('Unable to acquire a WebGPU canvas context.');
        }
        this.#atlasSamp = device.createSampler({
            magFilter: 'linear',
            minFilter: 'linear'
        });
        this.#ensureAtlasTexture(1, 1);
        const mkCompute = (code) => device.createComputePipeline({
            layout: 'auto',
            compute: {
                module: device.createShaderModule({ code }),
                entryPoint: 'main'
            }
        });
        this.#selection = new SelectionPipeline(device, this.#format);
        this.#pClear = mkCompute(SHADER_CLEAR);
        this.#pFlatten = mkCompute(SHADER_FLATTEN);
        this.#pAllocTiles = mkCompute(SHADER_ALLOC_TILES);
        this.#pTileSegs = mkCompute(SHADER_TILE_SEGS);
        this.#pCoarse = mkCompute(SHADER_COARSE);
        this.#pFine = mkCompute(createFineShader(this.#format));
        this.#uniformBuf = device.createBuffer({
            size: 112,
            usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
        });
        this.#countersBuf = device.createBuffer({
            size: 16,
            usage: GPUBufferUsage.STORAGE
        });
        // Probe swapchain STORAGE_BINDING + bind group under a validation scope so
        // drivers that reject storage swapchains reject init() and fall back to 2D:
        device.pushErrorScope('validation');
        context.configure({
            device,
            format: this.#format,
            usage: (GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.STORAGE_BINDING),
            alphaMode: 'premultiplied'
        });
        device.createBindGroup({
            layout: this.#pFine.getBindGroupLayout(1),
            entries: [
                { binding: 0, resource: context.getCurrentTexture().createView() }
            ]
        });
        const validationErr = await device.popErrorScope();
        if (this.#destroyed) {
            return;
        }
        if (validationErr) {
            this.#device = null;
            device.destroy();
            throw new Error(`WebGPU storage swapchain unsupported: ${validationErr.message}`);
        }
        // Size the tile grid from the canvas's current dimensions and only expose
        // isReady after the swapchain probe passes:
        this.resize(canvas.width || width, canvas.height || height);
        this.#context = context;
    }
    get isReady() {
        return !!this.#device && !!this.#context && !this.#destroyed;
    }
    get maxTextureDimension() {
        return this.#maxTexDim;
    }
    resize(width, height) {
        const w = max(1, min(floor(width), this.#maxTexDim));
        const h = max(1, min(floor(height), this.#maxTexDim));
        const device = this.#device;
        if (device &&
            this.#tileCmdOffsetBuf &&
            w === this.#width &&
            h === this.#height) {
            return;
        }
        this.#width = w;
        this.#height = h;
        this.#tilesX = ceil(w / 16);
        this.#tilesY = ceil(h / 16);
        this.#numTiles = this.#tilesX * this.#tilesY;
        if (device) {
            this.#tileCmdOffsetBuf?.destroy();
            this.#tileCmdCountBuf?.destroy();
            this.#tileCmdOffsetBuf = device.createBuffer({
                size: (this.#numTiles + 1) * 4,
                usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
            });
            this.#tileCmdCountBuf = device.createBuffer({
                size: this.#numTiles * 4,
                usage: GPUBufferUsage.STORAGE
            });
            this.#bindGroupsDirty = true;
        }
    }
    uploadScene(scene) {
        const device = this.#device;
        if (device) {
            // Drop the atlas of a scene that this one replaces:
            this.#nextAtlasTex?.destroy();
            this.#nextAtlasTex = null;
            this.#numDraws = max(scene.itemCount * 2, 1);
            this.#numCubics = scene.cubicCount;
            this.#numInstances = scene.instanceCount;
            this.#cpuScene = {
                segs: scene.segs,
                cubics: scene.cubics,
                instances: scene.instances,
                transforms: scene.transforms,
                paintF: new Float32Array(scene.paints),
                paintU: new Uint32Array(scene.paints),
                gradients: new Uint32Array(scene.gradients),
                gradStops: scene.gradStops,
                texInfos: scene.texInfos,
                itemCount: scene.itemCount,
                cubicCount: scene.cubicCount,
                instanceCount: scene.instanceCount
            };
            this.#itemStats = null;
            let grewSceneBuf = false;
            for (const [key, minBytes] of SCENE_BUF_SPECS) {
                const data = scene[key];
                const slot = this.#sceneBufs[key];
                const need = ceil(max(data.byteLength, minBytes) / 4) * 4;
                if (!slot.buf || need > slot.cap) {
                    slot.buf?.destroy();
                    slot.cap = ceil(need * 1.25 / 4) * 4;
                    slot.buf = device.createBuffer({
                        size: slot.cap,
                        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
                    });
                    grewSceneBuf = true;
                }
                if (data.byteLength > 0) {
                    device.queue.writeBuffer(slot.buf, 0, data);
                }
            }
            if (scene.atlasCanvas &&
                scene.atlasWidth > 0 &&
                scene.atlasHeight > 0) {
                this.#ensureAtlasTexture(scene.atlasWidth, scene.atlasHeight);
                device.queue.copyExternalImageToTexture({ source: scene.atlasCanvas }, { texture: this.#atlasTex, premultipliedAlpha: true }, [scene.atlasUsedWidth, scene.atlasUsedHeight]);
            }
            else if (!scene.atlasWidth) {
                // Free the memory of an atlas that is no longer used:
                this.#ensureAtlasTexture(1, 1);
            }
            if (grewSceneBuf) {
                this.#bindGroupsDirty = true;
            }
        }
    }
    patchScene(patches) {
        const device = this.#device;
        const cpu = this.#cpuScene;
        if (device && cpu) {
            // Send whole blocks with all their changes instead of each change by
            // itself, as thousands of small writes slow down browsers:
            const changed = new Map();
            for (const { buf, offsetBytes, data } of patches) {
                let change = changed.get(buf);
                if (!change) {
                    const words = buf === 'paints' ? cpu.paintU : cpu[buf];
                    const blocks = new Uint8Array(ceil(words.length / BLOCK_WORDS));
                    change = { words, blocks };
                    changed.set(buf, change);
                }
                const start = offsetBytes / 4;
                const end = start + data.length;
                change.words.set(data, start);
                change.blocks.fill(1, floor(start / BLOCK_WORDS), ceil(end / BLOCK_WORDS));
            }
            for (const [buf, { words, blocks }] of changed) {
                let from = blocks.indexOf(1);
                while (from >= 0) {
                    const next = blocks.indexOf(0, from);
                    const to = next < 0 ? blocks.length : next;
                    const start = from * BLOCK_WORDS;
                    device.queue.writeBuffer(this.#sceneBufs[buf].buf, start * 4, words, start, min(to * BLOCK_WORDS, words.length) - start);
                    from = blocks.indexOf(1, to);
                }
            }
            if (changed.has('segs')) {
                this.#itemStats = null;
            }
        }
    }
    // Pass null when the selection is drawn elsewhere:
    uploadSelection(selection) {
        this.#selection?.upload(selection);
    }
    render(viewMatrix, pixelRatio) {
        const device = this.#device;
        const context = this.#context;
        if (!device || !context) {
            return false;
        }
        const enc = device.createCommandEncoder();
        const drawSelection = () => this.#selection?.draw(enc, context.getCurrentTexture().createView(), viewMatrix, pixelRatio, this.#width, this.#height);
        if (this.#numCubics === 0 || !this.#cpuScene) {
            const rp = enc.beginRenderPass({
                colorAttachments: [
                    {
                        view: context.getCurrentTexture().createView(),
                        loadOp: 'clear',
                        storeOp: 'store',
                        clearValue: { r: 0, g: 0, b: 0, a: 0 }
                    }
                ]
            });
            rp.end();
            drawSelection();
            device.queue.submit([enc.finish()]);
            return true;
        }
        const bounds = computeSceneBufferBounds(this.#cpuScene, viewMatrix, pixelRatio, this.#width, this.#height, (this.#itemStats ??= computeItemStats(this.#cpuScene)));
        if (bounds.tileCapped && !this.#warnedTileCap) {
            this.#warnedTileCap = true;
            console.warn(`Paper.js WebGPU: Tile work budget (${MAX_WORK_PER_TILE} ops/tile) ` +
                `exceeded (max ${bounds.maxTileWork}/tile); extra work in crowded ` +
                `tiles is skipped.`);
        }
        const caps = this.#getBufferCaps();
        if (bounds.flatSegs > caps.maxFlat ||
            bounds.pathTiles > caps.maxPathTiles ||
            bounds.tiledSegs > caps.maxTiled ||
            bounds.tileCmds > caps.maxCmds) {
            // Scene working buffers exceed device limits; fall back to Canvas 2D
            // instead of submitting a partial frame:
            this.#handleFatalError('WebGPU scene working buffers exceed device storage buffer limits.', false);
            return false;
        }
        const grew = this.#ensureWorkingBuffers(bounds.flatSegs, bounds.pathTiles, bounds.tiledSegs, bounds.tileCmds);
        if (grew || this.#bindGroupsDirty || !this.#bgClear) {
            this.#rebuildBindGroups();
            this.#bindGroupsDirty = false;
        }
        // View matrix scaled by pixelRatio maps project coords -> physical pixels:
        const a = viewMatrix[0] * pixelRatio;
        const b = viewMatrix[1] * pixelRatio;
        const c = viewMatrix[2] * pixelRatio;
        const d = viewMatrix[3] * pixelRatio;
        const tx = viewMatrix[4] * pixelRatio;
        const ty = viewMatrix[5] * pixelRatio;
        const viewScale = hypot(a, b);
        const det = a * d - b * c;
        const invDet = det !== 0 ? 1 / det : 0;
        const ia = d * invDet;
        const ib = -b * invDet;
        const ic = -c * invDet;
        const id = a * invDet;
        const itx = (c * ty - d * tx) * invDet;
        const ity = (b * tx - a * ty) * invDet;
        const f = this.#uniformF;
        const u = this.#uniformU;
        f[0] = a;
        f[1] = c;
        f[2] = tx;
        f[3] = viewScale;
        f[4] = b;
        f[5] = d;
        f[6] = ty;
        f[7] = pixelRatio;
        f[8] = ia;
        f[9] = ic;
        f[10] = itx;
        f[11] = 0;
        f[12] = ib;
        f[13] = id;
        f[14] = ity;
        f[15] = 0;
        u[16] = this.#width;
        u[17] = this.#height;
        u[18] = this.#tilesX;
        u[19] = this.#tilesY;
        u[20] = this.#numCubics;
        u[21] = this.#numInstances;
        u[22] = this.#numDraws;
        u[23] = this.#numTiles;
        u[24] = this.#maxFlatSegs;
        u[25] = this.#maxPathTiles;
        u[26] = this.#maxTiledSegs;
        u[27] = this.#maxTileCmds;
        device.queue.writeBuffer(this.#uniformBuf, 0, this.#uniformAB);
        device.queue.writeBuffer(this.#tileCmdOffsetBuf, 0, bounds.tileOffsets);
        const bgOutput = device.createBindGroup({
            layout: this.#pFine.getBindGroupLayout(1),
            entries: [
                { binding: 0, resource: context.getCurrentTexture().createView() }
            ]
        });
        const dispatch1D = (count) => {
            if (count > 0) {
                const groups = ceil(count / 256);
                if (groups <= 65535) {
                    cp.dispatchWorkgroups(groups);
                }
                else {
                    cp.dispatchWorkgroups(65535, ceil(groups / 65535));
                }
            }
        };
        for (const buffer of [this.#pathTileHeadBuf, this.#pathTileBackdropBuf]) {
            enc.clearBuffer(buffer, 0, bounds.pathTiles * 4);
        }
        const cp = enc.beginComputePass();
        cp.setPipeline(this.#pClear);
        cp.setBindGroup(0, this.#bgClear);
        dispatch1D(max(this.#numDraws, this.#numTiles));
        if (bounds.flatSegs > 0) {
            cp.setPipeline(this.#pFlatten);
            cp.setBindGroup(0, this.#bgFlatten);
            dispatch1D(this.#numCubics + this.#numInstances);
        }
        cp.setPipeline(this.#pAllocTiles);
        cp.setBindGroup(0, this.#bgAllocTiles);
        dispatch1D(this.#numDraws);
        if (bounds.flatSegs > 0) {
            cp.setPipeline(this.#pTileSegs);
            cp.setBindGroup(0, this.#bgTileSegs);
            dispatch1D(bounds.flatSegs);
        }
        cp.setPipeline(this.#pCoarse);
        cp.setBindGroup(0, this.#bgCoarse);
        dispatch1D(this.#numDraws);
        cp.setPipeline(this.#pFine);
        cp.setBindGroup(0, this.#bgFine);
        cp.setBindGroup(1, bgOutput);
        cp.dispatchWorkgroups(this.#tilesX, this.#tilesY);
        cp.end();
        drawSelection();
        device.queue.submit([enc.finish()]);
        return true;
    }
    #getBufferCaps() {
        return {
            maxFlat: floor(this.#maxBindBytes / 24),
            maxPathTiles: floor(this.#maxBindBytes / 4),
            maxTiled: floor(this.#maxBindBytes / 16),
            maxCmds: floor(this.#maxBindBytes / 16)
        };
    }
    // Submits nothing, as Firefox only looks for finished frames every 100 ms
    // otherwise:
    checkIdle() {
        this.#device?.queue.submit([]);
    }
    async waitIdle() {
        if (this.#device && !this.#destroyed) {
            await this.#device.queue.onSubmittedWorkDone();
        }
    }
    #handleFatalError(reason, logError = true) {
        if (logError) {
            console.error('Paper.js WebGPU error:', reason);
        }
        const device = this.#device;
        if (!this.#destroyed && device) {
            this.#device = null;
            this.#context = null;
            device.destroy();
            this.#onDeviceLost?.();
        }
    }
    destroy() {
        this.#destroyed = true;
        for (const { buf } of Object.values(this.#sceneBufs)) {
            buf?.destroy();
        }
        for (const buf of [
            this.#uniformBuf,
            this.#countersBuf,
            this.#drawBboxBuf,
            this.#drawMetaBuf,
            this.#flatSegsBuf,
            this.#pathTileHeadBuf,
            this.#pathTileBackdropBuf,
            this.#tiledSegsBuf,
            this.#tileCmdOffsetBuf,
            this.#tileCmdCountBuf,
            this.#tileCmdsBuf
        ]) {
            buf?.destroy();
        }
        this.#atlasTex?.destroy();
        this.#nextAtlasTex?.destroy();
        this.#selection?.destroy();
        this.#device?.destroy();
        this.#device = null;
        this.#context = null;
        this.#cpuScene = null;
        this.#itemStats = null;
    }
    #ensureAtlasTexture(w, h) {
        const device = this.#device;
        if (device &&
            !(this.#atlasTex?.width === w && this.#atlasTex.height === h)) {
            this.#setAtlasTexture(createAtlasTexture(device, w, h));
        }
    }
    #setAtlasTexture(texture) {
        this.#atlasTex?.destroy();
        this.#atlasTex = texture;
        this.#atlasView = texture.createView();
        this.#bindGroupsDirty = true;
    }
    /**
     * Sends some rows of the next scene's atlas, and with the last ones the scene
     * itself, until which the present one stays.
     */
    uploadAtlasRows({ canvas, y, height, scene, isLast }) {
        const device = this.#device;
        if (device) {
            const { atlasWidth, atlasHeight, atlasUsedWidth } = scene;
            if (!y) {
                this.#nextAtlasTex?.destroy();
                this.#nextAtlasTex = createAtlasTexture(device, atlasWidth, atlasHeight);
            }
            const texture = this.#nextAtlasTex;
            device.queue.copyExternalImageToTexture({ source: canvas }, { texture, origin: [0, y], premultipliedAlpha: true }, [atlasUsedWidth, height]);
            if (isLast) {
                this.#nextAtlasTex = null;
                this.#setAtlasTexture(texture);
                this.uploadScene(scene);
            }
        }
    }
    // Allocates or grows working storage buffers from exact CPU upper bounds so
    // shaders never overflow (no readback, no partial frames). If any required
    // bound exceeds device maxStorageBufferBindingSize / maxBufferSize, render()
    // falls back to Canvas 2D before submitting.
    #ensureWorkingBuffers(minFlat, minPathTiles, minTiled, minCmds) {
        const device = this.#device;
        const caps = this.#getBufferCaps();
        const grow = (need, cap) => min(cap, max(ceil(need * 1.25), min(4096, cap)));
        let grew = false;
        if (this.#numDraws > this.#allocatedDraws) {
            this.#allocatedDraws = max(this.#numDraws, 256);
            this.#drawBboxBuf?.destroy();
            this.#drawMetaBuf?.destroy();
            this.#drawBboxBuf = device.createBuffer({
                size: this.#allocatedDraws * 16,
                usage: GPUBufferUsage.STORAGE
            });
            this.#drawMetaBuf = device.createBuffer({
                size: this.#allocatedDraws * 32,
                usage: GPUBufferUsage.STORAGE
            });
            grew = true;
        }
        if (!this.#flatSegsBuf || minFlat > this.#maxFlatSegs) {
            this.#maxFlatSegs = grow(minFlat, caps.maxFlat);
            this.#flatSegsBuf?.destroy();
            this.#flatSegsBuf = device.createBuffer({
                size: this.#maxFlatSegs * 24,
                usage: GPUBufferUsage.STORAGE
            });
            grew = true;
        }
        if (!this.#pathTileHeadBuf || minPathTiles > this.#maxPathTiles) {
            this.#maxPathTiles = grow(minPathTiles, caps.maxPathTiles);
            this.#pathTileHeadBuf?.destroy();
            this.#pathTileBackdropBuf?.destroy();
            this.#pathTileHeadBuf = device.createBuffer({
                size: this.#maxPathTiles * 4,
                usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
            });
            this.#pathTileBackdropBuf = device.createBuffer({
                size: this.#maxPathTiles * 4,
                usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST
            });
            grew = true;
        }
        if (!this.#tiledSegsBuf || minTiled > this.#maxTiledSegs) {
            this.#maxTiledSegs = grow(minTiled, caps.maxTiled);
            this.#tiledSegsBuf?.destroy();
            this.#tiledSegsBuf = device.createBuffer({
                size: this.#maxTiledSegs * 16,
                usage: GPUBufferUsage.STORAGE
            });
            grew = true;
        }
        if (!this.#tileCmdsBuf || minCmds > this.#maxTileCmds) {
            this.#maxTileCmds = grow(minCmds, caps.maxCmds);
            this.#tileCmdsBuf?.destroy();
            this.#tileCmdsBuf = device.createBuffer({
                size: this.#maxTileCmds * 16,
                usage: GPUBufferUsage.STORAGE
            });
            grew = true;
        }
        return grew;
    }
    #rebuildBindGroups() {
        const device = this.#device;
        const sb = this.#sceneBufs;
        if (device &&
            this.#drawBboxBuf &&
            this.#tileCmdOffsetBuf &&
            this.#tileCmdCountBuf) {
            this.#bgClear = device.createBindGroup({
                layout: this.#pClear.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: { buffer: this.#uniformBuf } },
                    { binding: 1, resource: { buffer: this.#countersBuf } },
                    { binding: 2, resource: { buffer: this.#drawBboxBuf } },
                    { binding: 3, resource: { buffer: this.#tileCmdCountBuf } }
                ]
            });
            this.#bgFlatten = device.createBindGroup({
                layout: this.#pFlatten.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: { buffer: this.#uniformBuf } },
                    { binding: 1, resource: { buffer: sb.segs.buf } },
                    { binding: 2, resource: { buffer: sb.cubics.buf } },
                    { binding: 3, resource: { buffer: sb.transforms.buf } },
                    { binding: 4, resource: { buffer: sb.paints.buf } },
                    { binding: 5, resource: { buffer: this.#countersBuf } },
                    { binding: 6, resource: { buffer: this.#drawBboxBuf } },
                    { binding: 7, resource: { buffer: this.#flatSegsBuf } },
                    { binding: 8, resource: { buffer: sb.instances.buf } }
                ]
            });
            this.#bgAllocTiles = device.createBindGroup({
                layout: this.#pAllocTiles.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: { buffer: this.#uniformBuf } },
                    { binding: 1, resource: { buffer: this.#countersBuf } },
                    { binding: 2, resource: { buffer: this.#drawBboxBuf } },
                    { binding: 3, resource: { buffer: this.#drawMetaBuf } },
                    { binding: 4, resource: { buffer: sb.transforms.buf } },
                    { binding: 5, resource: { buffer: sb.paints.buf } }
                ]
            });
            this.#bgTileSegs = device.createBindGroup({
                layout: this.#pTileSegs.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: { buffer: this.#uniformBuf } },
                    { binding: 1, resource: { buffer: this.#countersBuf } },
                    { binding: 2, resource: { buffer: this.#flatSegsBuf } },
                    { binding: 3, resource: { buffer: this.#drawMetaBuf } },
                    { binding: 4, resource: { buffer: this.#pathTileHeadBuf } },
                    { binding: 5, resource: { buffer: this.#pathTileBackdropBuf } },
                    { binding: 6, resource: { buffer: this.#tiledSegsBuf } }
                ]
            });
            this.#bgCoarse = device.createBindGroup({
                layout: this.#pCoarse.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: { buffer: this.#uniformBuf } },
                    { binding: 2, resource: { buffer: this.#drawMetaBuf } },
                    { binding: 3, resource: { buffer: this.#pathTileHeadBuf } },
                    { binding: 4, resource: { buffer: this.#pathTileBackdropBuf } },
                    { binding: 5, resource: { buffer: this.#tileCmdOffsetBuf } },
                    { binding: 6, resource: { buffer: this.#tileCmdsBuf } },
                    { binding: 7, resource: { buffer: sb.paints.buf } },
                    { binding: 8, resource: { buffer: this.#tileCmdCountBuf } }
                ]
            });
            this.#bgFine = device.createBindGroup({
                layout: this.#pFine.getBindGroupLayout(0),
                entries: [
                    { binding: 0, resource: { buffer: this.#uniformBuf } },
                    { binding: 1, resource: { buffer: sb.paints.buf } },
                    { binding: 2, resource: { buffer: sb.gradients.buf } },
                    { binding: 3, resource: { buffer: sb.gradStops.buf } },
                    { binding: 4, resource: { buffer: this.#tileCmdOffsetBuf } },
                    { binding: 5, resource: { buffer: this.#tileCmdCountBuf } },
                    { binding: 6, resource: { buffer: this.#tileCmdsBuf } },
                    { binding: 7, resource: { buffer: this.#tiledSegsBuf } },
                    { binding: 8, resource: { buffer: sb.texInfos.buf } },
                    { binding: 9, resource: this.#atlasView },
                    { binding: 10, resource: this.#atlasSamp }
                ]
            });
        }
    }
}
// Per item: local control-point bounds (x0, y0, x1, y1), the sum of the square
// roots of the curves' flatness errors, the numbers of curves and lines, the
// length of their control polygons, the numbers of their caps and joins, and
// the indices of its first and last curve and instance:
const ITEM_STATS_STRIDE = 14;
/**
 * Sums up the curves of each packed item in its local coordinates, for
 * computeSceneBufferBounds() to bound its shader counts under any view.
 */
export function computeItemStats(scene) {
    const { segs, cubics, instances, itemCount } = scene;
    const { cubicCount, instanceCount } = scene;
    const createStats = (count) => {
        const stats = new Float64Array(count * ITEM_STATS_STRIDE);
        for (let so = 0; so < stats.length; so += ITEM_STATS_STRIDE) {
            stats[so] = stats[so + 1] = Infinity;
            stats[so + 2] = stats[so + 3] = -Infinity;
            stats[so + 10] = stats[so + 12] = Infinity;
            stats[so + 11] = stats[so + 13] = -1;
        }
        return stats;
    };
    const addCurve = (stats, so, i) => {
        const ci = i * 4;
        const o1 = cubics[ci] * 6;
        const o2 = cubics[ci + 1] * 6;
        const info = cubics[ci + 3];
        const x0 = segs[o1];
        const y0 = segs[o1 + 1];
        const x3 = segs[o2];
        const y3 = segs[o2 + 1];
        const x1 = x0 + segs[o1 + 4];
        const y1 = y0 + segs[o1 + 5];
        const x2 = x3 + segs[o2 + 2];
        const y2 = y3 + segs[o2 + 3];
        stats[so] = min(stats[so], x0, x1, x2, x3);
        stats[so + 1] = min(stats[so + 1], y0, y1, y2, y3);
        stats[so + 2] = max(stats[so + 2], x0, x1, x2, x3);
        stats[so + 3] = max(stats[so + 3], y0, y1, y2, y3);
        if (x1 === x0 && y1 === y0 && x2 === x3 && y2 === y3) {
            stats[so + 6]++;
        }
        else {
            stats[so + 4] += sqrt(max(hypot(x0 - 2 * x1 + x2, y0 - 2 * y1 + y2), hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3)));
            stats[so + 5]++;
        }
        stats[so + 7] += (hypot(x1 - x0, y1 - y0) +
            hypot(x2 - x1, y2 - y1) +
            hypot(x3 - x2, y3 - y2));
        stats[so + 8] += ((info & CUBIC_START_CAP ? 1 : 0) +
            (info & CUBIC_END_CAP ? 1 : 0));
        stats[so + 9] += cubics[ci + 2] !== INVALID_U32 ? 1 : 0;
    };
    const stats = createStats(itemCount);
    for (let i = 0; i < cubicCount; i++) {
        const itemIdx = cubics[i * 4 + 3] & CUBIC_ITEM_MASK;
        if (itemIdx !== CUBIC_ITEM_MASK) {
            const so = itemIdx * ITEM_STATS_STRIDE;
            addCurve(stats, so, i);
            stats[so + 10] = min(stats[so + 10], i);
            stats[so + 11] = i;
        }
    }
    // Sum up the curves of each shape once, then add them for its instances,
    // stretched by the matrices that place them:
    const shapes = new Map();
    const instF = new Float32Array(instances);
    const instU = new Uint32Array(instances);
    for (let i = 0; i < instanceCount; i++) {
        const io = i * INSTANCE_STRIDE;
        const start = instU[io + 6];
        let shape = shapes.get(start);
        if (!shape) {
            shape = createStats(1);
            const end = start + instU[io + 7];
            for (let j = start; j < end; j++) {
                addCurve(shape, 0, j);
            }
            shapes.set(start, shape);
        }
        const [x0, y0, x1, y1] = shape;
        const a = instF[io];
        const c = instF[io + 1];
        const tx = instF[io + 2];
        const b = instF[io + 3];
        const d = instF[io + 4];
        const ty = instF[io + 5];
        const stretch = getStretch(a, b, c, d);
        const so = instU[io + 8] * ITEM_STATS_STRIDE;
        stats[so] = min(stats[so], min(a * x0, a * x1) + min(c * y0, c * y1) + tx);
        stats[so + 1] = min(stats[so + 1], min(b * x0, b * x1) + min(d * y0, d * y1) + ty);
        stats[so + 2] = max(stats[so + 2], max(a * x0, a * x1) + max(c * y0, c * y1) + tx);
        stats[so + 3] = max(stats[so + 3], max(b * x0, b * x1) + max(d * y0, d * y1) + ty);
        stats[so + 4] += sqrt(stretch) * shape[4];
        stats[so + 5] += shape[5];
        stats[so + 6] += shape[6];
        stats[so + 7] += stretch * shape[7];
        stats[so + 8] += shape[8];
        stats[so + 9] += shape[9];
        stats[so + 12] = min(stats[so + 12], i);
        stats[so + 13] = i;
    }
    return stats;
}
// Returns the most that the matrix stretches a length, its largest singular
// value, with a margin for f32 rounding on the GPU:
function getStretch(a, b, c, d) {
    const sum = a * a + b * b + c * c + d * d;
    const det = a * d - b * c;
    return sqrt((sum + sqrt(max(sum * sum - 4 * det * det, 0))) / 2) * 1.001;
}
/**
 * Evaluates whether a packed item renders as a sub-pixel dot at the given
 * view transform and pixel ratio, returning its device-space center, coverage,
 * effective alpha, and weighted RGB color (matching WGSL `evalDot`).
 */
export function evaluateDotItem(scene, itemIdx, viewMatrix, pixelRatio) {
    const { transforms } = scene;
    const paintF = 'paintF' in scene ? scene.paintF : new Float32Array(scene.paints);
    const paintU = 'paintU' in scene ? scene.paintU : new Uint32Array(scene.paints);
    const po = itemIdx * PAINT_STRIDE;
    const flags = paintU[po + 11];
    if (!(flags & PAINT_AS_DOT)) {
        return {
            isDot: false,
            cx: 0,
            cy: 0,
            maxDim: Infinity,
            coverage: 0,
            alpha: 0,
            rgb: [0, 0, 0]
        };
    }
    const va = viewMatrix[0] * pixelRatio;
    const vb = viewMatrix[1] * pixelRatio;
    const vc = viewMatrix[2] * pixelRatio;
    const vd = viewMatrix[3] * pixelRatio;
    const vtx = viewMatrix[4] * pixelRatio;
    const vty = viewMatrix[5] * pixelRatio;
    const viewScale = hypot(va, vb);
    const to = itemIdx * 8;
    const wa = transforms[to];
    const wc = transforms[to + 1];
    const wtx = transforms[to + 2];
    const wb = transforms[to + 4];
    const wd = transforms[to + 5];
    const wty = transforms[to + 6];
    const ma = va * wa + vc * wb;
    const mc = va * wc + vc * wd;
    const mtx = va * wtx + vc * wty + vtx;
    const mb = vb * wa + vd * wb;
    const md = vb * wc + vd * wd;
    const mty = vb * wtx + vd * wty + vty;
    const lcx = paintF[po + 16];
    const lcy = paintF[po + 17];
    const lhx = paintF[po + 18];
    const lhy = paintF[po + 19];
    const cx = ma * lcx + mc * lcy + mtx;
    const cy = mb * lcx + md * lcy + mty;
    const devHx = abs(ma) * lhx + abs(mc) * lhy;
    const devHy = abs(mb) * lhx + abs(md) * lhy;
    const detTotal = abs(ma * md - mc * mb);
    const strokeW = paintF[po + 8];
    const hasFill = (flags & PAINT_HAS_FILL) !== 0;
    const hasStroke = (flags & PAINT_HAS_STROKE) !== 0 && strokeW > 0;
    const itemScale = sqrt(max(abs(wa * wd - wc * wb), 1e-8));
    const strokeScale = flags & PAINT_STROKE_SCALING ? viewScale * itemScale : pixelRatio;
    const halfW = hasStroke ? strokeW * 0.5 * strokeScale : 0;
    const maxDim = 2 * (max(devHx, devHy) + halfW);
    const devFillArea = hasFill ? paintF[po + 14] * detTotal : 0;
    const scale1D = sqrt(detTotal);
    const devStrokeArea = hasStroke
        ? paintF[po + 15] * scale1D * strokeW * strokeScale
        : 0;
    const totalArea = devFillArea + devStrokeArea;
    const isDot = maxDim <= DOT_MAX_PX && totalArea <= DOT_MAX_AREA;
    if (!isDot) {
        return {
            isDot: false,
            cx,
            cy,
            maxDim,
            coverage: 0,
            alpha: 0,
            rgb: [0, 0, 0]
        };
    }
    if (totalArea <= 0) {
        return {
            isDot: true,
            cx,
            cy,
            maxDim,
            coverage: 0,
            alpha: 0,
            rgb: [0, 0, 0]
        };
    }
    const wStroke = min(max(devStrokeArea / totalArea, 0), 1);
    const wFill = 1 - wStroke;
    const fa = paintF[po + 3];
    const sa = paintF[po + 7];
    const combAlpha = fa * wFill + sa * wStroke;
    const coverage = min(totalArea, 1);
    const alpha = combAlpha * paintF[po + 10] * coverage;
    const invDen = combAlpha > 1e-6 ? 1 / combAlpha : 0;
    const rgb = [
        (paintF[po] * fa * wFill + paintF[po + 4] * sa * wStroke) * invDen,
        (paintF[po + 1] * fa * wFill + paintF[po + 5] * sa * wStroke) * invDen,
        (paintF[po + 2] * fa * wFill + paintF[po + 6] * sa * wStroke) * invDen
    ];
    return { isDot: true, cx, cy, maxDim, coverage, alpha, rgb };
}
/**
 * Computes safe upper bounds on all four GPU working storage buffer counts
 * (`flatSegs`, `pathTiles`, `tiledSegs`, `tileCmds`), sub-pixel dot counts,
 * and per-tile cap status from the packed scene and view matrix.
 */
export function computeSceneBufferBounds(scene, viewMatrix, pixelRatio, width, height, itemStats = computeItemStats(scene)) {
    const { segs, cubics, instances, transforms, itemCount } = scene;
    const instF = new Float32Array(instances);
    const instU = new Uint32Array(instances);
    const paintF = 'paintF' in scene ? scene.paintF : new Float32Array(scene.paints);
    const paintU = 'paintU' in scene ? scene.paintU : new Uint32Array(scene.paints);
    const tilesX = ceil(width / 16);
    const tilesY = ceil(height / 16);
    const numTiles = tilesX * tilesY;
    const a = viewMatrix[0] * pixelRatio;
    const b = viewMatrix[1] * pixelRatio;
    const c = viewMatrix[2] * pixelRatio;
    const d = viewMatrix[3] * pixelRatio;
    const tx = viewMatrix[4] * pixelRatio;
    const ty = viewMatrix[5] * pixelRatio;
    const viewScale = hypot(a, b);
    const numDraws = max(itemCount * 2, 1);
    // Ranges of tiles only mark their corners, as they can cover the whole view.
    // The marks are summed up at the end, below a first row that remains empty:
    const stride = tilesX + 1;
    const tileCounts = new Int32Array(stride * (tilesY + 2));
    const tileWork = new Int32Array(stride * (tilesY + 2));
    const markTiles = (x0, y0, x1, y1, work) => {
        const top = (y0 + 1) * stride;
        const bottom = (y1 + 2) * stride;
        tileCounts[top + x0]++;
        tileCounts[top + x1 + 1]--;
        tileCounts[bottom + x0]--;
        tileCounts[bottom + x1 + 1]++;
        tileWork[top + x0] += work;
        tileWork[top + x1 + 1] -= work;
        tileWork[bottom + x0] -= work;
        tileWork[bottom + x1 + 1] += work;
    };
    const isDot = new Uint8Array(itemCount);
    let dotCount = 0;
    // Use a 0.99 safety factor on CPU so f32/f64 rounding near the boundary
    // never causes CPU bounds to underestimate GPU segment/tile allocations:
    const cpuDotMax = DOT_MAX_PX * 0.99;
    const cpuAreaMax = DOT_MAX_AREA * 0.99;
    for (let itemIdx = 0; itemIdx < itemCount; itemIdx++) {
        const po = itemIdx * PAINT_STRIDE;
        const flags = paintU[po + 11];
        if (!(flags & PAINT_AS_DOT)) {
            continue;
        }
        const to = itemIdx * 8;
        const wa = transforms[to];
        const wc = transforms[to + 1];
        const wtx = transforms[to + 2];
        const wb = transforms[to + 4];
        const wd = transforms[to + 5];
        const wty = transforms[to + 6];
        const ma = a * wa + c * wb;
        const mc = a * wc + c * wd;
        const mtx = a * wtx + c * wty + tx;
        const mb = b * wa + d * wb;
        const md = b * wc + d * wd;
        const mty = b * wtx + d * wty + ty;
        const lhx = paintF[po + 18];
        const lhy = paintF[po + 19];
        const devHx = abs(ma) * lhx + abs(mc) * lhy;
        const devHy = abs(mb) * lhx + abs(md) * lhy;
        const detTotal = abs(ma * md - mc * mb);
        const strokeW = paintF[po + 8];
        const hasFill = (flags & PAINT_HAS_FILL) !== 0;
        const hasStroke = (flags & PAINT_HAS_STROKE) !== 0 && strokeW > 0;
        const itemScale = sqrt(max(abs(wa * wd - wc * wb), 1e-8));
        const strokeScale = flags & PAINT_STROKE_SCALING ? viewScale * itemScale : pixelRatio;
        const halfW = hasStroke ? strokeW * 0.5 * strokeScale : 0;
        const maxDim = 2 * (max(devHx, devHy) + halfW);
        const devFillArea = hasFill ? paintF[po + 14] * detTotal : 0;
        const devStrokeArea = hasStroke
            ? paintF[po + 15] * sqrt(detTotal) * strokeW * strokeScale
            : 0;
        if (maxDim <= cpuDotMax && devFillArea + devStrokeArea <= cpuAreaMax) {
            isDot[itemIdx] = 1;
            dotCount++;
            const lcx = paintF[po + 16];
            const lcy = paintF[po + 17];
            const cx = ma * lcx + mc * lcy + mtx;
            const cy = mb * lcx + md * lcy + mty;
            // Pad dot centers by 0.01 px so f64/f32 rounding on tile boundaries never
            // leaves a tile's contiguous command slice short on GPU:
            if (cx + 0.01 >= 0 &&
                cy + 0.01 >= 0 &&
                cx - 0.01 < width &&
                cy - 0.01 < height) {
                const t0x = max(floor((cx - 0.01) / 16), 0);
                const t1x = min(floor((cx + 0.01) / 16), tilesX - 1);
                const t0y = max(floor((cy - 0.01) / 16), 0);
                const t1y = min(floor((cy + 0.01) / 16), tilesY - 1);
                if (t0x <= t1x && t0y <= t1y) {
                    markTiles(t0x, t0y, t1x, t1y, 1);
                }
            }
        }
    }
    let flatSegs = 0;
    let tiledSegs = 0;
    let pathTiles = 0;
    if (dotCount < itemCount) {
        const drawFlatSegs = new Uint32Array(numDraws);
        const minTx = new Int32Array(numDraws).fill(0x7fffffff);
        const minTy = new Int32Array(numDraws).fill(0x7fffffff);
        const maxTx = new Int32Array(numDraws).fill(-0x7fffffff);
        const maxTy = new Int32Array(numDraws).fill(-0x7fffffff);
        // Grows the tile range of a draw to cover the given device box:
        const addTiles = (drawId, x0, y0, x1, y1) => {
            minTx[drawId] = min(minTx[drawId], floor(x0 / 16));
            minTy[drawId] = min(minTy[drawId], floor(y0 / 16));
            maxTx[drawId] = max(maxTx[drawId], floor(x1 / 16));
            maxTy[drawId] = max(maxTy[drawId], floor(y1 / 16));
        };
        // Returns the most dashes that start on the curve and are drawn: those in
        // view, and one that runs on from each of its pieces, see addDashes() in
        // SHADER_FLATTEN:
        const getDashCount = (seg, itemIdx, itemScale, isLine, pieces, padding) => {
            const po = itemIdx * PAINT_STRIDE;
            const to = itemIdx * 8;
            const flags = paintU[po + 11];
            const count = paintU[po + 15];
            const o = paintU[po + 14] + count + (seg - paintU[po + 16]) * 4;
            const isScaling = flags & PAINT_STROKE_SCALING;
            const lengthScale = isScaling ? viewScale * itemScale : viewScale;
            const patternScale = isScaling ? lengthScale : pixelRatio;
            // Items that are scaled unevenly fit more of their length in the view:
            let squeeze = 1;
            if (isScaling) {
                const wa = transforms[to];
                const wc = transforms[to + 1];
                const wb = transforms[to + 4];
                const wd = transforms[to + 5];
                const ma = a * wa + c * wb;
                const mc = a * wc + c * wd;
                const mb = b * wa + d * wb;
                const md = b * wc + d * wd;
                const det = max(abs(ma * md - mc * mb), 1e-8);
                squeeze = max(lengthScale * getStretch(ma, mb, mc, md) / det, 1);
            }
            // Fitting the pattern to a run shrinks it to two thirds at most, unless
            // the run is shorter than one period:
            const isAligned = flags & PAINT_DASH_CORNERS;
            const period = max(paintF[po + 18] * patternScale, 0.5) * 0.99;
            const getCount = (length, visits) => {
                const periods = isAligned ? 1.5 * length / period + 1 : length / period;
                return (periods + 2 * visits) * count / 2;
            };
            // Curves turn at most twice along each axis, so that they cross the view
            // three times, and enter it at most seven times:
            const length = (segs[o + 1] - segs[o]) * lengthScale;
            const viewLength = (width + height + 4 * padding + 8) * squeeze;
            const visible = isLine
                ? getCount(viewLength, 1)
                : getCount(3 * viewLength, 7);
            return ceil(min(getCount(length, 1), visible + pieces));
        };
        // Counts one curve of the item as the shaders do, with its points placed by
        // the matrix at the offset, for items that cross the edges where the
        // shaders cull curves:
        const addCurve = (i, itemIdx, matrices, mo) => {
            const ci = i * 4;
            const seg0 = cubics[ci];
            const seg1 = cubics[ci + 1];
            const nextSeg = cubics[ci + 2];
            const info = cubics[ci + 3];
            const po = itemIdx * PAINT_STRIDE;
            const flags = paintU[po + 11];
            const fillOnly = (info & CUBIC_FILL_ONLY) !== 0;
            const hasFill = (flags & PAINT_HAS_FILL) !== 0;
            const strokeW = paintF[po + 8];
            const hasStroke = (!fillOnly &&
                (flags & PAINT_HAS_STROKE) !== 0 &&
                strokeW > 0);
            if (!hasFill && !hasStroke) {
                return;
            }
            const m0 = matrices[mo];
            const m1 = matrices[mo + 1];
            const m2 = matrices[mo + 2];
            const m4 = matrices[mo + 4];
            const m5 = matrices[mo + 5];
            const m6 = matrices[mo + 6];
            const o1 = seg0 * 6;
            const o2 = seg1 * 6;
            const rx0 = segs[o1];
            const ry0 = segs[o1 + 1];
            const hOutX = segs[o1 + 4];
            const hOutY = segs[o1 + 5];
            const rx3 = segs[o2];
            const ry3 = segs[o2 + 1];
            const hInX = segs[o2 + 2];
            const hInY = segs[o2 + 3];
            const isLine = hOutX === 0 && hOutY === 0 && hInX === 0 && hInY === 0;
            const wx0 = m0 * rx0 + m1 * ry0 + m2;
            const wy0 = m4 * rx0 + m5 * ry0 + m6;
            const wx3 = m0 * rx3 + m1 * ry3 + m2;
            const wy3 = m4 * rx3 + m5 * ry3 + m6;
            const p0x = a * wx0 + c * wy0 + tx;
            const p0y = b * wx0 + d * wy0 + ty;
            const p3x = a * wx3 + c * wy3 + tx;
            const p3y = b * wx3 + d * wy3 + ty;
            let p1x = p0x;
            let p1y = p0y;
            let p2x = p3x;
            let p2y = p3y;
            if (!isLine) {
                const rx1 = rx0 + hOutX;
                const ry1 = ry0 + hOutY;
                const rx2 = rx3 + hInX;
                const ry2 = ry3 + hInY;
                const wx1 = m0 * rx1 + m1 * ry1 + m2;
                const wy1 = m4 * rx1 + m5 * ry1 + m6;
                const wx2 = m0 * rx2 + m1 * ry2 + m2;
                const wy2 = m4 * rx2 + m5 * ry2 + m6;
                p1x = a * wx1 + c * wy1 + tx;
                p1y = b * wx1 + d * wy1 + ty;
                p2x = a * wx2 + c * wy2 + tx;
                p2y = b * wx2 + d * wy2 + ty;
            }
            const to = itemIdx * 8;
            const det = (transforms[to] * transforms[to + 5] -
                transforms[to + 1] * transforms[to + 4]);
            const itemScale = sqrt(max(abs(det), 1e-8));
            const strokeScale = flags & PAINT_STROKE_SCALING ? viewScale * itemScale : pixelRatio;
            const halfW = hasStroke ? strokeW * 0.5 * strokeScale : 0;
            const miterLimit = paintF[po + 9];
            const padMax = halfW * max(miterLimit, 2) + 1.5;
            const cMinX = min(p0x, p1x, p2x, p3x);
            const cMinY = min(p0y, p1y, p2y, p3y);
            const cMaxX = max(p0x, p1x, p2x, p3x);
            const cMaxY = max(p0y, p1y, p2y, p3y);
            // Match SHADER_FLATTEN viewport cull with a 2 px float-rounding margin:
            if (cMaxY + padMax + 2 < 0 || cMinY - padMax - 2 > height) {
                return;
            }
            const strokeFirst = (flags & PAINT_STROKE_FIRST) !== 0;
            const fillDrawId = strokeFirst ? itemIdx * 2 + 1 : itemIdx * 2;
            const strokeDrawId = strokeFirst ? itemIdx * 2 : itemIdx * 2 + 1;
            // Fills reach up to the curves right of the viewport:
            if (cMinX - padMax - 2 > width) {
                if (hasFill) {
                    addTiles(fillDrawId, cMinX - 1, cMinY - 1, cMaxX + 1, cMaxY + 1);
                }
                return;
            }
            let n = 1;
            if (!isLine) {
                const e0x = p0x - 2 * p1x + p2x;
                const e0y = p0y - 2 * p1y + p2y;
                const e1x = p1x - 2 * p2x + p3x;
                const e1y = p1y - 2 * p2y + p3y;
                const maxErr = max(hypot(e0x, e0y), hypot(e1x, e1y));
                if (maxErr > 0) {
                    n = min(512, max(1, ceil(sqrt(3 * maxErr)) + 1));
                }
            }
            const capType = (flags >> 5) & 3;
            const joinType = (flags >> 7) & 3;
            const capSegs = getCapSegments(capType, halfW);
            const isDashed = hasStroke && (flags & PAINT_DASHED) !== 0;
            const hasCaps = hasStroke && !isDashed;
            const startCap = hasCaps && (info & CUBIC_START_CAP) !== 0 ? capSegs : 0;
            const endCap = hasCaps && (info & CUBIC_END_CAP) !== 0 ? capSegs : 0;
            const joinSegs = hasStroke && nextSeg !== INVALID_U32
                ? getJoinSegments(joinType, halfW)
                : 0;
            const cFillFlat = hasFill ? n : 0;
            const dashes = isDashed
                ? getDashCount(seg0, itemIdx, itemScale, isLine, n, padMax)
                : 0;
            const dashCaps = isDashed ? 2 * (dashes + 1) : 0;
            const dashEdges = isDashed ? 2 : 0;
            const arcSegs = hasStroke && !isLine ? getArcSegments(halfW) : 0;
            const cStrokeFlat = hasStroke
                ? 2 * (n + dashes) +
                    dashCaps * capSegs +
                    dashEdges +
                    arcSegs +
                    startCap +
                    endCap +
                    joinSegs +
                    EDGE_SEGS
                : 0;
            flatSegs += cFillFlat + cStrokeFlat;
            const clipX0 = max(floor((cMinX - padMax - 1) / 16), 0);
            const clipY0 = max(floor((cMinY - padMax - 1) / 16), 0);
            const clipX1 = min(floor((cMaxX + padMax + 1) / 16), tilesX - 1);
            const clipY1 = min(floor((cMaxY + padMax + 1) / 16), tilesY - 1);
            const clipW = clipX1 >= clipX0 ? clipX1 - clipX0 + 1 : 0;
            const clipH = clipY1 >= clipY0 ? clipY1 - clipY0 + 1 : 0;
            if (clipW > 0 && clipH > 0) {
                drawFlatSegs[fillDrawId] += cFillFlat;
                drawFlatSegs[strokeDrawId] += cStrokeFlat;
                let cFillTiled = 0;
                let cStrokeTiled = 0;
                if (isLine) {
                    const lineCross = (min(floor(abs(p3x - p0x) / 16) + 1, clipW) +
                        min(floor(abs(p3y - p0y) / 16) + 1, clipH) +
                        1);
                    if (hasFill) {
                        cFillTiled = lineCross;
                    }
                    if (hasStroke) {
                        cStrokeTiled = 2 * lineCross;
                    }
                }
                else {
                    const vx = abs(p1x - p0x) + abs(p2x - p1x) + abs(p3x - p2x);
                    const vy = abs(p1y - p0y) + abs(p2y - p1y) + abs(p3y - p2y);
                    if (hasFill) {
                        const cx = min(floor(vx / 16) + 3, 3 * clipW);
                        const cy = min(floor(vy / 16) + 3, 3 * clipH);
                        cFillTiled = min(n + cx + cy, n * (clipW + clipH));
                    }
                    if (hasStroke) {
                        const scx = min(floor((vx + 6 * halfW) / 16) + 7, 7 * clipW);
                        const scy = min(floor((vy + 6 * halfW) / 16) + 7, 7 * clipH);
                        cStrokeTiled = (2 * min(n + scx + scy, n * (clipW + clipH)) +
                            3 * arcSegs);
                    }
                }
                if (hasStroke) {
                    // Splitting a side at dashes crosses at most 3 more tiles each time:
                    const edgePer = min(floor(3 * halfW / 16) + 3, clipW + clipH);
                    cStrokeTiled += (6 * dashes +
                        dashCaps * getCapTiles(capType, capSegs, halfW, clipW + clipH) +
                        (EDGE_SEGS + dashEdges) * edgePer);
                }
                if (hasStroke && (startCap || endCap || joinSegs)) {
                    const p0Vis = (p0x + padMax + 1 >= 0 &&
                        p0x - padMax - 1 <= width &&
                        p0y + padMax + 1 >= 0 &&
                        p0y - padMax - 1 <= height);
                    const p3Vis = (p3x + padMax + 1 >= 0 &&
                        p3x - padMax - 1 <= width &&
                        p3y + padMax + 1 >= 0 &&
                        p3y - padMax - 1 <= height);
                    const capTiles = getCapTiles(capType, capSegs, halfW, clipW + clipH);
                    const joinTiles = getJoinTiles(joinType, joinSegs, halfW, padMax, clipW + clipH);
                    cStrokeTiled += ((p0Vis && startCap ? capTiles : 0) +
                        (p3Vis ? (endCap ? capTiles : 0) + joinTiles : 0));
                }
                tiledSegs += cFillTiled + cStrokeTiled;
            }
            if (hasFill) {
                addTiles(fillDrawId, cMinX - 1, cMinY - 1, cMaxX + 1, cMaxY + 1);
            }
            if (hasStroke) {
                addTiles(strokeDrawId, cMinX - padMax - 1, cMinY - padMax - 1, cMaxX + padMax + 1, cMaxY + padMax + 1);
            }
        };
        // Bound the shader counts of the other items from their local curve sums,
        // scaled by the largest stretch of their device matrix:
        for (let itemIdx = 0; itemIdx < itemCount; itemIdx++) {
            const so = itemIdx * ITEM_STATS_STRIDE;
            const curves = itemStats[so + 5];
            const lines = itemStats[so + 6];
            const count = curves + lines;
            if (isDot[itemIdx] || !count) {
                continue;
            }
            const po = itemIdx * PAINT_STRIDE;
            const flags = paintU[po + 11];
            const strokeW = paintF[po + 8];
            const hasFill = (flags & PAINT_HAS_FILL) !== 0;
            const hasStroke = (flags & PAINT_HAS_STROKE) !== 0 && strokeW > 0;
            if (!hasFill && !hasStroke) {
                continue;
            }
            const to = itemIdx * 8;
            const wa = transforms[to];
            const wc = transforms[to + 1];
            const wtx = transforms[to + 2];
            const wb = transforms[to + 4];
            const wd = transforms[to + 5];
            const wty = transforms[to + 6];
            const ma = a * wa + c * wb;
            const mc = a * wc + c * wd;
            const mtx = a * wtx + c * wty + tx;
            const mb = b * wa + d * wb;
            const md = b * wc + d * wd;
            const mty = b * wtx + d * wty + ty;
            // Device bounds of the item's control points, from its local box:
            const lx0 = itemStats[so];
            const ly0 = itemStats[so + 1];
            const lx1 = itemStats[so + 2];
            const ly1 = itemStats[so + 3];
            const minX = min(ma * lx0, ma * lx1) + min(mc * ly0, mc * ly1) + mtx;
            const maxX = max(ma * lx0, ma * lx1) + max(mc * ly0, mc * ly1) + mtx;
            const minY = min(mb * lx0, mb * lx1) + min(md * ly0, md * ly1) + mty;
            const maxY = max(mb * lx0, mb * lx1) + max(md * ly0, md * ly1) + mty;
            const itemScale = sqrt(max(abs(wa * wd - wc * wb), 1e-8));
            const strokeScale = flags & PAINT_STROKE_SCALING ? viewScale * itemScale : pixelRatio;
            const halfW = hasStroke ? strokeW * 0.5 * strokeScale : 0;
            const miterLimit = paintF[po + 9];
            const padMax = halfW * max(miterLimit, 2) + 1.5;
            // Match SHADER_FLATTEN viewport cull with a 2 px float-rounding margin,
            // skipping items that it culls whole and counting the curves of items
            // that it culls in part, and of dashed ones:
            if (maxY + padMax + 2 < 0 ||
                minY - padMax - 2 > height ||
                minX - padMax - 2 > width) {
                continue;
            }
            if (flags & PAINT_DASHED ||
                minY - padMax - 2 < 0 ||
                maxY + padMax + 2 > height ||
                maxX + padMax + 2 > width) {
                for (let i = itemStats[so + 10]; i <= itemStats[so + 11]; i++) {
                    if ((cubics[i * 4 + 3] & CUBIC_ITEM_MASK) === itemIdx) {
                        addCurve(i, itemIdx, transforms, to);
                    }
                }
                for (let i = itemStats[so + 12]; i <= itemStats[so + 13]; i++) {
                    const io = i * INSTANCE_STRIDE;
                    if (instU[io + 8] === itemIdx) {
                        const ia = instF[io];
                        const ic = instF[io + 1];
                        const itx = instF[io + 2];
                        const ib = instF[io + 3];
                        const id = instF[io + 4];
                        const ity = instF[io + 5];
                        const placed = [
                            wa * ia + wc * ib,
                            wa * ic + wc * id,
                            wa * itx + wc * ity + wtx,
                            0,
                            wb * ia + wd * ib,
                            wb * ic + wd * id,
                            wb * itx + wd * ity + wty
                        ];
                        const start = instU[io + 6];
                        const end = start + instU[io + 7];
                        for (let j = start; j < end; j++) {
                            addCurve(j, itemIdx, placed, 0);
                        }
                    }
                }
                continue;
            }
            // Bound how much the device matrix stretches the curves' flatness errors
            // and control polygons:
            const stretch = getStretch(ma, mb, mc, md);
            // Each curve flattens into ceil(sqrt(3 * err)) + 1 <= sqrt(3 * err) + 2
            // segments, each line into one:
            const segments = (sqrt(3 * stretch) * itemStats[so + 4] +
                2 * curves +
                lines);
            const polygon = SQRT2 * stretch * itemStats[so + 7];
            const caps = itemStats[so + 8];
            const joins = itemStats[so + 9];
            const capType = (flags >> 5) & 3;
            const joinType = (flags >> 7) & 3;
            const capSegs = getCapSegments(capType, halfW);
            const joinSegs = getJoinSegments(joinType, halfW);
            const arcSegs = curves * getArcSegments(halfW);
            const fillFlat = hasFill ? ceil(segments) : 0;
            const strokeFlat = hasStroke
                ? ceil(2 * segments +
                    arcSegs +
                    caps * capSegs +
                    joins * joinSegs +
                    EDGE_SEGS * count)
                : 0;
            flatSegs += fillFlat + strokeFlat;
            const clipSum = ((min(maxX + padMax + 1, width) - max(minX - padMax - 1, 0)) / 16 +
                (min(maxY + padMax + 1, height) - max(minY - padMax - 1, 0)) / 16 +
                4);
            const strokeFirst = (flags & PAINT_STROKE_FIRST) !== 0;
            const fillDrawId = strokeFirst ? itemIdx * 2 + 1 : itemIdx * 2;
            const strokeDrawId = strokeFirst ? itemIdx * 2 : itemIdx * 2 + 1;
            // Per curve, the shaders cross at most n + |dx| / 16 + |dy| / 16 + 6
            // tiles for fills, per line |dx| / 16 + |dy| / 16 + 3, and twice that,
            // widened by the stroke, for strokes:
            if (hasFill) {
                drawFlatSegs[fillDrawId] += fillFlat;
                tiledSegs += ceil(segments + polygon / 16 + 6 * curves + 3 * lines);
                addTiles(fillDrawId, minX - 1, minY - 1, maxX + 1, maxY + 1);
            }
            if (hasStroke) {
                const edgePer = min(floor(3 * halfW / 16) + 3, clipSum);
                const capTiles = getCapTiles(capType, capSegs, halfW, clipSum);
                const joinTiles = getJoinTiles(joinType, joinSegs, halfW, padMax, clipSum);
                drawFlatSegs[strokeDrawId] += strokeFlat;
                tiledSegs += ceil(2 * (segments +
                    (polygon + 12 * halfW * curves) / 16 +
                    14 * curves +
                    3 * lines) +
                    3 * arcSegs +
                    caps * capTiles +
                    EDGE_SEGS * count * edgePer +
                    joins * joinTiles);
                addTiles(strokeDrawId, minX - padMax - 1, minY - padMax - 1, maxX + padMax + 1, maxY + padMax + 1);
            }
        }
        for (let drawId = 0; drawId < numDraws; drawId++) {
            const mnX = max(minTx[drawId], 0);
            const mnY = max(minTy[drawId], 0);
            const mxX = min(maxTx[drawId], tilesX - 1);
            const mxY = min(maxTy[drawId], tilesY - 1);
            if (mnX <= mxX && mnY <= mxY) {
                const area = (mxX - mnX + 1) * (mxY - mnY + 1);
                const workPerTile = max(1, ceil(drawFlatSegs[drawId] / area));
                pathTiles += area;
                markTiles(mnX, mnY, mxX, mxY, workPerTile);
            }
        }
    }
    let tileCmds = 0;
    let maxTileCmds = 0;
    let maxTileWork = 0;
    const tileOffsets = new Uint32Array(numTiles + 1);
    for (let y = 0, tile = 0; y < tilesY; y++) {
        let rowCount = 0;
        let rowWork = 0;
        for (let x = 0; x < tilesX; x++) {
            const i = (y + 1) * stride + x;
            rowCount += tileCounts[i];
            rowWork += tileWork[i];
            const count = (tileCounts[i] = rowCount + tileCounts[i - stride]);
            const work = (tileWork[i] = rowWork + tileWork[i - stride]);
            maxTileCmds = max(maxTileCmds, count);
            maxTileWork = max(maxTileWork, work);
            tileOffsets[tile++] = tileCmds;
            tileCmds += min(count, MAX_WORK_PER_TILE);
        }
    }
    tileOffsets[numTiles] = tileCmds;
    // SHADER_COARSE writes each tile into its contiguous [offset, nextOffset)
    // slice capped at MAX_WORK_PER_TILE, and SHADER_FINE stops past that budget:
    return {
        flatSegs,
        pathTiles,
        tiledSegs,
        tileCmds,
        tileOffsets,
        dotCount,
        maxTileCmds,
        maxTileWork,
        tileCapped: maxTileWork > MAX_WORK_PER_TILE
    };
}
// Returns the most segments that SHADER_FLATTEN draws a join with. Round ones
// take the steps of a half circle at most, and one to bridge the inner bend:
function getJoinSegments(joinType, halfWidth) {
    return joinType === 1
        ? ceil(PI * sqrt(halfWidth / 2)) + 2
        : joinType === 0
            ? 3
            : 2;
}
// Returns the most segments that SHADER_FLATTEN draws a cap with, where round
// ones take the steps of a half circle:
function getCapSegments(capType, halfWidth) {
    return capType === 1
        ? max(ceil(PI * sqrt(halfWidth / 2)) + 1, 4)
        : capType === 2
            ? 3
            : 1;
}
// Returns the most segments that SHADER_FLATTEN adds to the sides of a curve to
// round its bends. Curves turn by a full circle at most. The shader does so from
// a half width of 1, which it may round up to:
function getArcSegments(halfWidth) {
    return halfWidth > 0.99 ? ceil(2 * PI * sqrt(halfWidth / 2)) + 1 : 0;
}
// Returns the most tiles that the segments of a cap cross. The arc of round
// ones measures 4 half widths along both axes together:
function getCapTiles(capType, segments, halfWidth, clip) {
    return capType === 1
        ? 3 * segments + ceil(halfWidth / 4)
        : segments * min(floor(3 * halfWidth / 16) + 3, clip);
}
// Returns the most tiles that the segments of a join cross. The arc and bridge
// of round ones measure less than 8 half widths along both axes together:
function getJoinTiles(joinType, segments, halfWidth, padding, clip) {
    return joinType === 1
        ? 3 * segments + ceil(halfWidth / 2)
        : segments * min(floor(3 * padding / 16) + 3, clip);
}
function createAtlasTexture(device, width, height) {
    return device.createTexture({
        size: [width, height],
        format: 'rgba8unorm',
        usage: (GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.RENDER_ATTACHMENT)
    });
}
