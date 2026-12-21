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

const loggedDeprecations = new Set<string>()

/**
 * Logs the deprecation warning, once for each message.
 *
 * @private
 */
export function deprecate(message: string) {
  if (!loggedDeprecations.has(message)) {
    loggedDeprecations.add(message)
    console.warn(message)
  }
}
