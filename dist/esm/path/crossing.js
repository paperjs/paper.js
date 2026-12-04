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
import { CURVETIME_EPSILON, classifyCurve, getCurveLength, getCurvePeaks, getCurveTangent } from "../internal.js";
// The part of a curve's length to step away from an intersection by, where
// the curve has no loops, cusps, inflections or peaks. By trial & error, 1/32
// was determined to work well:
const lengthFraction = 1 / 32;
// NOTE: Documentation is in CurveLocation#isCrossing()
export function isCrossing(location) {
    // Implementation loosely based on work by Andy Finnell:
    // http://losingfight.com/blog/2011/07/09/how-to-implement-boolean-operations-on-bezier-paths-part-3/
    // https://bitbucket.org/andyfinnell/vectorboolean
    const inter = location._intersection;
    if (!inter)
        return false;
    const t1 = location.time;
    const t2 = inter.time;
    const tMin = CURVETIME_EPSILON;
    const tMax = 1 - tMin;
    // t*Inside specifies if the found intersection is inside the curve.
    const t1Inside = t1 >= tMin && t1 <= tMax;
    const t2Inside = t2 >= tMin && t2 <= tMax;
    // If the intersection is in the middle of both paths, it is either a
    // tangent or a crossing, no need for the detailed corner check below:
    if (t1Inside && t2Inside)
        return !location.isTouching();
    // Now get the references to the 4 curves involved in the intersection:
    // - c1 & c2 are the curves on the first intersecting path, left and
    //   right of the intersection.
    // - c3 & c4 are the same for the second intersecting path.
    // - If the intersection is in the middle of the curve (t*Inside), then
    //   both values point to the same curve, and the curve-time is to be
    //   handled accordingly further down.
    let c2 = location.curve;
    const c1 = c2 && t1 < tMin ? c2.previous : c2;
    let c4 = inter.curve;
    const c3 = c4 && t2 < tMin ? c4.previous : c4;
    // If t1 / t2 are at the end, then step to the next curve.
    if (t1 > tMax) {
        c2 = c2.next;
    }
    if (t2 > tMax) {
        c4 = c4.next;
    }
    if (!c1 || !c2 || !c3 || !c4)
        return false;
    // Calculate unambiguous angles for all 4 tangents at the intersection:
    // - If the intersection is inside a curve (t1 / t2Inside), the tangent
    //   at t1 / t2 is unambiguous, because the curve is continuous.
    // - If the intersection is on a segment, step away at equal offsets on
    //   each curve, to calculate unambiguous angles. The vector from the
    //   intersection to this new location is used to determine the angle.
    const offsets = [];
    function addOffsets(curve, end) {
        // Find the largest offset of unambiguous direction on the curve,
        // taking their loops, cusps, inflections, and "peaks" into account.
        const v = curve.values;
        const roots = classifyCurve(v).roots ?? getCurvePeaks(v);
        const count = roots.length;
        const offset = getCurveLength(v, end && count ? roots[count - 1] : 0, !end && count ? roots[0] : 1);
        // When no root was found, the full length was calculated. Use a
        // fraction of it:
        offsets.push(count ? offset : offset * lengthFraction);
    }
    function isInRange(angle, min, max) {
        return min < max
            ? angle > min && angle < max
            : // min > max: the range wraps around -180 / 180 degrees
                angle > min || angle < max;
    }
    if (!t1Inside) {
        addOffsets(c1, true);
        addOffsets(c2, false);
    }
    if (!t2Inside) {
        addOffsets(c3, true);
        addOffsets(c4, false);
    }
    const pt = location.point;
    // Determined the shared unambiguous offset by the taking the
    // shortest offsets on all involved curves that are unambiguous.
    const offset = Math.min(...offsets);
    // The offset is within all four curves, so they have points there:
    const v2 = t1Inside
        ? getCurveTangent(c2.values, t1)
        : c2.getPointAt(offset).subtract(pt);
    const v1 = t1Inside ? v2.negate() : c1.getPointAt(-offset).subtract(pt);
    const v4 = t2Inside
        ? getCurveTangent(c4.values, t2)
        : c4.getPointAt(offset).subtract(pt);
    const v3 = t2Inside ? v4.negate() : c3.getPointAt(-offset).subtract(pt);
    const a1 = v1.angle;
    const a2 = v2.angle;
    const a3 = v3.angle;
    const a4 = v4.angle;
    // Count how many times curve2 angles appear between the curve1 angles.
    // If each pair of angles split the other two, then the edges cross.
    // Use t1Inside to decide which angle pair to check against.
    // If t1 is inside the curve, check against a3 & a4, otherwise a1 & a2.
    return !!(t1Inside
        ? (isInRange(a1, a3, a4) !== isInRange(a2, a3, a4)) &&
            (isInRange(a1, a4, a3) !== isInRange(a2, a4, a3))
        : (isInRange(a3, a1, a2) !== isInRange(a4, a1, a2)) &&
            (isInRange(a3, a2, a1) !== isInRange(a4, a2, a1)));
}
