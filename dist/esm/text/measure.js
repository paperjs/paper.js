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
import { getContext, releaseCanvas } from "../internal.js";
// Text is measured with a canvas context: the view's own, or one from the
// canvas provider, which also works in workers with an OffscreenCanvas.
// Without either, sizes are read as pixels, and text has no width.
// Converts a CSS size, in any unit, to pixels:
export function getPixelSize(view, size) {
    return measure(view, `${size} serif`, ctx => parseFloat(ctx.font), parseFloat(size));
}
export function getTextWidth(view, font, text, letterSpacing, direction) {
    return measure(view, font, ctx => {
        ctx.letterSpacing = letterSpacing;
        // Shaping can differ by direction, as with mirrored brackets:
        ctx.direction = (direction || 'ltr');
        return ctx.measureText(text).width;
    }, 0);
}
export function getFontMetrics(view, font) {
    return measure(view, font, ctx => {
        // Browsers tell the font's own ascent and descent, node-canvas those of
        // its em box:
        const measured = ctx.measureText('H');
        const [ascent, descent] = measured.fontBoundingBoxAscent !== undefined
            ? [measured.fontBoundingBoxAscent, measured.fontBoundingBoxDescent]
            : [measured.emHeightAscent, measured.emHeightDescent];
        // Both come from the same source, so they are there together:
        return ascent !== undefined ? { ascent, descent: descent } : null;
    }, null);
}
// Measures with the font set on the view's context, or on one borrowed from
// the canvas provider, and leaves the context as it was:
function measure(view, font, callback, fallback) {
    const ctx = view._context ?? getContext({ width: 1, height: 1 });
    if (ctx) {
        ctx.save();
        ctx.font = font;
        const result = callback(ctx);
        ctx.restore();
        if (ctx !== view._context) {
            releaseCanvas(ctx);
        }
        return result;
    }
    else {
        return fallback;
    }
}
