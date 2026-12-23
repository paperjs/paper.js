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

import type { Size } from '../basic/Size.ts'

const { ceil, floor, max, min } = Math

/**
 * Knows which pixels of a view are covered, to leave out what lies under them.
 */
export class PixelCover {
  #width: number
  #height: number
  #pixels: Uint8Array

  constructor({ width, height }: Size) {
    this.#width = ceil(width)
    this.#height = ceil(height)
    this.#pixels = new Uint8Array(this.#width * this.#height)
  }

  // Covers the pixels that are fully inside of the area:
  add(left: number, top: number, right: number, bottom: number) {
    const from = max(ceil(left), 0)
    const to = min(floor(right), this.#width)
    const end = min(floor(bottom), this.#height)
    for (let y = max(ceil(top), 0); y < end; y++) {
      const row = y * this.#width
      // Faster than fill() for the few pixels of small areas:
      for (let i = row + from; i < row + to; i++) {
        this.#pixels[i] = 1
      }
    }
  }

  // Returns whether all pixels that the area touches are covered, which is also
  // the case outside of the view:
  includes(left: number, top: number, right: number, bottom: number): boolean {
    const from = max(floor(left), 0)
    const to = min(ceil(right), this.#width)
    const end = min(ceil(bottom), this.#height)
    for (let y = max(floor(top), 0); y < end; y++) {
      const row = y * this.#width
      for (let i = row + from; i < row + to; i++) {
        if (!this.#pixels[i]) {
          return false
        }
      }
    }
    return true
  }
}
