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

// Paths as their segments, and the functions that read, measure and reduce
// them.
import { GEOMETRIC_EPSILON, clamp, isZero } from '../util/numerical.ts'
import { Point } from '../basic/Point.ts'
import {
  getCurveArea,
  getCurveLength,
  getCurvePart,
  getCurveTimeAt,
  hasStraightHandles
} from './curve.ts'
import type { CurveValues } from './curve.ts'

const { hypot, min, max } = Math

// The joins and caps of strokes, as in canvas and SVG:
export type StrokeJoin = 'miter' | 'round' | 'bevel'
export type StrokeCap = 'round' | 'square' | 'butt'

// A segment as its point with both of its handles, relative to it:
export type SegmentValues = [
  point: number[],
  handleIn: number[],
  handleOut: number[]
]

// A path as its segments, each as arrays in the forms that Paper.js reads
// them: its point, or its point with its handles relative to it, as
// [point, handleIn, handleOut], or with their coordinates in a row:
export type PathValues = {
  segments: (number[] | [number[], (number[] | null)?, (number[] | null)?])[]
  closed: boolean
}

// Returns the segments of the path as their points with both handles, from any
// of their forms. Added handles are new arrays, as results may hand them out:
export function getPathSegments({ segments }: PathValues): SegmentValues[] {
  return segments.map(segment => {
    const [point, handleIn, handleOut] = segment as number[][]
    if (typeof point === 'number') {
      const [x, y, inX, inY, outX, outY] = segment as number[]
      return segment.length > 2
        ? [[x, y], [inX ?? 0, inY ?? 0], [outX ?? 0, outY ?? 0]]
        : [segment as number[], [0, 0], [0, 0]]
    } else {
      return [point, handleIn ?? [0, 0], handleOut ?? [0, 0]]
    }
  })
}

// Returns the values of the curve between the two segments, or of the straight
// line between their points:
export function getCurve(
  [[x1, y1], , [h1x, h1y]]: SegmentValues,
  [[x2, y2], [h2x, h2y]]: SegmentValues,
  straight?: boolean
): CurveValues {
  return straight
    ? [x1, y1, x1, y1, x2, y2, x2, y2]
    : [x1, y1, x1 + h1x, y1 + h1y, x2 + h2x, y2 + h2y, x2, y2]
}

// Returns the segments in reverse order, with their handles swapped:
export function reverseSegments(segments: SegmentValues[]): SegmentValues[] {
  return segments
    .map(([point, handleIn, handleOut]): SegmentValues => [
      point,
      handleOut,
      handleIn
    ])
    .reverse()
}

// Checks whether the curve between the two segments has handles:
export function hasHandles(
  [, , handle1]: SegmentValues,
  [, handle2]: SegmentValues
) {
  return !(
    isZero(handle1[0]) &&
    isZero(handle1[1]) &&
    isZero(handle2[0]) &&
    isZero(handle2[1])
  )
}

// Returns the values of the curves of the path, and of the straight line that
// closes an open one, as filling it does:
export function getPathCurves(path: PathValues): CurveValues[] {
  const segments = getPathSegments(path)
  return segments.map((segment, i) => {
    const isLast = i + 1 === segments.length
    return getCurve(
      segment,
      segments[isLast ? 0 : i + 1],
      isLast && !path.closed
    )
  })
}

// Returns the values of the curves of the path as its stroke follows them,
// without closing open paths:
export function getStrokeCurves(path: PathValues): CurveValues[] {
  const segments = getPathSegments(path)
  const { length } = segments
  const curves: CurveValues[] = []
  for (let i = 0, l = length - (path.closed ? 0 : 1); i < l; i++) {
    curves.push(getCurve(segments[i], segments[(i + 1) % length]))
  }
  return curves
}

// Returns the length of the path, without the line that closes an open one:
export function getPathLength(path: PathValues): number {
  return getStrokeCurves(path).reduce((sum, v) => sum + getCurveLength(v), 0)
}

// A dash of a path: an open path, from one offset along the path to another:
export type PathDash = { path: PathValues; from: number; to: number }

