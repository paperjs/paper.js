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
import { CompoundPath, Path } from "../internal.js";
// The plain descriptions of paths and path items that the geometry in
// src/values, src/boolean and src/offset works on, and the items of those
// that it returns:
// Returns the segments of the path, transformed by the matrix if there is
// one:
export function getSegmentValues(path, matrix) {
    const segments = path._segments.map(({ _point, _handleIn, _handleOut }) => [
        [_point._x, _point._y],
        [_handleIn._x, _handleIn._y],
        [_handleOut._x, _handleOut._y]
    ]);
    return matrix ? transformSegments(segments, matrix) : segments;
}
// Returns the segments transformed by the matrix, with their handles still
// relative to their points:
export function transformSegments(segments, matrix) {
    return segments.map(([[x, y], [inX, inY], [outX, outY]]) => {
        const [px, py, ix, iy, ox, oy] = matrix._transformCoordinates([x, y, x + inX, y + inY, x + outX, y + outY], [], 3);
        return [[px, py], [ix - px, iy - py], [ox - px, oy - py]];
    });
}
export function getPathValues(path, matrix) {
    return { closed: path._closed, segments: getSegmentValues(path, matrix) };
}
export function getRegion(item) {
    return {
        fillRule: item.fillRule,
        paths: item._getPaths().map(path => getPathValues(path))
    };
}
// Returns the region as a path item: a path, or a compound path of several:
export function createPathItem({ paths, fillRule }) {
    const create = ({ segments, closed }) => new Path({ segments, closed, insert: false });
    const item = paths.length === 1
        ? create(paths[0])
        : new CompoundPath({ children: paths.map(create), insert: false });
    item.fillRule = fillRule;
    return item;
}
