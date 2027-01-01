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
import { Base, CURVETIME_EPSILON, Curve, Formatter, GEOMETRIC_EPSILON, getCurvature, getCurveNormal, getCurvePoint, getCurveTangent, getPlacedCurve, getWeightedCurveNormal, getWeightedCurveTangent, isCrossing, modulo, registerClasses } from "../internal.js";
const { abs } = Math;
/**
 * CurveLocation objects describe a location on {@link Curve} objects, as
 * defined by the curve-time {@link #time}, a value between `0` (beginning of
 * the curve) and `1` (end of the curve). If the curve is part of a
 * {@link Path} item, its {@link #index} inside the {@link Path#curves} array
 * is also provided.
 *
 * The class is in use in many places, such as
 * {@link Path#getLocationAt(offset)},
 * {@link Path#getLocationOf(point)},
 * {@link PathItem#getNearestLocation(point)},
 * {@link PathItem#getIntersections(path)},
 * {@link PathItem#getFirstIntersection(line)},
 * etc.
 */
export class CurveLocation extends Base {
    _intersection = null; // The linked intersection
    _distance;
    _overlap;
    #curve; // Set by #setCurve(), see below
    #time;
    #point;
    // Set by #setCurve(), which the constructor calls:
    #path;
    #version;
    #segment;
    #segment1;
    #segment2;
    #offset = null;
    #curveOffset = null;
    /**
     * Creates a new CurveLocation object.
     *
     * @param curve the curve that the location lies on
     * @param time the curve-time parameter of the location on the curve
     * @param point the point of the location, if it is known already
     */
    constructor(curve, time, point) {
        super();
        // Merge intersections very close to the end of a curve with the
        // beginning of the next curve.
        if (time >= 1 - CURVETIME_EPSILON) {
            const { next } = curve;
            if (next) {
                time = 0;
                curve = next;
            }
        }
        this.#setCurve(curve);
        this.#time = time;
        this.#point = point ?? getCurvePoint(curve.values, time);
    }
    #setPath(path) {
        // We only store the path to verify versions for cached values.
        // To ensure we use the right path (e.g. after splitting), we shall
        // always access the path on the result of #curve.
        this.#path = path;
        this.#version = path?._version ?? 0;
    }
    #setCurve(curve) {
        this.#setPath(curve._path);
        this.#curve = curve;
        this.#segment = null; // To be determined, see #segment
        // Also store references to segment1 and segment2, in case path
        // splitting / dividing is going to happen, in which case the segments
        // can be used to determine the new curves, see #curve
        this.#segment1 = curve._segment1;
        this.#segment2 = curve._segment2;
    }
    #setSegment(segment) {
        const { curve } = segment;
        if (curve) {
            this.#setCurve(curve);
        }
        else {
            this.#setPath(segment._path);
            this.#segment1 = segment;
            this.#segment2 = null;
        }
        this.#segment = segment;
        this.#time = segment === this.#segment1 ? 0 : 1;
        // To avoid issues with imprecision in #curve / trySegment()
        this.#point = segment._point.clone();
    }
    /**
     * The segment of the curve which is closer to the described location.
     */
    get segment() {
        // Request curve first, so #segment gets invalidated if it's out of sync:
        const curve = this.curve;
        let segment = this.#segment;
        if (!segment) {
            const { time } = this;
            if (time === 0) {
                segment = curve._segment1;
            }
            else if (time === 1) {
                segment = curve._segment2;
            }
            else {
                // Determine the closest segment by comparing curve lengths
                segment =
                    (curve.getPartLength(0, time) <
                        curve.getPartLength(time, 1))
                        ? curve._segment1
                        : curve._segment2;
            }
            this.#segment = segment;
        }
        return segment;
    }
    /**
     * The curve that this location belongs to.
     */
    get curve() {
        const path = this.#path;
        if (path && path._version !== this.#version) {
            // If the path's segments have changed, clear the cached time and
            // offset values and force re-fetching of the correct curve.
            this.#time = this.#offset = this.#curveOffset = this.#curve = null;
        }
        // If path is out of sync, access current curve objects through segment1
        // / segment2. Since path splitting or dividing might have happened in
        // the meantime, try segment1's curve, and see if #point lies on it
        // still, otherwise assume it's the curve before segment2.
        const trySegment = (segment) => {
            const curve = segment?.curve;
            if (curve && (this.#time = curve.getTimeOf(this.#point)) != null) {
                // Fetch path again as it could be on a new one through split()
                this.#setCurve(curve);
                return curve;
            }
        };
        // A location stays on a curve after splitting, dividing or reversing:
        return (this.#curve ||
            trySegment(this.#segment) ||
            trySegment(this.#segment1) ||
            trySegment(this.#segment2?.previous ?? null) ||
            trySegment(this.#segment2) ||
            null);
    }
    /**
     * The path that this location is situated on.
     */
    get path() {
        const { curve } = this;
        return curve?._path ?? null;
    }
    /**
     * The index of the {@link #curve} within the {@link Path#curves} list, if
     * it is part of a {@link Path} item.
     */
    get index() {
        const { curve } = this;
        return curve?.index ?? null;
    }
    /**
     * The curve-time parameter, as used by various bezier curve calculations.
     * It is a value between `0` (beginning of the curve) and `1` (end of the
     * curve).
     */
    get time() {
        const { curve } = this;
        const time = this.#time;
        // The point lies on the curve, so it has a time there:
        return (curve && time == null ? (this.#time = curve.getTimeOf(this.#point)) : time);
    }
    /**
     * The point which is defined by the {@link #curve} and
     * {@link #time}.
     */
    get point() {
        return this.#point;
    }
    /**
     * The length of the path from its beginning up to the location described
     * by this object. If the curve is not part of a path, then the length
     * within the curve is returned instead.
     */
    get offset() {
        let offset = this.#offset;
        if (offset == null) {
            offset = 0;
            const { path, index } = this;
            if (path && index != null) {
                const { curves } = path;
                for (let i = 0; i < index; i++) {
                    offset += curves[i].length;
                }
            }
            this.#offset = offset += this.curveOffset;
        }
        return offset;
    }
    /**
     * The length of the curve from its beginning up to the location described
     * by this object.
     */
    get curveOffset() {
        let offset = this.#curveOffset;
        if (offset == null) {
            const { curve, time } = this;
            this.#curveOffset = offset = curve.getPartLength(0, time);
        }
        return offset;
    }
    /**
     * The curve location on the intersecting curve, if this location is the
     * result of a call to {@link PathItem#getIntersections(path)} /
     * {@link Curve#getIntersections(curve)}.
     */
    get intersection() {
        return this._intersection;
    }
    /**
     * The distance from the queried point, or from the point of the queried line,
     * to the returned location.
     *
     * @see Curve#getNearestLocation(point)
     * @see PathItem#getNearestLocation(point)
     * @see PathItem#getFirstIntersection(line)
     */
    get distance() {
        return this._distance;
    }
    /**
     * Divides the curve at the location, inserting a segment there, which the
     * location then lies on, see {@link Curve#divideAtTime(time)}.
     *
     * @return the second part of the divided curve, or `null` if the location
     *     lies at one of the curve's ends, where it can't be divided
     */
    divide() {
        const { curve } = this;
        const result = curve?.divideAtTime(this.time) ?? null;
        // Change to the newly inserted segment, also adjusts #time.
        if (result) {
            this.#setSegment(result._segment1);
        }
        return result;
    }
    /**
     * Splits the path at the location, see {@link Curve#splitAtTime(time)}.
     *
     * @return the newly created path after splitting, if any
     */
    split() {
        const { curve } = this;
        const path = curve?._path;
        const result = curve?.splitAtTime(this.time) ?? null;
        if (result) {
            // Set the segment to the end-segment of the path after splitting,
            // which only happens to curves on paths:
            this.#setSegment(path.lastSegment);
        }
        return result;
    }
    /**
     * Checks whether two CurveLocation objects are describing the same location
     * on a path, by applying the same tolerances as elsewhere when dealing with
     * curve-time parameters.
     *
     * @param location the location to compare with
     * @return {@true if the locations are equal}
     */
    equals(location) {
        let result = this === location;
        if (!result && location instanceof CurveLocation) {
            const i1 = this._intersection;
            const i2 = location._intersection;
            // Compare the other locations too, but only their spots, as their own
            // other locations are these:
            result = (this.#isSameSpot(location) &&
                (!i1 && !i2 || !!i1 && !!i2 && i1.#isSameSpot(i2)));
        }
        return result;
    }
    #isSameSpot(location) {
        const p1 = this.curve._path;
        const p2 = location.curve._path;
        // Instead of comparing curve-time, compare the actual offsets of both
        // locations to determine if they're in the same spot, taking into account
        // the wrapping around path ends. This is necessary to avoid issues with
        // CURVETIME_EPSILON imprecisions. The offsets differ at least by how far
        // the points are apart, both ways around the path, so we only measure
        // them if close:
        if (p1 === p2) {
            const epsilon = GEOMETRIC_EPSILON;
            const diff = this.point.isClose(location.point, epsilon)
                ? abs(this.offset - location.offset)
                : Infinity;
            return diff < epsilon || !!p1 && abs(p1.length - diff) < epsilon;
        }
        return false;
    }
    /**
     * Returns a string representation of the curve location.
     *
     * @return a string representation of the curve location
     */
    toString() {
        const { point, index, time } = this;
        const formatter = Formatter.instance;
        const parts = [`point: ${point}`];
        if (index != null) {
            parts.push(`index: ${index}`);
        }
        if (time != null) {
            parts.push(`time: ${formatter.number(time)}`);
        }
        if (this._distance != null) {
            parts.push(`distance: ${formatter.number(this._distance)}`);
        }
        return `{ ${parts.join(', ')} }`;
    }
    /**
     * {@grouptitle Tests}
     * Checks if the location is an intersection with another curve and is
     * merely touching the other curve, as opposed to crossing it.
     *
     * @return {@true if the location is an intersection that is
     * merely touching another curve}
     * @see #isCrossing()
     */
    isTouching() {
        const intersection = this._intersection;
        if (intersection) {
            // Compare the curves where they meet, through the matrices of their
            // paths:
            const curve1 = getPlacedCurve(this.curve);
            const curve2 = getPlacedCurve(intersection.curve, this.curve);
            const tangent1 = getCurveTangent(curve1.values, this.time);
            const tangent2 = getCurveTangent(curve2.values, intersection.time);
            return (tangent1.isCollinear(tangent2) &&
                // Only consider two straight curves as touching if their lines
                // don't intersect.
                !(curve1.isStraight() &&
                    curve2.isStraight() &&
                    curve1.line.intersect(curve2.line)));
        }
        return false;
    }
    /**
     * Checks if the location is an intersection with another curve and is
     * crossing the other curve, as opposed to just touching it.
     *
     * @return {@true if the location is an intersection that is
     * crossing another curve}
     * @see #isTouching()
     */
    isCrossing() {
        return isCrossing(this);
    }
    /**
     * Checks if the location is an intersection with another curve and is
     * part of an overlap between the two involved paths.
     *
     * @return {@true if the location is an intersection that is
     * part of an overlap between the two involved paths}
     * @see #isCrossing()
     * @see #isTouching()
     */
    hasOverlap() {
        return !!this._overlap;
    }
    static insert(locations, location) {
        // Insert-sort by path-id, curve, time so we can easily merge
        // duplicates with calls to equals() after.
        const { length } = locations;
        let l = 0;
        let r = length - 1;
        function search(index, dir) {
            // If we reach the beginning/end of the list, also compare with the
            // location at the other end, as paths are circular lists.
            // NOTE: When merging, the locations array will only contain
            // locations on the same path, so it is fine to check for the end
            // to address circularity. See PathItem#getIntersections()
            for (let i = index + dir; i >= -1 && i <= length; i += dir) {
                // Wrap the index around, to match the other ends:
                const location2 = locations[modulo(i, length)];
                // Once we're outside the spot, we can stop searching.
                if (!location.point.isClose(location2.point, GEOMETRIC_EPSILON))
                    break;
                if (location.equals(location2))
                    return location2;
            }
            return null;
        }
        while (l <= r) {
            const m = (l + r) >>> 1;
            const location2 = locations[m];
            // See if the two locations are actually the same, and merge if
            // they are. If they aren't, check the other neighbors with search()
            const found = location.equals(location2)
                ? location2
                : search(m, -1) ?? search(m, 1);
            if (found) {
                // We're done, don't insert, merge with the found location
                // instead, and carry over overlap:
                if (location._overlap) {
                    found._overlap = found._intersection._overlap = true;
                }
                return found;
            }
            // The locations of intersections lie on paths:
            const path1 = location.path;
            const path2 = location2.path;
            // NOTE: equals() takes the intersection location into account,
            // while this calculation of diff doesn't!
            const diff = path1 !== path2
                ? // Sort by path id to group all locs on same path.
                    path1.id - path2.id
                : // Sort by both index and time on the same path. The two values
                    // added together provide a convenient sorting index.
                    location.index +
                        location.time -
                        (location2.index + location2.time);
            if (diff < 0) {
                r = m - 1;
            }
            else {
                l = m + 1;
            }
        }
        // We didn't merge with a preexisting location, insert it now.
        locations.splice(l, 0, location);
        return location;
    }
    /**
     * The tangential vector to the {@link #curve} at the given location.
     */
    get tangent() {
        return this.#evaluate(getCurveTangent);
    }
    /**
     * The normal vector to the {@link #curve} at the given location.
     */
    get normal() {
        return this.#evaluate(getCurveNormal);
    }
    /**
     * The weighted tangential vector to the {@link #curve} at the given
     * location, its length reflecting the curve velocity at that location.
     */
    get weightedTangent() {
        return this.#evaluate(getWeightedCurveTangent);
    }
    /**
     * The weighted normal vector to the {@link #curve} at the given location,
     * its length reflecting the curve velocity at that location.
     */
    get weightedNormal() {
        return this.#evaluate(getWeightedCurveNormal);
    }
    /**
     * The curvature of the {@link #curve} at the given location.
     */
    get curvature() {
        return this.#evaluate(getCurvature);
    }
    // Evaluates the curve at the location's curve-time:
    #evaluate(evaluate) {
        const { curve } = this;
        return curve ? evaluate(curve.values, this.time) : null;
    }
    static {
        registerClasses({ CurveLocation: this });
    }
}
