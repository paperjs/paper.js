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

// The stroke profiles of paths: the pens of their segments as entries by
// offset, see values/profile.ts, and the methods that move them to other
// segments.

import {
  CURVETIME_EPSILON,
  GEOMETRIC_EPSILON,
  Path,
  clamp,
  equals,
  getPenAt,
  getPenFallbacks,
  getPlainPen,
  hasPenValues,
  modulo,
  penDefaults,
  penKeys
} from '../internal.ts'
import type { CurveLocation } from './CurveLocation.ts'
import type { Segment } from './Segment.ts'
import type { Source } from '../boolean/graph.ts'
import type {
  PlainPen,
  ProfileEntry,
  ProfilePart,
  StepSide
} from '../values/profile.ts'

const { PI, cos, floor, min, round } = Math

// Directions of less than 5 degrees apart go on in the same one, as in fonts,
// where the rounding of short handles to the grid turns them by a few degrees:
const smoothCosine = cos(5 * PI / 180)

// Returns the pens of the path's segments as the entries of its stroke profile.
// Steps have two entries, and the outer pens of open ends none:
export function getPenEntries(path: Path): ProfileEntry[] {
  const { _segments: segments, _closed: closed, curves } = path
  const entries: ProfileEntry[] = []
  let offset = 0
  for (let i = 0, l = segments.length; i < l; i++) {
    const { _penIn: penIn, _penOut: penOut } = segments[i]
    if (penIn || penOut) {
      const hasIn = closed || i > 0
      const hasOut = closed || i < l - 1 || !i
      const pens = [
        hasIn && penIn,
        hasOut && !(hasIn && equals(penIn, penOut)) && penOut
      ]
      for (const pen of pens) {
        if (pen && hasPenValues(pen)) {
          entries.push({ offset, ...pen, smooth: isPenSmooth(path, i, pen) })
        }
      }
    }
    offset += curves[i]?.length ?? 0
  }
  return entries
}

// Returns the stroke profile of the path, to take values or parts from:
export function getPenPart(path: Path): ProfilePart {
  return {
    entries: getPenEntries(path),
    length: path.length,
    closed: path._closed
  }
}

// Checks whether the values ease at the segment, by default where the curves
// around it have the same direction. Handles can't tell, as straight curves
// that run into others have none:
export function isPenSmooth(
  path: Path, index: number, pen: PlainPen | null
): boolean {
  if (pen?.smooth != null) {
    return pen.smooth
  } else {
    const { curves } = path
    const previous = index > 0 || path._closed ? curves.at(index - 1) : null
    const tangent1 = previous?.getTangentAtTime(1)
    const tangent2 = curves[index]?.getTangentAtTime(0)
    return !!tangent1 && !!tangent2 && tangent1.dot(tangent2) > smoothCosine
  }
}

// Sets the pens of the path, which has none, from the entries of a stroke
// profile, dividing its curves where there is no segment:
export function setPenEntries(path: Path, entries: ProfileEntry[]) {
  for (const { offset, ...pen } of entries) {
    const location = path.getLocationAt(clamp(offset, 0, path.length))
    const segment = location ? getSegmentAt(location) : path.firstSegment
    if (segment) {
      addPens(segment, getPlainPen(pen))
    }
  }
}

// Returns a function that puts the pens of the segments in the range, which can
// start with negative indices on closed paths, back at the same fractions of
// its length once others replace them, or at a segment within the tolerance:
export function keepPens(
  path: Path,
  from: number,
  to: number,
  tolerance?: number
): (segments: Segment[]) => void {
  const { curves, length, _closed: closed, _segments: segments } = path
  const pens: { distance: number; segment: Segment }[] = []
  // All segments of closed paths have the closing curve too:
  const end = closed && to - from + 1 === segments.length ? to : to - 1
  let distance = 0
  for (let i = from; i <= to; i++) {
    const segment = segments.at(i)!
    if (segment.hasPen()) {
      pens.push({ distance, segment })
    }
    distance += i <= end ? curves.at(i)!.length : 0
  }
  return ([start]) => {
    const offset = start.location?.offset ?? 0
    const scale = distance && (distance + path.length - length) / distance
    for (const { distance, segment } of pens) {
      const end = offset + distance * scale
      const location = path.getLocationAt(
        closed ? modulo(end, path.length) : min(end, path.length)
      )
      addPens(
        location ? getSegmentAt(location, tolerance) : start,
        segment._penIn,
        segment._penOut
      )
    }
  }
}

// Adds the pens to the segment. Where several ones meet there, it keeps the
// first and the last one that set each value, as a step:
export function addPens(
  segment: Segment, penIn: PlainPen | null, penOut = penIn
) {
  segment._setPens(
    getPlainPen({ ...penIn, ...segment._penIn }),
    getPlainPen({ ...segment._penOut, ...penOut })
  )
}

// Returns the segment at the location, which divides the curve if there is none
// within the tolerance:
export function getSegmentAt(
  location: CurveLocation,
  tolerance = GEOMETRIC_EPSILON
): Segment {
  const { segment } = location
  return location.point.isClose(segment._point, tolerance)
    ? segment
    : (location.path!.divideAt(location) ?? segment)
}

