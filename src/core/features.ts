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

import { registerRenderer } from './renderers.ts'
import type { ViewRendererFactory } from './renderers.ts'
import type { boolean } from '../boolean/index.ts'
import type { offset } from '../offset/index.ts'
import type { svg } from '../svg/index.ts'
import type { canvasRenderer } from '../renderers/canvas.ts'
import type { effects } from '../item/effects.ts'
import type { raster } from '../item/Raster.ts'
import type { tween } from '../anim/Tween.ts'
import type { hosted } from '../hosted/Hosting.ts'
import type { fontkit } from '../fontkit/index.ts'

// The optional features of the library, which use() adds. The `paper` entry
// adds all but `hosted` and `fontkit`, `paper/core` none:
type Features = {
  boolean: typeof boolean.feature
  offset: typeof offset.feature
  svg: typeof svg.feature
  canvasRenderer: typeof canvasRenderer.feature
  effects: typeof effects.feature
  tween: typeof tween.feature
  raster: typeof raster.feature
  hosted: typeof hosted.feature
  fontkit: typeof fontkit.feature
}

type RendererFeature = {
  readonly name: string
  readonly renderer: ViewRendererFactory
}

type Feature = Features[keyof Features] | RendererFeature

const features: Partial<Features> & Record<string, Feature> = {}

// The entry that exports each feature where it isn't named after it, for the
// error when one is missing, see getFeature():
const entries: Partial<Record<keyof Features, string>> = {
  canvasRenderer: 'renderers/canvas',
  effects: 'core',
  tween: 'core',
  raster: 'core',
  hosted: 'hosted'
}

/**
 * Adds the features to the library that `paper/core` leaves out, e.g.
 * `use(boolean)` with `boolean` from `paper/boolean` for the boolean
 * operations of path items, or `use(webGpuRenderer)` with `webGpuRenderer`
 * from `paper/renderers/webgpu` for a renderer. The `paper` entry adds all
 * built-ins except `hosted`, and of the renderers the canvas renderer.
 *
 * @param list the features to add
 */
export function use(...list: { feature: Feature }[]) {
  for (const { feature } of list) {
    features[feature.name] = feature
    if ('renderer' in feature && feature.renderer) {
      registerRenderer(feature.renderer)
    }
  }
}

/**
 * Returns the feature, or throws if it wasn't added through use().
 *
 * @private
 */
export function getFeature<K extends keyof Features>(name: K): Features[K] {
  const feature = features[name]
  if (!feature) {
    throw new Error(
      `Unable to use ${name} without use(${name}) from 'paper/${
        entries[name] ?? name
      }'.`
    )
  }
  return feature as Features[K]
}

/**
 * Returns the feature if it was added through use(), for what works without
 * it too.
 *
 * @private
 */
export function findFeature<K extends keyof Features>(
  name: K
): Features[K] | undefined {
  return features[name] as Features[K] | undefined
}
