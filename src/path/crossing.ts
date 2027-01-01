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
  CompoundPath,
  Curve,
  classifyCurve,
  getCurveLength,
  getCurvePeaks,
  getCurvePoint,
  getCurveTangent,
  getCurveValues
} from '../internal.ts'
import type { CurveLocation } from './CurveLocation.ts'
import type { Path } from './Path.ts'
import type { PathItem } from './PathItem.ts'

// The part of a curve's length to step away from an intersection by, where
// the curve has no loops, cusps, inflections or peaks. By trial & error, 1/32
// was determined to work well:
const lengthFraction = 1 / 32

const { min } = Math

// NOTE: Documentation is in CurveLocation#isCrossing()
export function isCrossing(location: CurveLocation): boolean {
  // Implementation loosely based on work by Andy Finnell:
  // http://losingfight.com/blog/2011/07/09/how-to-implement-boolean-operations-on-bezier-paths-part-3/
  // https://bitbucket.org/andyfinnell/vectorboolean
  const intersection = location._intersection
  if (!intersection) return false
  const t1 = location.time
  const t2 = intersection.time
  const tMin = CURVETIME_EPSILON
  const tMax = 1 - tMin
  // t*Inside specifies if the found intersection is inside the curve.
  const t1Inside = t1 >= tMin && t1 <= tMax
  const t2Inside = t2 >= tMin && t2 <= tMax
  // If the intersection is in the middle of both paths, it is either a
  // tangent or a crossing, no need for the detailed corner check below:
  if (t1Inside && t2Inside) return !location.isTouching()
  // Get the references to the 4 curves involved in the intersection:
  // - c1 & c2 are the curves on the first intersecting path, left and
  //   right of the intersection.
  // - c3 & c4 are the same for the second intersecting path.
  // - If the intersection is in the middle of the curve (t*Inside), then
  //   both values point to the same curve, and the curve-time is to be
  //   handled accordingly further down.
  // - If t1 / t2 are at the end, step to the next curve. Open paths have
  //   no previous and next curves at their ends.
  // - Compare them where they meet, through the matrices of their paths.
  const curve1 = location.curve!
  const curve2 = intersection.curve!
  const c1 = getPlacedCurve(t1 < tMin ? curve1.previous : curve1)
  const c2 = getPlacedCurve(t1 > tMax ? curve1.next : curve1)
  const c3 = getPlacedCurve(t2 < tMin ? curve2.previous : curve2, curve1)
  const c4 = getPlacedCurve(t2 > tMax ? curve2.next : curve2, curve1)
  if (!c1 || !c2 || !c3 || !c4) return false

  // Calculate unambiguous angles for all 4 tangents at the intersection:
  // - If the intersection is inside a curve (t1 / t2Inside), the tangent
  //   at t1 / t2 is unambiguous, because the curve is continuous.
  // - If the intersection is on a segment, step away at equal offsets on
  //   each curve, to calculate unambiguous angles. The vector from the
  //   intersection to this new location is used to determine the angle.

  const offsets: number[] = []

  function addOffsets(curve: Curve, end: boolean) {
    // Find the largest offset of unambiguous direction on the curve,
    // taking their loops, cusps, inflections, and "peaks" into account.
    const v = curve.values
    const roots = classifyCurve(v).roots ?? getCurvePeaks(v)
    const count = roots.length
    const offset = getCurveLength(
      v,
      end && count ? roots.at(-1)! : 0,
      !end && count ? roots[0] : 1
    )
    // When no root was found, the full length was calculated. Use a
    // fraction of it:
    offsets.push(count ? offset : offset * lengthFraction)
  }

  function isInRange(angle: number, from: number, to: number) {
    return from < to
      ? angle > from && angle < to
      : // from > to: the range wraps around -180 / 180 degrees
        angle > from || angle < to
  }

  if (!t1Inside) {
    addOffsets(c1, true)
    addOffsets(c2, false)
  }
  if (!t2Inside) {
    addOffsets(c3, true)
    addOffsets(c4, false)
  }
  const point = getCurvePoint(getPlacedCurve(curve1).values, t1)
  // The shared unambiguous offset is the shortest one on all curves:
  const offset = min(...offsets)
  // The offset is within all four curves, so they have points there:
  const v2 = t1Inside
    ? getCurveTangent(c2.values, t1)
    : c2.getPointAt(offset)!.subtract(point)
  const v1 = t1Inside ? v2.negate() : c1.getPointAt(-offset)!.subtract(point)
  const v4 = t2Inside
    ? getCurveTangent(c4.values, t2)
    : c4.getPointAt(offset)!.subtract(point)
  const v3 = t2Inside ? v4.negate() : c3.getPointAt(-offset)!.subtract(point)
  const a1 = v1.angle
  const a2 = v2.angle
  const a3 = v3.angle
  const a4 = v4.angle
  // Count how many times curve2 angles appear between the curve1 angles.
  // If each pair of angles split the other two, then the edges cross.
  // Use t1Inside to decide which angle pair to check against.
  // If t1 is inside the curve, check against a3 & a4, otherwise a1 & a2.
  return t1Inside
    ? (isInRange(a1, a3, a4) !== isInRange(a2, a3, a4)) &&
      (isInRange(a1, a4, a3) !== isInRange(a2, a4, a3))
    : (isInRange(a3, a1, a2) !== isInRange(a4, a1, a2)) &&
      (isInRange(a3, a2, a1) !== isInRange(a4, a2, a1))
}

// Returns the curve in the coordinates of the parent of its path item, or of
// that of the other curve if there is one, where the curves of intersections
// meet: the curve itself, unless there are matrices to apply.
export function getPlacedCurve<T extends Curve | null>(
  curve: T,
  other?: Curve
): Curve | T {
  const getItem = (path: Path | null | undefined): PathItem | null => {
    const parent = path?._parent
    return parent instanceof CompoundPath ? parent : (path ?? null)
  }

  const path = curve?._path
  const item = getItem(path)
  const otherItem = getItem(other?._path)
  const itemMatrix = otherItem ? item?._getMatrixIn(otherItem) : item?._matrix
  const matrix = (
    path &&
    item?._getChildMatrix(path, itemMatrix)?._orNullIfIdentity()
  )
  return curve && matrix
    ? new Curve(getCurveValues(curve._segment1, curve._segment2, matrix))
    : curve
}
