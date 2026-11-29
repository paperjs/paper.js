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

import {
  CURVETIME_EPSILON,
  Change,
  GEOMETRIC_EPSILON,
  StrokeProfileStop,
  equals
} from '../internal.ts'
import type { PenValues } from '../offset/pen.ts'
import type { Path } from './Path.ts'
import type { StrokeProfileStopProps } from './StrokeProfileStop.ts'

const tMin = CURVETIME_EPSILON
const tMax = 1 - tMin
// The values of the pen, with their defaults where no stop sets them:
const defaults = { width: 1, aspect: 1, angle: 0 }

type PenKey = keyof typeof defaults

const penKeys = Object.keys(defaults) as PenKey[]

// A stop of the profile by its offset, see getEntries():
type Entry = {
  offset: number
  smooth?: boolean
} & { [key in PenKey]?: number | null }

// The values that stand in for those that entries don't set:
type Fallbacks = { [key in PenKey]?: number }

// A stroke profile taken off a path, see takeStrokeProfile():
export type ProfilePart = { entries: Entry[]; length: number; closed: boolean }

// A stretch of a stroke profile from an offset on, also beyond the end of
// closed paths and around them, and backwards if reversed, or a gap of the
// length between two of them, without a profile, see
// setStrokeProfileRuns():
export type ProfileRun = {
  part: ProfilePart | null
  start: number
  length: number
  reversed?: boolean
}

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
// The stops on a path, which have their index there:
type PathStop = StrokeProfileStop & { _index: number }

export class StrokeProfile {
  #path: Path
  _stops: PathStop[]

  constructor(
    path: Path,
    stops: (StrokeProfileStop | StrokeProfileStopProps)[]
  ) {
    this.#path = path
    this._stops = stops.map(value => {
      const stop =
        value instanceof StrokeProfileStop
          ? value._path && value._path !== path
            ? value.clone()
            : value
          : new StrokeProfileStop(value)
      if (stop._path !== path) {
        stop._attach(path, this)
      }
      return stop as PathStop
    })
    this.sort()
  }

  // Returns the pens all along the path, as entries with all values at its
  // ends and at the offsets of the stops, where the curves of the values
  // change. Steps have two entries at the same offset. See
  // PathItem#outline():
  getPens(): Entry[] {
    const path = this.#path
    const entries = getEntries(path)
    const { length, _closed: closed } = path
    const pens: Entry[] = []

    const getPen = (offset: number, after: boolean) =>
      setFallbacks(getValues(entries, offset, length, closed, after), defaults)

    const offsets = [0, ...entries.map(entry => entry.offset), length]
    for (let i = 0, l = offsets.length; i < l; i++) {
      const offset = offsets[i]
      if (!i || offset > offsets[i - 1]) {
        if (offset > 0) {
          pens.push(getPen(offset, false))
        }
        if (offset < length) {
          const pen = getPen(offset, true)
          if (!offset || !equals(pen, pens.at(-1))) {
            pens.push(pen)
          }
        }
      }
    }
    return pens
  }

  // Returns a function that returns the values of the pen at an offset with
  // their first and second derivatives, as { width: [value, d1, d2], aspect,
  // angle }, see PathItem#outline():
  getValues(): (offset: number, after: boolean) => PenValues {
    const path = this.#path
    const entries = getEntries(path)
    const { length, _closed: closed } = path
    // The entries that set each value, as the outline asks for them often:
    const stops = getStops(entries)
    return (offset, after) => {
      const values = {} as PenValues
      for (const key of penKeys) {
        const value = getValue(stops[key], key, offset, length, closed, after)
        values[key] = value ?? [defaults[key], 0, 0]
      }
      return values
    }
  }

  // Returns the index of the stop at the offset: the index of the segment
  // before it plus the fraction of the arc length to the next segment.
  // Offsets wrap around closed paths, and stay within open ones:
  getIndexAt(offset: number): number {
    const path = this.#path
    const { length } = path
    offset = path._closed
      ? length
        ? (offset % length + length) % length
        : 0
      : Math.min(Math.max(offset, 0), length)
    const loc = path.getLocationAt(offset)
    if (loc) {
      const { time } = loc
      const curveLength = loc.curve.length
      // Locations on paths have indices:
      return (
        loc.index! + (
          time < tMin || !curveLength
            ? 0
            : time > tMax
              ? 1
              : loc.curveOffset / curveLength
        )
      )
    }
    return path.curves.length
  }

