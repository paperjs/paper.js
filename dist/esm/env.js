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
let environment;
/**
 * Sets the window, and with it the document, that Paper.js works with, and
 * whether it shows what Paper.js draws.
 *
 * @private
 */
export function setEnvironment(window, hasDisplay = true) {
    const document = window?.document ?? null;
    return (environment = {
        // A DOM whose canvas has no 2D context, as jsdom without the canvas module
        // in jest, can't draw either, so treat it like a worker as well (#1805):
        window: document?.createElement('canvas').getContext('2d') ? window : null,
        document,
        display: hasDisplay
    });
}
/**
 * Returns the window that Paper.js draws in, or null in workers.
 *
 * @private
 */
export function getWindow() {
    return getEnvironment().window;
}
/**
 * Returns the document that Paper.js creates elements in, if there is one.
 *
 * @private
 */
export function getDocument() {
    return getEnvironment().document;
}
/**
 * Returns whether the window shows what Paper.js draws, so that views update
 * by themselves and run animations. The window of `paper/node` doesn't.
 *
 * @private
 */
export function hasDisplay() {
    return getEnvironment().display;
}
function getEnvironment() {
    return environment ?? setEnvironment(globalThis.window);
}
