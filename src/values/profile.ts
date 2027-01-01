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

// Pen profiles as plain entries: the values of the pen at offsets along a
// path, and how they change between them, see PenProfile.
import { GEOMETRIC_EPSILON } from '../util/numerical.ts'

const { abs, floor } = Math

// The values of the pen, with their defaults where no stop sets them:
export const penDefaults = { scale: 1, ratio: 1, angle: 0 }

export type PenKey = keyof typeof penDefaults

export const penKeys = Object.keys(penDefaults) as PenKey[]

// A stop of the profile by its offset, see PenProfile:
export type ProfileEntry = {
  offset: number
  smooth?: boolean // Smooth unless false, as PenStop#smooth
} & { [key in PenKey]?: number | null }

// The values that stand in for those that entries don't set:
export type PenFallbacks = { [key in PenKey]?: number }

// A pen profile taken off a path, see takePenProfile():
export type ProfilePart = {
  entries: ProfileEntry[]
  length: number
  closed: boolean
}

// A stretch of a pen profile from an offset on, also beyond the end of
// closed paths and around them, and backwards if reversed, or a gap of the
// length between two of them, without a profile, see
// setPenProfileRuns():
export type ProfileRun = {
  part: ProfilePart | null
  start: number
  length: number
  reversed?: boolean
}

// The values of the pen of a profile with their first and second
// derivatives along the path:
export type PenValues = { scale: number[]; ratio: number[]; angle: number[] }

// The side of a step in the values that they are taken on:
export type StepSide = 'before' | 'after'

// The pens of a pen profile: the offsets along the path where they
// change, twice at steps, and their values at any offset with the first and
// second derivatives, on the side after a step or before it:
export type StrokePens = {
  offsets: number[]
  getValues: (offset: number, side: StepSide) => PenValues
}

// Returns the pens of the profile all along its path: at its ends and at
// the offsets of the entries, where the curves of the values change, see
// outlineStroke():
export function getProfilePens({
  entries,
  length,
  closed
}: ProfilePart): StrokePens {
  // The entries that set each value, as the outline asks for them often:
  const stops = getStops(entries)

  const getValues = (offset: number, side: StepSide) => {
    const values = {} as PenValues
    for (const key of penKeys) {
      const value = getValue(stops[key], key, offset, length, closed, side)
      values[key] = value ?? [penDefaults[key], 0, 0]
    }
    return values
  }

  // Checks whether the values step at the offset:
  const isStep = (offset: number) => {
    const before = getValues(offset, 'before')
    const after = getValues(offset, 'after')
    return penKeys.some(key => before[key][0] !== after[key][0])
  }

  // Stops within rounding of the ends are at the ends, so that the pens end
  // with the path, and no span without a length is left there:
  const epsilon = GEOMETRIC_EPSILON
  const stopOffsets = [
    0,
    ...entries.map(({ offset }) =>
      offset < epsilon ? 0 : offset > length - epsilon ? length : offset
    ),
    length
  ]
  const offsets: number[] = []
  for (let i = 0; i < stopOffsets.length; i++) {
    const offset = stopOffsets[i]
    if (!i || offset > stopOffsets[i - 1]) {
      if (offset > 0) {
        offsets.push(offset)
      }
      if (offset < length && (!offset || isStep(offset))) {
        offsets.push(offset)
      }
    }
  }
  return { offsets, getValues }
}

