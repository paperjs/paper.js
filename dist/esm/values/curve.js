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
// The functions on the values of a cubic Bézier curve: the coordinates of its
// two points and of the two control points between them, as
// Curve#values holds them. A straight line is one without handles.
import { CURVETIME_EPSILON, EPSILON, GEOMETRIC_EPSILON, clamp, findRoot, gauss, getEpsilon, integrate, isZero, solveCubic, solveQuadratic } from "../util/numerical.js";
import { Point } from "../basic/Point.js";
import { Line } from "../basic/Line.js";
const { abs, min, max, sqrt } = Math;
// Non-reentrant sample distance buffer for getNearestCurveTime():
const nearestSampleCount = 100;
const nearestDistances = new Float64Array(nearestSampleCount + 1);
// Checks whether the curve appears as a straight line, see Curve#isStraight():
export function isStraightCurve(v) {
    return testHandles(hasStraightHandles, v);
}
export function subdivideCurve(v, t = 0.5) {
    const x0 = v[0];
    const y0 = v[1];
    const x1 = v[2];
    const y1 = v[3];
    const x2 = v[4];
    const y2 = v[5];
    const x3 = v[6];
    const y3 = v[7];
    // De Casteljau's algorithm, unrolled: from 4 points to 3, 2 and 1:
    const u = 1 - t;
    const x4 = u * x0 + t * x1;
    const y4 = u * y0 + t * y1;
    const x5 = u * x1 + t * x2;
    const y5 = u * y1 + t * y2;
    const x6 = u * x2 + t * x3;
    const y6 = u * y2 + t * y3;
    const x7 = u * x4 + t * x5;
    const y7 = u * y4 + t * y5;
    const x8 = u * x5 + t * x6;
    const y8 = u * y5 + t * y6;
    const x9 = u * x7 + t * x8;
    const y9 = u * y7 + t * y8;
    // We now have all the values we need to build the sub-curves:
    return [
        [x0, y0, x4, y4, x7, y7, x9, y9], // left
        [x9, y9, x8, y8, x6, y6, x3, y3] // right
    ];
}
// Splits the curve into curves that are monotone in y-direction. A curve that
// is monotone already is returned as the only one:
export function getMonoCurves(v) {
    const curves = [];
    const o0 = v[1];
    const o1 = v[3];
    const o2 = v[5];
    const o3 = v[7];
    if ((o0 >= o1) === (o1 >= o2) && (o1 >= o2) === (o2 >= o3) ||
        isStraightCurve(v)) {
        // Straight curves and curves with all involved points ordered
        // in coordinate direction are guaranteed to be monotone.
        curves.push(v);
    }
    else {
        const a = 3 * (o1 - o2) - o0 + o3;
        const b = 2 * (o0 + o2) - 4 * o1;
        const c = o1 - o0;
        const tMin = CURVETIME_EPSILON;
        const tMax = 1 - tMin;
        const roots = [];
        const n = solveQuadratic(a, b, c, roots, tMin, tMax);
        if (!n) {
            curves.push(v);
        }
        else {
            roots.sort((a, b) => a - b);
            let t = roots[0];
            let parts = subdivideCurve(v, t);
            curves.push(parts[0]);
            if (n > 1) {
                t = (roots[1] - t) / (1 - t);
                parts = subdivideCurve(parts[1], t);
                curves.push(parts[0]);
            }
            curves.push(parts[1]);
        }
    }
    return curves;
}
// Solves the curve for the value in one coordinate, through the polynomial
// coefficients of its points there, and returns the number of roots:
export function solveCurve(v, coordinate, value, roots, min, max) {
    const v0 = v[coordinate];
    const v1 = v[coordinate + 2];
    const v2 = v[coordinate + 4];
    const v3 = v[coordinate + 6];
    // There is no solution if all points lie on one side of the value:
    if (v0 < value && v3 < value && v1 < value && v2 < value ||
        v0 > value && v3 > value && v1 > value && v2 > value) {
        return 0;
    }
    else {
        const c = 3 * (v1 - v0);
        const b = 3 * (v2 - v1) - c;
        const a = v3 - v0 - c - b;
        return solveCubic(a, b, c, v0 - value, roots, min, max);
    }
}
// Returns the part of the curve between the two times, reversed if the first
// one is the later:
export function getCurvePart(v, from, to) {
    const flip = from > to;
    if (flip) {
        ;
        [from, to] = [to, from];
    }
    if (from > 0) {
        v = subdivideCurve(v, from)[1]; // [1] right
    }
    // Interpolate the parameter at 'to' in the new curve and cut there.
    if (to < 1) {
        v = subdivideCurve(v, (to - from) / (1 - from))[0]; // [0] left
    }
    // Return reversed curve if from / to were flipped:
    return flip
        ? [v[6], v[7], v[4], v[5], v[2], v[3], v[0], v[1]]
        : v;
}
// Checks whether the curve is flat enough: it appears as a straight line, and
// its curve-time is linear enough, within the flatness as the largest error:
export function isFlatCurve(v, flatness) {
    // Thanks to Kaspar Fischer and Roger Willcocks for the following:
    // http://hcklbrrfnn.files.wordpress.com/2012/08/bez.pdf
    const x0 = v[0];
    const y0 = v[1];
    const x1 = v[2];
    const y1 = v[3];
    const x2 = v[4];
    const y2 = v[5];
    const x3 = v[6];
    const y3 = v[7];
    const ux = 3 * x1 - 2 * x0 - x3;
    const uy = 3 * y1 - 2 * y0 - y3;
    const vx = 3 * x2 - 2 * x3 - x0;
    const vy = 3 * y2 - 2 * y3 - y0;
    return (max(ux * ux, vx * vx) + max(uy * uy, vy * vy) <=
        16 * flatness * flatness);
}
export function getCurveArea(v) {
    // http://objectmix.com/graphics/133553-area-closed-bezier-curve.html
    const x0 = v[0];
    const y0 = v[1];
    const x1 = v[2];
    const y1 = v[3];
    const x2 = v[4];
    const y2 = v[5];
    const x3 = v[6];
    const y3 = v[7];
    return (3 * ((y3 - y0) * (x1 + x2) -
        (x3 - x0) * (y1 + y2) +
        y1 * (x0 - x2) -
        x1 * (y0 - y2) +
        y3 * (x2 + x0 / 3) -
        x3 * (y2 + y0 / 3)) /
        20);
}
export function classifyCurve(v) {
    // See: Loop and Blinn, 2005, Resolution Independent Curve Rendering
    // using Programmable Graphics Hardware, GPU Gems 3 chapter 25
    //
    // Possible types:
    //   'line'       (d1 == d2 == d3 == 0)
    //   'quadratic'  (d1 == d2 == 0)
    //   'serpentine' (d > 0)
    //   'cusp'       (d == 0)
    //   'loop'       (d < 0)
    //   'arch'       (serpentine, cusp or loop with roots outside 0..1)
    //
    // NOTE: Roots for serpentine, cusp and loop curves are only
    // considered if they are within 0..1. If the roots are outside,
    // then we degrade the type of curve down to an 'arch'.
    const x0 = v[0];
    const y0 = v[1];
    const x1 = v[2];
    const y1 = v[3];
    const x2 = v[4];
    const y2 = v[5];
    const x3 = v[6];
    const y3 = v[7];
    // Calculate coefficients of I(s, t), of which the roots are
    // inflection points.
    const a1 = x0 * (y3 - y2) + y0 * (x2 - x3) + x3 * y2 - y3 * x2;
    const a2 = x1 * (y0 - y3) + y1 * (x3 - x0) + x0 * y3 - y0 * x3;
    const a3 = x2 * (y1 - y0) + y2 * (x0 - x1) + x1 * y0 - y1 * x0;
    let d3 = 3 * a3;
    let d2 = d3 - a2;
    let d1 = d2 - a2 + a1;
    // Normalize the vector (d1, d2, d3) to keep error consistent,
    // but treat it as zero if it is within the rounding error of
    // the products of coordinates above, as for straight curves:
    const l = sqrt(d1 * d1 + d2 * d2 + d3 * d3);
    const magnitude = max(abs(x0), abs(y0), abs(x1), abs(y1), abs(x2), abs(y2), abs(x3), abs(y3));
    const s = l > magnitude * getEpsilon(magnitude) ? 1 / l : 0;
    d1 *= s;
    d2 *= s;
    d3 *= s;
    function getResult(type, t1, t2) {
        // Roots at the ends, within the curve-time epsilon as in
        // getCurvePeaks(), are the ends themselves, not points inside the
        // curve, and would make isCrossing() sample at a zero
        // distance (#1879, #1387):
        const tMin = CURVETIME_EPSILON;
        const tMax = 1 - tMin;
        const hasRoots = t1 !== undefined;
        const t1Ok = hasRoots && t1 > tMin && t1 < tMax;
        const t2Ok = t2 !== undefined && t2 > tMin && t2 < tMax;
        // Degrade to arch for serpentine, cusp or loop if no solutions
        // within 0..1 are found. loop requires 2 solutions to be valid.
        if (hasRoots &&
            (!(t1Ok || t2Ok) || type === 'loop' && !(t1Ok && t2Ok))) {
            return { type: 'arch', roots: null };
        }
        return {
            type,
            roots: t1Ok && t2Ok
                ? t1 < t2
                    ? [t1, t2]
                    : [t2, t1] // 2 solutions
                : t1Ok
                    ? [t1] // 1 solution
                    : t2Ok
                        ? [t2]
                        : null
        };
    }
    if (isZero(d1)) {
        return isZero(d2)
            ? getResult(isZero(d3) ? 'line' : 'quadratic') // 5. / 4.
            : getResult('serpentine', d3 / (3 * d2)); // 3b.
    }
    const d = 3 * d2 * d2 - 4 * d1 * d3;
    if (isZero(d)) {
        return getResult('cusp', d2 / (2 * d1)); // 3a.
    }
    const f1 = d > 0 ? sqrt(d / 3) : sqrt(-d);
    const f2 = 2 * d1;
    return getResult(d > 0 ? 'serpentine' : 'loop', // 1. / 2.
    (d2 + f1) / f2, (d2 - f1) / f2);
}
export function getCurveLength(v, a = 0, b = 1) {
    if (isStraightCurve(v)) {
        // Sub-divide the linear curve at a and b, so we can calculate the
        // Pythagorean Theorem to get the range's length.
        let c = v;
        if (b < 1) {
            c = subdivideCurve(c, b)[0]; // left
            a /= b; // Scale parameter to new sub-curve.
        }
        if (a > 0) {
            c = subdivideCurve(c, a)[1]; // right
        }
        // The length of straight curves can be calculated more easily.
        const dx = c[6] - c[0]; // x3 - x0
        const dy = c[7] - c[1]; // y3 - y0
        return sqrt(dx * dx + dy * dy);
    }
    const d = getDerivativeCoefficients(getCoefficients(v));
    return getPartLength(d, getLengthIntegrand(d), a, b);
}
// The steps that findRoot() takes at most to find a time:
const rootIterations = 32;
export function getCurveTimeAt(v, offset, start = offset < 0 ? 1 : 0) {
    if (offset === 0)
        return start;
    const forward = offset > 0;
    const a = forward ? start : 0;
    const b = forward ? 1 : start;
    // Use the same integrand for both the range length and the part
    // lengths in f(t) below:
    const d = getDerivativeCoefficients(getCoefficients(v));
    const ds = getLengthIntegrand(d);
    const rangeLength = getPartLength(d, ds, a, b);
    const diff = abs(offset) - rangeLength;
    if (abs(diff) < EPSILON) {
        // Matched the end:
        return forward ? b : a;
    }
    else if (diff > EPSILON) {
        // The offset lies beyond the curve:
        return null;
    }
    // Use offset / rangeLength for an initial guess for t, to
    // bring us closer:
    const guess = offset / rangeLength;
    let length = 0;
    // Iteratively calculates curve range lengths, and adds them up.
    // This is much faster than not modifying start and calculating
    // total length each time.
    function f(t) {
        // When start > t, the length is negative.
        length += getPartLength(d, ds, start, t);
        start = t;
        return length - offset;
    }
    // Start with our initial guess for x.
    // NOTE: guess is a negative value when looking backwards.
    // Newton's method converges quadratically, so once its steps are
    // within the curve-time precision, the last one gets it exact:
    return findRoot(f, ds, start + guess, a, b, rootIterations, CURVETIME_EPSILON);
}
export function getCurveTimeOf(v, point, tolerance) {
    return getCurveTimeOfCoordinates(v, point.x, point.y, tolerance);
}
// As getCurveTimeOf(), for callers that have coordinates and no point:
export function getCurveTimeOfCoordinates(v, px, py, tolerance) {
    // Compare the beginning and end of the curve first, with the same
    // geometric epsilon as the solutions below: On straight curves,
    // which have no handles, a point near an end solves to a time far
    // from it, as the distance grows with the square of the time
    // there. At large coordinates, the epsilon can't be below their
    // resolution:
    const x0 = v[0];
    const y0 = v[1];
    const x3 = v[6];
    const y3 = v[7];
    const epsilon = (tolerance ||
        getEpsilon(max(abs(x0), abs(y0), abs(v[2]), abs(v[3]), abs(v[4]), abs(v[5]), abs(x3), abs(y3)), GEOMETRIC_EPSILON));
    function isClose(x, y) {
        const dx = x - px;
        const dy = y - py;
        return sqrt(dx * dx + dy * dy) <= epsilon;
    }
    if (isClose(x0, y0))
        return 0;
    if (isClose(x3, y3))
        return 1;
    // Only points within the bounds of the control points can lie on the curve:
    if (px < min(x0, v[2], v[4], x3) - epsilon ||
        px > max(x0, v[2], v[4], x3) + epsilon ||
        py < min(y0, v[3], v[5], y3) - epsilon ||
        py > max(y0, v[3], v[5], y3) + epsilon) {
        return null;
    }
    // Solve the cubic for both x- and y-coordinates and consider all
    // solutions, testing them with the same epsilon. Calculate the
    // curve points as in evaluate(), but without creating them:
    const c = getCoefficients(v);
    const ax = c[0];
    const bx = c[1];
    const cx = c[2];
    const ay = c[3];
    const by = c[4];
    const cy = c[5];
    const roots = [];
    for (let i = 0; i < 2; i++) {
        const count = solveCurve(v, i, i ? py : px, roots, 0, 1);
        for (let j = 0; j < count; j++) {
            let t = roots[j];
            const x = getCoordinate(x0, x3, ax, bx, cx, t);
            const y = getCoordinate(y0, y3, ay, by, cy, t);
            if (isClose(x, y))
                return t;
            // A point off a slanted curve is further from the
            // solution of one coordinate than from the curve: Move
            // along the tangent to the foot of its normal, and test
            // that one too:
            const dx = (3 * ax * t + 2 * bx) * t + cx;
            const dy = (3 * ay * t + 2 * by) * t + cy;
            const length2 = dx * dx + dy * dy;
            if (length2) {
                t = clamp(t + ((px - x) * dx + (py - y) * dy) / length2, 0, 1);
                const footX = getCoordinate(x0, x3, ax, bx, cx, t);
                const footY = getCoordinate(y0, y3, ay, by, cy, t);
                if (isClose(footX, footY))
                    return t;
            }
        }
    }
    return null;
}
// Returns the time of the point on the curve nearest to the given one. Points
// on straight curves near their ends snap to them within the tolerance, see
// getCurveTimeOf():
export function getNearestCurveTime(v, point, tolerance) {
    return getNearestCurveTimeCoordinates(v, point.x, point.y, tolerance);
}
export function getNearestCurveTimeCoordinates(v, px, py, tolerance) {
    const x0 = v[0];
    const y0 = v[1];
    const x3 = v[6];
    const y3 = v[7];
    if (isStraightCurve(v)) {
        const vx = x3 - x0;
        const vy = y3 - y0;
        const det = vx * vx + vy * vy;
        if (det === 0)
            return 0;
        // Project the point onto the line and calculate its linear
        // parameter u along the line:
        // u = (point - p1).dot(v) / v.dot(v)
        const u = ((px - x0) * vx + (py - y0) * vy) / det;
        return u < EPSILON
            ? 0
            : u > 1 - EPSILON
                ? 1
                : getCurveTimeOfCoordinates(v, x0 + u * vx, y0 + u * vy, tolerance);
    }
    // Calculate curve points as in evaluate(), but without creating
    // them, as getDistance() is called a lot:
    const c = getCoefficients(v);
    const ax = c[0];
    const bx = c[1];
    const cx = c[2];
    const ay = c[3];
    const by = c[4];
    const cy = c[5];
    const count = nearestSampleCount;
    let minDistance = Infinity;
    let minT = 0;
    function getDistance(t) {
        const dx = getCoordinate(x0, x3, ax, bx, cx, t) - px;
        const dy = getCoordinate(y0, y3, ay, by, cy, t) - py;
        return dx * dx + dy * dy;
    }
    // The same calculation as in getDistance(), without the calls, which take
    // longer than the calculation itself:
    for (let i = 0; i < count; i++) {
        const t = i / count;
        const dx = ((ax * t + bx) * t + cx) * t + x0 - px;
        const dy = ((ay * t + by) * t + cy) * t + y0 - py;
        nearestDistances[i] = dx * dx + dy * dy;
    }
    nearestDistances[count] = getDistance(1);
    // Refine the solution around each sample closer than its
    // neighbors until we reach the desired precision, as the nearest
    // point may lie between any of these and the next samples:
    for (let i = 0; i <= count; i++) {
        let distance = nearestDistances[i];
        if ((i === 0 || distance < nearestDistances[i - 1]) &&
            (i === count || distance <= nearestDistances[i + 1])) {
            let t = i / count;
            let step = 1 / (count * 2);
            while (step > CURVETIME_EPSILON) {
                const t1 = t - step;
                const t2 = t + step;
                const distance1 = t1 >= 0 ? getDistance(t1) : Infinity;
                const distance2 = t2 <= 1 ? getDistance(t2) : Infinity;
                if (distance1 < distance && distance1 <= distance2) {
                    t = t1;
                    distance = distance1;
                }
                else if (distance2 < distance) {
                    t = t2;
                    distance = distance2;
                }
                else {
                    step /= 2;
                }
            }
            if (distance < minDistance) {
                minDistance = distance;
                minT = t;
            }
        }
    }
    return minT;
}
// Returns the time near the given one where the curve passes the point most
// closely, by two steps of Newton's method on the distance's derivative.
// Fitting calls it a lot, from times that are close already:
export function refineNearestCurveTime(v, point, t) {
    const c = getCoefficients(v);
    const ax = c[0];
    const bx = c[1];
    const cx = c[2];
    const ay = c[3];
    const by = c[4];
    const cy = c[5];
    const x0 = v[0] - point.x;
    const y0 = v[1] - point.y;
    return findRoot(t => ((((ax * t + bx) * t + cx) * t + x0) * ((3 * ax * t + 2 * bx) * t + cx) +
        (((ay * t + by) * t + cy) * t + y0) * ((3 * ay * t + 2 * by) * t + cy)), t => {
        const dx = (3 * ax * t + 2 * bx) * t + cx;
        const dy = (3 * ay * t + 2 * by) * t + cy;
        return (dx * dx +
            dy * dy +
            (((ax * t + bx) * t + cx) * t + x0) * (6 * ax * t + 2 * bx) +
            (((ay * t + by) * t + cy) * t + y0) * (6 * ay * t + 2 * by));
    }, t, 0, 1, 2, EPSILON);
}
export function getCurvePoint(v, t) {
    return evaluate(v, t, 'point', false);
}
export function getCurveTangent(v, t) {
    return evaluate(v, t, 'tangent', true);
}
export function getWeightedCurveTangent(v, t) {
    return evaluate(v, t, 'tangent', false);
}
export function getCurveNormal(v, t) {
    return evaluate(v, t, 'normal', true);
}
export function getWeightedCurveNormal(v, t) {
    return evaluate(v, t, 'normal', false);
}
export function getCurvature(v, t) {
    const c = getCoefficients(v);
    const ax = c[0];
    const bx = c[1];
    const cx = c[2];
    const ay = c[3];
    const by = c[4];
    const cy = c[5];
    // Calculate 1st and 2nd derivatives, and curvature from there:
    // http://cagd.cs.byu.edu/~557/text/ch2.pdf page#31
    // k = (dx * d2y - dy * d2x) / ((dx^2 + dy^2)^(3/2))
    const dx = getDerivative(ax, bx, cx, c[8], v[6], t);
    const dy = getDerivative(ay, by, cy, c[9], v[7], t);
    const d2x = 6 * ax * t + 2 * bx;
    const d2y = 6 * ay * t + 2 * by;
    const d = (dx * dx + dy * dy) ** (3 / 2);
    return d !== 0 ? (dx * d2y - dy * d2x) / d : 0;
}
// Returns the times of the peaks of the curve, the roots of the dot product of
// its first and second derivative. Peaks share some qualities of curvature
// extrema, but are cheaper to compute, see:
// https://math.stackexchange.com/questions/1954845/bezier-curvature-extrema
export function getCurvePeaks(v) {
    const c = getCoefficients(v);
    const ax = c[0];
    const bx = c[1];
    const cx = c[2];
    const ay = c[3];
    const by = c[4];
    const cy = c[5];
    const tMin = CURVETIME_EPSILON;
    const tMax = 1 - tMin;
    const roots = [];
    solveCubic(9 * (ax * ax + ay * ay), 9 * (ax * bx + by * ay), 2 * (bx * bx + by * by) + 3 * (cx * ax + cy * ay), cx * bx + by * cy, 
    // Exclude 0 and 1 as we don't count them as peaks.
    roots, tMin, tMax);
    return roots.sort((a, b) => a - b);
}
// Returns the sorted times where the curve reverses its direction along the
// line that all of its control points lie along within the tolerance, if any:
export function getCurveReversals(v, tolerance) {
    // The line's direction, along the longest of the chord and handles:
    let dx = v[6] - v[0];
    let dy = v[7] - v[1];
    for (let i = 0; i < 4; i += 2) {
        const hx = v[i + 2] - v[i];
        const hy = v[i + 3] - v[i + 1];
        if (hx * hx + hy * hy > dx * dx + dy * dy) {
            dx = hx;
            dy = hy;
        }
    }
    const length = sqrt(dx * dx + dy * dy);
    const o = [];
    if (!length)
        return [];
    for (let i = 0; i < 8; i += 2) {
        const x = v[i] - v[0];
        const y = v[i + 1] - v[1];
        if (abs(x * dy - y * dx) > tolerance * length)
            return [];
        // The control point's position along the line:
        o.push((x * dx + y * dy) / length);
    }
    const roots = [];
    const count = solveQuadratic(3 * (o[1] - o[2]) - o[0] + o[3], 2 * (o[0] + o[2]) - 4 * o[1], o[1] - o[0], roots, CURVETIME_EPSILON, 1 - CURVETIME_EPSILON);
    return count > 0 ? roots.slice(0, count).sort((a, b) => a - b) : [];
}
// Returns the times where the curve is tangential to the tangent, at most two,
// including those at its start and end:
export function getCurveTimesWithTangent(v, tangent) {
    // Algorithm adapted from:
    // https://stackoverflow.com/a/34837312/7615922
    const d = getDerivativeCoefficients(getCoefficients(v));
    const ax = d[0];
    const bx = d[1];
    const cx = d[2];
    const ay = d[3];
    const by = d[4];
    const cy = d[5];
    const normalized = tangent.normalize();
    const tx = normalized.x;
    const ty = normalized.y;
    let den = 2 * ax * ty - 2 * ay * tx;
    const times = [];
    if (abs(den) < CURVETIME_EPSILON) {
        const num = cx * ty - cy * tx;
        den = bx * ty - by * tx;
        if (den !== 0) {
            const t = -num / den;
            if (t >= 0 && t <= 1) {
                times.push(t);
            }
        }
    }
    else {
        const delta = ((bx * bx - 4 * ax * cx) * ty * ty +
            (-2 * bx * by + 4 * ay * cx + 4 * ax * cy) * tx * ty +
            (by * by - 4 * ay * cy) * tx * tx);
        const k = bx * ty - by * tx;
        if (delta >= 0 && den !== 0) {
            const d = sqrt(delta);
            const t0 = -(k + d) / den;
            const t1 = (-k + d) / den;
            if (t0 >= 0 && t0 <= 1) {
                times.push(t0);
            }
            if (t1 >= 0 && t1 <= 1) {
                times.push(t1);
            }
        }
    }
    return times;
}
// Returns the bounds of the curve's control points as [left, top, right,
// bottom], grown by the padding on all sides:
export function getCurveControlBounds(v, padding = 0) {
    return [
        min(v[0], v[2], v[4], v[6]) - padding,
        min(v[1], v[3], v[5], v[7]) - padding,
        max(v[0], v[2], v[4], v[6]) + padding,
        max(v[1], v[3], v[5], v[7]) + padding
    ];
}
// Returns the squared distance from (px, py) to the bounding box of the
// curve's control points (a guaranteed lower bound on distance to the curve):
export function getCurveControlBoundsDistanceSquared(v, px, py) {
    const minX = min(v[0], v[2], v[4], v[6]);
    const maxX = max(v[0], v[2], v[4], v[6]);
    const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0;
    const minY = min(v[1], v[3], v[5], v[7]);
    const maxY = max(v[1], v[3], v[5], v[7]);
    const dy = py < minY ? minY - py : py > maxY ? py - maxY : 0;
    return dx * dx + dy * dy;
}
// Extends the bounds in min and max by the curve's values in one coordinate:
// by its end, and by its extrema between its ends, padded by half the stroke
// width, which it finds as the roots of its derivative. The start is only
// added where it is the least or the most, as the curve before ends there:
export function addCurveBounds(v0, v1, v2, v3, coordinate, padding, min, max, roots) {
    // Code ported and further optimized from:
    // http://blog.hackers-cafe.net/2009/06/how-to-calculate-bezier-curves-bounding.html
    function add(value, padding) {
        const left = value - padding;
        const right = value + padding;
        if (left < min[coordinate]) {
            min[coordinate] = left;
        }
        if (right > max[coordinate]) {
            max[coordinate] = right;
        }
    }
    const minPad = min[coordinate] + padding;
    const maxPad = max[coordinate] - padding;
    // Perform a rough bounds checking first: The curve can only extend the
    // current bounds if at least one value is outside the min-max range.
    if (v0 < minPad ||
        v1 < minPad ||
        v2 < minPad ||
        v3 < minPad ||
        v0 > maxPad ||
        v1 > maxPad ||
        v2 > maxPad ||
        v3 > maxPad) {
        if (v1 < v0 !== v1 < v3 && v2 < v0 !== v2 < v3) {
            // If the values of a curve are sorted, the extrema are the start and
            // end point.
            // Only add strokeWidth to bounds for points which lie within 0
            // < t < 1. The corner cases for cap and join are handled in
            // getSegmentStrokeBounds()
            add(v0, 0);
            add(v3, 0);
        }
        else {
            // Calculate derivative of our bezier polynomial, divided by 3.
            // Doing so allows for simpler calculations of a, b, c and leads
            // to the same quadratic roots.
            const a = 3 * (v1 - v2) - v0 + v3;
            const b = 2 * (v0 + v2) - 4 * v1;
            const c = v1 - v0;
            const count = solveQuadratic(a, b, c, roots);
            // Add some tolerance for good roots, as t = 0, 1 are added
            // separately anyhow, and we don't want joins to be added
            // with radii in getSegmentStrokeBounds()
            const tMin = CURVETIME_EPSILON;
            const tMax = 1 - tMin;
            // See above for an explanation of padding = 0 here:
            add(v3, 0);
            for (let i = 0; i < count; i++) {
                const t = roots[i];
                const u = 1 - t;
                if (tMin <= t && t <= tMax) {
                    add(u * u * u * v0 +
                        3 * u * u * t * v1 +
                        3 * u * t * t * v2 +
                        t * t * t * v3, padding);
                }
            }
        }
    }
}
// Returns the winding of the point against the curve, as the sum of its parts
// that cross a ray from the point in x-direction, upwards as +1 and downwards
// as -1. It tells which path lies inside which. A part counts from its lower
// end up to, but without its upper one, so that the parts that meet on the ray
// count once where they cross it, and cancel where they only touch it. With a
// tolerance, a point on the curve within it has no winding, and null is
// returned:
export function getCurveRayWinding(v, point, tolerance) {
    let winding = 0;
    const { x, y } = point;
    const hasTolerance = tolerance != null;
    // Only curves that reach the ray at all:
    if (y >= min(v[1], v[3], v[5], v[7]) &&
        y <= max(v[1], v[3], v[5], v[7]) &&
        x <= max(v[0], v[2], v[4], v[6]) + (tolerance || 0)) {
        // The ray crosses all of a curve that lies beyond the point, so that its
        // ends alone tell the sum of its parts:
        if (x < min(v[0], v[2], v[4], v[6]) - (tolerance || 0)) {
            return (v[7] > y ? 1 : 0) - (v[1] > y ? 1 : 0);
        }
        const roots = [];
        for (const monoCurve of getMonoCurves(v)) {
            const x0 = monoCurve[0];
            const y0 = monoCurve[1];
            const x3 = monoCurve[6];
            const y3 = monoCurve[7];
            const direction = y0 < y3 ? 1 : y0 > y3 ? -1 : 0;
            if (!direction) {
                // A part along the ray has no winding, but may hold the point:
                if (hasTolerance &&
                    y === y0 &&
                    x >= min(x0, x3) - tolerance &&
                    x <= max(x0, x3) + tolerance) {
                    return null;
                }
            }
            else if (y >= min(y0, y3) && y <= max(y0, y3)) {
                // The monotone curve meets the ray once. solveCubic() can miss
                // it close to the ends, where it is at the end:
                const px = y === y0
                    ? x0
                    : y === y3
                        ? x3
                        : solveCurve(monoCurve, 1, y, roots, 0, 1) > 0
                            ? getCurvePoint(monoCurve, roots[0]).x
                            : abs(y - y0) < abs(y - y3)
                                ? x0
                                : x3;
                if (hasTolerance && abs(px - x) <= tolerance) {
                    return null;
                }
                else if (px > x && y < max(y0, y3)) {
                    winding += direction;
                }
            }
        }
    }
    return winding;
}
// Calls a test of the handles with the coordinates of the curve's points and
// their handles:
function testHandles(test, v) {
    const x1 = v[0];
    const y1 = v[1];
    const x2 = v[6];
    const y2 = v[7];
    return test(x1, y1, v[2] - x1, v[3] - y1, v[4] - x2, v[5] - y2, x2, y2);
}
// Tests the handles for Curve#isStraight() and #isLinear() by the coordinates
// of the points and their handles, which Curve passes from its segments without
// creating points or arrays, as these are called a lot:
export function hasStraightHandles(x1, y1, h1x, h1y, h2x, h2y, x2, y2) {
    if (isZero(h1x) && isZero(h1y) && isZero(h2x) && isZero(h2y)) {
        // No handles.
        return true;
    }
    else {
        const vx = x2 - x1;
        const vy = y2 - y1;
        if (isZero(vx) && isZero(vy)) {
            // Zero-length line, with some handles defined.
            return false;
        }
        else if (Point.isCollinear(vx, vy, h1x, h1y) &&
            Point.isCollinear(vx, vy, h2x, h2y)) {
            // Collinear handles: In addition to v.isCollinear(h) checks, we
            // need to measure the distance to the line, in order to be able
            // to use the same epsilon as in Curve#getTimeOf(), see #1066.
            if (Line.getDistance(x1, y1, vx, vy, x1 + h1x, y1 + h1y, true) <
                GEOMETRIC_EPSILON &&
                Line.getDistance(x1, y1, vx, vy, x2 + h2x, y2 + h2y, true) <
                    GEOMETRIC_EPSILON) {
                // Project handles onto line to see if they are in range:
                const div = vx * vx + vy * vy;
                const s1 = (vx * h1x + vy * h1y) / div;
                const s2 = (vx * h2x + vy * h2y) / div;
                return s1 >= 0 && s1 <= 1 && s2 <= 0 && s2 >= -1;
            }
        }
    }
    return false;
}
export function hasLinearHandles(x1, y1, h1x, h1y, h2x, h2y, x2, y2) {
    const x = (x2 - x1) / 3;
    const y = (y2 - y1) / 3;
    return h1x === x && h1y === y && -h2x === x && -h2y === y;
}
// Returns the speed of the curve with the derivative coefficients that
// getDerivativeCoefficients() returns:
function getLengthIntegrand(d) {
    const ax = d[0];
    const bx = d[1];
    const cx = d[2];
    const ay = d[3];
    const by = d[4];
    const cy = d[5];
    return function (t) {
        // Calculate quadratic equations of derivatives for x and y
        const dx = (ax * t + bx) * t + cx;
        const dy = (ay * t + by) * t + cy;
        return sqrt(dx * dx + dy * dy);
    };
}
// The tenth, squared, that getPartLength() compares the control points of
// the derivative by, to tell whether the speed is steady:
const speedRatioSquared = 0.01;
// Returns the length of the curve with the derivative coefficients that
// getDerivativeCoefficients() returns and the speed ds between the times a
// and b. Near cusps, the speed bends too sharply where it turns for the
// integration to follow, so we integrate it separately on both sides there:
function getPartLength(d, ds, a, b) {
    if (a > b)
        return -getPartLength(d, ds, b, a);
    const ax = d[0];
    const bx = d[1];
    const cx = d[2];
    const ay = d[3];
    const by = d[4];
    const cy = d[5];
    // Between a and b, the derivative is a quadratic curve with these
    // control points, and its speed is at least its projection onto
    // their sum:
    const x0 = (ax * a + bx) * a + cx;
    const y0 = (ay * a + by) * a + cy;
    const x1 = ax * a * b + bx * (a + b) * 0.5 + cx;
    const y1 = ay * a * b + by * (a + b) * 0.5 + cy;
    const x2 = (ax * b + bx) * b + cx;
    const y2 = (ay * b + by) * b + cy;
    const sx = x0 + x1 + x2;
    const sy = y0 + y1 + y2;
    const p0 = x0 * sx + y0 * sy;
    const p1 = x1 * sx + y1 * sy;
    const p2 = x2 * sx + y2 * sy;
    const l0 = x0 * x0 + y0 * y0;
    const l1 = x1 * x1 + y1 * y1;
    const l2 = x2 * x2 + y2 * y2;
    const largest = max(l0, l1, l2);
    // Where the middle projection is at least a tenth of the largest
    // control point and the ones at the ends don't point backwards, the
    // speed can only get low at the ends, from where it grows steadily:
    if (p0 >= 0 &&
        p2 >= 0 &&
        p1 > 0 &&
        p1 * p1 > speedRatioSquared * (sx * sx + sy * sy) * largest) {
        // Where the control points also lie closer together than a tenth
        // of the lowest speed, the 7-point Gauss rule's error shrinks
        // with the seventh power of that ratio to within the tolerance:
        const smallest = min(p0, p1, p2);
        const d01 = (x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0);
        const d12 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
        return (max(d01, d12) * (sx * sx + sy * sy) <
            speedRatioSquared * smallest * smallest)
            ? gauss(ds, a, b)
            : integrate(ds, a, b, GEOMETRIC_EPSILON);
    }
    // The speed turns where the derivative is normal to its own
    // derivative:
    const times = [];
    const count = max(0, solveCubic(2 * (ax * ax + ay * ay), 3 * (ax * bx + ay * by), bx * bx + by * by + 2 * (ax * cx + ay * cy), bx * cx + by * cy, times, a, b));
    let length = 0;
    times.length = count;
    times.sort((t1, t2) => t1 - t2);
    times.push(b);
    for (let i = 0; i <= count; i++) {
        const t = times[i];
        if (t > a) {
            length += integrate(ds, a, t, GEOMETRIC_EPSILON);
            a = t;
        }
    }
    return length;
}
// Callers read the coefficients by index, as destructuring them is a few
// percent slower in getCurveLength() and getCurveTimeAt():
function getCoefficients(v) {
    const x0 = v[0];
    const y0 = v[1];
    let x1 = v[2];
    let y1 = v[3];
    let x2 = v[4];
    let y2 = v[5];
    const x3 = v[6];
    const y3 = v[7];
    // If the curve handles are almost zero, reset the control points to the
    // anchors.
    if (isZero(x1 - x0) && isZero(y1 - y0)) {
        x1 = x0;
        y1 = y0;
    }
    if (isZero(x2 - x3) && isZero(y2 - y3)) {
        x2 = x3;
        y2 = y3;
    }
    // Calculate the polynomial coefficients, and return them along with
    // the control points that evaluate() needs at the ends:
    const cx = 3 * (x1 - x0);
    const bx = 3 * (x2 - x1) - cx;
    const ax = x3 - x0 - cx - bx;
    const cy = 3 * (y1 - y0);
    const by = 3 * (y2 - y1) - cy;
    const ay = y3 - y0 - cy - by;
    return [ax, bx, cx, ay, by, cy, x1, y1, x2, y2];
}
// Returns the coefficients of the derivative of the curve's polynomial, from
// those that getCoefficients() returns:
function getDerivativeCoefficients(c) {
    return [3 * c[0], 2 * c[1], c[2], 3 * c[3], 2 * c[4], c[5]];
}
function getCoordinate(v0, v3, a, b, c, t) {
    // Calculate one coordinate of the curve point at parameter value t,
    // from the coefficients that getCoefficients() returns. Use special
    // handling at t === 0 / 1, to avoid imprecisions. See #960
    return t === 0 ? v0 : t === 1 ? v3 : ((a * t + b) * t + c) * t + v0;
}
function getDerivative(a, b, c, v2, v3, t) {
    // Prevent tangents and normals of length 0 at the ends:
    // https://stackoverflow.com/questions/10506868/
    return t < CURVETIME_EPSILON
        ? c
        : t > 1 - CURVETIME_EPSILON
            ? 3 * (v3 - v2)
            : (3 * a * t + 2 * b) * t + c;
}
function evaluate(v, t, kind, normalized) {
    const x0 = v[0];
    const y0 = v[1];
    const x3 = v[6];
    const y3 = v[7];
    const c = getCoefficients(v);
    const ax = c[0];
    const bx = c[1];
    const cx = c[2];
    const ay = c[3];
    const by = c[4];
    const cy = c[5];
    const x1 = c[6];
    const y1 = c[7];
    const x2 = c[8];
    const y2 = c[9];
    let x;
    let y;
    if (kind === 'point') {
        x = getCoordinate(x0, x3, ax, bx, cx, t);
        y = getCoordinate(y0, y3, ay, by, cy, t);
    }
    else {
        x = getDerivative(ax, bx, cx, x2, x3, t);
        y = getDerivative(ay, by, cy, y2, y3, t);
        if (normalized) {
            // When the tangent at t is zero and we're at the beginning
            // or the end, we can use the vector between the handles,
            // but only when normalizing as its weighted length is 0.
            if (x === 0 &&
                y === 0 &&
                (t < CURVETIME_EPSILON || t > 1 - CURVETIME_EPSILON)) {
                x = x2 - x1;
                y = y2 - y1;
            }
            const length = sqrt(x * x + y * y);
            if (length) {
                x /= length;
                y /= length;
            }
        }
    }
    // The normal is the rotated tangent:
    return kind === 'normal' ? new Point(y, -x) : new Point(x, y);
}
