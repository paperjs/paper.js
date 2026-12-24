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

import type { Color } from './Color.ts'
import type { SwatchDefinition } from './SwatchDefinition.ts'

/**
 * The colors and swatches that use a gradient, swatch or pattern, to tell them
 * of its changes. It doesn't keep them, so those that nothing else refers to
 * can be freed, and with them the items that they belong to.
 */
export class ColorUsers<T extends Color | SwatchDefinition = Color> {
  #refs = new Set<WeakRef<T>>()
  #refsByUser = new WeakMap<T, WeakRef<T>>()
  // The size at which to look for the users that were freed again:
  #limit = 1000

  add(user: T) {
    if (!this.#refsByUser.has(user)) {
      if (this.#refs.size >= this.#limit) {
        this.#limit = Math.max(1000, 2 * [...this].length)
      }
      const ref = new WeakRef(user)
      this.#refsByUser.set(user, ref)
      this.#refs.add(ref)
    }
  }

  delete(user: T) {
    const ref = this.#refsByUser.get(user)
    if (ref) {
      this.#refsByUser.delete(user)
      this.#refs.delete(ref)
    }
  }

  // Leaves out the users that were freed, and forgets them:
  *[Symbol.iterator](): Generator<T> {
    for (const ref of this.#refs) {
      const user = ref.deref()
      if (user) {
        yield user
      } else {
        this.#refs.delete(ref)
      }
    }
  }
}
