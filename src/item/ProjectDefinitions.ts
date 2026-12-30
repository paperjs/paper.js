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

import {
  PatternDefinition,
  SwatchDefinition,
  SymbolDefinition,
  addDefinitions
} from '../internal.ts'
import type { HostDefinition } from './hosting.ts'
import type { Project } from './Project.ts'

/**
 * The definitions that the items in a project use, by their kind, see
 * {@link Project#definitions}. Each list is collected when it is read.
 *
 * @example
 * // Find a swatch by its name:
 * var ink = project.definitions.swatches.find(function(swatch) {
 *     return swatch.name === 'Ink';
 * });
 */
export class ProjectDefinitions {
  readonly #project: Project

  /** @private */
  constructor(project: Project) {
    this.#project = project
  }

  /**
   * The symbol definitions that the items in the project use, also inside of
   * other symbols and of patterns. Definitions come after those that they use.
   */
  get symbols(): SymbolDefinition[] {
    return this.#getDefinitions(SymbolDefinition)
  }

  /**
   * The pattern definitions that the fill and stroke colors of the items in the
   * project use, also those of ranges of text, and inside of symbols and other
   * patterns. Definitions come after those that they use.
   */
  get patterns(): PatternDefinition[] {
    return this.#getDefinitions(PatternDefinition)
  }

  /**
   * The swatch definitions that the fill and stroke colors of the items in the
   * project refer to, also those of ranges of text and in gradients, and inside
   * of symbols and patterns.
   */
  get swatches(): SwatchDefinition[] {
    return this.#getDefinitions(SwatchDefinition)
  }

  #getDefinitions<T extends HostDefinition>(
    ctor: new (...args: any[]) => T
  ): T[] {
    const { _hosting, _children } = this.#project
    let definitions = _hosting?.getDefinitions(ctor.prototype.className)
    if (!definitions) {
      const used = new Set<HostDefinition>()
      for (const layer of _children) {
        addDefinitions(used, layer)
      }
      definitions = [...used]
    }
    return definitions.filter(
      (definition): definition is T => definition instanceof ctor
    )
  }
}
