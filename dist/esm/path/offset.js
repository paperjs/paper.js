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
// The offsets and stroke outlines of path items, through the outlines of
// strokes on plain paths, see outlineStroke().
import { Group, Path, Point, createPathItem, getAppliedCopy, getFeature, getLocalCopy, getPathValues, getRegion, getStrokeProfileEntries, placeResult } from "../internal.js";
const { abs } = Math;
export function offsetPathItem(item, distance, options) {
    const { offsetRegion, offsetPath } = getFeature('offset');
    const path = getAppliedCopy(item);
    const paths = path._getPaths();
    // The offset lies at the distance all along, whatever the stroke profiles
    // of the paths, and takes over their stops:
    const stops = distance ? takeProfileStops(paths) : [];
    let result;
    if (!distance) {
        result = path;
    }
    else if (item._children || item._closed) {
        // Closed and compound paths grow or shrink by the distance:
        result = createPathItem(offsetRegion(getRegion(path), distance, options ?? {})).reduce();
    }
    else {
        // Open paths move to the side of their normals:
        result = createPathItem({
            paths: offsetPath(getPathValues(paths[0]), distance, options ?? {}),
            fillRule: path.fillRule
        }).reduce();
    }
    if (stops.length) {
        setOffsetProfiles(result, stops, abs(distance));
    }
    return placeResult(item, result, options);
}
export function outlinePathItem(item, options) {
    const { width, join, cap, miterLimit, dashArray, dashOffset } = options ?? {};
    // Strokes that scale are outlined in the item's own coordinates and
    // transformed by its matrix, as they are drawn, also where it scales
    // unevenly. Non-scaling strokes keep their width on the baked geometry:
    const isScaling = item.strokeScaling;
    let result;
    if (!item._children &&
        (isScaling || item._matrix.isIdentity()) &&
        width == null &&
        join == null &&
        cap == null &&
        miterLimit == null &&
        dashArray == null &&
        dashOffset == null) {
        // Paths keep the outline of their own stroke, see
        // Path#_getStrokeOutline():
        result = item._getStrokeOutline().clone({ insert: false });
    }
    else {
        const { style } = item;
        result = outlinePaths(isScaling
            ? getLocalCopy(item)
            : getAppliedCopy(item), {
            width: width ?? style.strokeWidth,
            join: join ?? style.strokeJoin,
            cap: cap ?? style.strokeCap,
            miterLimit: miterLimit ?? style.miterLimit,
            dashArray: dashArray ?? style.dashArray,
            dashOffset: dashOffset ?? style.dashOffset
        });
    }
    if (isScaling) {
        result.transform(item._matrix);
    }
    result = placeResult(item, result, options);
    result.fillColor = item.strokeColor;
    result.strokeColor = null;
    return result;
}
// Returns the path with its stroke outlined next to its fill, as filled areas
// following its stroke profile, see the outline effect and Item#expand():
export function expandStroke(path) {
    if (path.hasStroke()) {
        const outline = path.outline({ insert: false });
        if (path.hasFill()) {
            path.strokeColor = null;
            return new Group({ children: [path, outline], insert: false });
        }
        return outline;
    }
    return path;
}
export function getStrokeOutline(item) {
    // The style of the compound path, for its children:
    const { style } = item;
    return outlinePaths(getLocalCopy(item), {
        width: style.strokeWidth,
        join: style.strokeJoin,
        cap: style.strokeCap,
        miterLimit: style.miterLimit,
        dashArray: style.dashArray,
        dashOffset: style.dashOffset
    });
}
// Outlines the strokes of the paths of the path item, a copy, cut into their
// dashes first, see outline() of paper/offset:
function outlinePaths(item, options) {
    const region = getFeature('offset').outline(item._getPaths().map(path => ({
        ...getPathValues(path),
        profile: path._strokeProfile ? getStrokeProfileEntries(path) : undefined
    })), options);
    return (region.paths.length ? createPathItem(region) : new Path({ insert: false })).reduce();
}
// Takes the stroke profiles off the paths, as their stops with the points
// and normals of the paths there:
function takeProfileStops(paths) {
    const stops = [];
    for (const path of paths) {
        for (const stop of path.strokeProfile ?? []) {
            // The stops lie on the path:
            const { point, normal } = path.getLocationAt(stop.offset);
            stops.push({ stop: stop.clone(), point, normal: normal });
        }
        path.strokeProfile = null;
    }
    return stops;
}
// Sets the stroke profiles of the paths of an offset at the distance, from
// the stops of the paths that were offset: each along its normal, on either
// side, as closed paths are offset to the side that they are oriented to,
// at the nearest point of the offset. That is also where the stops of
// stretches end up that the offset leaves out, and those at corners:
function setOffsetProfiles(result, stops, distance) {
    const profiles = {};
    for (const { stop, point, normal } of stops) {
        const vector = normal.multiply(distance);
        const nearest1 = result.getNearestLocation(point.add(vector));
        const nearest2 = result.getNearestLocation(point.subtract(vector));
        const nearest = (nearest1?.distance ?? Infinity) < (nearest2?.distance ?? Infinity)
            ? nearest1
            : nearest2 ?? nearest1;
        if (nearest) {
            stop.offset = nearest.offset;
            (profiles[nearest.path.id] ??= []).push(stop);
        }
    }
    for (const path of result._getPaths()) {
        path.strokeProfile = profiles[path.id] ?? null;
    }
}
