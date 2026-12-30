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

// The intersections of cubic Bézier curves by their values, using fat-line
// clipping. The curves are only values here, with the ends that they share
// on their path, and the intersections the times on them, so this works for
// any kind of curve and location.
import {
  CURVETIME_EPSILON,
  GEOMETRIC_EPSILON,
  MACHINE_EPSILON,
  getEpsilon,
  isZero,
  solveBernstein
} from '../util/numerical.ts'
import { Point } from '../basic/Point.ts'
import { Line } from '../basic/Line.ts'
import {
  classifyCurve,
  getCurveControlBounds,
  getCurvePart,
  getCurvePoint,
  getCurveTimeAt,
  getCurveTimeOf,
  getCurveTimeOfCoordinates,
  isStraightCurve,
  solveCurve,
  subdivideCurve
} from './curve.ts'
import type { CurveValues } from './curve.ts'

const { abs, atan2, cos, hypot, min, max, sin, sqrt } = Math

// An intersection of two curves by the times on them, or one end of an
// overlap of them:
export type Intersection = [time1: number, time2: number, overlap?: boolean]

// How the two curves that are intersected connect on their path, as the end
// that neighbors share is no intersection, and the distance under which the
// boolean operations take curves as touching or overlapping:
export type IntersectionOptions = {
  // Whether the first curve starts where the second one ends:
  sharesStart?: boolean
  // Whether the first curve ends where the second one starts:
  sharesEnd?: boolean
  tolerance?: number
}

// The two curves on their way through the functions: their values, their
// intersections as they are found, the ends that they share, the tolerance,
// and the calls of addCurveIntersections() so far:
type Pair = {
  v1: CurveValues
  v2: CurveValues
  intersections: Intersection[]
  sharesStart?: boolean
  sharesEnd?: boolean
  tolerance?: number
  calls: number
}

// Returns the intersections of the two curves, and the ends of their overlaps:
export function getCurveIntersections(
  v1: CurveValues,
  v2: CurveValues,
  options?: IntersectionOptions
): Intersection[] {
  const { sharesStart, sharesEnd, tolerance } = options ?? {}
  const pair: Pair = {
    v1,
    v2,
    intersections: [],
    sharesStart,
    sharesEnd,
    tolerance,
    calls: 0
  }
  const [minX1, minY1, maxX1, maxY1] = getCurveControlBounds(v1)
  const [minX2, minY2, maxX2, maxY2] = getCurveControlBounds(v2)
  // Bounds that only touch need a tolerance, also at large
  // coordinates:
  const epsilon = getEpsilon(
    max(
      abs(minX1), abs(maxX1), abs(minY1), abs(maxY1),
      abs(minX2), abs(maxX2), abs(minY2), abs(maxY2)
    )
  )

  // Avoid checking curves if completely out of control bounds, but not
  // curves that getCurveOverlaps() may still find to overlap:
  const boundsEpsilon = max(epsilon, tolerance || GEOMETRIC_EPSILON)
  if (
    maxX1 + boundsEpsilon > minX2 &&
    minX1 - boundsEpsilon < maxX2 &&
    maxY1 + boundsEpsilon > minY2 &&
    minY1 - boundsEpsilon < maxY2 &&
    !(
      !!sharesStart !== !!sharesEnd &&
      areNeighborsApart(v1, v2, sharesStart ? 0 : 6, boundsEpsilon)
    )
  ) {
    // Detect and handle overlaps:
    const overlaps = getCurveOverlaps(v1, v2, tolerance)
    if (overlaps) {
      // The ends that neighbors share are part of overlaps, as the curves
      // could overlap themselves there:
      for (const [t1, t2] of overlaps) {
        pair.intersections.push([t1, t2, true])
      }
    } else {
      const straight1 = isStraightCurve(v1)
      const straight2 = isStraightCurve(v2)
      const straight = straight1 && straight2
      let isFound = false
      // Intersections with lines snap to their ends within the
      // geometric epsilon, but not further than a smaller
      // tolerance, as the points of one may lie no further apart:
      const lineTolerance =
        tolerance != null && tolerance < GEOMETRIC_EPSILON
          ? tolerance
          : undefined
      // Determine the correct intersection method based on whether
      // one or both curves are straight lines:
      if (straight) {
        isFound = addLineIntersection(v1, v2, pair, lineTolerance)
      } else if (straight1 || straight2) {
        addCurveLineIntersections(
          straight1 ? v2 : v1,
          straight1 ? v1 : v2,
          pair,
          straight1,
          lineTolerance
        )
      } else {
        // recursion, tMin, tMax, uMin, uMax:
        addCurveIntersections(v1, v2, pair, false, 0, 0, 1, 0, 1)
      }
      // Handle the special case where the start- / end-points of one
      // curve lie on the other curve, within the tolerance if one is
      // passed, but only if we haven't found a line-line intersection
      // already: #805#issuecomment-148503018
      if (!isFound) {
        const endEpsilon = tolerance || epsilon
        for (let i = 0; i < 4; i++) {
          const isSecond = i >> 1 // 0, 0, 1, 1
          const t = i & 1 // 0, 1, 0, 1
          const v = isSecond ? v2 : v1
          const u = getCurveTimeOfCoordinates(
            isSecond ? v1 : v2,
            v[t * 6],
            v[t * 6 + 1],
            endEpsilon
          )
          if (u !== null) {
            addLocation(pair, t, u, !!isSecond)
          }
        }
      }
    }
  }
  return pair.intersections
}

