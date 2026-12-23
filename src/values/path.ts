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
import { GEOMETRIC_EPSILON, clamp, isZero, modulo } from '../util/numerical.ts'
import { Point } from '../basic/Point.ts'
import {
  getCurveArea,
  getCurveLength,
  getCurvePart,
  getCurveTimeAt,
  hasStraightHandles
} from './curve.ts'
import type { CurveValues } from './curve.ts'

const { hypot, min, max, round } = Math

// The joins and caps of strokes, as in canvas and SVG:
export type StrokeJoin = 'miter' | 'round' | 'bevel'
export type StrokeCap = 'round' | 'square' | 'butt'

// Where strokes of closed paths sit: centred on the path, or inside or
// outside it:
export type StrokeAlignment = 'center' | 'inside' | 'outside'

// How dashes sit along a path: as the dash array and offset give them, or
// with each run between corners and path ends fitted to a whole number of
// periods, and a dash centred on each corner and end:
export type DashAlignment = 'exact' | 'corners'

// A dash pattern as canvas and SVG take it:
export type DashPattern = { dashArray: readonly number[]; dashOffset: number }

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

// Returns the pattern that dashes the path in the alignment: for 'corners',
// one list of lengths along the whole path, with the offset that starts it
// where the path starts:
export function getDashPattern(
  path: PathValues,
  dashArray: readonly number[],
  dashOffset = 0,
  dashAlignment: DashAlignment = 'exact'
): DashPattern {
  // Curves without length have no direction to turn from:
  const curves =
    dashAlignment === 'corners' && isDashing(dashArray)
      ? getStrokeCurves(path)
          .map(v => ({ v, length: getCurveLength(v) }))
          .filter(({ length }) => length > GEOMETRIC_EPSILON)
      : []
  const count = curves.length
  if (!count) return { dashArray, dashOffset }
  const { closed } = path
  // An odd number of lengths repeats to alternate dashes and gaps:
  const pattern =
    dashArray.length % 2 ? [...dashArray, ...dashArray] : dashArray
  const period = pattern.reduce((sum, length) => sum + length, 0)
  const lengths: number[] = []
  let start = 0
  let length = 0

  // Adds a dash or a gap, to the last one if it is of the same kind, as the
  // dashes lie at the even indices:
  const add = (length: number, isDash: boolean) => {
    if (isDash === !(lengths.length % 2)) {
      lengths.push(length)
    } else {
      lengths[lengths.length - 1] += length
    }
  }

  // The pattern starts after the length of the curves before the first run:
  const runs = getDashRuns(
    curves.map(({ v }) => v),
    closed,
    dashAlignment
  )
  const [first] = runs[0]
  for (const indices of runs) {
    let run = 0
    for (const i of indices) {
      run += curves[i].length
      if (i < first) {
        start += curves[i].length
      }
    }
    length += run
    // Each period runs from the middle of its first dash to the middle of the
    // next one, so that the run starts and ends in a dash:
    const periods = max(1, round(run / period))
    const scale = run / (periods * period)
    for (let j = 0; j < periods; j++) {
      pattern.forEach((dash, k) =>
        add(k ? dash * scale : dash * scale / 2, !(k % 2))
      )
      add(pattern[0] * scale / 2, true)
    }
  }
  if (closed) {
    // The pattern starts with the dash where the last run meets the first:
    const last = lengths.pop()!
    lengths[0] += last
    return { dashArray: lengths, dashOffset: modulo(last - start, length) }
  }
  // An open path ends in the middle of a dash, followed by a gap as long as
  // the path, so that the pattern doesn't start over on it:
  lengths.push(length)
  return { dashArray: lengths, dashOffset: 0 }
}

// Returns the indices of the curves in each run that the dashes are aligned to:
// the stretches between corners, or the whole path. A closed path starts its
// first run after its first corner, if it has one:
export function getDashRuns(
  curves: CurveValues[],
  closed: boolean,
  dashAlignment: DashAlignment
): number[][] {
  const count = curves.length
  const isCornerAfter = (i: number) => (
    dashAlignment === 'corners' &&
    (closed || i < count - 1) &&
    isCorner(curves[i], curves[(i + 1) % count])
  )
  const first = closed
    ? (curves.findIndex((_, i) => isCornerAfter(i)) + 1) % count
    : 0
  const runs: number[][] = [[]]
  for (let step = 0; step < count; step++) {
    const i = (first + step) % count
    runs.at(-1)!.push(i)
    if (step < count - 1 && isCornerAfter(i)) {
      runs.push([])
    }
  }
  return runs
}

// Returns whether the path turns where the first curve ends and the second
// starts, as Segment#isSmooth() sees it:
function isCorner(v1: CurveValues, v2: CurveValues): boolean {
  const [x1, y1] = getEndDirection(v1, true)
  const [x2, y2] = getEndDirection(v2, false)
  return !Point.isCollinear(x1, y1, x2, y2) || x1 * x2 + y1 * y2 < 0
}

// Returns the direction of the curve at its start or end: along its handle,
// or where that has no length, towards the next of its points that lies
// apart:
function getEndDirection(v: CurveValues, isEnd: boolean): number[] {
  const [i, ...others] = isEnd ? [6, 4, 2, 0] : [0, 2, 4, 6]
  for (const j of others) {
    const x = v[j] - v[i]
    const y = v[j + 1] - v[i + 1]
    if (hypot(x, y) > GEOMETRIC_EPSILON) {
      return isEnd ? [-x, -y] : [x, y]
    }
  }
  return [0, 0]
}

// Returns whether the dash array dashes a stroke: the canvas ignores dash
// arrays without lengths or with negative ones:
export function isDashing(dashArray: readonly number[]): boolean {
  return dashArray.some(dash => dash > 0) && !dashArray.some(dash => dash < 0)
}

// Returns the dashes of the path as the canvas draws them, or null if the
// pattern leaves the path as it is, see isDashing(): the pattern starts at
// the dash offset before the path, and an odd number of lengths repeats to
// alternate dashes and gaps, or it is aligned to the corners and ends of the
// path, see getDashPattern(). The path is cut in one pass along its curves:
export function getPathDashes(
  path: PathValues,
  pattern: readonly number[],
  offset = 0,
  align: DashAlignment = 'exact'
): PathDash[] | null {
  if (!isDashing(pattern)) return null
  const { dashArray, dashOffset } = getDashPattern(path, pattern, offset, align)
  const count = dashArray.length
  const curves = getStrokeCurves(path)
  const lengths = curves.map(v => getCurveLength(v))
  const length = lengths.reduce((sum, length) => sum + length, 0)
  const dashes: PathDash[] = []
  let index = 0
  let start = 0
  let from = -dashOffset
  let j = 0

  const getDash = (i: number) => dashArray[modulo(i, count)]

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
  // The canvas joins the dash that runs through the start of a closed path:
  const first = dashes[0]
  const last = dashes.at(-1)
  if (
    path.closed &&
    first !== last &&
    first.from === 0 &&
    last!.to === length
  ) {
    const [start, ...rest] = first.path.segments as SegmentValues[]
    const segments = last!.path.segments as SegmentValues[]
    segments.at(-1)![2] = start[2]
    segments.push(...rest)
    last!.to = length + first.to
    dashes.shift()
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
