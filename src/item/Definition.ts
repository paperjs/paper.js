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

import { Base, ChangeFlag, ColorUsers, getScope, getUid } from '../internal.ts'
import type { Color } from '../style/Color.ts'
import type { Project } from './Project.ts'
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts'

// The private base of all definitions, which items and colors share by
// reference: their name, project and id, the key of the host's definition
// that they load from, and the changes that they log:
export class Definition extends Base {
  declare _name: string | null
  declare _compactSerialize: boolean
  // The key of the host's definition, see paper/hosted:
  declare _key: string | null | undefined
  _id: number
  readonly project: Project
  // The colors that refer to this definition, allocated on first use:
  _users?: ColorUsers

  constructor() {
    super()
    this._id = getUid()
    this.project = getScope().project
  }

  /**
   * Sets the properties of the passed object on the definition.
   *
   * @param props the properties to set
   */
  set(props?: object): this {
    return Object.assign(this, props)
  }

  // Called whenever the definition changes. Gradients pass on their changes
  // without flags:
  // @overridable
  _changed(flags: number = ChangeFlag.PAINT) {
    const { project } = this
    if (!project._isNotifyingUsers) {
      project._logChange('definition', this, flags)
    }
    if (flags & ~ChangeFlag.METADATA && this._users) {
      this._notifyUsers(() => {
        for (const color of this._users!) {
          color._sourceChanged()
        }
      })
    }
  }

  // Called by colors when they start and stop referring to the definition:
  _addUser(color: Color) {
    this._users ??= new ColorUsers()
    this._users.add(color)
  }

  _removeUser(color: Color) {
    this._users?.delete(color)
  }

  // Tells the items that use the definition of its change, to draw them
  // again. Their own content stays as it is, so neither they nor the
  // definitions that hold them log the change, see Project#takeChanges():
  _notifyUsers(notify: () => void) {
    const { project } = this
    const isNotifying = project._isNotifyingUsers
    project._isNotifyingUsers = true
    try {
      notify()
    } finally {
      project._isNotifyingUsers = isNotifying
    }
  }

  get name(): string | null {
    return this._name
  }

  set name(name: string | null) {
    if (this._key != null) {
      throw new Error('Unable to rename a definition of the host.')
    }
    this._name = name || null
    this._changed(ChangeFlag.METADATA)
  }

  // Definitions that the host shares export as references to their keys:
  _serialize(options: JsonOptions, dictionary: JsonDictionary) {
    return this._key != null
      ? { $: this._key }
      : this._serializeDefinition(options, dictionary)
  }

  // @overridable
  _serializeDefinition(options: JsonOptions, dictionary: JsonDictionary): any {
    // To be overridden in subclasses.
  }

  static {
    this.prototype._name = null
    // JSON refers to definitions, see #_serialize():
    this.prototype._compactSerialize = true
  }
}
