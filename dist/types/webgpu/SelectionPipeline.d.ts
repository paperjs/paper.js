import type { PackedSelection } from '../gpu/SelectionSync.ts';
/**
 * Draws a packed selection over the picture of the {@link WebGpuPipeline}.
 */
export declare class SelectionPipeline {
    #private;
    constructor(device: GPUDevice, format: GPUTextureFormat);
    upload(selection: PackedSelection | null): void;
    draw(encoder: GPUCommandEncoder, view: GPUTextureView, viewMatrix: readonly number[], pixelRatio: number, width: number, height: number): void;
    destroy(): void;
}
