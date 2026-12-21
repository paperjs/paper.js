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

export type BackendName = 'canvas' | 'webgpu' | 'svg'

// A backend by name, or a list of them to fall back through, as a string
// separated by commas, e.g. `'webgpu, canvas'`, or as an array:
export type BackendPreference =
  | BackendName
  | (string & {})
  | (BackendName | (string & {}) | ViewBackendFactory)[]
  | ViewBackendFactory

/**
 * A pluggable rendering backend owned by a {@link View}. Backends handle
 * drawing, dirty tracking, resizing, and overlay rendering while {@link View}
 * owns layout, transforms, input, and animation.
 */
export interface ViewBackend {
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
 * {@link ViewBackend} instances for a {@link View}.
 */
export interface ViewBackendFactory {
  readonly name: string
  isSupported(): boolean
  create(
    view: View,
    target: HTMLCanvasElement | OffscreenCanvas | SizeLike | null
  ): ViewBackend
}

const backends = new Map<string, ViewBackendFactory>()

// Registers the backend of a feature, see use():
export function registerBackend(factory: ViewBackendFactory) {
  backends.set(factory.name, factory)
}

/**
 * Returns the registered backend factory for the given name, if any.
 *
 * @private
 */
export function getBackendFactory(
  name: string
): ViewBackendFactory | undefined {
  return backends.get(name)
}

/**
 * Resolves a backend preference (name, fallback list, or factory) to the
 * first supported {@link ViewBackendFactory} in it, or without a preference to
 * the canvas backend or else any registered one, and to `null` if there is none
 * (headless `paper/core`).
 *
 * @private
 */
export function resolveBackendFactory(
  preference?: BackendPreference | null
): ViewBackendFactory | null {
  const entries = !preference
    ? ['canvas', ...backends.keys()]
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
    const factory = typeof entry === 'string' ? backends.get(entry) : entry
    if (factory?.isSupported()) {
      return factory
    }
    missing ??= factory ? undefined : (entry as string)
  }
  if (!preference) {
    return null
  } else if (missing) {
    throw new Error(
      `Unable to use ${missing} without use(${missing}) from 'paper/${
        missing
      }'.`
    )
  } else {
    const names = entries.map(entry =>
      typeof entry === 'string' ? entry : entry.name
    )
    throw new Error(`Unsupported backend: '${names.join(', ')}'.`)
  }
}
