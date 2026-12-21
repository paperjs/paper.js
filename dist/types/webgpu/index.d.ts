import { WebGpuBackend, createWebGpuBackend, webgpuBackendFactory } from './WebGpuBackend.ts';
import { WebGpuRenderer } from './WebGpuRenderer.ts';
export { WebGpuBackend, WebGpuRenderer, createWebGpuBackend, webgpuBackendFactory };
/**
 * The WebGPU compute rendering backend, for `use(webgpu)` with `paper` or
 * `paper/core`.
 */
export declare const webgpu: {
    feature: {
        name: "webgpu";
        backend: import("../internal.ts").ViewBackendFactory;
    };
};