// Checks whether all control points of the curve lie on the same side of the
// line, further away than the tolerance of the intersections, so that the two
// can't meet:
export function isCurveBesideLine(v: CurveValues, line: CurveValues): boolean {
  const x = line[0]
  const y = line[1]
  const nx = y - line[7]
  const ny = line[6] - x
  const tolerance = (
    getEpsilon(
      max(abs(x), abs(y), abs(line[6]), abs(line[7])),
      GEOMETRIC_EPSILON
    ) * (abs(nx) + abs(ny))
  )
  const d0 = (v[0] - x) * nx + (v[1] - y) * ny
  const d1 = (v[2] - x) * nx + (v[3] - y) * ny
  const d2 = (v[4] - x) * nx + (v[5] - y) * ny
  const d3 = (v[6] - x) * nx + (v[7] - y) * ny
  return (
    min(d0, d1, d2, d3) > tolerance ||
    max(d0, d1, d2, d3) < -tolerance
  )
}

// Checks whether neighboring curves only meet in the end that they share, the
// start or the end of the first one by its index: A line through that end has
// the other control points of the two curves on opposite sides, further away
// than the tolerance, or in the end itself:
function areNeighborsApart(
  v1: CurveValues,
  v2: CurveValues,
  index: number,
  tolerance: number
): boolean {
  const x = v1[index]
  const y = v1[index + 1]
  const other = 6 - index
  // The line runs across the directions to the other ends of the curves:
  const dx1 = v1[other] - x
  const dy1 = v1[other + 1] - y
  const dx2 = v2[index] - x
  const dy2 = v2[index + 1] - y
  const length1 = hypot(dx1, dy1)
  const length2 = hypot(dx2, dy2)
  const nx = dx2 / length2 - dx1 / length1
  const ny = dy2 / length2 - dy1 / length1
  const distance = tolerance * hypot(nx, ny)

  function isBeyond(v: CurveValues, i: number, side: number): boolean {
    const dx = v[i] - x
    const dy = v[i + 1] - y
    return !dx && !dy || side * (dx * nx + dy * ny) > distance
  }

  return (
    isBeyond(v1, other, -1) &&
    isBeyond(v2, index, 1) &&
    isBeyond(v1, 2, -1) &&
    isBeyond(v1, 4, -1) &&
    isBeyond(v2, 2, 1) &&
    isBeyond(v2, 4, 1)
  )
}

// Returns the intersection of the curve with itself, if it has a loop. A curve
// that is closed, as the only one of its path, starts where it ends:
export function getCurveSelfIntersection(
  v: CurveValues,
  isClosed?: boolean
): Intersection[] {
  const pair: Pair = {
    v1: v,
    v2: v,
    intersections: [],
    sharesStart: isClosed,
    sharesEnd: false,
    calls: 0
  }
  const info = classifyCurve(v)
  if (info.type === 'loop') {
    // Loops always have both roots:
    const [t1, t2] = info.roots!
    addLocation(pair, t1, t2)
  }
  return pair.intersections
}