// Returns the value of the stops, the entries that set it, at the offset,
// with its first and second derivatives along the path, as [value, d1, d2],
// or null if none sets it. Between two stops, it follows the cubic with
// their values and slopes, see PenStop#smooth. It wraps around the
// end of closed paths, and stays as the nearest stop beyond the ends of open
// ones. Where a step lies at the offset, `side` picks the side of it:
function getValue(
  stops: ProfileEntry[], key: PenKey, offset: number, length: number,
  closed: boolean, side: StepSide
): number[] | null {
  const count = stops.length
  const epsilon = GEOMETRIC_EPSILON
  let index = -1

  // Returns the stop at the index, also beyond the ends of closed paths:
  const getStop = (index: number) => {
    const turns = floor(index / count)
    const stop = stops[index - turns * count]
    return {
      offset: stop.offset + turns * length,
      value: stop[key]!,
      smooth: stop.smooth !== false
    }
  }

  // Returns the slope at the stop, towards the next stop or the previous one.
  // The value passes through a smooth stop at a slant where it rises or falls
  // through it, with the slope that keeps it between the stops on either side
  // (Fritsch-Carlson). It is flat where it turns at the stop, and where the
  // stops end or step there. Other stops lead straight on to the other stop:
  const getSlope = (index: number, forward: boolean) => {
    const stop = getStop(index)
    const previous = closed || index > 0 ? getStop(index - 1) : null
    const next = closed || index < count - 1 ? getStop(index + 1) : null
    const getSecant = (other: typeof stop) => (
      (other.value - stop.value) / (other.offset - stop.offset)
    )
    if (!stop.smooth) {
      return getSecant(forward ? next! : previous!)
    }
    const before = previous ? stop.offset - previous.offset : 0
    const after = next ? next.offset - stop.offset : 0
    if (before > epsilon && after > epsilon) {
      const slope1 = getSecant(previous!)
      const slope2 = getSecant(next!)
      if (slope1 * slope2 > 0) {
        return (
          3 *
          (before + after) /
          ((2 * after + before) / slope1 + (after + 2 * before) / slope2)
        )
      }
    }
    return 0
  }

  if (count) {
    for (let i = 0; i < count; i++) {
      // Offsets within rounding of a stop are at the stop:
      const distance = offset - stops[i].offset
      if (distance > epsilon || distance >= -epsilon && side === 'after') {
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

// Returns the values of the profile at the offset, as an entry:
export function getPenAt(
  { entries, length, closed }: ProfilePart,
  offset: number,
  side: StepSide
): ProfileEntry {
  return getPenValues(length, closed, getStops(entries), offset, side)
}

function getPenValues(
  length: number,
  closed: boolean,
  stops: Record<PenKey, ProfileEntry[]>,
  offset: number,
  side: StepSide
): ProfileEntry {
  const values: ProfileEntry = { offset }
  for (const key of penKeys) {
    const value = getValue(stops[key], key, offset, length, closed, side)
    values[key] = value?.[0] ?? null
  }
  return values
}

// Returns the entries from one offset to another, relative to the first,
// wrapping around closed paths. Where the part ends within the path, or
// meets another one by `hasStart` and `hasEnd`, its values there are added
// as entries, so that the part keeps them, with the fallbacks for the ones
// that it doesn't set. These entries are as smooth as a stop there, and
// otherwise not, so that values in straight lines stay as they are:
export function getProfileEntries(
  part: ProfilePart,
  from: number,
  to: number,
  {
    hasStart = part.closed || from > 0,
    hasEnd = part.closed || to < part.length,
    fallbacks = {}
  }: {
    hasStart?: boolean
    hasEnd?: boolean
    fallbacks?: PenFallbacks
  } = {}
): ProfileEntry[] {
  const { entries, length, closed } = part
  // Entries within rounding of the ends are at the ends:
  const epsilon = GEOMETRIC_EPSILON * (length || 1)
  const stops = hasStart || hasEnd ? getStops(entries) : null
  const getEnd = (offset: number, side: StepSide) => {
    const values = setPenFallbacks(
      getPenValues(length, closed, stops!, offset, side),
      fallbacks
    )
    let stop: ProfileEntry | null = null
    for (const entry of entries) {
      const distance = abs(entry.offset - offset)
      if (
        (distance < epsilon || closed && length - distance < epsilon) &&
        (side === 'after' || !stop)
      ) {
        stop = entry
      }
    }
    values.smooth = !!stop && stop.smooth !== false
    return values
  }

  const start = hasStart ? from + epsilon : from - epsilon
  const end = hasEnd ? to - epsilon : to + epsilon
  const result: ProfileEntry[] = []
  for (const entry of entries) {
    let { offset } = entry
    if (closed && offset < from - epsilon) {
      offset += length
    }
    if (offset > start && offset < end) {
      result.push({ ...entry, offset: offset - from })
    }
  }
  result.sort((a, b) => a.offset - b.offset)
  if (hasStart) {
    result.unshift({ ...getEnd(from, 'after'), offset: 0 })
  }
  if (hasEnd) {
    result.push({
      ...getEnd(closed ? to % length : to, 'before'),
      offset: to - from
    })
  }
  return result
}

// Returns the defaults of the values that any of the runs' profiles sets.
// Where runs meet, they stand for these values in the ones that don't set
// them:
export function getPenFallbacks(runs: ProfileRun[]): PenFallbacks {
  const fallbacks: PenFallbacks = {}
  for (const { part } of runs) {
    for (const entry of part?.entries ?? []) {
      for (const key of penKeys) {
        if (entry[key] != null) {
          fallbacks[key] = penDefaults[key]
        }
      }
    }
  }
  return fallbacks
}

// Sets the values that the entry doesn't set to the fallbacks, where these
// have them, and returns it:
export function setPenFallbacks(
  entry: ProfileEntry,
  fallbacks: PenFallbacks
): ProfileEntry {
  for (const key of penKeys) {
    entry[key] ??= fallbacks[key] ?? null
  }
  return entry
}

// Returns the entries that set each value:
function getStops(entries: ProfileEntry[]): Record<PenKey, ProfileEntry[]> {
  const stops = {} as Record<PenKey, ProfileEntry[]>
  for (const key of penKeys) {
    stops[key] = entries.filter(entry => entry[key] != null)
  }
  return stops
}
