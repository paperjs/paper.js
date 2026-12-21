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
// The entry of the Canvas 2D rendering backend, for `use(canvas)` with
// `paper/core`, see the `use()` function there. The `paper` entry has it
// already.
import { CanvasBackend, CanvasView, canvasBackendFactory } from "../internal.js";
export { CanvasBackend, CanvasView };
/**
 * The Canvas 2D rendering backend, for `use(canvas)` with `paper/core`.
 */
export const canvas = {
    feature: {
        name: 'canvas',
        backend: canvasBackendFactory,
        CanvasView
    }
};
