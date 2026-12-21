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
import { getInsets, getStyles } from "../internal.js";
// Draws the draw handler of the scope's tool on a canvas over the view's
// element, after what backends that can't draw it themselves pass as `draw`,
// e.g. the selection. It creates the canvas when there is something to draw
// and removes it when there isn't, and returns it for the backend to keep:
export function drawOverlay(view, element, overlay, isViewDrawn, draw) {
    const tool = view._project?._scope.tool;
    const isToolDrawing = !!tool?.responds('draw');
    const shouldDraw = isToolDrawing || !!draw;
    if (shouldDraw && !overlay) {
        overlay = element.ownerDocument.createElement('canvas');
        Object.assign(overlay.style, {
            position: 'absolute',
            pointerEvents: 'none'
        });
        isViewDrawn = true;
    }
    if (overlay && (isViewDrawn || view._needsOverlay)) {
        if (shouldDraw) {
            if (overlay.previousElementSibling !== element) {
                element.after(overlay);
            }
            const { start } = getInsets(element);
            const { width, height } = view._viewSize;
            const ratio = view._pixelRatio;
            Object.assign(overlay.style, {
                left: `${element.offsetLeft + start.width}px`,
                top: `${element.offsetTop + start.height}px`,
                width: `${width}px`,
                height: `${height}px`,
                zIndex: getStyles(element).zIndex
            });
            const ctx = overlay.getContext('2d');
            const pixelWidth = width * ratio;
            const pixelHeight = height * ratio;
            if (overlay.width === pixelWidth && overlay.height === pixelHeight) {
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, pixelWidth, pixelHeight);
            }
            else {
                overlay.width = pixelWidth;
                overlay.height = pixelHeight;
            }
            ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
            draw?.(ctx);
            if (isToolDrawing) {
                tool._draw(ctx, ratio, view);
            }
        }
        else {
            overlay.remove();
            overlay = null;
        }
    }
    view._needsOverlay = false;
    return overlay;
}
