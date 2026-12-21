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

import type { SizeLike } from '../basic/Size.ts'
import type { Item } from '../item/Item.ts'
import type { Project } from '../item/Project.ts'
import type { View } from '../view/View.ts'

export type RendererName = 'canvas' | 'webgpu' | 'svg'

// A renderer by name, or a list of them to fall back through, as a string
// separated by commas, e.g. `'webgpu, canvas'`, or as an array:
export type RendererPreference =
  | RendererName
  | (string & {})
  | (RendererName | (string & {}) | ViewRendererFactory)[]
  | ViewRendererFactory

/**
 * A pluggable renderer owned by a {@link View}. Renderers handle
 * drawing, dirty tracking, resizing, and overlay rendering while {@link View}
 * owns layout, transforms, input, and animation.
 */
export interface ViewRenderer {
  readonly name: string
  readonly element: HTMLCanvasElement | null
  readonly context?: CanvasRenderingContext2D | null

  resize(width: number, height: number, pixelRatio: number): void
  invalidate(item?: Item, flags?: number): void
  update(project: Project | null, force?: boolean): boolean
  /** @internal */
  onFastZoomChange?(fastZoom: boolean): void
  remove(): void
}

/**
 * A factory added through `use(...)` that creates
 * {@link ViewRenderer} instances for a {@link View}.
 */
export interface ViewRendererFactory {
  readonly name: string
  isSupported(): boolean
  create(
    view: View,
    target: HTMLCanvasElement | OffscreenCanvas | SizeLike | null
  ): ViewRenderer
}

const renderers = new Map<string, ViewRendererFactory>()

// Registers the renderer of a feature, see use():
export function registerRenderer(factory: ViewRendererFactory) {
  renderers.set(factory.name, factory)
}

/**
 * Returns the registered renderer factory for the given name, if any.
 *
 * @private
 */
export function getRendererFactory(
  name: string
): ViewRendererFactory | undefined {
  return renderers.get(name)
}

/**
 * Resolves a renderer preference (name, fallback list, or factory) to the
 * first supported {@link ViewRendererFactory} in it, or without a preference to
 * the canvas renderer or else any registered one, and to `null` if there is none
 * (headless `paper/core`).
 *
 * @private
 */
export function resolveRendererFactory(
  preference?: RendererPreference | null
): ViewRendererFactory | null {
  const entries = !preference
    ? ['canvas', ...renderers.keys()]
    : Array.isArray(preference)
      ? preference
      : typeof preference === 'string'
        ? preference
            .split(',')
            .map(name => name.trim())
            .filter(Boolean)
        : [preference]
  let missing: string | undefined
  for (const entry of entries) {
    const factory = typeof entry === 'string' ? renderers.get(entry) : entry
    if (factory?.isSupported()) {
      return factory
    }
    missing ??= factory ? undefined : (entry as string)
  }
  if (!preference) {
    return null
  } else if (missing) {
    throw new Error(
      `Unable to use the ${
        missing
      } renderer without use() of 'paper/renderers/${
        missing
      }'.`
    )
  } else {
    const names = entries.map(entry =>
      typeof entry === 'string' ? entry : entry.name
    )
    throw new Error(`Unsupported renderer: '${names.join(', ')}'.`)
  }
}