// Returns the two pairs of times where the curves start and end to overlap, if
// they do, based on work by iconexperience in #648:
export function getCurveOverlaps(
  v1: CurveValues,
  v2: CurveValues,
  tolerance?: number
): number[][] | null {
  // Linear curves can only overlap if they are collinear. Instead of
  // using the Point#isCollinear() check, we pick the longer of the two curves
  // treated as lines, and see how far the starting and end points of the
  // other line are from this line (assumed as an infinite line). But even
  // if the curves are not straight, they might just have tiny handles
  // within geometric epsilon distance, so we have to check for that too.

  function getSquaredLineLength(v: CurveValues) {
    const x = v[6] - v[0]
    const y = v[7] - v[1]
    return x * x + y * y
  }

  const { getDistance } = Line
  const geometricEpsilon = tolerance || GEOMETRIC_EPSILON
  let straight1 = isStraightCurve(v1)
  let straight2 = isStraightCurve(v2)
  let straightBoth = straight1 && straight2
  const flip = getSquaredLineLength(v1) < getSquaredLineLength(v2)
  const l1 = flip ? v2 : v1
  const l2 = flip ? v1 : v2
  const px = l1[0]
  const py = l1[1]
  const vx = l1[6] - px
  const vy = l1[7] - py
  // See if the starting and end point of curve two are very close to the
  // picked line. Note that the curve for the picked line might not
  // actually be a line, so we have to perform more checks after.
  if (
    getDistance(px, py, vx, vy, l2[0], l2[1], true) < geometricEpsilon &&
    getDistance(px, py, vx, vy, l2[6], l2[7], true) < geometricEpsilon
  ) {
    // If not both curves are straight, check against both of their
    // handles, and treat them as straight if they are very close.
    if (
      !straightBoth &&
      getDistance(px, py, vx, vy, l1[2], l1[3], true) < geometricEpsilon &&
      getDistance(px, py, vx, vy, l1[4], l1[5], true) < geometricEpsilon &&
      getDistance(px, py, vx, vy, l2[2], l2[3], true) < geometricEpsilon &&
      getDistance(px, py, vx, vy, l2[4], l2[5], true) < geometricEpsilon
    ) {
      straight1 = straight2 = straightBoth = true
    }
  } else if (straightBoth) {
    // If both curves are straight and not very close to each other,
    // there can't be a solution.
    return null
  }
  if (straight1 !== straight2) {
    // If one curve is straight, the other curve must be straight too,
    // otherwise they cannot overlap.
    return null
  }

  const v = [v1, v2]
  let pairs: number[][] | null = []
  // Iterate through all end points:
  // First p1 of curve 1 & 2, then p2 of curve 1 & 2.
  for (let i = 0; i < 4 && pairs.length < 2; i++) {
    const i1 = i & 1 // 0, 1, 0, 1
    const i2 = i1 ^ 1 // 1, 0, 1, 0
    const t1 = i >> 1 // 0, 0, 1, 1
    const t2 = getCurveTimeOfCoordinates(
      v[i1],
      v[i2][t1 ? 6 : 0],
      v[i2][t1 ? 7 : 1],
      geometricEpsilon
    )
    if (t2 != null) {
      const pair = i1 ? [t1, t2] : [t2, t1]
      // Filter out tiny overlaps:
      if (
        !pairs.length || (
          abs(pair[0] - pairs[0][0]) > CURVETIME_EPSILON &&
          abs(pair[1] - pairs[0][1]) > CURVETIME_EPSILON
        )
      ) {
        pairs.push(pair)
      }
    }
    // We checked 3 points but found no match, curves can't overlap.
    if (i > 2 && !pairs.length) break
  }
  if (pairs.length !== 2) {
    pairs = null
  } else if (!straightBoth) {
    // Straight pairs don't need further checks. If we found 2 pairs,
    // the end points on v1 & v2 should be the same.
    const o1 = getCurvePart(v1, pairs[0][0], pairs[1][0])
    const o2 = getCurvePart(v2, pairs[0][1], pairs[1][1])
    // Check if handles of the overlapping curves are the same too.
    if (
      abs(o2[2] - o1[2]) > geometricEpsilon ||
      abs(o2[3] - o1[3]) > geometricEpsilon ||
      abs(o2[4] - o1[4]) > geometricEpsilon ||
      abs(o2[5] - o1[5]) > geometricEpsilon
    ) {
      pairs = null
    }
  }
  return pairs
}

// Adds the intersection of the two curves at their times, unless it is the
// end that neighboring curves share, and returns whether it did. With
// `flip`, the times are those of the second curve and the first:
function addLocation(
  pair: Pair,
  time1: number | null,
  time2: number | null,
  flip?: boolean
): boolean {
  const t1 = flip ? time2 : time1
  const t2 = flip ? time1 : time2
  const { sharesStart, sharesEnd } = pair
  const tMin = CURVETIME_EPSILON
  const tMax = 1 - tMin
  // Where the start of the first curve connects to the end of the second,
  // the start is excluded on the first and the end on the second, and the
  // other way around where its end connects to the start of the second:
  const isValid = (
    t1 !== null &&
    t1 >= (sharesStart ? tMin : 0) &&
    t1 <= (sharesEnd ? tMax : 1) &&
    t2 !== null &&
    t2 >= (sharesEnd ? tMin : 0) &&
    t2 <= (sharesStart ? tMax : 1) &&
    !(sharesStart && isSharedEnd(pair, t1, t2, 0)) &&
    !(sharesEnd && isSharedEnd(pair, t1, t2, 6))
  )
  if (isValid) {
    pair.intersections.push([t1, t2])
  }
  return isValid
}

// Checks whether the curves meet at the times as part of the end that they
// share, the start or the end of the first one by its index. The times alone
// don't tell: Without a handle there, a curve stays close to its end over a
// long stretch of them, as getCurveTimeOf() explains. And curves that leave a
// cusp in the same direction stay together within rounding all the way from
// it, so that the point halfway there on the first one lies on the second
// one too, before its time:
function isSharedEnd(
  { v1, v2 }: Pair,
  t1: number,
  t2: number,
  index: number
): boolean {
  const end = new Point(v1[index], v1[index + 1])
  const magnitude = max(abs(end.x), abs(end.y))
  const epsilon = getEpsilon(magnitude, GEOMETRIC_EPSILON)
  if (
    getCurvePoint(v1, t1).isClose(end, epsilon) &&
    getCurvePoint(v2, t2).isClose(end, epsilon)
  ) {
    return true
  } else {
    const t = getCurveTimeOf(
      v2,
      getCurvePoint(v1, (t1 + (index ? 1 : 0)) / 2),
      getEpsilon(magnitude)
    )
    return t !== null && (index ? t <= t2 : t >= t2)
  }
}

// The limits of fat-line clipping: the calls for a pair of curves, the depth
// of their recursion, and the part of a curve that clipping may leave before
// the curves are subdivided instead:
const maxCalls = 4096
const maxRecursion = 40
const maxClipped = 0.8
// Use an epsilon smaller than CURVETIME_EPSILON to compare curve-time
// parameters in fat-line clipping code.
const fatLineEpsilon = 1e-9
// The length under which a piece is located as a point, and the resolution
// of the distances from the fat line, both of the largest coordinate:
const pointEpsilon = 64 * MACHINE_EPSILON
const distanceEpsilon = 4 * MACHINE_EPSILON

