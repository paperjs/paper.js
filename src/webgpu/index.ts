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

// The entry of the pure-JS + WGSL WebGPU compute rendering backend, for
// `use(webgpu)` with `paper` or `paper/core`.
import {
  WebGPUBackend,
  createWebGPUBackend,
  webgpuBackendFactory
} from './WebGPUBackend.ts'
import { WebGPURenderer } from './WebGPURenderer.ts'

export {
  WebGPUBackend,
  WebGPURenderer,
  createWebGPUBackend,
  webgpuBackendFactory
}

/**
 * The WebGPU compute rendering backend, for `use(webgpu)` with `paper` or
 * `paper/core`.
 */
export const webgpu = {
  feature: {
    name: 'webgpu' as const,
    backend: webgpuBackendFactory
  }
}
