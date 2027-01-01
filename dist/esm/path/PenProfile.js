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
import { CURVETIME_EPSILON, GEOMETRIC_EPSILON, PenStop, clamp, getPenAt, getPenFallbacks, getProfileEntries, modulo, penDefaults, penKeys, setPenFallbacks } from "../internal.js";
const { PI, abs, cos, floor, max, min, round } = Math;
const tMin = CURVETIME_EPSILON;
const tMax = 1 - tMin;
// Directions of less than 5 degrees apart go on in the same one, as in fonts,
// where the rounding of short handles to the grid turns them by a few degrees:
const smoothCosine = cos(5 * PI / 180);
/**
 * The pen profile of a path, see {@link Path#penProfile}. Each stop
 * keeps its position as the index of the segment before it plus the fraction
 * of the arc length to the next segment, so that it stays between the same
 * segments when they move. The path updates the indices when it inserts,
 * removes or reverses segments, and the methods that keep its shape,
 * {@link Path#splitAt()} and {@link Path#join()}, move the stops by their
 * offsets.
 *
 * @private
 */
export class PenProfile {
    #path;
    _stops;
    constructor(path, stops) {
        this.#path = path;
        this._stops = stops.map(value => {
            const isOwn = (value instanceof PenStop &&
                (!value._path || value._path === path));
            const stop = isOwn ? value : new PenStop(value);
            if (!stop._path) {
                stop._attach(path, this);
            }
            return stop;
        });
        this.sort();
    }
    // Returns the index of the stop at the offset: the index of the segment
    // before it plus the fraction of the arc length to the next segment.
    // Offsets wrap around closed paths, and stay within open ones:
    getIndexAt(offset) {
        const { _closed: closed, curves, length } = this.#path;
        const last = curves.length - 1;
        let rest = closed ? modulo(offset, length || 1) : clamp(offset, 0, length);
        let index = 0;
        while (rest && index < last && rest >= curves[index].length) {
            rest -= curves[index++].length;
        }
        const fraction = rest / (curves[index]?.length || 1);
        // Offsets within rounding of segments are at the segments:
        return (index + (fraction < tMin
            ? 0
            : fraction > tMax
                ? 1
                : fraction));
    }
    getOffsetAt(index) {
        const { curves } = this.#path;
        const i = floor(index);
        let offset = 0;
        for (let j = 0, l = min(i, curves.length); j < l; j++) {
            offset += curves[j].length;
        }
        return i < curves.length
            ? offset + (index - i) * curves[i].length
            : offset;
    }
    // Returns the stops at the segment of the index, within rounding. At the
    // start of closed paths, the ones at their end come first:
    getStopsAt(index) {
        const { _closed: closed, _segments: segments } = this.#path;
        const getStops = (index) => this._stops.filter(stop => abs(stop._index - index) < GEOMETRIC_EPSILON);
        return closed && !index
            ? [...getStops(segments.length), ...getStops(0)]
            : getStops(index);
    }
    // Checks whether the values ease at the index by default, which they do where
    // the path runs through it without a corner:
    isSmoothAt(index) {
        const { _segments: segments } = this.#path;
        const i = round(index);
        const { previous, next, curve } = segments[i % segments.length];
        const tangent1 = previous?.curve?.getTangentAtTime(1);
        const tangent2 = next && curve?.getTangentAtTime(0);
        return (abs(index - i) > GEOMETRIC_EPSILON ||
            !!tangent1 && !!tangent2 && tangent1.dot(tangent2) > smoothCosine);
    }
    sort() {
        this._stops.sort((a, b) => a._index - b._index);
    }
    // Lets go of the stops that aren't among the given ones, which keep their
    // offsets:
    release(stops) {
        for (const stop of this._stops) {
            if (!stops.includes(stop)) {
                stop._detach();
            }
        }
    }
    // Moves the stops after segments were inserted at the index, keeping the
    // ones on the curve that the segments divide at the same fraction of its
    // length, see Path#_add():
    insert(index, amount) {
        const path = this.#path;
        const count = path._segments.length - amount;
        // The curve that the segments divide, if any:
        const divided = path._closed
            ? (index + count - 1) % count
            : index > 0 && index < count
                ? index - 1
                : -1;
        // Its first segment's index after the insertion:
        const start = divided < index ? divided : divided + amount;
        if (count) {
            // The offset and the length of the divided curve:
            const offset = this.getOffsetAt(max(start, 0));
            let length = 0;
            for (let i = 0; i <= amount; i++) {
                length += path.curves[(start + i) % path.curves.length]?.length ?? 0;
            }
            for (const stop of this._stops) {
                const x = stop._index;
                if (divided >= 0 && x > divided && x < divided + 1) {
                    stop._index = this.getIndexAt(offset + (x - divided) * length);
                }
                else if (x >= index) {
                    stop._index = x + amount;
                }
            }
            this.sort();
        }
    }
    // Moves the stops before the segments from start to end are removed,
    // keeping the ones between the segments that remain around them at the
    // same fraction of the length there, which becomes one curve. The ones
    // beyond the new ends of open paths go. See Path#removeSegments():
    remove(start, end) {
        const path = this.#path;
        const count = path._segments.length;
        const closed = path._closed;
        const amount = end - start;
        // The segment before the removed ones, and its index after:
        const before = closed ? (start + count - 1) % count : start - 1;
        const index = before < start ? before : before - amount;
        const from = this.getOffsetAt(max(before, 0));
        // Returns how far along the path the index lies from the segment before:
        const getDistance = (index) => {
            const distance = this.getOffsetAt(index) - from;
            return distance < 0 ? distance + path.length : distance;
        };
        const total = getDistance(closed ? end % count : end) || path.length;
        const stops = this._stops.filter(({ _index: x }) => closed
            ? amount < count
            : start
                ? end < count || x <= before
                : x >= end);
        for (const stop of stops) {
            const x = stop._index;
            // How many segments the stop lies from the segment before:
            const d = closed ? modulo(x - before, count) : x - before;
            if (before >= 0 && d > 0 && d < amount + 1) {
                stop._index = (index +
                    (total ? getDistance(x) / total : d / (amount + 1)));
            }
            else if (x >= end) {
                stop._index = x - amount;
            }
        }
        path.penProfile = stops;
    }
    // Moves the stops after the segments were reversed, see Path#reverse():
    reverse() {
        const path = this.#path;
        const count = path._segments.length;
        for (const stop of this._stops) {
            stop._index = path._closed
                ? (2 * count - 1 - stop._index) % count
                : count - 1 - stop._index;
        }
        // Keep the order of steps reversed too:
        this._stops.reverse();
        this.sort();
    }
}
/**
 * Returns the pen of the path's pen profile at the offset, see
 * {@link Path#getPenAt()}.
 *
 * @private
 */
