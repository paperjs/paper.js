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
import { SegmentSelection } from "../internal.js";
const { PI } = Math;
const coords = new Array(6);
// NOTE: See Item#_drawGeometry()
export function drawPathGeometry(path, ctx, matrix) {
    drawSegments(ctx, path, matrix);
    if (path._closed) {
        ctx.closePath();
    }
}
// Draws the selection of a path without the squares of its points that are
// marked as hidden, where the path's own points start at the given index, and
// without its outline if that is hidden too:
export function drawPathSelection(path, ctx, matrix, handleSize, segmentSize, hidden, start, isOutlineHidden) {
    if (!isOutlineHidden) {
        ctx.beginPath();
        drawSegments(ctx, path, matrix);
        ctx.stroke();
    }
    drawHandles(ctx, path, matrix, handleSize, segmentSize, hidden, start);
}
// Draws the square of a point, with a white square inside that is 1px smaller
// on all sides if the point isn't selected and the size is big enough:
function drawPoint(ctx, x, y, size, fillStyle, isSelected) {
    const half = size / 2;
    ctx.fillRect(x - half, y - half, size, size);
    if (!isSelected && size > 2) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x - half + 1, y - half + 1, size - 2, size - 2);
        ctx.fillStyle = fillStyle;
    }
}
function drawHandle(ctx, pX, pY, hX, hY, half) {
    if (pX !== hX || pY !== hY) {
        ctx.beginPath();
        ctx.moveTo(pX, pY);
        ctx.lineTo(hX, hY);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(hX, hY, half, 0, PI * 2, true);
        ctx.fill();
    }
}
function drawHandles(ctx, path, matrix, handleSize, segmentSize, hidden, index) {
    // Reading the fill style back from the context is slow, so the points get it
    // once per path, to set it again after their white squares:
    const { fillStyle } = ctx;
    const handleHalf = handleSize / 2;
    const hasSelection = path._segmentSelection > 0;
    const [a, b, c, d, tx, ty] = matrix._values;
    for (const segment of path._segments) {
        let selection = 0;
        let pX;
        let pY;
        if (hasSelection) {
            selection = segment._selection;
            segment._getCoordinates(matrix, coords);
            pX = coords[0];
            pY = coords[1];
            if (handleSize > 0) {
                if (selection & SegmentSelection.HANDLE_IN) {
                    drawHandle(ctx, pX, pY, coords[2], coords[3], handleHalf);
                }
                if (selection & SegmentSelection.HANDLE_OUT) {
                    drawHandle(ctx, pX, pY, coords[4], coords[5], handleHalf);
                }
            }
        }
        else {
            const { _x: x, _y: y } = segment._point;
            pX = x * a + y * c + tx;
            pY = x * b + y * d + ty;
        }
        if (segmentSize > 0 && !hidden[index++]) {
            drawPoint(ctx, pX, pY, segmentSize, fillStyle, !!(selection & SegmentSelection.POINT));
        }
    }
}
// Reads _x / _y of segment points directly, avoiding their getters:
function drawSegments(ctx, path, matrix) {
    const segments = path._segments;
    const { length } = segments;
    if (!length)
        return;
    const end = path._closed ? length + 1 : length;
    let curX;
    let curY;
    let prevX = 0;
    let prevY = 0;
    let inX;
    let inY;
    let outX = 0;
    let outY = 0;
    for (let i = 0; i < end; i++) {
        const segment = segments[i === length ? 0 : i];
        if (matrix) {
            segment._getCoordinates(matrix, coords);
            curX = coords[0];
            curY = coords[1];
        }
        else {
            const point = segment._point;
            curX = point._x;
            curY = point._y;
        }
        if (i === 0) {
            ctx.moveTo(curX, curY);
        }
        else {
            if (matrix) {
                inX = coords[2];
                inY = coords[3];
            }
            else {
                const handleIn = segment._handleIn;
                inX = curX + handleIn._x;
                inY = curY + handleIn._y;
            }
            if (inX === curX && inY === curY && outX === prevX && outY === prevY) {
                ctx.lineTo(curX, curY);
            }
            else {
                ctx.bezierCurveTo(outX, outY, inX, inY, curX, curY);
            }
        }
        prevX = curX;
        prevY = curY;
        if (matrix) {
            outX = coords[4];
            outY = coords[5];
        }
        else {
            const handleOut = segment._handleOut;
            outX = prevX + handleOut._x;
            outY = prevY + handleOut._y;
        }
    }
}
