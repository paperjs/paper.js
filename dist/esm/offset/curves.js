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
/*
 * The curves along the sides of strokes: the offsets of cubic curves after
 * kurbo by Raph Levien and the Linebender contributors, and their evolutes,
 * for the areas of tight turns after "Converting Stroked Primitives to Filled
 * Primitives" by Diego Nehab.
 */
import { EPSILON, GEOMETRIC_EPSILON, clamp, findSignChange, solveQuadratic } from "../util/numerical.js";
import { Line } from "../basic/Line.js";
import { Point } from "../basic/Point.js";
import { getCurvature, getCurveArea, getCurveLength, getCurveNormal, getCurvePoint, getCurveRayWinding, getCurveTangent, getNearestCurveTime, getPathCurves, getWeightedCurveTangent, isStraightCurve, refineNearestCurveTime, reverseSegments } from "../values/index.js";
const { abs, atan2, cos, min, max, PI, sin, sqrt } = Math;
// The deepest that subdivision goes when fitting the sides of strips, the
// evolutes of tight turns and the offsets of curves, where more pieces would
// only add curves of no length:
const maxSideDepth = 12;
const maxEvoluteDepth = 8;
const maxOffsetDepth = 16;
// The parts of the tolerance that regularize() lengthens short handles to,
// and that fitted points may be off by before subdividing:
export const handleRatio = 0.25;
export const fitRatio = 0.1;
// The step in time, of a span, that tells the direction at its ends where
// the derivative vanishes:
const directionStep = 1e-5;
// How much of the error along a side or an offset counts beside the error
// across it, when fitting them:
const sideBlend = 1e-4;
const offsetBlend = 1e-3;
// How often the fit of a side and the offset of a part are refined:
const fitIterations = 4;
const maxRefinements = 2;
const cos30 = cos(PI / 6);
// The squared error of refinements that produce invalid values:
const invalidError = 1e12;
// How much less the tangent in the middle may turn from one end than from
// the other, to count as balanced between them:
const minBalance = 0.1;
// The spans that curvature extrema are searched in, the samples that a
// side's cubic is fitted to and measured at, and the points of the least
// squares fit of an offset:
const extremaSpans = 32;
const sideSamples = 16;
const fitPoints = 8;
// The part of half the tolerance from which isThin() takes a point as thick:
const thickRatio = 0.99;
// Returns the angle in radians by which the tangent of the curve with the
// values v turns from t1 to t2, in total across its inflections:
export function getTurn(v, t1, t2) {
    const times = [t1].concat(getInflections(v).filter(t => t > t1 && t < t2), t2);
    let turn = 0;
    for (let i = 1, l = times.length; i < l; i++) {
        turn += abs(getCurveTangent(v, times[i - 1]).getDirectedAngle(getCurveTangent(v, times[i])));
    }
    return turn * PI / 180;
}
// Returns the times where the offsets on either side of the curve have a
// cusp, where its radius of curvature equals the radius. Between the
// extrema and the inflections of the curvature, its magnitude changes
// monotonically, so each of these intervals holds at most one:
export function getCuspTimes(v, radius) {
    const times = getCurvatureExtrema(v)
        .concat(getInflections(v), 0, 1)
        .sort((a, b) => a - b);
    const cusps = [];
    function f(t) {
        const curvature = getCurvature(v, t) * radius;
        return 1 - curvature * curvature;
    }
    for (let i = 1, l = times.length, previous = 0; i < l; i++) {
        const t0 = times[i - 1];
        const t1 = times[i];
        const f0 = f(t0);
        const f1 = f(t1);
        if (f0 === 0) {
            if (i > 1 && previous * f1 < 0) {
                cusps.push(t0);
            }
        }
        else if (f0 * f1 < 0) {
            cusps.push(findSignChange(f, t0, t1, f0, f1, EPSILON));
        }
        previous = f0;
    }
    return cusps;
}
// Returns the first derivative of the curve with the values v at t, its cross
// product with the second, the squared speed, and the numerator of the change
// of its curvature, which is zero where the curvature has its extrema. They
// are numbers, as finding these extrema evaluates them a lot:
function getCurvatureChange(v, t) {
    const x0 = v[0];
    const y0 = v[1];
    const cx = 3 * (v[2] - x0);
    const cy = 3 * (v[3] - y0);
    const bx = 3 * (v[4] - v[2]) - cx;
    const by = 3 * (v[5] - v[3]) - cy;
    const ax = v[6] - x0 - cx - bx;
    const ay = v[7] - y0 - cy - by;
    const dx = (3 * ax * t + 2 * bx) * t + cx;
    const dy = (3 * ay * t + 2 * by) * t + cy;
    const ddx = 6 * ax * t + 2 * bx;
    const ddy = 6 * ay * t + 2 * by;
    const cross = dx * ddy - dy * ddx;
    const length2 = dx * dx + dy * dy;
    return {
        dx,
        dy,
        cross,
        length2,
        change: (3 * (dx * ddx + dy * ddy) * cross -
            length2 * (dx * 6 * ay - dy * 6 * ax))
    };
}
// Returns the center of curvature of the curve with the values v at t, its
// derivative, and its radius. With the derivatives d1, d2, d3 of the curve,
// the center lies at p + perp(d1) * |d1|² / (d1 × d2), and moves along
// perp(d1):
function getEvoluteAt(v, t) {
    const { dx, dy, cross, length2, change } = getCurvatureChange(v, t);
    const perp = new Point(-dy, dx);
    return {
        point: getCurvePoint(v, t).add(perp.multiply(length2 / cross)),
        derivative: perp.multiply(change / (cross * cross)),
        // The signed radius of curvature, along perp(d1):
        radius: length2 * sqrt(length2) / cross
    };
}
// Returns the times where the curvature of the curve has its extrema:
export function getCurvatureExtrema(v) {
    const times = [];
    function f(t) {
        return getCurvatureChange(v, t).change;
    }
    for (let i = 1, f0 = f(0), previous = 0; i <= extremaSpans; i++) {
        const t0 = (i - 1) / extremaSpans;
        const t1 = i / extremaSpans;
        const f1 = f(t1);
        if (f0 === 0) {
            if (i > 1 && previous * f1 < 0) {
                times.push(t0);
            }
        }
        else if (f0 * f1 < 0) {
            times.push(findSignChange(f, t0, t1, f0, f1, EPSILON));
        }
        previous = f0;
        f0 = f1;
    }
    return times;
}
// Returns a side that starts at the point, to add its curves to:
export function createSide(point) {
    return [[[point.x, point.y], [0, 0], [0, 0]]];
}
// Adds the curve with the given handles to the point to the side:
export function addCurve(side, handle1, point, handle2) {
    // Sides start with a point, see createSide():
    side.at(-1)[2] = [handle1.x, handle1.y];
    side.push([[point.x, point.y], [handle2.x, handle2.y], [0, 0]]);
}
// Returns the segments around the area between the two sides:
export function joinSides(side1, side2) {
    return [...side1, ...reverseSegments(side2)];
}
// Returns the side fitted with cubics to the points that the function
// returns from t0 to t1, in the directions of their derivatives at the ends,
// by least squares, and subdivided while they are off by more than the
// tolerance:
export function fitSide(evaluate, t0, t1, tolerance) {
    // Each cubic is fitted to every second one of its samples, and measured
    // at the ones between them too, where it may bulge away from the side.
    // Its halves fit all of them, and only sample the ones between them:
    const first = getSamples(t0, t1);
    const side = createSide(first[0].point);
    function getSamples(t0, t1, known) {
        const samples = [];
        for (let i = 0; i <= sideSamples; i++) {
            samples.push(known && i % 2 === 0
                ? known[i / 2]
                : // Exactly at the end, as rounding could take it beyond:
                    evaluate(i < sideSamples ? t0 + (t1 - t0) * i / sideSamples : t1));
        }
        return samples;
    }
    // Returns the direction in which the side moves at the sample, along its
    // derivative, which may point either way, as the next sample tells.
    // Where the derivative holds no direction, as at the cusps of the side,
    // we find it right beside the sample, within the fit:
    function getTangent(sample, next, t, delta) {
        const { point, derivative } = sample;
        const sign = delta < 0 ? -1 : 1;
        const toward = next.point.subtract(point).multiply(sign);
        if (hasDirection(sample)) {
            return derivative.normalize(derivative.dot(toward) < 0 ? -1 : 1);
        }
        else {
            const vector = evaluate(t + delta)
                .point.subtract(point)
                .multiply(sign);
            return (vector.isZero() ? toward : vector).normalize();
        }
    }
    function fit(t0, t1, samples, depth) {
        const delta = (t1 - t0) * directionStep;
        const p0 = samples[0].point;
        const p3 = samples[sideSamples].point;
        const tangent0 = getTangent(samples[0], samples[1], t0, delta);
        const tangent3 = getTangent(samples[sideSamples], samples[sideSamples - 1], t1, -delta);
        const tangents = samples.map(sample => hasDirection(sample) ? sample.derivative.normalize() : null);
        // The samples lie at the times on the cubic by their distances along
        // the chords at first, refined towards their nearest times on it:
        const times = [0];
        let total = 0;
        let gap = 0;
        let index = 0;
        for (let i = 1; i <= sideSamples; i++) {
            const distance = samples[i].point.getDistance(samples[i - 1].point);
            total += distance;
            if (distance > gap) {
                gap = distance;
                index = i;
            }
            times.push(total);
        }
        for (let i = 1; i <= sideSamples; i++) {
            times[i] = total ? times[i] / total : 0;
        }
        const length = p0.getDistance(p3);
        // Set in the first iteration:
        let handle1;
        let handle2;
        let c;
        let error;
        for (let iteration = 0; iteration < fitIterations; iteration++) {
            // The handles' lengths with the least squares error at the samples,
            // across the side, with a little of the error along it blended in,
            // as the times only tell roughly where along the cubic they lie
            // (after kurbo's offset_cubic()):
            let c11 = 0;
            let c12 = 0;
            let c22 = 0;
            let x1 = 0;
            let x2 = 0;
            for (let i = 2; i < sideSamples; i += 2) {
                const u = times[i];
                const w = 1 - u;
                const a1 = tangent0.multiply(3 * w * w * u);
                const a2 = tangent3.multiply(-3 * w * u * u);
                const rest = samples[i].point
                    .subtract(p0.multiply(w * w * (w + 3 * u)))
                    .subtract(p3.multiply(u * u * (u + 3 * w)));
                // Without a direction, all of the error counts:
                const tangent = tangents[i] ?? tangent0;
                const blend = tangents[i] ? sideBlend : 1;
                const n1 = a1.cross(tangent);
                const n2 = a2.cross(tangent);
                const n = rest.cross(tangent);
                const s1 = a1.dot(tangent);
                const s2 = a2.dot(tangent);
                const s = rest.dot(tangent);
                c11 += n1 * n1 + blend * s1 * s1;
                c12 += n1 * n2 + blend * s1 * s2;
                c22 += n2 * n2 + blend * s2 * s2;
                x1 += n1 * n + blend * s1 * s;
                x2 += n2 * n + blend * s2 * s;
            }
            const det = c11 * c22 - c12 * c12;
            let alpha = det ? (x1 * c22 - x2 * c12) / det : 0;
            let beta = det ? (c11 * x2 - c12 * x1) / det : 0;
            if (!(alpha > EPSILON &&
                beta > EPSILON &&
                alpha < 2 * total &&
                beta < 2 * total)) {
                alpha = beta = length / 3;
            }
            handle1 = tangent0.multiply(alpha);
            handle2 = tangent3.multiply(-beta);
            c = [
                p0.x,
                p0.y,
                p0.x + handle1.x,
                p0.y + handle1.y,
                p3.x + handle2.x,
                p3.y + handle2.y,
                p3.x,
                p3.y
            ];
            error = 0;
            for (let i = 2; i < sideSamples; i += 2) {
                const { point } = samples[i];
                const time = refineNearestCurveTime(c, point, times[i]);
                error = max(error, point.getDistance(getCurvePoint(c, time)));
                times[i] = time;
            }
            if (error <= tolerance)
                break;
        }
        for (let i = 1; i < sideSamples; i++) {
            const { point } = samples[i];
            if (i % 2) {
                const time = refineNearestCurveTime(c, point, (times[i - 1] + times[i + 1]) / 2);
                error = max(error, point.getDistance(getCurvePoint(c, time)));
                times[i] = time;
            }
            // Where the cubic passes the samples in another order, it folds back
            // between them, and misses the side by up to their distance:
            if (times[i] < times[i - 1]) {
                error = max(error, point.getDistance(samples[i - 1].point));
            }
        }
        // Where the side turns by more than 30° between two samples, they don't
        // tell how it runs between them either:
        for (let i = 1; i <= sideSamples; i++) {
            const tangent1 = tangents[i - 1];
            const tangent2 = tangents[i];
            if (tangent1 && tangent2 && abs(tangent1.dot(tangent2)) < cos30) {
                error = max(error, samples[i].point.getDistance(samples[i - 1].point));
            }
        }
        // Where the samples pass most of the way between two of them, the side
        // moves faster than they tell, and the cubic may swing away from the
        // line between them:
        if (gap > max(total / 2, tolerance)) {
            const from = samples[index - 1].point;
            const to = samples[index].point;
            const point = getCurvePoint(c, (times[index - 1] + times[index]) / 2);
            error = max(error, Line.getDistance(from.x, from.y, to.x, to.y, point.x, point.y));
        }
        if (error > tolerance && depth < maxSideDepth) {
            const t = (t0 + t1) / 2;
            const middle = sideSamples / 2;
            fit(t0, t, getSamples(t0, t, samples.slice(0, middle + 1)), depth + 1);
            fit(t, t1, getSamples(t, t1, samples.slice(middle)), depth + 1);
        }
        else {
            // Where the fit still fails, the side jumps, in directions that the
            // samples can't tell, and a line stays between its ends. A cubic
            // along the line between its ends is that line too:
            const chord = p3.subtract(p0);
            const isLine = (error > tolerance || (!chord.isZero() &&
                handle1.isCollinear(chord) &&
                handle2.isCollinear(chord)));
            const zero = new Point();
            addCurve(side, isLine ? zero : handle1, p3, isLine ? zero : handle2);
        }
    }
    fit(t0, t1, first, 0);
    return side;
}
// Returns the segments of the evolute of the curve with the values v, the
// curve of its centers of curvature, fitted with cubic Hermite curves
// between its cusps. Where the centers lie beyond the inner offset, or on
// the other side, the inner side doesn't sweep backwards, and the evolute
// follows the inner offset instead:
export function getEvolute(v, inner, tolerance) {
    const c = regularizeCusp(v, tolerance * handleRatio);
    const times = getCurvatureExtrema(c).concat(1);
    let t0 = 0;
    let e0 = evaluate(0);
    const side = createSide(e0.point);
    function evaluate(t) {
        const e = getEvoluteAt(c, t);
        const { radius } = e;
        // Paper.js's normals point against perp(d1):
        const distance = inner > 0 ? -radius : radius;
        // The evolute follows the inner offset where the centers lie beyond it
        // or on the other side, and where the radius is undefined, at zero
        // derivatives:
        const isBeyond = !(distance >= 0 && distance < abs(inner) + tolerance);
        // Within the tolerance of the inner offset, it takes the offset's point,
        // so that both meet exactly at the ends of the tight parts, but keeps its
        // own derivative, as the offset's vanishes at its cusp there:
        return isBeyond || distance >= abs(inner) - tolerance
            ? {
                point: getCurvePoint(c, t).add(getCurveNormal(c, t).multiply(inner)),
                derivative: isBeyond
                    ? getWeightedCurveTangent(c, t).multiply(1 + inner * getCurvature(c, t))
                    : e.derivative
            }
            : e;
    }
    function fit(t0, e0, t1, e1, depth) {
        const tm = (t0 + t1) / 2;
        const em = evaluate(tm);
        const h0 = e0.derivative.multiply((t1 - t0) / 3);
        const h1 = e1.derivative.multiply((t0 - t1) / 3);
        const mid = e0.point
            .add(e1.point)
            .multiply(0.5)
            .add(h0.add(h1).multiply(3 / 8));
        if (depth < maxEvoluteDepth &&
            mid.getDistance(em.point) > tolerance * fitRatio) {
            fit(t0, e0, tm, em, depth + 1);
            fit(tm, em, t1, e1, depth + 1);
        }
        else {
            addCurve(side, h0, e1.point, h1);
        }
    }
    for (const t1 of times) {
        const e1 = evaluate(t1);
        fit(t0, e0, t1, e1, 0);
        t0 = t1;
        e0 = e1;
    }
    return side;
}
// Returns the segments of the offset of the curve with the values v:
export function getOffsetSegments(v, offset, tolerance) {
    if (isStraightCurve(v)) {
        // Along the normals at the ends, as the joins and caps use them:
        const zero = new Point();
        const side = createSide(new Point(v[0], v[1]).add(getCurveNormal(v, 0).multiply(offset)));
        addCurve(side, zero, new Point(v[6], v[7]).add(getCurveNormal(v, 1).multiply(offset)), zero);
        return side;
    }
    else {
        // Paper.js's normals point the other way than those of the method
        // below, see getNormal():
        return offsetCubic(v, -offset, tolerance);
    }
}
// Returns the offset of a cubic Bézier curve after kurbo's offset_cubic(), by
// Raph Levien and the Linebender contributors (Apache-2.0 OR MIT):
// https://github.com/linebender/kurbo/blob/main/kurbo/src/offset.rs
// Each part is drawn as an arc, refined by least squares, and subdivided
// while its error exceeds the tolerance, first at the cusps of the offset.
function offsetCubic(v, d, tolerance) {
    const c = regularizeCusp(v, tolerance * handleRatio);
    const p0 = new Point(c[0], c[1]);
    const p1 = new Point(c[2], c[3]);
    const p2 = new Point(c[4], c[5]);
    const p3 = new Point(c[6], c[7]);
    // The control points of the derivative:
    const q0 = p1.subtract(p0).multiply(3);
    const q1 = p2.subtract(p1).multiply(3);
    const q2 = p3.subtract(p2).multiply(3);
    // The cross product of the second and first derivatives, times the
    // offset, as the polynomial c0 + c1 * t + c2 * t^2:
    const q1xq0 = q1.cross(q0);
    const q2xq0 = q2.cross(q0);
    const q2xq1 = q2.cross(q1);
    const c0 = 2 * d * q1xq0;
    const c1 = 2 * d * (q2xq0 - 2 * q1xq0);
    const c2 = 2 * d * (q2xq1 - q2xq0 + q1xq0);
    const utan0 = getCurveTangent(c, 0);
    const utan1 = getCurveTangent(c, 1);
    const side = createSide(p0.add(getNormal(utan0, d)));
    // The Bézier weights of the points of the least squares fit:
    const weights = [];
    for (let i = 0; i < fitPoints; i++) {
        const t = (i + 1) / (fitPoints + 1);
        weights.push(3 * (1 - t) * (1 - t) * t);
    }
    function getNormal(tangent, length) {
        return new Point(-tangent.y, tangent.x).multiply(length);
    }
    function derive(t) {
        const u = 1 - t;
        const w0 = u * u;
        const w1 = 2 * t * u;
        const w2 = t * t;
        return new Point(w0 * q0.x + w1 * q1.x + w2 * q2.x, w0 * q0.y + w1 * q1.y + w2 * q2.y);
    }
    // Returns the curvature times the offset plus one, which is zero where the
    // offset has a cusp:
    function getCusp(t) {
        const ds2 = derive(t).dot(derive(t));
        return ((c2 * t + c1) * t + c0) / (ds2 * sqrt(ds2)) + 1;
    }
    function getEndCusp(tangent, y) {
        const length = max(tangent.length, EPSILON);
        return y / (length * length * length) + 1;
    }
    // Returns the offset curve of the part from t0 to t1, with the handles of the
    // offset drawn as an arc that a and b adjust:
    function getOffsetCurve(part, a, b) {
        const s = (part.t1 - part.t0) / 3;
        const start = getCurvePoint(c, part.t0).add(getNormal(part.utan0, d));
        const end = getCurvePoint(c, part.t1).add(getNormal(part.utan1, d));
        const l0 = s * derive(part.t0).length + a * d;
        const l1 = s * derive(part.t1).length - b * d;
        return [
            start,
            l0 * part.cusp0 > 0 ? start.add(part.utan0.multiply(l0)) : start,
            l1 * part.cusp1 > 0 ? end.subtract(part.utan1.multiply(l1)) : end,
            end
        ];
    }
    // Returns the error of the offset curve, at the points on it whose normals
    // meet the curve at the times in ts, which a Newton step refines. It is
    // called a lot, so we calculate with coordinates, not points:
    function getError(part, points, ts) {
        let error = 0;
        const normals = [];
        const vectors = [];
        const { x: x0, y: y0 } = points[0];
        const { x: x1, y: y1 } = points[1];
        const { x: x2, y: y2 } = points[2];
        const { x: x3, y: y3 } = points[3];
        const sign = part.cusp0 < 0 ? -1 : 1;
        for (let i = 0; i < fitPoints; i++) {
            const ta = (i + 1) / (fitPoints + 1);
            const u = 1 - ta;
            const w0 = u * u * u;
            const w1 = 3 * u * u * ta;
            const w2 = 3 * u * ta * ta;
            const w3 = ta * ta * ta;
            const px = w0 * x0 + w1 * x1 + w2 * x2 + w3 * x3;
            const py = w0 * y0 + w1 * y1 + w2 * y2 + w3 * y3;
            const tx = ((x1 - x0) * u * u +
                (x2 - x1) * 2 * u * ta +
                (x3 - x2) * ta * ta);
            const ty = ((y1 - y0) * u * u +
                (y2 - y1) * 2 * u * ta +
                (y3 - y2) * ta * ta);
            let t = ts[i];
            let point = getCurvePoint(c, t);
            const derivative = derive(t);
            t += ((tx * (px - point.x) + ty * (py - point.y)) /
                (tx * derivative.x + ty * derivative.y));
            t = ts[i] = clamp(t, part.t0, part.t1);
            point = getCurvePoint(c, t);
            const length = sqrt(tx * tx + ty * ty);
            const nx = -ty / length * sign;
            const ny = tx / length * sign;
            const vx = px - point.x - nx * d;
            const vy = py - point.y - ny * d;
            const squared = vx * vx + vy * vy;
            normals.push(new Point(nx, ny));
            vectors.push(new Point(vx, vy));
            error = max(error, isFinite(squared) ? squared : invalidError);
        }
        return { squared: error, normals, vectors };
    }
    // Adjusts a and b to minimize the least squares error, mostly normal to
    // the offset, with a little of the error along it blended in:
    function refine(part, a, b, error) {
        let aa = 0;
        let ab = 0;
        let ac = 0;
        let bb = 0;
        let bc = 0;
        for (let i = 0; i < fitPoints; i++) {
            const n = error.normals[i];
            const vector = error.vectors[i];
            const cn = vector.dot(n);
            const ct = vector.cross(n);
            const an = weights[i] * part.utan0.dot(n);
            const at = weights[i] * part.utan0.cross(n);
            const bn = weights[fitPoints - 1 - i] * part.utan1.dot(n);
            const bt = weights[fitPoints - 1 - i] * part.utan1.cross(n);
            aa += an * an + offsetBlend * at * at;
            ab += an * bn + offsetBlend * at * bt;
            ac += an * cn + offsetBlend * at * ct;
            bb += bn * bn + offsetBlend * bt * bt;
            bc += bn * cn + offsetBlend * bt * ct;
        }
        const idet = 1 / (d * (aa * bb - ab * ab));
        return [
            a - idet * (ac * bb - ab * bc),
            b - idet * (aa * bc - ac * ab)
        ];
    }
    // Finds the time in t0..t1 where the tangent points along `tangent`, if
    // there is exactly one:
    function getTimeWithTangent(utan0, t0, t1, tangent) {
        const z0 = tangent.cross(q0);
        const z1 = tangent.cross(q1);
        const z2 = tangent.cross(q2);
        const roots = [];
        const found = solveQuadratic(z2 - 2 * z1 + z0, 2 * (z1 - z0), z0, roots, t0, t1);
        if (found !== 1)
            return null;
        const t = roots[0];
        const q = derive(t);
        return {
            t,
            utan: q.dot(q) >= EPSILON
                ? q.normalize()
                : tangent.dot(tangent) >= EPSILON
                    ? tangent.normalize()
                    : // A U-turn: pick a direction.
                        getNormal(utan0, 1)
        };
    }
    // Returns where to subdivide: in the middle if its tangent is balanced
    // between the ends', otherwise at the tangent that bisects them, or with an
    // inflection, at half of the total turning:
    function getSubdivision(part) {
        const t = (part.t0 + part.t1) / 2;
        const q = derive(t);
        const x0 = abs(part.utan0.cross(q));
        const x1 = abs(part.utan1.cross(q));
        if (x0 > minBalance * x1 && x1 > minBalance * x0) {
            return { t, utan: q.normalize() };
        }
        const chord = getCurvePoint(c, part.t1).subtract(getCurvePoint(c, part.t0));
        if (chord.cross(part.utan0) * chord.cross(part.utan1) < 0) {
            const split = getTimeWithTangent(part.utan0, part.t0, part.t1, part.utan0.add(part.utan1));
            if (split)
                return split;
        }
        const tangents = [part.utan0];
        const ts = [part.t0];
        for (const ti of getInflections(c)) {
            if (ti > part.t0 && ti < part.t1) {
                tangents.push(derive(ti));
                ts.push(ti);
            }
        }
        tangents.push(part.utan1);
        ts.push(part.t1);
        const angles = [];
        let sum = 0;
        for (let i = 0; i < tangents.length - 1; i++) {
            const angle = atan2(tangents[i].cross(tangents[i + 1]), tangents[i].dot(tangents[i + 1]));
            sum += abs(angle);
            angles.push(angle);
        }
        let target = sum / 2;
        let j = 0;
        while (abs(angles[j]) < target) {
            target -= abs(angles[j]);
            j++;
        }
        const base = tangents[j];
        const turn = angles[j] < 0 ? -target : target;
        const tangent = base.rotate(turn * 180 / PI);
        const t0 = ts[j];
        const t1 = ts[j + 1];
        const utan0 = j ? base.normalize() : part.utan0;
        // Without exactly one such time, take the end with the smaller derivative:
        return (getTimeWithTangent(utan0, t0, t1, tangent) ?? {
            t: derive(t0).length > derive(t1).length ? t1 : t0,
            utan: tangent.normalize()
        });
    }
    function subdivide(part, t, utan, cuspMinus, cuspPlus) {
        offsetPart({
            t0: part.t0,
            t1: t,
            utan0: part.utan0,
            utan1: utan,
            cusp0: part.cusp0,
            cusp1: cuspMinus,
            depth: part.depth + 1
        });
        offsetPart({
            t0: t,
            t1: part.t1,
            utan0: utan,
            utan1: part.utan1,
            cusp0: cuspPlus,
            cusp1: part.cusp1,
            depth: part.depth + 1
        });
    }
    function offsetPart(part) {
        // Subdivide at a cusp of the offset first:
        if (part.cusp0 * part.cusp1 < 0) {
            const t = findSignChange(getCusp, part.t0, part.t1, part.cusp0, part.cusp1, EPSILON);
            subdivide(part, t, derive(t).normalize(), part.cusp0 < 0 ? -EPSILON : EPSILON, part.cusp1 < 0 ? -EPSILON : EPSILON);
        }
        else {
            // The arc from the normal at the start to the one at the end:
            const angle = atan2(part.utan1.cross(part.utan0), part.utan1.dot(part.utan0));
            let a = 2 / 3 / (1 + cos(angle / 2)) * 2 * sin(angle / 2);
            let b = -a;
            const dt = (part.t1 - part.t0) / (fitPoints + 1);
            const ts = [];
            for (let i = 0; i < fitPoints; i++) {
                ts.push(part.t0 + (i + 1) * dt);
            }
            let points = getOffsetCurve(part, a, b);
            let error = getError(part, points, ts);
            const tolerance2 = tolerance * tolerance;
            for (let i = 0; i < maxRefinements && error.squared > tolerance2; i++) {
                const refined = refine(part, a, b, error);
                const points2 = getOffsetCurve(part, refined[0], refined[1]);
                const error2 = getError(part, points2, ts);
                if (error2.squared >= error.squared)
                    break;
                a = refined[0];
                b = refined[1];
                points = points2;
                error = error2;
            }
            // Pieces within the tolerance of their start can't be off by
            // more, as near cusps of the offset, where the error doesn't
            // converge and subdivision only adds pieces of no length:
            const isShort = (points[1].getDistance(points[0]) < tolerance &&
                points[2].getDistance(points[0]) < tolerance &&
                points[3].getDistance(points[0]) < tolerance);
            if (part.depth < maxOffsetDepth &&
                error.squared > tolerance2 &&
                !isShort) {
                const split = getSubdivision(part);
                const cusp = getCusp(split.t);
                subdivide(part, split.t, split.utan, cusp, cusp);
            }
            else {
                addCurve(side, points[1].subtract(points[0]), points[3], points[2].subtract(points[3]));
            }
        }
    }
    offsetPart({
        t0: 0,
        t1: 1,
        utan0,
        utan1,
        cusp0: getEndCusp(q0, c0),
        cusp1: getEndCusp(q2, c0 + c1 + c2),
        depth: 0
    });
    return side;
}
// Returns the times of the inflections of the curve:
export function getInflections(v) {
    const p0 = new Point(v[0], v[1]);
    const p1 = new Point(v[2], v[3]);
    const p2 = new Point(v[4], v[5]);
    const p3 = new Point(v[6], v[7]);
    const a = p1.subtract(p0);
    const b = p2.subtract(p1).subtract(a);
    const c = p3.subtract(p0).subtract(p2.subtract(p1).multiply(3));
    const roots = [];
    const count = solveQuadratic(b.cross(c), a.cross(c), a.cross(b), roots, 0, 1);
    return count > 0 ? roots.slice(0, count) : [];
}
// Lengthens handles shorter than the dimension to it, towards the next
// control point, so that the curve's derivative doesn't vanish at its ends,
// and hooks too short to see don't turn its joins and caps (after kurbo's
// CubicBez::regularize()):
export function regularize(v, dimension) {
    const p0 = new Point(v[0], v[1]);
    let p1 = new Point(v[2], v[3]);
    let p2 = new Point(v[4], v[5]);
    const p3 = new Point(v[6], v[7]);
    const handle1 = p1.subtract(p0);
    const handle2 = p2.subtract(p3);
    if (handle1.length < dimension) {
        if (p0.getDistance(p2) >= dimension) {
            p1 = p0.add(p2.subtract(p0).normalize(dimension));
        }
        else {
            p1 = p0.add(p3.subtract(p0).divide(3));
            p2 = p3.add(p0.subtract(p3).divide(3));
        }
    }
    if (handle2.length < dimension) {
        if (p3.getDistance(p1) >= dimension) {
            p2 = p3.add(p1.subtract(p3).normalize(dimension));
        }
        else {
            p1 = p0.add(p3.subtract(p0).divide(3));
            p2 = p3.add(p0.subtract(p3).divide(3));
        }
    }
    return [p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y];
}
// Nudges the handles of a curve with a cusp within it, where its derivative
// vanishes, so that its curvature stays finite (kurbo's regularize_cusp()):
export function regularizeCusp(v, dimension) {
    const p0 = new Point(v[0], v[1]);
    let p1 = new Point(v[2], v[3]);
    let p2 = new Point(v[4], v[5]);
    const p3 = new Point(v[6], v[7]);
    const d01 = p1.subtract(p0);
    const d02 = p2.subtract(p0);
    const d03 = p3.subtract(p0);
    const d12 = p2.subtract(p1);
    const d23 = p3.subtract(p2);
    const det012 = d01.cross(d02);
    const det123 = d12.cross(d23);
    const det013 = d01.cross(d03);
    const det023 = d02.cross(d03);
    if (det012 * det123 > 0 && det012 * det013 < 0 && det012 * det023 < 0) {
        // The derivative is the quadratic of q0, q1, q2. Find where it is
        // shortest, and its curvature there:
        const q0 = d01.multiply(3);
        const q1 = d12.multiply(3);
        const q2 = d23.multiply(3);
        const t = getNearestCurveTime([
            q0.x,
            q0.y,
            q0.x + (q1.x - q0.x) * 2 / 3,
            q0.y + (q1.y - q0.y) * 2 / 3,
            q2.x + (q1.x - q2.x) * 2 / 3,
            q2.y + (q1.y - q2.y) * 2 / 3,
            q2.x,
            q2.y
        ], new Point(0, 0));
        const u = 1 - t;
        const q = q0
            .multiply(u * u)
            .add(q1.multiply(2 * t * u))
            .add(q2.multiply(t * t));
        const dq = q1
            .subtract(q0)
            .multiply(2 * u)
            .add(q2.subtract(q1).multiply(2 * t));
        const cross = q.cross(dq);
        const distance2 = q.dot(q);
        if (distance2 * distance2 * distance2 <=
            cross * dimension * cross * dimension) {
            const a = 3 * det012 + det023 - 2 * det013;
            const b = -3 * det012 + det013;
            const discriminant = b * b - 4 * a * det012;
            const l01 = d01.length;
            const l23 = d23.length;
            if (discriminant > 0) {
                // A double inflection: keep the handles at least as long as
                // the dimension.
                if (l01 > 2 * dimension) {
                    p1 = p1.subtract(d01.multiply(dimension / l01));
                }
                if (l23 > 2 * dimension) {
                    p2 = p2.add(d23.multiply(dimension / l23));
                }
            }
            else {
                // A loop:
                p1 = p1.add(d01.multiply(dimension / l01));
                p2 = p2.subtract(d23.multiply(dimension / l23));
            }
        }
    }
    return [p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y];
}
// Checks whether the side moves at the sample, so that its derivative holds its
// direction there, and not only rounding:
function hasDirection({ derivative }) {
    return derivative.length > GEOMETRIC_EPSILON;
}
// Checks that the region is thin on average, and also where it may taper,
// looking half the tolerance inside the middle of each curve, on the
// side that unite() leaves inside. Points that lie that far from the
// outline, within rounding, are thick:
export function isThin({ paths }, tolerance) {
    const half = tolerance / 2;
    const curves = paths.flatMap(getPathCurves);
    let area = 0;
    let length = 0;
    for (const v of curves) {
        area += getCurveArea(v);
        length += getCurveLength(v);
    }
    return (abs(area) <= half * length &&
        !curves.some(v => {
            const inside = getCurvePoint(v, 0.5).subtract(getCurveNormal(v, 0.5).multiply(half));
            let winding = 0;
            let distance = Infinity;
            for (const other of curves) {
                // Without a tolerance, there always is a winding:
                winding += getCurveRayWinding(other, inside);
                distance = min(distance, inside.getDistance(getCurvePoint(other, getNearestCurveTime(other, inside))));
            }
            // No other curve is closer to it than its own, within rounding:
            return winding && distance > half * thickRatio;
        }));
}