export function getPenProfileAt(path, offset) {
    return new PenStop(setPenFallbacks(getPenAt(getPenProfilePart(path), offset, 'after'), penDefaults));
}
/**
 * Returns the stops of the profiles of two paths with the same segments,
 * blended by the factor, see {@link PathItem#interpolate()}: at the indices
 * of the stops of both, with the values of both profiles there blended, a
 * step where either has one, and smooth where all stops there are. Paths
 * without a profile count as drawn with the defaults.
 *
 * @private
 */
export function interpolatePenProfiles(from, to, factor) {
    const paths = [from, to];
    const parts = paths.map(path => getPenProfilePart(path));
    const stops = paths
        .flatMap(path => path._penProfile?._stops ?? [])
        .sort((a, b) => a._index - b._index);
    const result = [];
    for (let i = 0, l = stops.length; i < l;) {
        const index = stops[i]._index;
        const group = [];
        while (i < l && stops[i]._index === index) {
            group.push(stops[i++]);
        }
        const isStep = paths.some(path => group.filter(stop => stop._path === path).length > 1);
        const smooth = group.every(({ _path: path, _index: index, smooth }) => (smooth ?? path._penProfile.isSmoothAt(index)));
        const sides = isStep ? ['before', 'after'] : ['after'];
        for (const side of sides) {
            const [values1, values2] = paths.map((path, j) => {
                const offset = path._penProfile?.getOffsetAt(index) ?? 0;
                return getPenAt(parts[j], offset, side);
            });
            const stop = { index, smooth };
            for (const key of penKeys) {
                const value = penDefaults[key];
                const value1 = values1[key];
                const value2 = values2[key];
                stop[key] =
                    value1 == null && value2 == null
                        ? null
                        : (1 - factor) * (value1 ?? value) + factor * (value2 ?? value);
            }
            result.push(stop);
        }
    }
    return result;
}
/**
 * Takes the pen profile off the path, as entries by offset, for the
 * methods that move it by offsets, see {@link setPenProfileRuns()}.
 *
 * @private
 */
