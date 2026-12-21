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
import { View, canvasBackendFactory, registerClasses } from "../internal.js";
/**
 * A {@link View} backed by the Canvas 2D rendering backend.
 *
 * @private
 */
export class CanvasView extends View {
    static {
        registerClasses({ CanvasView: this });
    }
    constructor(project, canvas) {
        super(project, canvas, canvasBackendFactory);
    }
}
