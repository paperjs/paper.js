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
import { offsetPath } from "./offset.js";
import { outlineStroke } from "./outline.js";
import { booleanOperators, traceRegions, uniteRegions } from "../boolean/operations.js";
import { getPathDashes, getPathLength } from "../values/path.js";
import { getProfileEntries, getProfilePens } from "../values/profile.js";
export { formatSvgPath, parseSvgPath } from "../values/index.js";
export { offsetPath };
const { abs } = Math;
/**
 * Returns the region grown by the distance, or shrunk where it is negative.
 *
 * @param region the region to offset
 * @param distance the distance to offset it by
 * @param options the join at corners, `'miter'`, `'round'` or `'bevel'`,
 *     and the miter limit, as with {@link PathItem#offset()}
 * @return the offset region
 */
export function offset(region, distance, { join = 'miter', miterLimit = 10 } = {}) {
    if (distance) {
        // United with the outline of the region's strokes, or without it:
        const stroke = outlineStroke(region.paths, abs(distance), join, 'butt', miterLimit);
        return distance > 0
            ? uniteRegions([region, stroke])
            : traceRegions(region, stroke, booleanOperators.subtract);
    }
    else {
        return region;
    }
}
// The function also stands for offsetting in `use(offset)` with
// `paper/core`, with what the path items use of it:
offset.feature = {
    name: 'offset',
    offset,
    offsetPath,
    outline
};
/**
 * Returns the outline of the strokes of the paths, as the region that they
 * cover.
 *
 * @param paths the paths to outline, each with its stroke profile as
 *     `profile`, if it has one
 * @param options the width of the strokes, their join, cap and miter limit,
 *     and their dashes as a dash array with its offset and alignment, as with
 *     {@link PathItem#outline()}
 * @return the region of the outline
 */
export function outline(paths, { width = 1, join = 'miter', cap = 'butt', miterLimit = 10, dashArray = [], dashOffset, dashAlignment } = {}) {
    const strokes = paths.flatMap((path) => {
        const { closed, profile } = path;
        const dashes = getPathDashes(path, dashArray, dashOffset, dashAlignment);
        if (!profile)
            return dashes ? dashes.map(dash => dash.path) : path;
        const part = { entries: profile, length: getPathLength(path), closed };
        // Each dash keeps the part of the profile where it lies:
        return dashes
            ? dashes.map(({ path: dash, from, to }) => ({
                ...dash,
                pens: getProfilePens({
                    entries: getProfileEntries(part, from, to),
                    length: getPathLength(dash),
                    closed: false
                })
            }))
            : { ...path, pens: getProfilePens(part) };
    });
    return outlineStroke(strokes, width / 2, join, cap, miterLimit);
}
