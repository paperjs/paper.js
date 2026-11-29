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

import { getWindow } from '../internal.ts'

/**
 * Returns a promise of the text at the URL.
 *
 * @private
 */
export async function fetchText(url: string): Promise<string> {
  // On Node.js, fetch() comes with the DOM's window, which loads files:
  const { fetch } = (getWindow() || globalThis) as typeof globalThis
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`Unable to load '${url}' (status ${response.status}).`)
  }
  return response.text()
}
