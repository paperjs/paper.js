import type { BufferPatch, PackedScene } from '../gpu/SceneSync.ts';
export interface SceneBufferBounds {
    flatSegs: number;
    pathTiles: number;
    tiledSegs: number;
    tileCmds: number;
}
interface CpuSceneData {
    segs: Float32Array;
    cubics: Uint32Array;
    transforms: Float32Array;
    paintF: Float32Array;
    paintU: Uint32Array;
    itemCount: number;
    cubicCount: number;
}
/**
 * Self-contained pure WebGPU compute vector renderer. Sizes all working
 * storage buffers from CPU upper bounds before each submit so frames present
 * directly into the swapchain texture with no counter readback and no partial
 * frames; scenes exceeding device buffer limits fall back to Canvas 2D.
 */
export declare class WebGPURenderer {
    #private;
    init(canvas: HTMLCanvasElement, width: number, height: number, onDeviceLost?: () => void): Promise<void>;
    get isReady(): boolean;
    get maxTextureDimension(): number;
    resize(width: number, height: number): void;
    uploadScene(scene: PackedScene): void;
    patchScene(patches: readonly BufferPatch[]): void;
    render(viewMatrix: readonly number[], pixelRatio: number): void;
    waitIdle(): Promise<void>;
    destroy(): void;
}
/**
 * Computes safe upper bounds on all four GPU working storage buffer counts
 * (`flatSegs`, `pathTiles`, `tiledSegs`, `tileCmds`) from the packed scene and
 * view matrix so working buffers are sized before submission and never
 * overflow.
 */
export declare function computeSceneBufferBounds(scene: PackedScene | CpuSceneData, viewMatrix: readonly number[], pixelRatio: number, width: number, height: number): SceneBufferBounds;
export {};
