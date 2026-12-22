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
  return (await fetchResponse(url)).text()
}

/**
 * Returns a promise of the bytes at the URL.
 *
 * @private
 */
export async function fetchBytes(
  url: string
): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await (await fetchResponse(url)).arrayBuffer())
}

async function fetchResponse(url: string): Promise<Response> {
  // On Node.js, fetch() comes with the DOM's window, which loads files:
  const response = await (getWindow() || globalThis).fetch(url)
  if (!response.ok) {
    throw new Error(`Unable to load '${url}' (status ${response.status}).`)
  }
  return response
}