// Returns the dashes of the path as the canvas draws them, or null if the
// pattern leaves the path as it is, without lengths or with negative ones,
// which the canvas ignores: the pattern starts at the dash offset before the
// path, and an odd number of lengths repeats to alternate dashes and gaps.
// The path is cut in one pass along its curves:
export function getPathDashes(
  path: PathValues,
  dashArray: number[],
  dashOffset = 0
): PathDash[] | null {
  if (!dashArray.some(dash => dash > 0) || dashArray.some(dash => dash < 0)) {
    return null
  }
  const count = dashArray.length
  const curves = getStrokeCurves(path)
  const lengths = curves.map(v => getCurveLength(v))
  const length = lengths.reduce((sum, length) => sum + length, 0)
  const dashes: PathDash[] = []
  let index = 0
  let start = 0
  let from = -dashOffset
  let j = 0

  const getDash = (i: number) => dashArray[((i % count) + count) % count]

  // Returns the curve and its time at the offset, walking on from the last one,
  // as the offsets only grow. Dashes that start within the epsilon of a curve's
  // end start on the next curve:
  const getLocation = (offset: number, epsilon = 0) => {
    while (
      index < curves.length - 1 &&
      start + lengths[index] < offset + epsilon
    ) {
      start += lengths[index++]
    }
    const rest = clamp(offset - start, 0, lengths[index])
    return { index, time: getCurveTimeAt(curves[index], rest) || 0 }
  }

  const addDash = (from: number, to: number) => {
    const a = getLocation(from, GEOMETRIC_EPSILON)
    const b = getLocation(to)
    const segments: SegmentValues[] = []
    for (let i = a.index; i <= b.index; i++) {
      const v = getCurvePart(
        curves[i],
        i === a.index ? a.time : 0,
        i === b.index ? b.time : 1
      )
      const handleOut = [v[2] - v[0], v[3] - v[1]]
      if (segments.length) {
        segments.at(-1)![2] = handleOut
      } else {
        segments.push([[v[0], v[1]], [0, 0], handleOut])
      }
      segments.push([[v[6], v[7]], [v[4] - v[6], v[5] - v[7]], [0, 0]])
    }
    dashes.push({ path: { segments, closed: false }, from, to })
  }

  // Step back in the pattern to where it starts before the path:
  while (from > 0) {
    from -= getDash(--j) + getDash(--j)
  }
  while (from < length) {
    const to = from + getDash(j++)
    if (min(to, length) - max(from, 0) > GEOMETRIC_EPSILON) {
      addDash(max(from, 0), min(to, length))
    }
    from = to + getDash(j++)
  }
  return dashes
}

// Returns the area of the path, as Path#area does:
export function getPathArea(path: PathValues): number {
  let area = 0
  for (const v of getPathCurves(path)) {
    area += getCurveArea(v)
  }
  return area
}

// Returns the path reduced as Path#reduce() does it with the simplify option:
// without the straight curves that have no length, or that continue along
// the line of the next one:
export function reducePath(path: PathValues): PathValues {
  const { closed } = path
  // With the handles that removing curves changes as copies:
  const list = getPathSegments(path)
  const getCount = () => (closed ? list.length : list.length - 1)
  for (let i = getCount() - 1; i >= 0; i--) {
    const count = getCount()
    const next = (i + 1) % list.length
    if (!hasHandles(list[i], list[next])) {
      const [point1] = list[i]
      const [point2] = list[next]
      const x = point2[0] - point1[0]
      const y = point2[1] - point1[1]
      const hasLength = hypot(x, y) > GEOMETRIC_EPSILON
      // The curve after it, which closed paths have all around:
      const after = i + 1 < count ? i + 1 : closed ? 0 : -1
      if (!hasLength || after >= 0 && isCollinear(list, x, y, after)) {
        // Remove the segment that the curve ends in, and continue with its
        // handle from where the curve starts:
        const [removed] = list.splice(next, 1)
        const start = list[next < i ? i - 1 : i]
        if (start) {
          start[2] = removed[2]
        }
      }
    }
  }
  return { segments: list, closed }
}

// Checks whether the curve at the index is a straight line along the vector:
function isCollinear(
  list: SegmentValues[],
  x: number,
  y: number,
  index: number
): boolean {
  const [[x1, y1], , [h1x, h1y]] = list[index]
  const [[x2, y2], [h2x, h2y]] = list[(index + 1) % list.length]
  return (
    hasStraightHandles(x1, y1, h1x, h1y, h2x, h2y, x2, y2) &&
    Point.isCollinear(x, y, x2 - x1, y2 - y1)
  )
}
