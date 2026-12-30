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
import { CompoundPath, Curve, CurveLocation, EPSILON, HitResult, Matrix, Path, Point, Segment, Size, addBevelJoin, addSquareCap, getCurveControlBoundsDistanceSquared, getCurvePoint, getCurveValues, getNearestCurveTime, getStrokeAlignment } from "../internal.js";
/**
 * Updates `best` with the closest curve among `curves` (optionally transformed
 * by `matrix`) to `target`, skipping curves whose control-point bounds exceed
 * the distance of the nearest segment, or the best one found so far.
 *
 * @private
 */
export function findNearestCurve(curves, target, matrix, best) {
    const { x, y } = target;
    // No curve further away than the nearest segment can be the nearest one,
    // which leaves out most of them before searching any:
    let limit = best.distanceSq;
    if (!matrix) {
        for (const { _segment1 } of curves) {
            const dx = _segment1._point._x - x;
            const dy = _segment1._point._y - y;
            limit = min(limit, dx * dx + dy * dy);
        }
    }
    for (const curve of curves) {
        const values = getCurveValues(curve._segment1, curve._segment2, matrix);
        if (getCurveControlBoundsDistanceSquared(values, x, y) >
            min(limit, best.distanceSq) * (1 + 1e-12)) {
            continue;
        }
        const time = getNearestCurveTime(values, target);
        const point = getCurvePoint(values, time);
        const distance = point.getDistance(target);
        if (distance < best.distance) {
            best.distance = distance;
            best.distanceSq = distance * distance;
            best.curve = curve;
            best.time = time;
            best.point = point;
            best.matrix = matrix ?? null;
        }
    }
}
const { max, min } = Math;
/**
 * Hit-tests the path, see Item#hitTest().
 *
 * @private
 */
