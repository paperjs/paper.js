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

// The entry of the live SVG renderer, for `use(svgRenderer)` with `paper` or
// `paper/core`.
import {
  SvgRenderer,
  createSvgRenderer,
  svgRendererFactory
} from '../svg/SvgRenderer.ts'

export { SvgRenderer, createSvgRenderer, svgRendererFactory }

/**
 * The live SVG renderer, for `use(svgRenderer)` with `paper` or
 * `paper/core`.
 */
export const svgRenderer = {
  feature: {
    name: 'svgRenderer' as const,
    renderer: svgRendererFactory
  }
}