  getOffsetAt(index: number): number {
    const { curves } = this.#path
    const i = Math.floor(index)
    let offset = 0
    for (let j = 0, l = Math.min(i, curves.length); j < l; j++) {
      offset += curves[j].length
    }
    return i < curves.length
      ? offset + (index - i) * curves[i].length
      : offset
  }

  sort() {
    this._stops.sort((a, b) => a._index - b._index)
  }

  // Keeps the stops that the callback returns true for, and lets go of the
  // others:
  filter(callback: (stop: StrokeProfileStop) => boolean) {
    const path = this.#path
    const stops = this._stops.filter(callback)
    this.release(stops)
    this._stops = stops
    if (!stops.length) {
      path._strokeProfile = null
    }
    path._changed(Change.STROKE)
  }

  // Lets go of the stops that aren't among the given ones, which keep their
  // offsets:
  release(stops: StrokeProfileStop[]) {
    for (const stop of this._stops as StrokeProfileStop[]) {
      if (!stops.includes(stop)) {
        stop._detach()
      }
    }
  }

  // Moves the stops after segments were inserted at the index, keeping the
  // ones on the curve that the segments divide at the same fraction of its
  // length, see Path#_add():
  insert(index: number, amount: number) {
    const path = this.#path
    const count = path._segments.length - amount
    // The curve that the segments divide, if any:
    const divided = path._closed
      ? (index + count - 1) % count
      : index > 0 && index < count
        ? index - 1
        : -1
    // Its first segment's index after the insertion:
    const start = divided < index ? divided : divided + amount
    if (count) {
      for (const stop of this._stops) {
        const x = stop._index
        if (divided >= 0 && x > divided && x < divided + 1) {
          stop._index = getSpanIndex(path, start, amount + 1, x - divided)
        } else if (x >= index) {
          stop._index = x + amount
        }
      }
      this.sort()
    }
  }

  // Moves the stops before the segments from start to end are removed,
  // keeping the ones between the segments that remain around them at the
  // same fraction of the length there, which becomes one curve. The ones
  // beyond the new ends of open paths go. See Path#removeSegments():
  remove(start: number, end: number) {
    const path = this.#path
    const count = path._segments.length
    const closed = path._closed
    const amount = end - start
    const { curves } = path
    // The segment before the removed ones, and its index after:
    const before = closed ? (start + count - 1) % count : start - 1
    const index = before < start ? before : before - amount
    const span = amount + 1

    function isKept(stop: PathStop) {
      const x = stop._index
      return closed
        ? amount < count
        : start
          ? end < count || x <= before
          : x >= end
    }

    this.filter(isKept)
    for (const stop of this._stops) {
      const x = stop._index
      // How far the stop lies from the segment before:
      const d = closed ? (x - before + count) % count : x - before
      if (before >= 0 && d > 0 && d < span) {
        let position = 0
        let total = 0
        for (let j = 0; j < span; j++) {
          const { length } = curves[(before + j) % curves.length]
          if (j < Math.floor(d)) {
            position += length
          } else if (j === Math.floor(d)) {
            position += (d - j) * length
          }
          total += length
        }
        stop._index = index + (total ? position / total : d / span)
      } else if (x >= end) {
        stop._index = x - amount
      }
    }
    this.sort()
  }

  // Moves the stops after the segments were reversed, see Path#reverse():
  reverse() {
    const path = this.#path
    const count = path._segments.length
    for (const stop of this._stops) {
      stop._index = path._closed
        ? (2 * count - 1 - stop._index) % count
        : count - 1 - stop._index
    }
    // Keep the order of steps reversed too:
    this._stops.reverse()
    this.sort()
  }
}

