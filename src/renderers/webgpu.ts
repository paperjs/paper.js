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

// The entry of the WebGPU compute renderer, for `use(webGpuRenderer)` with
// `paper` or `paper/core`.
import {
  WebGpuRenderer,
  createWebGpuRenderer,
  webGpuRendererFactory
} from '../webgpu/WebGpuRenderer.ts'
import { WebGpuPipeline } from '../webgpu/WebGpuPipeline.ts'

export {
  WebGpuRenderer,
  WebGpuPipeline,
  createWebGpuRenderer,
  webGpuRendererFactory
}

/**
 * The WebGPU compute renderer, for `use(webGpuRenderer)` with `paper` or
 * `paper/core`.
 */
export const webGpuRenderer = {
  feature: {
    name: 'webGpuRenderer' as const,
    renderer: webGpuRendererFactory
  }
}
