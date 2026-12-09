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
 * handles. The tangents, where given, are the directions in which the curves
 * leave the first point and enter the last one.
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
  // Closed paths are fitted with their first and last points duplicated:
  if (closed) {
    list.unshift(list.at(-1)!)
    list.push(list[1])
  }
  const { length } = list
  if (!length) {
    return []
  }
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
    if (closed) {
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
  error: number,
  first: number,
  last: number,
  tangent1: Vector,
  tangent2: Vector
) {
  // Use heuristic if region only has two points in it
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
  // Parameterize points, and attempt to fit curve
  const uPrime = chordLengthParameterize(points, first, last)
  let maxError = max(error, error * error)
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
    // Find max deviation of points to fitted curve
    const deviation = findMaxError(points, first, last, curve, uPrime)
    if (deviation.error < error && parametersInOrder) {
      addCurve(segments, curve)
      return
    }
    split = deviation.index
    // If error not too large, try reparameterization and iteration
    if (deviation.error >= maxError) break
    parametersInOrder = reparameterize(points, first, last, uPrime, curve)
    maxError = deviation.error
  }
  // Fitting failed -- split at max error point and fit recursively
  const tangentCenter = subtract(points[split - 1], points[split + 1])
  fitCubic(points, segments, error, first, split, tangent1, tangentCenter)
  fitCubic(
    points,
    segments,
    error,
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

// Uses least-squares method to find Bezier control points for region.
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
  // Create the C and X matrices
  const C = [[0, 0], [0, 0]]
  const X = [0, 0]

  for (let i = 0, l = last - first + 1; i < l; i++) {
    const u = uPrime[i]
    const t = 1 - u
    const b = 3 * u * t
    const b0 = t * t * t
    const b1 = b * t
    const b2 = b * u
    const b3 = u * u * u
    const a1 = normalize(tangent1, b1)
    const a2 = normalize(tangent2, b2)
    const tmp = subtract(
      subtract(points[first + i], multiply(point1, b0 + b1)),
      multiply(point2, b2 + b3)
    )
    C[0][0] += dot(a1, a1)
    C[0][1] += dot(a1, a2)
    C[1][0] = C[0][1]
    C[1][1] += dot(a2, a2)
    X[0] += dot(a1, tmp)
    X[1] += dot(a2, tmp)
  }

  // Compute the determinants of C and X
  const detC0C1 = C[0][0] * C[1][1] - C[1][0] * C[0][1]
  let alpha1: number
  let alpha2: number
  if (abs(detC0C1) > EPSILON) {
    // Cramer's rule
    const detC0X = C[0][0] * X[1] - C[1][0] * X[0]
    const detXC1 = X[0] * C[1][1] - X[1] * C[0][1]
    // Derive alpha values
    alpha1 = detXC1 / detC0C1
    alpha2 = detC0X / detC0C1
  } else {
    // Matrix is under-determined, try assuming alpha1 == alpha2
    const c0 = C[0][0] + C[0][1]
    const c1 = C[1][0] + C[1][1]
    alpha1 = alpha2 =
      abs(c0) > EPSILON ? X[0] / c0 : abs(c1) > EPSILON ? X[1] / c1 : 0
  }

  // If alpha negative, use the Wu/Barsky heuristic (see text)
  // (if alpha is 0, you get coincident control points that lead to
  // divide by zero in any subsequent findRoot() call.
  const segmentLength = getDistance(point2, point1)
  const eps = EPSILON * segmentLength
  let handle1: Vector | null = null
  let handle2: Vector | null = null
  if (alpha1 < eps || alpha2 < eps) {
    // fall back on standard (probably inaccurate) formula,
    // and subdivide further if needed.
    alpha1 = alpha2 = segmentLength / 3
  } else {
    // Check if the found control points are in the right order when
    // projected onto the line through point1 and point2.
    const line = subtract(point2, point1)
    // Control points 1 and 2 are positioned an alpha distance out
    // on the tangent vectors, left and right, respectively
    handle1 = normalize(tangent1, alpha1)
    handle2 = normalize(tangent2, alpha2)
    if (
      dot(handle1, line) - dot(handle2, line) >
      segmentLength * segmentLength
    ) {
      // Fall back to the Wu/Barsky heuristic above.
      alpha1 = alpha2 = segmentLength / 3
      handle1 = handle2 = null // Force recalculation
    }
  }

  // First and last control points of the Bezier curve are
  // positioned exactly at the first and last data points
  return [
    point1,
    add(point1, handle1 ?? normalize(tangent1, alpha1)),
    add(point2, handle2 ?? normalize(tangent2, alpha2)),
    point2
  ]
}

// Given set of points and their parameterization, tries to find
// a better parameterization.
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
  // Detect if the new parameterization has reordered the points.
  // In that case, we would fit the points of the path in the wrong order.
  for (let i = 1, l = u.length; i < l; i++) {
    if (u[i] <= u[i - 1]) return false
  }
  return true
}

// Uses Newton-Raphson iteration to find better root.
function findRoot(curve: Vector[], point: Vector, u: number): number {
  const curve1: Vector[] = []
  const curve2: Vector[] = []
  // Generate control vertices for Q'
  for (let i = 0; i <= 2; i++) {
    curve1[i] = multiply(subtract(curve[i + 1], curve[i]), 3)
  }
  // Generate control vertices for Q''
  for (let i = 0; i <= 1; i++) {
    curve2[i] = multiply(subtract(curve1[i + 1], curve1[i]), 2)
  }
  // Compute Q(u), Q'(u) and Q''(u)
  const pt = evaluate(3, curve, u)
  const pt1 = evaluate(2, curve1, u)
  const pt2 = evaluate(1, curve2, u)
  const diff = subtract(pt, point)
  const df = dot(pt1, pt1) + dot(diff, pt2)
  // u = u - f(u) / f'(u)
  return isMachineZero(df) ? u : u - dot(diff, pt1) / df
}

// Evaluates a bezier curve at a particular parameter value
function evaluate(degree: number, curve: Vector[], t: number): Vector {
  const tmp = curve.slice()
  // Triangle computation
  for (let i = 1; i <= degree; i++) {
    for (let j = 0; j <= degree - i; j++) {
      tmp[j] = add(multiply(tmp[j], 1 - t), multiply(tmp[j + 1], t))
    }
  }
  return tmp[0]
}

// Assigns parameter values to digitized points
// using relative distances between points.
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

// Finds the maximum squared distance of digitized points to fitted curve.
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
    const distance = x * x + y * y // squared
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
  const fitted = fitCurves(
    (
      from < 0
        ? segments.slice(from).concat(segments.slice(0, to + 1))
        : segments.slice(from, to + 1)

    ).map(([point]) => point),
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
