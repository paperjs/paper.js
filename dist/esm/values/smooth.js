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
import { modulo } from "../util/numerical.js";
const { min, sqrt } = Math;
/**
 * Returns the segments with the handles of those from `from` to `to`
 * smoothed, as `Path#smooth()` does, and the range of them, see getRange().
 */
export function smoothSegments(segments, closed, options = {}) {
    const { type = 'asymmetric', factor } = options;
    const { length } = segments;
    // Empty paths have no range to smooth, closed or not:
    if (!length)
        return { smoothed: [], from: 0, to: -1 };
    const result = segments.map(([point, handleIn, handleOut]) => [
        point,
        handleIn,
        handleOut
    ]);
    const { from, to, loop } = getRange(length, closed, options.from, options.to);
    const get = (i) => result[i < 0 ? i + length : i];
    if (type === 'asymmetric' || type === 'continuous') {
        // Continuous smoothing approach based on work by Lubos Brieda,
        // Particle In Cell Consulting LLC, but further simplified by
        // addressing handle symmetry across segments, and the possibility
        // to process x and y coordinates simultaneously. Also added
        // handling of closed paths.
        // https://www.particleincell.com/2012/bezier-splines/
        //
        // We use different parameters for the two supported smooth methods
        // that use this algorithm: continuous and asymmetric.
        const isAsymmetric = type === 'asymmetric';
        const amount = to - from + 1;
        let n = amount - 1;
        // Overlap loops by up to 4 points, as each segment is affected by its 4
        // neighbors on both sides:
        const padding = loop ? min(amount, 4) : 1;
        let paddingLeft = padding;
        let paddingRight = padding;
        if (!closed) {
            // Pad open paths by 1 where the range leaves room for it:
            paddingLeft = min(1, from);
            paddingRight = min(1, length - to - 1);
        }
        n += paddingLeft + paddingRight;
        if (n <= 1)
            return { smoothed: result, from, to };
        const knots = [];
        for (let i = 0, j = from - paddingLeft; i <= n; i++, j++) {
            knots[i] = result[(j < 0 ? j + length : j) % length][0];
        }
        // In the algorithm we treat these 3 cases:
        // - left most segment (L)
        // - internal segments (I)
        // - right most segment (R)
        //
        // In both the continuous and asymmetric method, c takes these
        // values and can hence be removed from the loop starting in n - 2:
        // c = 1 (L), 1 (I), 0 (R)
        //
        // continuous:
        // a = 0 (L), 1 (I), 2 (R)
        // b = 2 (L), 4 (I), 7 (R)
        // u = 1 (L), 4 (I), 8 (R)
        // v = 2 (L), 2 (I), 1 (R)
        //
        // asymmetric:
        // a = 0 (L), 1 (I), 1 (R)
        // b = 2 (L), 4 (I), 2 (R)
        // u = 1 (L), 4 (I), 3 (R)
        // v = 2 (L), 2 (I), 0 (R)
        // (L): u = 1, v = 2
        let x = knots[0][0] + 2 * knots[1][0];
        let y = knots[0][1] + 2 * knots[1][1];
        let f = 2;
        const rx = [x];
        const ry = [y];
        const rf = [f];
        const px = [];
        const py = [];
        // Solve the tridiagonal system with the Thomas algorithm:
        for (let i = 1; i < n; i++) {
            const isInternal = i < n - 1;
            const a = isInternal ? 1 : isAsymmetric ? 1 : 2;
            const b = isInternal ? 4 : isAsymmetric ? 2 : 7;
            const u = isInternal ? 4 : isAsymmetric ? 3 : 8;
            const v = isInternal ? 2 : isAsymmetric ? 0 : 1;
            const m = a / f;
            f = rf[i] = b - m;
            x = rx[i] = u * knots[i][0] + v * knots[i + 1][0] - m * x;
            y = ry[i] = u * knots[i][1] + v * knots[i + 1][1] - m * y;
        }
        px[n - 1] = rx[n - 1] / rf[n - 1];
        py[n - 1] = ry[n - 1] / rf[n - 1];
        for (let i = n - 2; i >= 0; i--) {
            px[i] = (rx[i] - px[i + 1]) / rf[i];
            py[i] = (ry[i] - py[i + 1]) / rf[i];
        }
        px[n] = (3 * knots[n][0] - px[n - 1]) / 2;
        py[n] = (3 * knots[n][1] - py[n - 1]) / 2;
        // Set the handles, except the outer ones at the ends of the range:
        for (let i = paddingLeft, max = n - paddingRight, j = from; i <= max; i++, j++) {
            const segment = get(j);
            const [sx, sy] = segment[0];
            const hx = px[i] - sx;
            const hy = py[i] - sy;
            if (loop || i < max) {
                segment[2] = [hx, hy];
            }
            if (loop || i > paddingLeft) {
                segment[1] = [-hx, -hy];
            }
        }
    }
    else {
        // All other smoothing methods are handled on each segment, between its
        // neighbors:
        for (let i = from; i <= to; i++) {
            const index = i < 0 ? i + length : i;
            const segment = result[index];
            const previous = index > 0 ? result[index - 1] : closed ? result[length - 1] : null;
            const next = index < length - 1 ? result[index + 1] : closed ? result[0] : null;
            const { handleIn, handleOut } = getSmoothHandles(previous?.[0] ?? null, segment[0], next?.[0] ?? null, { type, factor });
            // The ends of a range keep their outer handles:
            if (handleIn && (loop || i > from)) {
                segment[1] = handleIn;
            }
            if (handleOut && (loop || i < to)) {
                segment[2] = handleOut;
            }
        }
    }
    return { smoothed: result, from, to };
}
/**
 * Returns the handles that smooth the point between its neighbors, as
 * `Segment#smooth()` sets them: by Catmull-Rom splines or geometrically.
 * Points without a neighbor on a side get no handle there.
 */
