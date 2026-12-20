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

// An Algorithm for Automatically Fitting Digitized Curves
// by Philip J. Schneider
// from "Graphics Gems", Academic Press, 1990
// Modifications and optimizations of original algorithm by Jürg Lehni.

import { EPSILON, isMachineZero } from '../util/numerical.ts'
import { getRange } from './smooth.ts'
import type { SegmentValues } from './path.ts'

const { abs, floor, max, sqrt } = Math

type Vector = number[]

const add = ([x1, y1]: Vector, [x2, y2]: Vector) => [x1 + x2, y1 + y2]
const subtract = ([x1, y1]: Vector, [x2, y2]: Vector) => [x1 - x2, y1 - y2]
const multiply = ([x, y]: Vector, f: number) => [x * f, y * f]
const dot = ([x1, y1]: Vector, [x2, y2]: Vector) => x1 * x2 + y1 * y2
const getDistance = ([x1, y1]: Vector, [x2, y2]: Vector) =>
  sqrt((x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1))
// Returns the vector scaled to the length, or the zero vector where it has
// none:
const normalize = (vector: Vector, length: number) => {
  const current = sqrt(vector[0] * vector[0] + vector[1] * vector[1])
  return multiply(vector, current !== 0 ? length / current : 0)
}

/**
 * Fits curves to the points, within the tolerance, as segments with their
 * handles. The tangents, where given, point from the first and the last point
 * into the curves, as their handles do.
 */
export function fitCurves(
  points: Vector[],
  closed: boolean,
  tolerance: number,
  tangent1?: Vector,
  tangent2?: Vector
): SegmentValues[] {
  // Leave out adjacent duplicates:
  const list: Vector[] = []
  for (const point of points) {
    const previous = list.at(-1)
    if (!previous || previous[0] !== point[0] || previous[1] !== point[1]) {
      list.push(point)
    }
  }
  if (!list.length) {
    return []
  }
  // Closed paths are fitted with their first and last points duplicated:
  const wrap = closed && list.length > 1
  if (wrap) {
    list.unshift(list.at(-1)!)
    list.push(list[1])
  }
  const { length } = list
  const segments: SegmentValues[] = [[list[0], [0, 0], [0, 0]]]
  if (length > 1) {
    fitCubic(
      list,
      segments,
      tolerance,
      0,
      length - 1,
      tangent1 ?? subtract(list[1], list[0]),
      tangent2 ?? subtract(list[length - 2], list[length - 1])
    )
    if (wrap) {
      segments.shift()
      segments.pop()
    }
  }
  return segments
}

// How often fitCubic() reparameterizes the points at most before it splits
// them, and the default tolerance of fitRange():
const maxReparameterizations = 4
const defaultTolerance = 2.5

// Fits a cubic curve to the points from first to last, and splits them where
// it can't, recursively:
function fitCubic(
  points: Vector[],
  segments: SegmentValues[],
  tolerance: number,
  first: number,
  last: number,
  tangent1: Vector,
  tangent2: Vector
) {
  // Two points need no fitting: put the handles a third of their distance
  // out along the tangents:
  if (last - first === 1) {
    const point1 = points[first]
    const point2 = points[last]
    const distance = getDistance(point1, point2) / 3
    addCurve(segments, [
      point1,
      add(point1, normalize(tangent1, distance)),
      add(point2, normalize(tangent2, distance)),
      point2
    ])
    return
  }
  const uPrime = chordLengthParameterize(points, first, last)
  let maxError = max(tolerance, tolerance * tolerance)
  // Set in the first iteration at least:
  let split!: number
  let parametersInOrder = true
  // Fit the curve, and again after each reparameterization:
  for (let i = 0; i <= maxReparameterizations; i++) {
    const curve = generateBezier(
      points,
      first,
      last,
      uPrime,
      tangent1,
      tangent2
    )
    const deviation = findMaxError(points, first, last, curve, uPrime)
    if (deviation.error < tolerance && parametersInOrder) {
      addCurve(segments, curve)
      return
    }
    split = deviation.index
    // Stop reparameterizing once the error no longer shrinks:
    if (deviation.error >= maxError) break
    parametersInOrder = reparameterize(points, first, last, uPrime, curve)
    maxError = deviation.error
  }
  // Split at the point of the largest error, and fit both sides:
  const tangentCenter = subtract(points[split - 1], points[split + 1])
  fitCubic(points, segments, tolerance, first, split, tangent1, tangentCenter)
  fitCubic(
    points,
    segments,
    tolerance,
    split,
    last,
    multiply(tangentCenter, -1),
    tangent2
  )
}