function addCurveIntersections(
  v1: CurveValues,
  v2: CurveValues,
  pair: Pair,
  flip: boolean,
  recursion: number,
  tMin: number,
  tMax: number,
  uMin: number,
  uMax: number
) {
  // Avoid deeper recursion, by counting the total amount of recursions,
  // as well as the total amount of calls, to avoid massive call-trees as
  // suggested by @iconexperience in #904#issuecomment-225283430.
  // See also: #565 #899 #1074
  if (++pair.calls >= maxCalls || ++recursion >= maxRecursion) return
  const { tolerance } = pair
  // A piece of the second curve only a few units in the last place of its
  // coordinates long has no direction left to clip the first one with, as
  // the rounding of its ends turns it. Locate it on the first one as a point:
  const dx = v2[6] - v2[0]
  const dy = v2[7] - v2[1]
  const magnitude = max(
    abs(v2[0]), abs(v2[1]), abs(v2[6]), abs(v2[7])
  )
  if (hypot(dx, dy) < pointEpsilon * magnitude) {
    const t = getCurveTimeOf(v1, getCurvePoint(v2, 0.5))
    if (t !== null) {
      addLocation(pair, tMin + (tMax - tMin) * t, (uMin + uMax) / 2, flip)
    }
    return
  }
  // Let P be the first curve and Q be the second
  const q0x = v2[0]
  const q0y = v2[1]
  const q3x = v2[6]
  const q3y = v2[7]
  const { getSignedDistance } = Line
  // The fat line of Q: its baseline through the ends, and the distances of
  // its handles from it, between which the curve lies:
  const d1 = getSignedDistance(q0x, q0y, q3x, q3y, v2[2], v2[3])
  const d2 = getSignedDistance(q0x, q0y, q3x, q3y, v2[4], v2[5])
  const factor = d1 * d2 > 0 ? 3 / 4 : 4 / 9
  const dMin = factor * min(0, d1, d2)
  const dMax = factor * max(0, d1, d2)
  // Calculate non-parametric bezier curve D(ti, di(t)):
  // - di(t) is the distance of P from baseline l of the fat-line
  // - ti is equally spaced in [0, 1]
  const dp0 = getSignedDistance(q0x, q0y, q3x, q3y, v1[0], v1[1])
  const dp1 = getSignedDistance(q0x, q0y, q3x, q3y, v1[2], v1[3])
  const dp2 = getSignedDistance(q0x, q0y, q3x, q3y, v1[4], v1[5])
  const dp3 = getSignedDistance(q0x, q0y, q3x, q3y, v1[6], v1[7])
  // Get the top and bottom parts of the convex-hull
  const [top, bottom] = getConvexHull(dp0, dp1, dp2, dp3)
  // Where both pieces converge on a crossing from one side, the first one
  // ends on the fat line, and misses it by the rounding of its distances.
  // So only a piece further away than their resolution has no intersection:
  const resolution = distanceEpsilon * magnitude
  const clip = (top: number[][], bottom: number[][]) => (
    clipConvexHull(top, bottom, dMin, dMax) ??
    clipConvexHull(top, bottom, dMin - resolution, dMax + resolution)
  )
  // Stop iteration if all points and control points are collinear, or if
  // clipping the convex-hull with dMin and dMax leaves no intersections:
  const isCollinear = (
    d1 === 0 &&
    d2 === 0 &&
    dp0 === 0 &&
    dp1 === 0 &&
    dp2 === 0 &&
    dp3 === 0
  )
  const tMinClip = isCollinear ? null : clip(top, bottom)
  const tMaxClip =
    tMinClip === null ? null : clip(top.reverse(), bottom.reverse())
  if (tMinClip === null || tMaxClip === null) return
  // The clipped times are within (0, 1) of this piece of v1: map them back
  // to v1's range:
  let tMinNew = tMin + (tMax - tMin) * tMinClip
  let tMaxNew = tMin + (tMax - tMin) * tMaxClip
  if (max(uMax - uMin, tMaxNew - tMinNew) < fatLineEpsilon) {
    // The intersection is isolated precisely enough:
    const t = (tMinNew + tMaxNew) / 2
    const u = (uMin + uMax) / 2
    addLocation(pair, t, u, flip)
  } else {
    // Apply the result of the clipping to curve 1:
    v1 = getCurvePart(v1, tMinClip, tMaxClip)
    const uDiff = uMax - uMin
    if (tMaxClip - tMinClip > maxClipped) {
      // With a tolerance, crossings within it of the shared end of
      // neighboring curves merge into it: cut off the parts of both
      // pieces within it by arc length, and clip the rest again.
      // Otherwise, find the intersections of the pieces where
      // clipping stalls through the implicit form of v2, unless they
      // both lie on the same implicit curve, as parts of one curve:
      // At the end of the first piece, or at its start:
      const atEnd = (
        tolerance &&
        tMaxNew === 1 &&
        uMin === 0 &&
        (flip ? pair.sharesStart : pair.sharesEnd)
      )
      const atStart = (
        tolerance &&
        !atEnd &&
        tMinNew === 0 &&
        uMax === 1 &&
        (flip ? pair.sharesEnd : pair.sharesStart)
      )
      if (atEnd || atStart) {
        const offset = atEnd ? tolerance : -tolerance
        const s1 = getCurveTimeAt(v1, -offset)
        const s2 = getCurveTimeAt(v2, offset)
        // Pieces shorter than the tolerance have nothing left:
        if (s1 !== null && s2 !== null) {
          const t = tMinNew + (tMaxNew - tMinNew) * s1
          const u = uMin + (uMax - uMin) * s2
          if (atEnd) {
            v1 = getCurvePart(v1, 0, s1)
            v2 = getCurvePart(v2, s2, 1)
            tMaxNew = t
            uMin = u
          } else {
            v1 = getCurvePart(v1, s1, 1)
            v2 = getCurvePart(v2, 0, s2)
            tMinNew = t
            uMax = u
          }
          addCurveIntersections(
            v1, v2, pair, flip,
            recursion, tMinNew, tMaxNew, uMin, uMax
          )
        }
      } else if (!(
        tolerance &&
        addImplicitIntersections(
          v1, v2, pair, flip,
          tMinNew, tMaxNew, uMin, uMax
        )
      )) {
        // Subdivide the curve that has converged the least:
        if (tMaxNew - tMinNew > uDiff) {
          const parts = subdivideCurve(v1, 0.5)
          const t = (tMinNew + tMaxNew) / 2
          addCurveIntersections(
            v2, parts[0], pair, !flip,
            recursion, uMin, uMax, tMinNew, t
          )
          addCurveIntersections(
            v2, parts[1], pair, !flip,
            recursion, uMin, uMax, t, tMaxNew
          )
        } else {
          const parts = subdivideCurve(v2, 0.5)
          const u = (uMin + uMax) / 2
          addCurveIntersections(
            parts[0], v1, pair, !flip,
            recursion, uMin, u, tMinNew, tMaxNew
          )
          addCurveIntersections(
            parts[1], v1, pair, !flip,
            recursion, u, uMax, tMinNew, tMaxNew
          )
        }
      }
    } else {
      // Also clip again at uDiff === 0, which prevents the regression of
      // #1638, for reasons not yet understood:
      if (uDiff === 0 || uDiff >= fatLineEpsilon) {
        addCurveIntersections(
          v2, v1, pair, !flip,
          recursion, uMin, uMax, tMinNew, tMaxNew
        )
      } else {
        // The interval on the other curve is tight enough already: keep
        // clipping this one:
        addCurveIntersections(
          v1, v2, pair, flip,
          recursion, tMinNew, tMaxNew, uMin, uMax
        )
      }
    }
  }
}

