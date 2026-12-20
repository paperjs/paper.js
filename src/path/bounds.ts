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
  Curve,
  Line,
  Matrix,
  Point,
  Rectangle,
  Segment,
  Size,
  addCurveBounds,
  getCurveTangent,
  getStrokeAlignment,
  getStrokeMatrix
} from '../internal.ts'
import type { BoundsOptions } from '../item/Item.ts'
import type { Path } from './Path.ts'
import type { StrokeCap, StrokeJoin } from '../values/path.ts'

const { SQRT2, min, max } = Math

let scratchCoords = new Array<number>(6)
let scratchPrevCoords = new Array<number>(6)
const scratchMin = new Array<number>(2)
const scratchMax = new Array<number>(2)
const scratchRoots = new Array<number>(2)

// All bounds functions below have the same first four parameters: segments,
// closed, path, matrix, so they can be called from Path#_getBounds() and also
// be used in Curve. But not all of them use all these parameters, and some
// define additional ones after.

/**
 * Returns the bounding rectangle of the item excluding stroke width.
 *
 * @private
 */
export function getSegmentBounds(
  segments: Segment[],
  closed: boolean,
  path?: Path | null,
  matrix?: Matrix | null,
  options?: BoundsOptions,
  strokePadding?: number[]
): Rectangle {
  const first = segments[0]
  // If there are no segments, return "empty" rectangle, like groups,
  // since #bounds is assumed to never return null.
  if (!first) return new Rectangle()
  // Make coordinates for first segment available in prevCoords.
  let coords = scratchCoords
  let prevCoords = first._getCoordinates(matrix, scratchPrevCoords)
  const minCoords = scratchMin
  const maxCoords = scratchMax
  minCoords[0] = maxCoords[0] = prevCoords[0]
  minCoords[1] = maxCoords[1] = prevCoords[1]
  const roots = scratchRoots

  function processSegment(segment: Segment) {
    segment._getCoordinates(matrix, coords)
    for (let i = 0; i < 2; i++) {
      addCurveBounds(
        prevCoords[i], // prev.point
        prevCoords[i + 4], // prev.handleOut
        coords[i + 2], // segment.handleIn
        coords[i], // segment.point
        i,
        strokePadding?.[i] ?? 0,
        minCoords,
        maxCoords,
        roots
      )
    }
    ;[prevCoords, coords] = [coords, prevCoords]
  }

  for (let i = 1, l = segments.length; i < l; i++) {
    processSegment(segments[i])
  }
  if (closed) {
    processSegment(first)
  }
  scratchCoords = coords
  scratchPrevCoords = prevCoords
  return new Rectangle(
    minCoords[0],
    minCoords[1],
    maxCoords[0] - minCoords[0],
    maxCoords[1] - minCoords[1]
  )
}

/**
 * Returns the bounding rectangle of the item including stroke width.
 *
 * @private
 */