/**
 * Returns the pen of the path's stroke profile at the offset, see
 * {@link Path#getStrokeProfileAt()}.
 *
 * @private
 */
export function getStrokeProfileAt(
  path: Path,
  offset: number
): StrokeProfileStop {
  return new StrokeProfileStop(
    setFallbacks(
      getValues(getEntries(path), offset, path.length, path._closed, true),
      defaults
    )
  )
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
export function interpolateStrokeProfiles(
  from: Path,
  to: Path,
  factor: number
): StrokeProfileStopProps[] {
  const paths = [from, to]
  const entries = paths.map(path => getEntries(path))
  const stops = paths
    .flatMap(path => path._strokeProfile?._stops ?? [])
    .sort((a, b) => a._index - b._index)
  const result: StrokeProfileStopProps[] = []
  for (let i = 0, l = stops.length; i < l;) {
    const index = stops[i]._index
    const group: PathStop[] = []
    while (i < l && stops[i]._index === index) {
      group.push(stops[i++])
    }
    const isStep = paths.some(
      path => group.filter(stop => stop._path === path).length > 1
    )
    const smooth = group.every(stop => stop._smooth)
    for (const after of isStep ? [false, true] : [true]) {
      const [values1, values2] = paths.map((path, j) => {
        const offset = path._strokeProfile?.getOffsetAt(index) ?? 0
        return getValues(entries[j], offset, path.length, path._closed, after)
      })
      const stop: StrokeProfileStopProps = { index, smooth }
      for (const key of penKeys) {
        const value = defaults[key]
        const value1 = values1[key]
        const value2 = values2[key]
        stop[key] =
          value1 == null && value2 == null
            ? null
            : (1 - factor) * (value1 ?? value) + factor * (value2 ?? value)
      }
      result.push(stop)
    }
  }
  return result
}

/**
 * Takes the stroke profile off the path, as entries by offset, for the
 * methods that move it by offsets, see {@link setStrokeProfileRuns()}.
 *
 * @private
 */
export function takeStrokeProfile(path: Path): ProfilePart {
  const part = getStrokeProfilePart(path)
  if (path._strokeProfile) {
    path.strokeProfile = null
  }
  return part
}

/**
 * Returns the stroke profile of the path as entries by offset, for the
 * methods that build other paths from parts of it, see
 * {@link setStrokeProfileRuns()}.
 *
 * @private
 */
export function getStrokeProfilePart(path: Path): ProfilePart {
  return {
    entries: getEntries(path),
    length: path.length,
    closed: path._closed
  }
}

/**
 * Sets the stroke profile of the path from runs of the profiles of paths,
 * which follow each other all along the path, as it follows these paths.
 * Where a run meets another one that doesn't continue it, or ends within
 * its profile, it keeps its values there as a stop.
 *
 * @private
 */
export function setStrokeProfileRuns(path: Path, runs: ProfileRun[]) {
  const closed = path._closed
  const fallbacks = getFallbacks(runs)

  // Whether the second run goes on where the first one ends:
  const isContinued = (run1: ProfileRun, run2: ProfileRun) => {
    const { part, reversed } = run1
    const gap = reversed
      ? run2.start + run2.length - run1.start
      : run1.start + run1.length - run2.start
    const epsilon = part ? GEOMETRIC_EPSILON * part.length : 0
    return (
      part &&
      run2.part === part &&
      !run2.reversed === !reversed && (
        Math.abs(gap) < epsilon ||
        part.closed && Math.abs(gap - part.length) < epsilon
      )
    )
  }

  // Join the runs that continue each other:
  const joined: ProfileRun[] = []
  for (const run of runs) {
    const last = joined.at(-1)
    if (last && isContinued(last, run)) {
      last.length += run.length
      if (run.reversed) {
        last.start = run.start
      }
    } else {
      joined.push({ ...run })
    }
  }
  const count = joined.length
  // Around closed paths, the last run can continue into the first, also
  // as the only one, all around a path:
  const isCyclic = (
    closed &&
    count > 0 &&
    !!isContinued(joined[count - 1], joined[0])
  )
  const entries: Entry[] = []
  let offset = 0
  for (let i = 0; i < count; i++) {
    const { part, start, length, reversed } = joined[i]
    const end = start + length
    // Whether another run meets this one before and after it, if the
    // path goes on there:
    const before = closed || i > 0 ? !(isCyclic && i === 0) : null
    const after =
      closed || i < count - 1 ? !(isCyclic && i === count - 1) : null
    const list = part
      ? getPart(
          part.entries, start, end, part.length, part.closed,
          (reversed ? after : before) ?? (part.closed || start > 0),
          (reversed ? before : after) ?? (part.closed || end < part.length),
          fallbacks
        )
      : []
    if (reversed) {
      list.reverse()
    }
    for (const entry of list) {
      entry.offset = offset + (reversed ? length - entry.offset : entry.offset)
      entries.push(entry)
    }
    offset += length
  }
  // Stops where the last run continues into the first are in both:
  if (isCyclic && count > 1) {
    while (entries.length && entries.at(-1)!.offset >= offset) {
      entries.pop()
    }
  }
  // The path is as long as its runs, except where points were merged:
  const factor = offset ? path.length / offset : 1
  for (const entry of entries) {
    entry.offset *= factor
  }
  // On closed paths, the values at the end come first, at the start:
  if (closed && !isCyclic && entries.length) {
    entries.unshift({ ...entries.pop()!, offset: 0 })
  }
  // Runs of paths without profiles only leave the path without one:
  path.strokeProfile = runs.some(run => run.part?.entries.length)
    ? entries
    : null
}

// Returns the defaults of the values that any of the runs' profiles sets.
// Where runs meet, they stand for these values in the ones that don't set
// them:
function getFallbacks(runs: ProfileRun[]): Fallbacks {
  const fallbacks: Fallbacks = {}
  for (const { part } of runs) {
    for (const entry of part?.entries ?? []) {
      for (const key of penKeys) {
        if (entry[key] != null) {
          fallbacks[key] = defaults[key]
        }
      }
    }
  }
  return fallbacks
}

// Sets the values that the entry doesn't set to the fallbacks, where these
// have them, and returns it:
function setFallbacks(entry: Entry, fallbacks: Fallbacks): Entry {
  for (const key of penKeys) {
    entry[key] ??= fallbacks[key] ?? null
  }
  return entry
}

// Returns the entries that set each value:
function getStops(entries: Entry[]): Record<PenKey, Entry[]> {
  const stops = {} as Record<PenKey, Entry[]>
  for (const key of penKeys) {
    stops[key] = entries.filter(entry => entry[key] != null)
  }
  return stops
}

// Returns the stops of the path as { offset, width, aspect, angle, smooth }
// entries in order:
function getEntries(path: Path): Entry[] {
  return (path._strokeProfile?._stops ?? []).map(stop => ({
    offset: stop.offset,
    width: stop._width,
    aspect: stop._aspect,
    angle: stop._angle,
    smooth: stop._smooth
  }))
}

// Returns the value of the stops, the entries that set it, at the offset,
// with its first and second derivatives along the path, as [value, d1, d2],
// or null if none sets it. Between two stops, it follows the cubic with
// their values and slopes, see StrokeProfileStop#smooth. It wraps around the
// end of closed paths, and stays as the nearest stop beyond the ends of open
// ones. Where a step lies at the offset, `after` picks the side after it:
function getValue(
  stops: Entry[], key: PenKey, offset: number, length: number,
  closed: boolean, after: boolean
): number[] | null {
  const count = stops.length
  let index = -1

  // The stop at the index, also beyond the ends of closed paths:
  const getStop = (index: number) => {
    const turns = Math.floor(index / count)
    const stop = stops[index - turns * count]
    return {
      offset: stop.offset + turns * length,
      value: stop[key]!,
      smooth: stop.smooth
    }
  }

  // The slope at the stop, towards the next stop or the previous one:
  // flat at smooth stops, so that each stop only shapes the curves on
  // either side of it, and straight on to the other stop otherwise:
  const getSlope = (index: number, forward: boolean) => {
    const stop = getStop(index)
    const other = getStop(forward ? index + 1 : index - 1)
    return stop.smooth
      ? 0
      : (other.value - stop.value) / (other.offset - stop.offset)
  }

  if (count) {
    for (let i = 0; i < count; i++) {
      const stopOffset = stops[i].offset
      if (stopOffset < offset || stopOffset === offset && after) {
        index = i
      }
    }
    if (closed || index >= 0 && index < count - 1) {
      // The cubic Hermite curve between the stops around the offset:
      const stop1 = getStop(index)
      const stop2 = getStop(index + 1)
      const h = stop2.offset - stop1.offset
      const t = (offset - stop1.offset) / h
      const v1 = stop1.value
      const v2 = stop2.value
      const m1 = getSlope(index, true) * h
      const m2 = getSlope(index + 1, false) * h
      return [
        ((2 * t - 3) * t * t + 1) * v1 +
        ((t - 2) * t + 1) * t * m1 +
        (3 - 2 * t) * t * t * v2 +
        (t - 1) * t * t * m2,
        (
          6 * (t - 1) * t * (v1 - v2) +
          ((3 * t - 4) * t + 1) * m1 +
          (3 * t - 2) * t * m2
        ) / h,
        (
          (12 * t - 6) * (v1 - v2) +
          (6 * t - 4) * m1 +
          (6 * t - 2) * m2
        ) / (h * h)
      ]
    }
    return [stops[index < 0 ? 0 : count - 1][key]!, 0, 0]
  }
  return null
}

// Returns the values of the entries at the offset, as an entry:
function getValues(
  entries: Entry[], offset: number, length: number,
  closed: boolean, after: boolean
): Entry {
  const values: Entry = { offset }
  const stops = getStops(entries)
  for (const key of penKeys) {
    const value = getValue(stops[key], key, offset, length, closed, after)
    values[key] = value?.[0] ?? null
  }
  return values
}

// Returns the entries from one offset to another, relative to the first,
// wrapping around closed paths. Where the part ends within the path, its
// values there are added as entries, so that the part keeps them, with
// the fallbacks for the ones that it doesn't set. These entries are as
// smooth as a stop there, and otherwise not, so that values in straight
// lines stay as they are:
function getPart(
  entries: Entry[], from: number, to: number, length: number,
  closed: boolean, hasStart: boolean, hasEnd: boolean,
  fallbacks: Fallbacks = {}
): Entry[] {
  const getEnd = (offset: number, after = false) => {
    const values = setFallbacks(
      getValues(entries, offset, length, closed, after),
      fallbacks
    )
    let stop: Entry | null = null
    for (const entry of entries) {
      if (entry.offset === offset && (after || !stop)) {
        stop = entry
      }
    }
    values.smooth = !!stop?.smooth
    return values
  }

  const part: Entry[] = []
  for (const entry of entries) {
    let { offset } = entry
    if (closed && offset < from) {
      offset += length
    }
    if (
      (offset > from || offset === from && !hasStart) &&
      (offset < to || offset === to && !hasEnd)
    ) {
      part.push({ ...entry, offset: offset - from })
    }
  }
  part.sort((a, b) => a.offset - b.offset)
  if (hasStart) {
    part.unshift({ ...getEnd(from, true), offset: 0 })
  }
  if (hasEnd) {
    part.push({ ...getEnd(closed ? to % length : to), offset: to - from })
  }
  return part
}

// Returns the index at the fraction of the length of the curves from the
// one at start on, wrapping around closed paths:
function getSpanIndex(
  path: Path, start: number, count: number, fraction: number
): number {
  const { curves } = path
  const lengths: number[] = []
  let total = 0
  for (let i = 0; i < count; i++) {
    const { length } = curves[(start + i) % curves.length]
    lengths.push(length)
    total += length
  }
  let rest = fraction * total
  let i = 0
  while (i < count - 1 && rest >= lengths[i]) {
    rest -= lengths[i++]
  }
  const index = (
    start +
    i +
    (lengths[i] ? Math.min(rest / lengths[i], 1) : 0)
  )
  return path._closed ? index % curves.length : index
}