function addCurve(segments: SegmentValues[], curve: Vector[]) {
  segments.at(-1)![2] = subtract(curve[1], curve[0])
  segments.push([curve[3], subtract(curve[2], curve[3]), [0, 0]])
}

// Returns the curve from the first to the last point that fits the points in
// between best, by the least squares method:
function generateBezier(
  points: Vector[],
  first: number,
  last: number,
  uPrime: number[],
  tangent1: Vector,
  tangent2: Vector
): Vector[] {
  const point1 = points[first]
  const point2 = points[last]
  // Sum up the normal equations of the two alphas, the lengths of the handles:
  const C = [[0, 0], [0, 0]]
  const X = [0, 0]
  for (let i = 0; i <= last - first; i++) {
    const u = uPrime[i]
    const t = 1 - u
    const b = 3 * u * t
    const b0 = t * t * t
    const b1 = b * t
    const b2 = b * u
    const b3 = u * u * u
    const a1 = normalize(tangent1, b1)
    const a2 = normalize(tangent2, b2)
    const remainder = subtract(
      subtract(points[first + i], multiply(point1, b0 + b1)),
      multiply(point2, b2 + b3)
    )
    C[0][0] += dot(a1, a1)
    C[0][1] += dot(a1, a2)
    C[1][0] = C[0][1]
    C[1][1] += dot(a2, a2)
    X[0] += dot(a1, remainder)
    X[1] += dot(a2, remainder)
  }
  const detC0C1 = C[0][0] * C[1][1] - C[1][0] * C[0][1]
  let alpha1: number
  let alpha2: number
  if (abs(detC0C1) > EPSILON) {
    // Solve for the alphas by Cramer's rule:
    const detC0X = C[0][0] * X[1] - C[1][0] * X[0]
    const detXC1 = X[0] * C[1][1] - X[1] * C[0][1]
    alpha1 = detXC1 / detC0C1
    alpha2 = detC0X / detC0C1
  } else {
    // Assume equal alphas where the matrix is singular:
    const c0 = C[0][0] + C[0][1]
    const c1 = C[1][0] + C[1][1]
    alpha1 = alpha2 =
      abs(c0) > EPSILON ? X[0] / c0 : abs(c1) > EPSILON ? X[1] / c1 : 0
  }
  // Fall back on the Wu/Barsky heuristic for alphas that are negative or close
  // to 0, as these make coincident control points that divide by zero in
  // findRoot(), and fit again after splitting if needed:
  const segmentLength = getDistance(point2, point1)
  const epsilon = EPSILON * segmentLength
  let handle1: Vector | null = null
  let handle2: Vector | null = null
  if (alpha1 < epsilon || alpha2 < epsilon) {
    alpha1 = alpha2 = segmentLength / 3
  } else {
    // The handles are out of order if their projections onto the line
    // through the points cross:
    const line = subtract(point2, point1)
    handle1 = normalize(tangent1, alpha1)
    handle2 = normalize(tangent2, alpha2)
    if (
      dot(handle1, line) - dot(handle2, line) >
      segmentLength * segmentLength
    ) {
      alpha1 = alpha2 = segmentLength / 3
      handle1 = handle2 = null
    }
  }
  return [
    point1,
    add(point1, handle1 ?? normalize(tangent1, alpha1)),
    add(point2, handle2 ?? normalize(tangent2, alpha2)),
    point2
  ]
}

// Improves the parameters of the points on the curve, and returns whether they
// are still in order, as the points would be fitted in the wrong order else:
function reparameterize(
  points: Vector[],
  first: number,
  last: number,
  u: number[],
  curve: Vector[]
): boolean {
  for (let i = first; i <= last; i++) {
    u[i - first] = findRoot(curve, points[i], u[i - first])
  }
  for (let i = 1, l = u.length; i < l; i++) {
    if (u[i] <= u[i - 1]) return false
  }
  return true
}