export function getSegmentStrokeBounds(
  segments: Segment[],
  closed: boolean,
  path: Path,
  matrix?: Matrix | null,
  options?: BoundsOptions
): Rectangle {
  const { style } = path
  // Inside strokes stay within the path:
  const alignment = getStrokeAlignment(path)
  if (!style.hasStroke() || alignment === 'inside') {
    return getSegmentBounds(segments, closed, path, matrix, options)
  }
  // Outside strokes reach as far as centred strokes of twice their width:
  const strokeRadius = style.strokeWidth / (alignment === 'outside' ? 1 : 2)
  const strokeMatrix = getStrokeMatrix(path, matrix, options)
  const strokePadding = Matrix._getCircleExtents(strokeRadius, strokeMatrix)
  // Start with normal path bounds with added stroke padding. Then we
  // only need to look at each segment and handle join / cap / miter.
  let bounds = getSegmentBounds(
    segments, closed, path, matrix, options, strokePadding
  )
  const join = style.strokeJoin
  const cap = style.strokeCap
  const { miterLimit } = style
  // Create a rectangle of padding size, used for union with bounds
  // further down
  const joinBounds = new Rectangle(new Size(strokePadding).multiply(2))

  // Collects the points of addBevelJoin() and addSquareCap():
  function addPoint(point: Point) {
    bounds = bounds.include(point)
  }

  function addRound(segment: Segment) {
    joinBounds.center = segment._point.transform(matrix)
    bounds = bounds.unite(joinBounds)
  }

  function addJoin(segment: Segment) {
    // When both handles are set in a segment and they are collinear,
    // the join setting is ignored and round is always used.
    if (join === 'round' || segment.isSmooth()) {
      addRound(segment)
    } else {
      // addBevelJoin() handles both 'bevel' and 'miter' joins.
      addBevelJoin(
        segment, join, strokeRadius, miterLimit, matrix, strokeMatrix, addPoint
      )
    }
  }

  function addCap(segment: Segment, curve: Curve) {
    if (cap === 'round') {
      addRound(segment)
    } else {
      // addSquareCap() handles both 'square' and 'butt' caps.
      addSquareCap(
        segment, curve, cap, strokeRadius, matrix, strokeMatrix, addPoint
      )
    }
  }

  const length = segments.length - (closed ? 0 : 1)
  if (length > 0) {
    for (let i = 1; i < length; i++) {
      addJoin(segments[i])
    }
    if (closed) {
      // Go back to the beginning
      addJoin(segments[0])
    } else {
      // Handle caps on open paths: segments.at(-2) owns the curve ending at
      // segments.at(-1), even when measuring a single curve of a path.
      addCap(segments[0], segments[0].curve!)
      addCap(segments.at(-1)!, segments.at(-2)!.curve!)
    }
  }
  return bounds
}

export function addBevelJoin(
  segment: Segment,
  join: StrokeJoin,
  radius: number,
  miterLimit: number,
  matrix: Matrix | null | undefined,
  strokeMatrix: Matrix | null | undefined,
  addPoint: (point: Point) => void
) {
  // Handle both 'bevel' and 'miter' joins, as they share a lot of code,
  // using different matrices to transform segment points and stroke
  // vectors to support Style#strokeScaling. The join is constructed
  // where the stroke is drawn, see getStrokeNormal(), and its vectors
  // transformed from there.
  // Joins lie between two curves:
  const curve2 = segment.curve!
  const curve1 = curve2.previous!
  const point = curve2.point1.transform(matrix)
  let normal1 = getStrokeNormal(curve1, 1, radius, matrix, strokeMatrix)
  let normal2 = getStrokeNormal(curve2, 0, radius, matrix, strokeMatrix)
  const angle = normal1.getDirectedAngle(normal2)
  if (angle < 0 || angle >= 180) {
    normal1 = normal1.negate()
    normal2 = normal2.negate()
  }
  addPoint(point.add(normal1.transform(strokeMatrix)))
  if (join === 'miter') {
    // Intersect the two lines
    const corner = Line.intersect(
      normal1.x, normal1.y, -normal1.y, normal1.x,
      normal2.x, normal2.y, -normal2.y, normal2.x,
      true, true, true
    )
    // See if we actually get a bevel point and if its distance is below
    // the miterLimit. If not, make a normal bevel.
    if (corner && corner.length <= miterLimit * radius) {
      addPoint(point.add(corner.transform(strokeMatrix)))
    }
  }
  // Produce a normal bevel
  addPoint(point.add(normal2.transform(strokeMatrix)))
}