// Sets the pens where the end of the first path is going to be connected to the
// start of the second one to what they are there, with the defaults of the
// values that only the other one sets:
export function preparePens(path1: Path, path2: Path) {
  if (path1.hasPen() || path2.hasPen()) {
    const parts = [getPenPart(path1), getPenPart(path2)]
    const fallbacks = getPenFallbacks(parts)
    const { length } = parts[0]
    const end = path1.lastSegment!
    const start = path2.firstSegment!
    const { smooth: smoothIn } = end.penIn
    const { smooth: smoothOut } = start.penOut
    end.pen = {
      ...fallbacks,
      ...getPenAt(parts[0], length, 'before'),
      smooth: smoothIn
    }
    start.pen = {
      ...fallbacks,
      ...getPenAt(parts[1], 0, 'after'),
      smooth: smoothOut
    }
  }
}

// Returns the pens of a path between two others with the same segments, for
// each of its segments, see Path#interpolate(). Where only one of them has a
// pen, it blends with the values of the other one there:
export function interpolatePens(
  from: Path,
  to: Path,
  factor: number
): (PlainPen | null)[][] {
  const paths = [from, to]
  const parts = paths.map(getPenPart)
  const offsets = [0, 0]
  return from._segments.map((_, i) => {
    const segments = paths.map(path => path._segments[i])
    const pens = (['before', 'after'] as StepSide[]).map(side => {
      if (!segments.some(segment => segment.hasPen())) return null
      const [pen1, pen2] = parts.map((part, j) =>
        getPenAt(part, offsets[j], side)
      )
      const pen: PlainPen = {
        smooth: paths.every((path, j) => {
          const { _penIn: penIn, _penOut: penOut } = segments[j]
          return isPenSmooth(path, i, side === 'before' ? penIn : penOut)
        })
      }
      for (const key of penKeys) {
        if (pen1[key] != null || pen2[key] != null) {
          const { [key]: value1 = penDefaults[key] } = pen1
          const { [key]: value2 = penDefaults[key] } = pen2
          pen[key] = (1 - factor) * value1 + factor * value2
        }
      }
      return pen
    })
    paths.forEach((path, j) => {
      offsets[j] += path.curves[i]?.length ?? 0
    })
    return pens
  })
}

// Sets the pens of paths that the graph traced along others, see traceGraph():
// those of the segments that they run through, and where they turn from one
// path into another or along the same one, those that were there. `getPath`
// returns the path of a source:
export function setTracedPens(
  traced: { path: Path; sources: Source[] }[],
  getPath: (source: Source) => Path
) {
  const parts = new Map<Path, ProfilePart>()
  const getPart = (path: Path) => {
    const part = parts.get(path) ?? getPenPart(path)
    parts.set(path, part)
    return part
  }

  // Returns where the source starts or ends, with the segment if it is at one:
  const getEnd = (source: Source, time: number) => {
    const path = getPath(source)
    const { curves, _segments: segments } = path
    const segment =
      min(time, 1 - time) < CURVETIME_EPSILON
        ? segments[(source.curve + round(time)) % segments.length]
        : null
    // Open paths have no curve for the line that closes their area:
    const location = (
      curves[source.curve]?.getLocationAtTime(time) ??
      (segment ?? path.lastSegment!).location
    )!
    return { path, location, segment, reversed: source.time1 > source.time2 }
  }

  const getPen = (
    { path, location, segment, reversed }: ReturnType<typeof getEnd>,
    isStart: boolean,
    fallbacks: PlainPen
  ) => {
    const isAfter = isStart !== reversed
    const pen = (isAfter ? segment?._penOut : segment?._penIn) ?? null
    const side = isAfter ? 'after' : 'before'
    return {
      ...fallbacks,
      ...getPenAt(getPart(path), location.offset, side),
      // The corner can become straight in the result:
      smooth: !!segment && isPenSmooth(path, segment._index!, pen)
    }
  }

  for (const { path, sources } of traced) {
    const paths = [...new Set(sources.map(getPath))]
    if (paths.some(path => path.hasPen())) {
      const fallbacks = getPenFallbacks(paths.map(getPart))
      for (const segment of path._segments) {
        const source1 = sources.at(segment._index! - 1)!
        const source2 = sources[segment._index!]
        const end = getEnd(source1, source1.time2)
        const start = getEnd(source2, source2.time1)
        if (
          end.reversed === start.reversed &&
          end.location.equals(start.location)
        ) {
          // Where the path runs on along the same one, it has the same pens,
          // or none, as new ones would change the values around them:
          if (end.segment) {
            const { _penIn: penIn, _penOut: penOut } = end.segment
            segment._setPens(
              end.reversed ? penOut : penIn,
              end.reversed ? penIn : penOut
            )
          }
        } else {
          segment._setPens(
            getPen(end, false, fallbacks),
            getPen(start, true, fallbacks)
          )
        }
      }
    }
  }
}

// A stop of a stroke profile in the JSON of 0.17, with its place as the index
// of the segment before plus the fraction of the length to the next one:
export type LegacyStop = {
  index: number
  width?: number
  aspect?: number
  angle?: number
  smooth?: boolean
}

// Sets the pens of the path from the stops, see Path#strokeProfile:
export function setProfileStops(path: Path, stops: LegacyStop[]) {
  // Scripts for 0.17 set stops by their offsets instead:
  if (stops.some(({ index }) => index == null)) {
    throw new Error('Path#strokeProfile was replaced by Segment#pen')
  }
  const { curves, _segments: segments } = path
  setPenEntries(
    path,
    stops.map(({ index, width, aspect, angle, smooth = true }) => {
      const before = floor(index)
      const offset = segments[before]?.location?.offset ?? 0
      const length = curves[before]?.length ?? 0
      return {
        offset: offset + (index - before) * length,
        scale: width,
        ratio: aspect,
        angle,
        smooth
      }
    })
  )
}