// Adds the intersections of the piece v1 with the piece v2 as the roots of
// the implicit form of v2, f(x, y) = 0, along v1: f(v1(t)) is a polynomial
// in Bernstein form, of degree 9, or 6 if v2 is a quadratic curve. Its
// roots are isolated by subdivision, and where the curves are within the
// tolerance of each other along a part of v1 shorter than it, the part
// counts as one intersection. The implicit curve extends beyond v2, so
// only roots on v2 itself are kept. Return false if f(v1(t)) vanishes,
// as both lie on the same implicit curve, or if its errors leave more
// roots than its degree allows. See: Sederberg T. - "Computer
// Aided Geometric Design", chapter 17 on implicitization.
function addImplicitIntersections(
  v1: CurveValues,
  v2: CurveValues,
  pair: Pair,
  flip: boolean,
  tMin: number,
  tMax: number,
  uMin: number,
  uMax: number
): boolean {
  // Only called with a tolerance, see addCurveIntersections():
  const tolerance = pair.tolerance!
  const x0 = v2[0]
  const y0 = v2[1]
  let size = 0
  for (let i = 0; i < 8; i += 2) {
    size = max(
      size,
      abs(v1[i] - x0),
      abs(v1[i + 1] - y0),
      abs(v2[i] - x0),
      abs(v2[i + 1] - y0)
    )
  }
  if (size) {
    // Work in coordinates relative to v2's start and size, to keep the
    // coefficients of the polynomial in the order of 1. The implicit
    // form of a cubic that is a quadratic vanishes, so use the
    // quadratic's when it is within the tolerance: their distance is
    // at most 4/27 of the cubic's third difference.
    const p = getLocalPoints(v1, x0, y0, size)
    const q = getLocalPoints(v2, x0, y0, size)
    const dx = v2[6] - 3 * (v2[4] - v2[2]) - x0
    const dy = v2[7] - 3 * (v2[5] - v2[3]) - y0
    const isQuadratic = (
      4 / 27 * sqrt(dx * dx + dy * dy) <=
      tolerance
    )
    const polynomial = isQuadratic
      ? getQuadraticImplicit(p, [q[0], getQuadraticHandle(q), q[3]])
      : getCubicImplicit(p, q)
    const roots: number[] = []
    let speed = 0
    // The width in curve time along which v1 moves less than the
    // tolerance, from a bound of its speed:
    for (let i = 0; i < 6; i += 2) {
      speed = max(
        speed,
        3 *
        sqrt((v1[i + 2] - v1[i]) ** 2 + (v1[i + 3] - v1[i + 1]) ** 2)
      )
    }
    if (
      polynomial.coefficients.every(
        (coefficient, i) => abs(coefficient) <= polynomial.errors[i]
      )
    ) {
      return false
    }
    const count = solveBernstein(
      polynomial.coefficients,
      polynomial.errors,
      roots,
      speed ? tolerance / speed : 1
    )
    // More roots than its degree mean that the errors swamp the
    // polynomial, e.g. for a piece of v2 much shorter than v1:
    if (count >= polynomial.coefficients.length) return false
    for (let i = 0; i < count; i++) {
      let t = roots[i]
      let u = getCurveTimeOf(v2, getCurvePoint(v1, t), tolerance)
      if (u !== null) {
        t = tMin + (tMax - tMin) * t
        u = uMin + (uMax - uMin) * u
        addLocation(pair, t, u, flip)
      }
    }
    return true
  }
  return false
}