export function addSquareCap(
  segment: Segment,
  curve: Curve,
  cap: StrokeCap,
  radius: number,
  matrix: Matrix | null | undefined,
  strokeMatrix: Matrix | null | undefined,
  addPoint: (point: Point) => void
) {
  // Handle both 'square' and 'butt' caps, as they share a lot of code.
  // Calculate the corner points of butt and square caps, using different
  // matrices to transform segment points and stroke vectors to support
  // Style#strokeScaling.
  let point = segment._point.transform(matrix)
  // Caps lie at the ends of curves:
  const time = segment === curve._segment1 ? 0 : 1
  // Checking the time for 0 is to see whether this is the first or
  // the last segment of the open path, in order to determine in which
  // direction to flip the normal.
  const vector = getStrokeNormal(
    curve,
    time,
    time === 0 ? radius : -radius,
    matrix,
    strokeMatrix
  )
  const normal = vector.transform(strokeMatrix)
  // For square caps, we need to step away from point in the direction of
  // the tangent, which is the normal rotated before transforming it, as
  // the matrices don't preserve angles (#2065). The corners at the point
  // close the area of the cap for hit-tests, and lie within the stroke
  // padding of the bounds already:
  if (cap === 'square') {
    addPoint(point.subtract(normal))
    addPoint(point.add(normal))
    point = point.add(vector.rotate(-90).transform(strokeMatrix))
  }
  addPoint(point.add(normal))
  addPoint(point.subtract(normal))
}

/**
 * Returns the bounding rectangle of the item including handles.
 *
 * @private
 */
export function getSegmentHandleBounds(
  segments: Segment[],
  closed: boolean,
  path: Path,
  matrix: Matrix | null | undefined,
  options: BoundsOptions
): Rectangle {
  // If there are no segments, return "empty" rectangle, as getBounds().
  if (!segments.length) return new Rectangle()
  const { style } = path
  // As in getSegmentStrokeBounds():
  const alignment = getStrokeAlignment(path)
  const stroke = options.stroke && style.hasStroke() && alignment !== 'inside'
  let strokePadding: number[] | undefined
  let joinPadding: number[] | undefined
  if (stroke) {
    const strokeMatrix = getStrokeMatrix(path, matrix, options)
    const strokeRadius = style.strokeWidth / (alignment === 'outside' ? 1 : 2)
    let joinRadius = strokeRadius
    if (style.strokeJoin === 'miter') {
      joinRadius = strokeRadius * style.miterLimit
    }
    if (style.strokeCap === 'square') {
      joinRadius = max(joinRadius, strokeRadius * SQRT2)
    }
    strokePadding = Matrix._getCircleExtents(strokeRadius, strokeMatrix)
    joinPadding = Matrix._getCircleExtents(joinRadius, strokeMatrix)
  }
  const coords = scratchCoords
  let x1 = Infinity
  let x2 = -x1
  let y1 = x1
  let y2 = x2
  for (const segment of segments) {
    segment._getCoordinates(matrix, coords)
    for (let j = 0; j < 6; j += 2) {
      // Use different padding for points or handles
      const padding = !j ? joinPadding : strokePadding
      const paddingX = padding?.[0] ?? 0
      const paddingY = padding?.[1] ?? 0
      const x = coords[j]
      const y = coords[j + 1]
      x1 = min(x1, x - paddingX)
      x2 = max(x2, x + paddingX)
      y1 = min(y1, y - paddingY)
      y2 = max(y2, y + paddingY)
    }
  }
  return new Rectangle(x1, y1, x2 - x1, y2 - y1)
}

/**
 * Returns the normal of the curve at the given time with the length of the
 * stroke's radius, in the space where the stroke is drawn with a round pen,
 * from the curve's tangent transformed into it, as the matrices don't
 * preserve angles (#2065). For strokes that scale with the matrix, this is
 * the curve's own space.
 */
function getStrokeNormal(
  curve: Curve,
  time: number,
  radius: number,
  matrix: Matrix | null | undefined,
  strokeMatrix: Matrix | null | undefined
): Point {
  const shiftless = matrix?._shiftless() ?? new Matrix()
  const inverse = strokeMatrix?.inverted()
  const tangent = getCurveTangent(curve.values, time).transform(
    inverse?.append(shiftless) ?? shiftless
  )
  return new Point(tangent.y, -tangent.x).normalize(radius)
}
