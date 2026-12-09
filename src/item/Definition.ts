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

import { Base, Change, ChangeFlag, getScope, getUID } from '../internal.ts'
import type { Project } from './Project.ts'
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts'

// The private base of all definitions, which items and colors share by
// reference: their name, project and id, the key of the host's definition
// that they load from, and the changes that they log:
export class Definition extends Base {
  declare _name: string | null
  // The key of the host's definition, see paper/hosted:
  declare _key: string | null | undefined
  _id: number
  readonly project: Project

  constructor() {
    super()
    this._id = getUID()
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

  // Called whenever the definition changes:
  // @overridable
  _changed(flags: number) {
    const { project } = this
    if (flags & ChangeFlag.APPEARANCE) {
      // Its items may be drawn in any buffered group:
      project._bufferVersion++
      project._changed(flags)
    }
    project._logChange('definition', this, flags)
  }

  get name(): string | null {
    return this._name
  }

  set name(name: string | null) {
    if (this._key != null) {
      throw new Error('Unable to rename a definition of the host.')
    }
    this._name = name || null
    this._changed(Change.ATTRIBUTE)
  }

  // Definitions that the host shares export as references to their keys:
  _serialize(options: JSONOptions, dictionary: JSONDictionary) {
    return this._key != null
      ? ['@' + this._key]
      : this._serializeDefinition(options, dictionary)
  }

  // @overridable
  _serializeDefinition(options: JSONOptions, dictionary: JSONDictionary): any {
    // To be overridden in subclasses.
  }

  static {
    this.prototype._name = null
  }
}