// The polynomials below carry a bound of the rounding error of each of
// their coefficients, accumulated through each operation: the errors of
// the operands, plus the rounding of the result, u * |result|.

type LocalPoint = { x: number; y: number; ex: number; ey: number }
type Polynomial = { coefficients: number[]; errors: number[] }

function getLocalPoints(
  v: CurveValues,
  x0: number,
  y0: number,
  size: number
): LocalPoint[] {
  const u = MACHINE_EPSILON
  const points: LocalPoint[] = []
  for (let i = 0; i < 8; i += 2) {
    const x = (v[i] - x0) / size
    const y = (v[i + 1] - y0) / size
    // A subtraction and a division:
    points.push({
      x,
      y,
      ex: 2 * u * abs(x),
      ey: 2 * u * abs(y)
    })
  }
  return points
}

// Returns the error of the product a * b, from the errors of its factors:
function getProductError(a: number, ea: number, b: number, eb: number): number {
  return (
    abs(a) * eb +
    abs(b) * ea +
    ea * eb +
    MACHINE_EPSILON * abs(a * b)
  )
}

// Returns the linear factors of the implicit forms, l(i, j)(x, y), as
// polynomials along the cubic p in Bernstein form, which as they are linear in
// x and y have the factors at the control points of p as their coefficients:
function getLinearFactor(
  p: LocalPoint[],
  q: LocalPoint[],
  i: number,
  j: number,
  factor: number
): Polynomial {
  const u = MACHINE_EPSILON
  const coefficients: number[] = []
  const errors: number[] = []
  for (let k = 0; k < 4; k++) {
    const r = p[k]
    const dx1 = q[i].x - r.x
    const dy1 = q[j].y - r.y
    const dx2 = q[j].x - r.x
    const dy2 = q[i].y - r.y
    const error1 = getProductError(
      dx1,
      q[i].ex + r.ex + u * abs(dx1),
      dy1,
      q[j].ey + r.ey + u * abs(dy1)
    )
    const error2 = getProductError(
      dx2,
      q[j].ex + r.ex + u * abs(dx2),
      dy2,
      q[i].ey + r.ey + u * abs(dy2)
    )
    const difference = dx1 * dy1 - dx2 * dy2
    const value = factor * difference
    coefficients.push(value)
    errors.push(
      factor * (error1 + error2 + u * abs(difference)) +
      u * abs(value)
    )
  }
  return { coefficients, errors }
}

// The binomial coefficients up to the degree of the cubic implicit form:
const binomials = [[1]]
for (let i = 1; i <= 9; i++) {
  const row = [1]
  for (let j = 1; j < i; j++) {
    row.push(binomials[i - 1][j - 1] + binomials[i - 1][j])
  }
  row.push(1)
  binomials.push(row)
}

// Multiplies polynomials in Bernstein form:
function multiply(a: Polynomial, b: Polynomial): Polynomial {
  const u = MACHINE_EPSILON
  const m = a.coefficients.length - 1
  const n = b.coefficients.length - 1
  const coefficients: number[] = []
  const errors: number[] = []
  for (let k = 0; k <= m + n; k++) {
    let sum = 0
    let error = 0
    for (let i = max(0, k - n), l = min(m, k); i <= l; i++) {
      const factor = (
        binomials[m][i] *
        binomials[n][k - i] /
        binomials[m + n][k]
      )
      const a1 = a.coefficients[i]
      const b1 = b.coefficients[k - i]
      const term = factor * (a1 * b1)
      sum += term
      // The factor's division, its product, and the sum:
      error += (
        factor * getProductError(a1, a.errors[i], b1, b.errors[k - i]) +
        u * (2 * abs(term) + abs(sum))
      )
    }
    coefficients.push(sum)
    errors.push(error)
  }
  return { coefficients, errors }
}

function add(a: Polynomial, b: Polynomial, sign: number): Polynomial {
  const coefficients: number[] = []
  const errors: number[] = []
  for (let i = 0; i < a.coefficients.length; i++) {
    const sum = a.coefficients[i] + sign * b.coefficients[i]
    coefficients.push(sum)
    errors.push(
      a.errors[i] +
      b.errors[i] +
      MACHINE_EPSILON * abs(sum)
    )
  }
  return { coefficients, errors }
}

function getCubicImplicit(p: LocalPoint[], q: LocalPoint[]): Polynomial {
  // f(x, y) = | l32  l31        l30 |
  //           | l31  l30 + l21  l20 |
  //           | l30  l20        l10 |
  const l32 = getLinearFactor(p, q, 3, 2, 1 * 3)
  const l31 = getLinearFactor(p, q, 3, 1, 1 * 3)
  const l30 = getLinearFactor(p, q, 3, 0, 1 * 1)
  const l21 = getLinearFactor(p, q, 2, 1, 3 * 3)
  const l20 = getLinearFactor(p, q, 2, 0, 3 * 1)
  const l10 = getLinearFactor(p, q, 1, 0, 3 * 1)
  const m = add(l30, l21, 1)
  return add(
    add(
      multiply(l32, add(multiply(m, l10), multiply(l20, l20), -1)),
      multiply(l31, add(multiply(l31, l10), multiply(l20, l30), -1)),
      -1
    ),
    multiply(l30, add(multiply(l31, l20), multiply(m, l30), -1)),
    1
  )
}

