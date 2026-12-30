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
// Numbers of 32 bits in entries of the same length, some of them integers:
export class PackedList {
    length = 0;
    floats;
    uints;
    #stride;
    constructor(stride, count = 64) {
        this.#stride = stride;
        this.floats = new Float32Array(stride * count);
        this.uints = new Uint32Array(this.floats.buffer);
    }
    // Adds an entry (or `extra` words), growing the backing buffer if needed,
    // and returns where it starts:
    grow(extra = this.#stride) {
        const start = this.length;
        const end = start + extra;
        if (end > this.floats.length) {
            let capacity = this.floats.length * 2;
            while (capacity < end) {
                capacity *= 2;
            }
            const next = new Float32Array(capacity);
            next.set(this.floats.subarray(0, start));
            this.floats = next;
            this.uints = new Uint32Array(next.buffer);
        }
        this.length = end;
        return start;
    }
}
