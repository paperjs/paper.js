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
// The entry of the Canvas 2D renderer, for `use(canvasRenderer)` with
// `paper/core`, see the `use()` function there. The `paper` entry has it
// already.
import { CanvasRenderer, CanvasView, canvasRendererFactory } from "../internal.js";
export { CanvasRenderer, CanvasView };
/**
 * The Canvas 2D renderer, for `use(canvasRenderer)` with `paper/core`.
 */
export const canvasRenderer = {
    feature: {
        name: 'canvasRenderer',
        renderer: canvasRendererFactory,
        CanvasView
    }
};