// Returns the handle of a cubic that is a quadratic, (3 * q1 - q0) / 2:
function getQuadraticHandle(q: LocalPoint[]): LocalPoint {
  const u = MACHINE_EPSILON
  const x = (3 * q[1].x - q[0].x) / 2
  const y = (3 * q[1].y - q[0].y) / 2
  return {
    x,
    y,
    ex: (3 * q[1].ex + q[0].ex) / 2 + 2 * u * abs(x),
    ey: (3 * q[1].ey + q[0].ey) / 2 + 2 * u * abs(y)
  }
}

function getQuadraticImplicit(p: LocalPoint[], q: LocalPoint[]): Polynomial {
  // f(x, y) = | l21  l20 |
  //           | l20  l10 |
  const l21 = getLinearFactor(p, q, 2, 1, 1 * 2)
  const l20 = getLinearFactor(p, q, 2, 0, 1 * 1)
  const l10 = getLinearFactor(p, q, 1, 0, 2 * 1)
  return add(multiply(l21, l10), multiply(l20, l20), -1)
}

// Returns the convex hull of the non-parametric curve D(ti, di(t)), with the ti
// at [0, 1/3, 2/3, 1] for [dq0, dq1, dq2, dq3]. As its control points are
// sorted along x already, the hull is easy to find. It has two parts, in a
// space where y grows upwards: the top above the line through the ends of the
// curve, and the bottom below it:
function getConvexHull(
  dq0: number,
  dq1: number,
  dq2: number,
  dq3: number
): number[][][] {
  const p0 = [0, dq0]
  const p1 = [1 / 3, dq1]
  const p2 = [2 / 3, dq2]
  const p3 = [1, dq3]
  // The signed vertical distances of p1 and p2 from the line [p0, p3]:
  const distance1 = dq1 - (2 * dq0 + dq3) / 3
  const distance2 = dq2 - (dq0 + 2 * dq3) / 3
  let hull: number[][][]
  if (distance1 * distance2 < 0) {
    // p1 and p2 lie on opposite sides of [p0, p3], so the hull is a
    // quadrilateral without it. Put p1 on top, the end reverses if wrong:
    hull = [[p0, p1, p3], [p0, p2, p3]]
  } else {
    // p1 and p2 lie on the same side of [p0, p3], so it is part of the hull,
    // which is a triangle if one of them is at most half as far from it as
    // the other:
    const abs1 = abs(distance1)
    const abs2 = abs(distance2)
    hull = [
      // If both distances are 0, both handles lie on [p0, p3]. Otherwise
      // drop whichever handle is at most half as far from it as the other:
      !abs1 && !abs2
        ? [p0, p3]
        : abs1 >= 2 * abs2
          ? [p0, p1, p3]
          : abs2 >= 2 * abs1
            ? [p0, p2, p3]
            : // The hull is a quadrilateral, with all lines in order:
              [p0, p1, p2, p3],
      [p0, p3]
    ]
  }
  // Reverse the parts if p1 lies below the line, or on it and p2 below:
  return (distance1 || distance2) < 0 ? hull.reverse() : hull
}

// Clips the convex-hull, returning the curve-time where it enters the range
// between dMin and dMax, or null if it doesn't:
function clipConvexHull(
  hullTop: number[][],
  hullBottom: number[][],
  dMin: number,
  dMax: number
): number | null {
  if (hullTop[0][1] < dMin) {
    // Left of hull is below dMin, walk through the hull until it
    // enters the region between dMin and dMax
    return clipConvexHullPart(hullTop, true, dMin)
  } else if (hullBottom[0][1] > dMax) {
    // Left of hull is above dMax, walk through the hull until it
    // enters the region between dMin and dMax
    return clipConvexHullPart(hullBottom, false, dMax)
  } else {
    // Left of hull is between dMin and dMax, no clipping possible
    return hullTop[0][0]
  }
}

function clipConvexHullPart(
  part: number[][],
  top: boolean,
  threshold: number
): number | null {
  let px = part[0][0]
  let py = part[0][1]
  for (let i = 1, l = part.length; i < l; i++) {
    const qx = part[i][0]
    const qy = part[i][1]
    if (top ? qy >= threshold : qy <= threshold) {
      return qy === threshold
        ? qx
        : px + (threshold - py) * (qx - px) / (qy - py)
    }
    px = qx
    py = qy
  }
  // All points of hull are above / below the threshold
  return null
}

