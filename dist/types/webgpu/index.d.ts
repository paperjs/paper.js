import { WebGPUBackend, createWebGPUBackend, webgpuBackendFactory } from './WebGPUBackend.ts';
import { WebGPURenderer } from './WebGPURenderer.ts';
export { WebGPUBackend, WebGPURenderer, createWebGPUBackend, webgpuBackendFactory };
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
