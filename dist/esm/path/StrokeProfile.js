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
import { CURVETIME_EPSILON, Change, GEOMETRIC_EPSILON, StrokeProfileStop, clamp, getPenAt, getPenFallbacks, getProfileEntries, penDefaults, penKeys, setPenFallbacks } from "../internal.js";
const tMin = CURVETIME_EPSILON;
const tMax = 1 - tMin;
/**
 * The stroke profile of a path, see {@link Path#strokeProfile}. Each stop
 * keeps its position as the index of the segment before it plus the fraction
 * of the arc length to the next segment, so that it stays between the same
 * segments when they move. The path updates the indices when it inserts,
 * removes or reverses segments, and the methods that keep its shape,
 * {@link Path#splitAt()} and {@link Path#join()}, move the stops by their
 * offsets.
 *
 * @private
 */
export class StrokeProfile {
    #path;
    _stops;
    constructor(path, stops) {
        this.#path = path;
        this._stops = stops.map(value => {
            const stop = value instanceof StrokeProfileStop
                ? value._path && value._path !== path
                    ? value.clone()
                    : value
                : new StrokeProfileStop(value);
            if (stop._path !== path) {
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
        const path = this.#path;
        const { length } = path;
        offset = path._closed
            ? length
                ? (offset % length + length) % length
                : 0
            : clamp(offset, 0, length);
        const location = path.getLocationAt(offset);
        if (location) {
            const { time } = location;
            const curveLength = location.curve.length;
            // Locations on paths have indices:
            return (location.index + (time < tMin || !curveLength
                ? 0
                : time > tMax
                    ? 1
                    : location.curveOffset / curveLength));
        }
        return path.curves.length;
    }
    getOffsetAt(index) {
        const { curves } = this.#path;
        const i = Math.floor(index);
        let offset = 0;
        for (let j = 0, l = Math.min(i, curves.length); j < l; j++) {
            offset += curves[j].length;
        }
        return i < curves.length
            ? offset + (index - i) * curves[i].length
            : offset;
    }
    sort() {
        this._stops.sort((a, b) => a._index - b._index);
    }
    // Keeps the stops that the callback returns true for, and lets go of the
    // others:
    filter(callback) {
        const path = this.#path;
        const stops = this._stops.filter(callback);
        this.release(stops);
        this._stops = stops;
        if (!stops.length) {
            path._strokeProfile = null;
        }
        path._changed(Change.STROKE);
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
            for (const stop of this._stops) {
                const x = stop._index;
                if (divided >= 0 && x > divided && x < divided + 1) {
                    stop._index = getSpanIndex(path, start, amount + 1, x - divided);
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
        const { curves } = path;
        // The segment before the removed ones, and its index after:
        const before = closed ? (start + count - 1) % count : start - 1;
        const index = before < start ? before : before - amount;
        const span = amount + 1;
        function isKept(stop) {
            const x = stop._index;
            return closed
                ? amount < count
                : start
                    ? end < count || x <= before
                    : x >= end;
        }
        this.filter(isKept);
        for (const stop of this._stops) {
            const x = stop._index;
            // How far the stop lies from the segment before:
            const d = closed ? (x - before + count) % count : x - before;
            if (before >= 0 && d > 0 && d < span) {
                let position = 0;
                let total = 0;
                for (let j = 0; j < span; j++) {
                    const { length } = curves[(before + j) % curves.length];
                    if (j < Math.floor(d)) {
                        position += length;
                    }
                    else if (j === Math.floor(d)) {
                        position += (d - j) * length;
                    }
                    total += length;
                }
                stop._index = index + (total ? position / total : d / span);
            }
            else if (x >= end) {
                stop._index = x - amount;
            }
        }
        this.sort();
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
 * Returns the pen of the path's stroke profile at the offset, see
 * {@link Path#getStrokeProfileAt()}.
 *
 * @private
 */
export function getStrokeProfileAt(path, offset) {
    return new StrokeProfileStop(setPenFallbacks(getPenAt(getStrokeProfileEntries(path), offset, path.length, path._closed, true), penDefaults));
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
export function interpolateStrokeProfiles(from, to, factor) {
    const paths = [from, to];
    const entries = paths.map(path => getStrokeProfileEntries(path));
    const stops = paths
        .flatMap(path => path._strokeProfile?._stops ?? [])
        .sort((a, b) => a._index - b._index);
    const result = [];
    for (let i = 0, l = stops.length; i < l;) {
        const index = stops[i]._index;
        const group = [];
        while (i < l && stops[i]._index === index) {
            group.push(stops[i++]);
        }
        const isStep = paths.some(path => group.filter(stop => stop._path === path).length > 1);
        const smooth = group.every(stop => stop.smooth);
        for (const after of isStep ? [false, true] : [true]) {
            const [values1, values2] = paths.map((path, j) => {
                const offset = path._strokeProfile?.getOffsetAt(index) ?? 0;
                return getPenAt(entries[j], offset, path.length, path._closed, after);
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
 * Takes the stroke profile off the path, as entries by offset, for the
 * methods that move it by offsets, see {@link setStrokeProfileRuns()}.
 *
 * @private
 */
export function takeStrokeProfile(path) {
    const part = getStrokeProfilePart(path);
    if (path._strokeProfile) {
        path.strokeProfile = null;
    }
    return part;
}
/**
 * Returns the stroke profile of the path as entries by offset, for the
 * methods that build other paths from parts of it, see
 * {@link setStrokeProfileRuns()}.
 *
 * @private
 */
export function getStrokeProfilePart(path) {
    return {
        entries: getStrokeProfileEntries(path),
        length: path.length,
        closed: path._closed
    };
}
/**
 * Sets the stroke profile of the path from runs of the profiles of paths,
 * which follow each other all along the path, as it follows these paths.
 * Where a run meets another one that doesn't continue it, or ends within
 * its profile, it keeps its values there as a stop.
 *
 * @private
 */
export function setStrokeProfileRuns(path, runs) {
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
            !run2.reversed === !reversed && (Math.abs(gap) < epsilon ||
            part.closed && Math.abs(gap - part.length) < epsilon));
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
        const before = closed || i > 0 ? !(isCyclic && i === 0) : null;
        const after = closed || i < count - 1 ? !(isCyclic && i === count - 1) : null;
        const list = part
            ? getProfileEntries(part.entries, start, end, part.length, part.closed, (reversed ? after : before) ?? (part.closed || start > 0), (reversed ? before : after) ?? (part.closed || end < part.length), fallbacks)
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
        while (entries.length && entries.at(-1).offset >= offset) {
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
    path.strokeProfile = runs.some(run => run.part?.entries.length)
        ? entries
        : null;
}
// Returns the stops of the path as { offset, width, aspect, angle, smooth }
// entries in order:
export function getStrokeProfileEntries(path) {
    return (path._strokeProfile?._stops ?? []).map(stop => ({
        offset: stop.offset,
        width: stop.width,
        aspect: stop.aspect,
        angle: stop.angle,
        smooth: stop.smooth
    }));
}
// Returns the index at the fraction of the length of the curves from the
// one at start on, wrapping around closed paths:
function getSpanIndex(path, start, count, fraction) {
    const { curves } = path;
    const lengths = [];
    let total = 0;
    for (let i = 0; i < count; i++) {
        const { length } = curves[(start + i) % curves.length];
        lengths.push(length);
        total += length;
    }
    let rest = fraction * total;
    let i = 0;
    while (i < count - 1 && rest >= lengths[i]) {
        rest -= lengths[i++];
    }
    const index = (start +
        i +
        (lengths[i] ? Math.min(rest / lengths[i], 1) : 0));
    return path._closed ? index % curves.length : index;
}
