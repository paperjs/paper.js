import { WebGpuRenderer, createWebGpuRenderer, webGpuRendererFactory } from '../webgpu/WebGpuRenderer.ts';
import { WebGpuPipeline } from '../webgpu/WebGpuPipeline.ts';
export { WebGpuRenderer, WebGpuPipeline, createWebGpuRenderer, webGpuRendererFactory };
/**
 * The WebGPU compute renderer, for `use(webGpuRenderer)` with `paper` or
 * `paper/core`.
 */
export declare const webGpuRenderer: {
    feature: {
        name: "webGpuRenderer";
        renderer: import("../internal.ts").ViewRendererFactory;
    };
};
