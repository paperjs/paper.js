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
import { Base, registerClasses } from "../internal.js";
/**
 * The DrawEvent object is received by the {@link Item}'s drawing
 * handlers {@link Item#onDraw} and {@link Item#onDrawSelection}, which
 * describe its fields.
 */
export class DrawEvent extends Base {
    static {
        registerClasses({ DrawEvent: this });
    }
    prevented = false;
    constructor(props) {
        super();
        Object.assign(this, props);
    }
    /**
     * Skips the item's default drawing, as returning `false` from the handler
     * does.
     */
    preventDefault() {
        this.prevented = true;
    }
    // Emitter#emit() calls stop() when a handler returns false:
    stop() {
        this.preventDefault();
    }
}
