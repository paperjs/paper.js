import { MAX_WORK_PER_TILE } from './shaders.ts';
import type { AtlasRows, BufferPatch, PackedScene } from '../gpu/SceneSync.ts';
import type { PackedSelection } from '../gpu/SelectionSync.ts';
export { MAX_WORK_PER_TILE };
export interface SceneBufferBounds {
    flatSegs: number;
    pathTiles: number;
    tiledSegs: number;
    tileCmds: number;
    tileOffsets: Uint32Array;
    dotCount: number;
    maxTileCmds: number;
    maxTileWork: number;
    tileCapped: boolean;
}
export interface DotEvalResult {
    isDot: boolean;
    cx: number;
    cy: number;
    maxDim: number;
    coverage: number;
    alpha: number;
    rgb: [number, number, number];
}
interface CpuSceneData {
    segs: Float32Array;
    cubics: Uint32Array;
    instances: ArrayBuffer;
    transforms: Float32Array;
    paintF: Float32Array;
    paintU: Uint32Array;
    gradients: Uint32Array;
    gradStops: Float32Array;
    texInfos: Float32Array;
    itemCount: number;
    cubicCount: number;
    instanceCount: number;
}
/**
 * Self-contained WebGPU compute pipeline that renders the vector scene. Sizes all working
 * storage buffers from CPU upper bounds before each submit so frames present
 * directly into the swapchain texture with no counter readback and no partial
 * frames; scenes exceeding device buffer limits fall back to Canvas 2D.
 */
export declare class WebGpuPipeline {
    #private;
    init(canvas: HTMLCanvasElement, width: number, height: number, onDeviceLost?: () => void): Promise<void>;
    get isReady(): boolean;
    get maxTextureDimension(): number;
    resize(width: number, height: number): void;
    uploadScene(scene: PackedScene): void;
    patchScene(patches: readonly BufferPatch[]): void;
    uploadSelection(selection: PackedSelection | null): void;
    render(viewMatrix: readonly number[], pixelRatio: number): boolean;
    checkIdle(): void;
    waitIdle(): Promise<void>;
    destroy(): void;
    /**
     * Sends some rows of the next scene's atlas, and with the last ones the scene
     * itself, until which the present one stays.
     */
    uploadAtlasRows({ canvas, y, height, scene, isLast }: AtlasRows): void;
}
/**
 * Sums up the curves of each packed item in its local coordinates, for
 * computeSceneBufferBounds() to bound its shader counts under any view.
 */
export declare function computeItemStats(scene: PackedScene | CpuSceneData): Float64Array;
/**
 * Evaluates whether a packed item renders as a sub-pixel dot at the given
 * view transform and pixel ratio, returning its device-space center, coverage,
 * effective alpha, and weighted RGB color (matching WGSL `evalDot`).
 */
export declare function evaluateDotItem(scene: PackedScene | CpuSceneData, itemIdx: number, viewMatrix: readonly number[], pixelRatio: number): DotEvalResult;
/**
 * Computes safe upper bounds on all four GPU working storage buffer counts
 * (`flatSegs`, `pathTiles`, `tiledSegs`, `tileCmds`), sub-pixel dot counts,
 * and per-tile cap status from the packed scene and view matrix.
 */
export declare function computeSceneBufferBounds(scene: PackedScene | CpuSceneData, viewMatrix: readonly number[], pixelRatio: number, width: number, height: number, itemStats?: Float64Array<ArrayBufferLike>): SceneBufferBounds;