export function getSmoothHandles(p0, p1, p2, { type, factor }) {
    const [x0, y0] = p0 ?? p1;
    const [x1, y1] = p1;
    const [x2, y2] = p2 ?? p1;
    const d1 = sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
    const d2 = sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1));
    const handles = {};
    if (!type || type === 'catmull-rom') {
        // Implementation of Catmull-Rom splines with factor parameter
        // based on work by @nicholaswmin:
        // https://github.com/nicholaswmin/VectorTests
        // Using these factors produces different types of splines:
        // 0.0: the standard, uniform Catmull-Rom spline
        // 0.5: the centripetal Catmull-Rom spline, guaranteeing no self-
        //      intersections
        // 1.0: the chordal Catmull-Rom spline
        const a = factor ?? 0.5;
        const d1a = d1 ** a;
        const d1aSquared = d1a * d1a;
        const d2a = d2 ** a;
        const d2aSquared = d2a * d2a;
        if (p0) {
            const A = 2 * d2aSquared + 3 * d2a * d1a + d1aSquared;
            const N = 3 * d2a * (d2a + d1a);
            handles.handleIn =
                N !== 0
                    ? [
                        (d2aSquared * x0 + A * x1 - d1aSquared * x2) / N - x1,
                        (d2aSquared * y0 + A * y1 - d1aSquared * y2) / N - y1
                    ]
                    : [0, 0];
        }
        if (p2) {
            const A = 2 * d1aSquared + 3 * d1a * d2a + d2aSquared;
            const N = 3 * d1a * (d1a + d2a);
            handles.handleOut =
                N !== 0
                    ? [
                        (d1aSquared * x2 + A * x1 - d2aSquared * x0) / N - x1,
                        (d1aSquared * y2 + A * y1 - d2aSquared * y0) / N - y1
                    ]
                    : [0, 0];
        }
    }
    else if (type === 'geometric') {
        // Geometric smoothing approach based on:
        // http://www.antigrain.com/research/bezier_interpolation/
        // http://scaledinnovation.com/analytics/splines/aboutSplines.html
        // http://bseth99.github.io/projects/animate/2-bezier-curves.html
        if (p0 && p2) {
            const vx = x0 - x2;
            const vy = y0 - y2;
            const t = factor ?? 0.4;
            const total = d1 + d2;
            const k = total ? t * d1 / total : 0;
            handles.handleIn = [vx * k, vy * k];
            handles.handleOut = [vx * (k - t), vy * (k - t)];
        }
    }
    else {
        throw new Error(`Unknown smoothing type: '${type}'.`);
    }
    return handles;
}
/**
 * Resolves the `from` and `to` indices of a range of segments, the end
 * included. Negative indices count from the end. Where a range on a closed
 * path wraps around its end, `from` is negative, and without either, a
 * closed path is smoothed all around, as a loop.
 */
export function getRange(length, closed, from, to) {
    // Ranges on closed paths are allowed to wrap around the beginning/end
    // (e.g. start near the end, end near the beginning), see below, while
    // ranges on open paths stay within the path's open range:
    const getIndex = (value, fallback) => {
        const index = value ?? fallback;
        return min(index >= 0
            ? index
            : closed
                ? modulo(index, length)
                : index + length, length - 1);
    };
    const loop = closed && from === undefined && to === undefined;
    let start = getIndex(from, 0);
    let end = getIndex(to, length - 1);
    if (start > end) {
        if (closed) {
            start -= length;
        }
        else {
            ;
            [start, end] = [end, start];
        }
    }
    return { from: start, to: end, loop };
}
