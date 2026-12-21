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
/**
 * The entry of the core library: the classes, and the first scope, which the
 * classes are installed on, as `paper`.
 *
 * @module paper
 */
import * as core from "./core.js";
import { PaperScope, getDocument, getWindow, inject } from "./internal.js";
import { boolean } from "./boolean/index.js";
import { canvasRenderer, CanvasView as CanvasViewClass } from "./renderers/canvas.js";
import { offset } from "./offset/index.js";
import { svg } from "./svg/index.js";
// The full library has all the features that paper/core leaves to use():
core.use(canvasRenderer, boolean, offset, svg, core.effects, core.raster, core.tween);
const { Base, registerClasses, use, effects, raster, tween, ...classes } = core;
const members = {
    ...classes,
    CanvasView: CanvasViewClass,
    get document() {
        return getDocument();
    },
    get window() {
        return getWindow();
    }
};
inject(PaperScope.prototype, members, { enumerable: true });
/**
 * The first scope, which is also the active one until another is created or
 * activated, see {@link PaperScope#activate()}.
 */
const paper = new PaperScope();
export default paper;
export { CanvasViewClass as CanvasView };
export * from "./core.js";