export function hitTestPath(path, point, options, strokeMatrix) {
    const { style } = path;
    // HitResult.getOptions() and Item#_hitTest() set these:
    const tolerance = options.tolerance;
    const segments = path._segments;
    const numSegments = segments.length;
    const closed = path._closed;
    // Measure where the stroke is drawn with a round pen: for
    // non-scaling strokes in the view's coordinates, through the
    // inverted strokeMatrix that Item#_hitTest() passes, otherwise in
    // the item's own. Curve times are the same in both (#2334):
    const strokeSpace = strokeMatrix?.inverted();
    const strokePoint = point.transform(strokeSpace);
    // The tolerance padding in that space, see Item#_hitTest(): for
    // non-scaling strokes, the tolerance of the project in the view's
    // coordinates. The stroke padding is added on top of it below.
    const tolerancePadding = strokeSpace
        ? new Size(Matrix._getCircleExtents(max(tolerance, EPSILON), path.view._matrix._shiftless()))
        : options._tolerancePadding;
    let strokePadding = tolerancePadding;
    // Round, unless the stroke has its own:
    let join = 'round';
    let cap = 'round';
    let miterLimit = 0;
    let location = null;
    // When collecting all hits for hitTestAll(), we report every
    // segment and handle in range, not just the first one:
    const hits = options.all ? [] : null;
    const stroke = options.stroke ? style._getPaint().stroke : null;
    const hitStroke = !!stroke;
    // Transparent fills are hit too, only no fill isn't, as in SVG
    // (#1157):
    const hitFill = options.fill && !!style.fillColor;
    const hitCurves = options.curves;
    // Aligned strokes are hit as centred strokes of twice their width, on their
    // side of the path only, see strokeItem():
    const alignment = stroke ? getStrokeAlignment(path) : 'center';
    const strokeRadius = stroke
        ? stroke.width / (alignment === 'center' ? 2 : 1)
        : // Set radius to 0 when we're hit-testing fills with
            // tolerance, to handle tolerance through stroke hit-test
            // functionality. Also use 0 when hit-testing curves.
            hitFill && tolerance > 0 || hitCurves
                ? 0
                : null;
    if (stroke) {
        join = stroke.join;
        cap = stroke.cap;
        miterLimit = stroke.miterLimit;
        // Add the stroke radius to tolerance padding, which is round
        // where the stroke is measured:
        strokePadding = strokePadding.add(strokeRadius);
    }
    // Checks a point where the stroke is measured, see strokeSpace:
    function isCloseEnough(point, padding) {
        return strokePoint.subtract(point).divide(padding).length <= 1;
    }
    function checkSegmentPoint(segment, segmentPoint, name) {
        if (!options.selected || segmentPoint.selected) {
            // Handles are relative to their anchor:
            const anchor = segment._point;
            const point = segmentPoint === anchor ? segmentPoint : segmentPoint.add(anchor);
            if (isCloseEnough(point.transform(strokeSpace), strokePadding)) {
                const hit = new HitResult(name, path, { segment, point });
                if (!hits)
                    return hit;
                hits.push(hit);
            }
        }
    }
    function checkSegmentPoints(segment, ends) {
        // Note, when checking for ends, we don't also check for handles,
        // since this will happen afterwards in a separate loop, see below.
        return (((ends || options.segments) &&
            checkSegmentPoint(segment, segment._point, 'segment')) || (!ends &&
            options.handles && (checkSegmentPoint(segment, segment._handleIn, 'handle-in') ||
            checkSegmentPoint(segment, segment._handleOut, 'handle-out'))));
    }
    // Returns the tangent where the curve meets the segment, looking past
    // curves without length, which have no direction:
    function getJoinTangent(curve, forward) {
        for (let i = 0; curve && i < numSegments; i++) {
            if (curve.hasLength())
                return curve.getTangentAtTime(forward ? 0 : 1);
            curve = forward ? curve.next : curve.previous;
        }
    }
    function isFlatJoin(segment) {
        // Joins lie between two curves:
        const curve = segment.curve;
        const tangent1 = getJoinTangent(curve.previous, false);
        const tangent2 = getJoinTangent(curve, true);
        return (tangent1 &&
            tangent2 &&
            tangent1.isCollinear(tangent2) &&
            tangent1.dot(tangent2) > 0);
    }
    function checkSegmentStroke(segment, radius) {
        // Handle joins / caps that are not round specifically, by
        // hit-testing their polygon areas.
        const isJoin = (closed ||
            segment._index > 0 && segment._index < numSegments - 1);
        // Smooth segments are always joined round, as in addJoin() in
        // getSegmentStrokeBounds(), and so are segments where the curves meet
        // in the same direction, such as a line running into a curve, as the
        // join adds nothing there:
        if (isJoin && (segment.isSmooth() || isFlatJoin(segment)) ||
            (isJoin ? join : cap) === 'round') {
            // Round join / cap is easy to handle.
            return isCloseEnough(segment._point.transform(strokeSpace), strokePadding);
        }
        else {
            // Create an 'internal' path without id and outside the scene
            // graph to run the hit-test on it, where the stroke is
            // measured.
            const area = new Path({ internal: true, closed: true });
            const addToArea = (point) => area.add(point);
            if (isJoin) {
                // The area of a join starts at its segment. addBevelJoin() handles
                // both 'bevel' and 'miter'.
                addToArea(segment._point.transform(strokeSpace));
                addBevelJoin(segment, join, radius, miterLimit, strokeSpace, null, addToArea);
            }
            else {
                // addSquareCap() handles both 'square' and 'butt' caps.
                addSquareCap(segment, segment.location.curve, cap, radius, strokeSpace, null, addToArea);
            }
            // See if the above produced an area to check for
            if (!area.isEmpty()) {
                // Also use stroke check with tolerancePadding if the point
                // is not inside the area itself, to test caps and joins
                // with the same tolerance.
                return (area.contains(strokePoint) ||
                    isCloseEnough(area.getNearestPoint(strokePoint), tolerancePadding));
            }
        }
    }
    // If we're asked to query for segments, ends or handles, do all that
    // before stroke or fill.
    if (segments.length) {
        if (options.ends && !options.segments && !closed) {
            const hit = (checkSegmentPoints(segments[0], true) ||
                checkSegmentPoints(segments.at(-1), true));
            if (hit)
                return hit;
        }
        else if (options.segments || options.handles) {
            for (const segment of segments) {
                const hit = checkSegmentPoints(segment);
                if (hit)
                    return hit;
            }
        }
    }
    // If we're querying for stroke, perform that before fill
    if (strokeRadius !== null) {
        // Find the nearest location where the stroke is measured, as
        // PathItem#getNearestLocation() does in the item's coordinates:
        const best = {
            curve: null,
            time: 0,
            point: null,
            matrix: null,
            distance: Infinity,
            distanceSq: Infinity
        };
        findNearestCurve(path.curves, strokePoint, strokeSpace, best);
        const nearest = best.point;
        if (best.curve) {
            location = new CurveLocation(best.curve, best.time);
        }
        // Note that paths need at least two segments to have an actual
        // stroke. But we still check for segments with the radius fallback
        // check if there is only one segment.
        // Stroke profiles are hit within the outline of their stroke:
        const outline = (hitStroke &&
            path._hasStrokeProfile() &&
            path._getStrokeOutline(strokeSpace));
        if (location && outline) {
            // The outline is in the item's coordinates (outlined in the view's
            // coordinates when strokeScaling is false):
            const padding = options._tolerancePadding;
            if (!outline.contains(point)) {
                const outlineNearest = outline.getNearestPoint(point);
                // The outline of a path with curves has curves too:
                if (!outlineNearest ||
                    point.subtract(outlineNearest).divide(padding).length > 1) {
                    location = null;
                }
            }
        }
        else if (location) {
            // See if we're on a segment, and if so, check for its
            // stroke join / cap first. If not, do a normal radius check
            // for round strokes.
            const { time } = location;
            if (time === 0 || time === 1 && numSegments > 1) {
                if (!checkSegmentStroke(location.segment, strokeRadius)) {
                    location = null;
                }
            }
            else if (!isCloseEnough(nearest, strokePadding)) {
                location = null;
            }
        }
        // If we have miter joins, we may not be done yet, since they can be
        // longer than the radius. Check for each segment within reach now.
        if (!location && !outline && join === 'miter' && numSegments > 1) {
            for (const segment of segments) {
                if ((strokePoint.getDistance(segment._point.transform(strokeSpace)) <=
                    miterLimit * strokeRadius) &&
                    checkSegmentStroke(segment, strokeRadius)) {
                    location = segment.location;
                    break;
                }
            }
        }
    }
    if (location && alignment !== 'center') {
        const parent = path._parent;
        const isInside = parent instanceof CompoundPath
            ? parent._contains(point.transform(path._matrix))
            : path._contains(point);
        if (isInside !== (alignment === 'inside')) {
            location = null;
        }
    }
    // Skip the fill query if we already have a matching stroke. A location
    // without a stroke is a result for the fill:
    const result = (!location && hitFill && path._contains(point) ||
        location && !hitStroke && !hitCurves)
        ? new HitResult('fill', path)
        : location
            ? new HitResult(hitStroke ? 'stroke' : 'curve', path, {
                location,
                point: location.point
            })
            : null;
    if (hits) {
        // Report the closest segments and handles first, then the rest. They
        // have their points:
        hits.sort((hit1, hit2) => (hit1.point.getDistance(point) - hit2.point.getDistance(point)));
        if (result) {
            hits.push(result);
        }
        return hits;
    }
    return result;
}
