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
import { View, canvasRendererFactory, registerClasses } from "../internal.js";
/**
 * A {@link View} backed by the Canvas 2D renderer.
 *
 * @private
 */
export class CanvasView extends View {
    static {
        registerClasses({ CanvasView: this });
    }
    constructor(project, canvas) {
        super(project, canvas, canvasRendererFactory);
    }
}
