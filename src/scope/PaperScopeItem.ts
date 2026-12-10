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

import { Emitter, getScope, splice } from '../internal.ts'
import type { PaperScope } from './PaperScope.ts'
import type { View } from '../view/View.ts'

// The scope, by the names of its lists of these items and its references to
// the active ones:
type Lists = Record<PaperScopeItem['_list'], PaperScopeItem[]> &
  Record<PaperScopeItem['_reference'], PaperScopeItem | null>

/**
 * A private base class for all classes that have lists and references in the
 * {@link PaperScope} ({@link Project}, {@link Tool}), so functionality can be
 * shared.
 *
 * @private
 */
export class PaperScopeItem extends Emitter {
  // The names of the scope's list and reference, as prototype defaults set by
  // the subclasses, e.g. 'projects' and 'project':
  declare _list: 'projects' | 'tools'
  declare _reference: 'project' | 'tool'
  declare _scope: PaperScope
  declare _index: number | null

  /**
   * Creates a PaperScopeItem object, in the scope's list unless `insert` is
   * `false`, and active if `activate` is `true` or the scope has no active
   * item of its kind.
   */
  constructor(activate: boolean, insert = true) {
    super()
    // Store reference to the currently active global paper scope:
    const scope: Lists = (this._scope = getScope())
    this._index = insert ? scope[this._list].push(this) - 1 : null
    if (insert && (activate || !scope[this._reference])) {
      this.activate()
    }
  }

  activate(): boolean {
    if (this._index == null) return false
    const scope: Lists = this._scope
    const previous = scope[this._reference]
    if (previous && previous !== this) {
      previous.emit('deactivate')
    }
    scope[this._reference] = this
    this.emit('activate', previous)
    return true
  }

  isActive(): boolean {
    const scope: Lists = this._scope
    return scope[this._reference] === this
  }

  get scope(): PaperScope {
    return this._scope
  }

  remove(): boolean {
    if (this._index == null) return false
    const scope: Lists = this._scope
    splice(scope[this._list], null, this._index, 1)
    // Clear the active reference if it was pointing to this:
    if (scope[this._reference] === this) {
      scope[this._reference] = null
      this.emit('deactivate')
    }
    return true
  }

  get view(): View {
    return this._scope.view
  }
}