// Rotates the curve and line so that the line is on the X axis, and solves the
// implicit equations for the X axis and the curve:
function getCurveLineIntersections(
  v: CurveValues,
  px: number,
  py: number,
  vx: number,
  vy: number
): number[] {
  if (isZero(vx) && isZero(vy)) {
    // Handle special case of a line with no direction as a point,
    // and check if it is on the curve.
    const t = getCurveTimeOfCoordinates(v, px, py)
    return t === null ? [] : [t]
  }
  // Rotate the curve so that the line runs along the x-axis:
  const angle = atan2(-vy, vx)
  const s = sin(angle)
  const c = cos(angle)
  const rotated: CurveValues = [0, 0, 0, 0, 0, 0, 0, 0]
  const roots: number[] = []
  for (let i = 0; i < 8; i += 2) {
    const x = v[i] - px
    const y = v[i + 1] - py
    rotated[i] = x * c - y * s
    rotated[i + 1] = x * s + y * c
  }
  // Solve it for y = 0. We need to include t = 0, 1 and let addLocation()
  // do the filtering, to catch important edge cases.
  solveCurve(rotated, 1, 0, roots, 0, 1)
  // The ends of the curve are on the line if their rotated y is about 0,
  // even when the rounding of the rotation keeps solveCubic() from
  // finding them, e.g. as double roots at a zero-length handle (#1848):
  if (abs(rotated[1]) < GEOMETRIC_EPSILON) {
    roots.push(0)
  }
  if (abs(rotated[7]) < GEOMETRIC_EPSILON) {
    roots.push(1)
  }
  return roots
}

function addCurveLineIntersections(
  v1: CurveValues,
  v2: CurveValues,
  pair: Pair,
  flip: boolean,
  tolerance?: number
) {
  // addCurveLineIntersections() is called so that v1 is always the curve
  // and v2 the line. flip indicates whether the curves need to be flipped
  // in the call to addLocation().
  const x1 = v2[0]
  const y1 = v2[1]
  const x2 = v2[6]
  const y2 = v2[7]
  const roots = getCurveLineIntersections(v1, x1, y1, x2 - x1, y2 - y1)
  for (const t1 of roots) {
    // For each found solution on the rotated curve, get the point on
    // the real curve and with that the location on the line.
    const p1 = getCurvePoint(v1, t1)
    const t2 = getCurveTimeOfCoordinates(v2, p1.x, p1.y, tolerance)
    if (t2 !== null) {
      addLocation(pair, t1, t2, flip)
    }
  }
}

function addLineIntersection(
  v1: CurveValues,
  v2: CurveValues,
  pair: Pair,
  tolerance?: number
): boolean {
  const point = Line.intersect(
    v1[0], v1[1], v1[6], v1[7],
    v2[0], v2[1], v2[6], v2[7]
  )
  return (
    !!point &&
    addLocation(
      pair,
      getCurveTimeOf(v1, point, tolerance),
      getCurveTimeOf(v2, point, tolerance)
    )
  )
}

// Checks whether the two sequences of curves describe the same geometry, also
// when they start at different places or are split into curves differently, see
// PathItem#compare():
export function compareCurves(
  curves1: CurveValues[],
  curves2: CurveValues[]
): boolean {
  const length1 = curves1.length
  const length2 = curves2.length
  if (!length1 || !length2) {
    // If one path defines curves and the other doesn't, we can't have
    // matching geometries.
    return length1 === length2
  }
  let v1: CurveValues | null = curves1[0]
  let v2: CurveValues | undefined
  let overlaps: number[][] | null
  let index1 = 0
  // Until the first overlap on curves2 is found:
  let index2 = -1
  let end1 = 0
  let end2 = 0
  // First, loop through curves2, looking for the start of the overlapping
  // sequence with curves1[0].
  for (let i = 0; i < length2; i++) {
    overlaps = getCurveOverlaps(v1, curves2[i])
    if (overlaps) {
      // If the overlap doesn't start at the beginning of v2, then it
      // can only be a partial overlap with curves2[0], and the start
      // will be at curves2[length2 - 1]:
      index2 = !i && overlaps[0][0] > 0 ? length2 - 1 : i
      // Set end2 to the start of the first overlap on curves2, so
      // connection checks further down can work.
      end2 = overlaps[0][1]
      break
    }
  }
  // Loop through both curve arrays, find their overlaps, verify that
  // they keep joining, and see if we end back at the start on both paths.
  v2 = curves2[index2]
  let start2: number[] | null = null
  while (v1 && v2) {
    overlaps = getCurveOverlaps(v1, v2)
    if (overlaps) {
      // Check that the overlaps join on curves1:
      const t1 = overlaps[0][0]
      if (abs(t1 - end1) < CURVETIME_EPSILON) {
        end1 = overlaps[1][0]
        if (end1 === 1) {
          // Skip to the next curve if we're at the end of the
          // current, and set v1 to null if at the end of curves1.
          v1 = ++index1 < length1 ? curves1[index1] : null
          end1 = 0
        }
        // Check that the overlaps join on curves2:
        const t2 = overlaps[0][1]
        if (abs(t2 - end2) < CURVETIME_EPSILON) {
          if (!start2) {
            start2 = [index2, t2]
          }
          end2 = overlaps[1][1]
          if (end2 === 1) {
            // Wrap index2 around the end on curves2:
            if (++index2 >= length2) {
              index2 = 0
            }
            v2 = curves2[index2]
            end2 = 0
          }
          if (!v1) {
            // We're done with curves1. If we're not back at the
            // start on curve2, the two paths are not identical.
            return start2[0] === index2 && start2[1] === end2
          }
          continue
        }
      }
    }
    break
  }
  return false
}
