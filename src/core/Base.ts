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

import { serialize } from './serialization.ts'

/**
 * @private
 */
export class Base {
  // The name of the class, which registerClasses() defines on its prototype:
  declare readonly className: string

  // To support JSON.stringify:
  toJSON() {
    return serialize(this)
  }
}