// Returns the parameter of the curve's point nearest to the point, improved
// from u by one Newton-Raphson step on f(u) = (Q(u) - P) · Q'(u):
function findRoot(curve: Vector[], point: Vector, u: number): number {
  // The control points of Q' and Q'':
  const curve1: Vector[] = []
  const curve2: Vector[] = []
  for (let i = 0; i <= 2; i++) {
    curve1[i] = multiply(subtract(curve[i + 1], curve[i]), 3)
  }
  for (let i = 0; i <= 1; i++) {
    curve2[i] = multiply(subtract(curve1[i + 1], curve1[i]), 2)
  }
  const q1 = evaluate(2, curve1, u)
  const q2 = evaluate(1, curve2, u)
  const difference = subtract(evaluate(3, curve, u), point)
  const slope = dot(q1, q1) + dot(difference, q2)
  return isMachineZero(slope) ? u : u - dot(difference, q1) / slope
}

// Returns the point of the curve of the degree at t, by de Casteljau's
// algorithm:
function evaluate(degree: number, curve: Vector[], t: number): Vector {
  const points = curve.slice()
  for (let i = 1; i <= degree; i++) {
    for (let j = 0; j <= degree - i; j++) {
      points[j] = add(multiply(points[j], 1 - t), multiply(points[j + 1], t))
    }
  }
  return points[0]
}

// Returns the parameters of the points, by their distances along the polyline
// through them, relative to its length:
function chordLengthParameterize(
  points: Vector[],
  first: number,
  last: number
): number[] {
  const u = [0]
  for (let i = first + 1; i <= last; i++) {
    u[i - first] = u[i - first - 1] + getDistance(points[i], points[i - 1])
  }
  for (let i = 1, m = last - first; i <= m; i++) {
    u[i] /= u[m]
  }
  return u
}

// Returns the largest squared distance of the points to the curve, and the
// index of its point:
function findMaxError(
  points: Vector[],
  first: number,
  last: number,
  curve: Vector[],
  u: number[]
): { error: number; index: number } {
  let index = floor((last - first + 1) / 2)
  let maxDistance = 0
  for (let i = first + 1; i < last; i++) {
    const [x, y] = subtract(evaluate(3, curve, u[i - first]), points[i])
    const distance = x * x + y * y
    if (distance >= maxDistance) {
      maxDistance = distance
      index = i
    }
  }
  return { error: maxDistance, index }
}

export type SimplifyOptions = { tolerance?: number; from?: number; to?: number }

/**
 * Fits curves to the segments from `from` to `to`, as `Path#simplify()`
 * does, joining them tangentially to the curves outside of the range where
 * these have handles. Returns the fitted segments and the range they replace,
 * see getRange().
 */
export function fitRange(
  segments: SegmentValues[],
  closed: boolean,
  options: SimplifyOptions = {}
): { fitted: SegmentValues[]; from: number; to: number; loop: boolean } {
  const { length } = segments
  const { from, to, loop } = getRange(length, closed, options.from, options.to)
  const start = from < 0 ? from + length : from
  const [, handleIn] = segments[start]
  const [, , handleOut] = segments[to]
  const hasPrevious = closed || start > 0
  const hasNext = closed || to < length - 1
  // Join the curves outside of the range tangentially, where they have
  // handles:
  const getTangent = ([x, y]: Vector, hasNeighbor: boolean) =>
    !loop && hasNeighbor && (x || y) ? [-x, -y] : undefined
  const range =
    from < 0
      ? segments.slice(from).concat(segments.slice(0, to + 1))
      : segments.slice(from, to + 1)
  const fitted = fitCurves(
    range.map(([point]) => point),
    loop,
    options.tolerance || defaultTolerance,
    getTangent(handleIn, hasPrevious),
    getTangent(handleOut, hasNext)
  )
  if (!loop && (hasPrevious || hasNext)) {
    fitted[0][1] = handleIn
    fitted.at(-1)![2] = handleOut
  }
  return { fitted, from, to, loop }
}