export function takePenProfile(path) {
    const part = getPenProfilePart(path);
    if (path._penProfile) {
        path.penProfile = null;
    }
    return part;
}
/**
 * Returns the pen profile of the path as entries by offset, for the
 * methods that build other paths from parts of it, see
 * {@link setPenProfileRuns()}.
 *
 * @private
 */
export function getPenProfilePart(path) {
    return {
        entries: getPenProfileEntries(path),
        length: path.length,
        closed: path._closed
    };
}
/**
 * Sets the pen profile of the path from runs of the profiles of paths,
 * which follow each other all along the path, as it follows these paths.
 * Where a run meets another one that doesn't continue it, or ends within
 * its profile, it keeps its values there as a stop.
 *
 * @private
 */
export function setPenProfileRuns(path, runs) {
    const closed = path._closed;
    const fallbacks = getPenFallbacks(runs);
    // Checks whether the second run goes on where the first one ends:
    const isContinued = (run1, run2) => {
        const { part, reversed } = run1;
        const gap = reversed
            ? run2.start + run2.length - run1.start
            : run1.start + run1.length - run2.start;
        const epsilon = part ? GEOMETRIC_EPSILON * part.length : 0;
        return (!!part &&
            run2.part === part &&
            !run2.reversed === !reversed && (abs(gap) < epsilon ||
            part.closed && abs(gap - part.length) < epsilon));
    };
    // Join the runs that continue each other:
    const joined = [];
    for (const run of runs) {
        const last = joined.at(-1);
        if (last && isContinued(last, run)) {
            last.length += run.length;
            if (run.reversed) {
                last.start = run.start;
            }
        }
        else {
            joined.push({ ...run });
        }
    }
    const count = joined.length;
    // Around closed paths, the last run can continue into the first, also
    // as the only one, all around a path:
    const isCyclic = (closed &&
        count > 0 &&
        isContinued(joined.at(-1), joined[0]));
    const entries = [];
    let offset = 0;
    for (let i = 0; i < count; i++) {
        const { part, start, length, reversed } = joined[i];
        const end = start + length;
        // Whether another run meets this one before and after it, if the
        // path goes on there:
        const before = closed || i > 0 ? !(isCyclic && i === 0) : undefined;
        const after = closed || i < count - 1 ? !(isCyclic && i === count - 1) : undefined;
        const list = part
            ? getProfileEntries(part, start, end, {
                hasStart: reversed ? after : before,
                hasEnd: reversed ? before : after,
                fallbacks
            })
            : [];
        if (reversed) {
            list.reverse();
        }
        for (const entry of list) {
            entry.offset = offset + (reversed ? length - entry.offset : entry.offset);
            entries.push(entry);
        }
        offset += length;
    }
    // Stops where the last run continues into the first are in both:
    if (isCyclic && count > 1) {
        const end = offset - GEOMETRIC_EPSILON * offset;
        while (entries.length && entries.at(-1).offset > end) {
            entries.pop();
        }
    }
    // The path is as long as its runs, except where points were merged:
    const factor = offset ? path.length / offset : 1;
    for (const entry of entries) {
        entry.offset *= factor;
    }
    // On closed paths, the values at the end come first, at the start:
    if (closed && !isCyclic && entries.length) {
        entries.unshift({ ...entries.pop(), offset: 0 });
    }
    // Runs of paths without profiles only leave the path without one:
    path.penProfile = runs.some(run => run.part?.entries.length)
        ? entries
        : null;
    // The entries tell where the values ease, but where the path still does so
    // by default, they can go on following it:
    const profile = path._penProfile;
    for (const stop of profile?._stops ?? []) {
        if (stop.smooth === profile.isSmoothAt(stop._index)) {
            stop.smooth = null;
        }
    }
}
// Returns the stops of the path as { offset, scale, ratio, angle, smooth }
// entries in order:
export function getPenProfileEntries(path) {
    const profile = path._penProfile;
    return (profile?._stops ?? []).map(stop => ({
        offset: stop.offset,
        scale: stop.scale,
        ratio: stop.ratio,
        angle: stop.angle,
        smooth: stop.smooth ?? profile.isSmoothAt(stop._index)
    }));
}
