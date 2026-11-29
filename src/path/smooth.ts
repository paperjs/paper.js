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

import { Curve, PathFitter, Point } from '../internal.ts'
import type { Path } from './Path.ts'
import type { Segment } from './Segment.ts'
import type { SegmentPoint } from './SegmentPoint.ts'

// NOTE: Documentation is in PathItem#simplify()
export function simplifyPath(path: Path, options?: any): boolean {
  const opts =
    typeof options === 'number' ? { tolerance: options } : options ?? {}
  const segments = path._segments
  const { length } = segments
  let fitted: Segment[] | null = null
  if (length > 0) {
    const { from, to, loop } = getRange(path, opts.from, opts.to)
    const first = segments[from < 0 ? from + length : from]
    const last = segments[to]
    // Join the curves outside of the range tangentially, where
    // they have handles:
    const getTangent = (handle: Point, neighbor: Segment | null) =>
      !loop && neighbor && !handle.isZero() ? handle.negate() : undefined
    // Fitting at least one segment always gives segments:
    fitted = new PathFitter(
      from < 0
        ? segments.slice(from).concat(segments.slice(0, to + 1))
        : segments.slice(from, to + 1),
      loop
    ).fit(
      opts.tolerance || 2.5,
      getTangent(first._handleIn, first.previous),
      getTangent(last._handleOut, last.next)
    )!
    if (loop || !first.previous && !last.next) {
      path.segments = fitted
    } else {
      const { fullySelected } = path
      fitted[0].handleIn = first._handleIn
      fitted[fitted.length - 1].handleOut = last._handleOut
      if (from < 0) {
        path.removeSegments(from + length)
        path.removeSegments(0, to + 1)
        path.addSegments(fitted)
      } else {
        path.removeSegments(from, to + 1)
        path.insertSegments(from, fitted)
      }
      if (fullySelected) {
        path.fullySelected = true
      }
    }
  }
  return !!fitted
}

// NOTE: Documentation is in PathItem#smooth()
export function smoothPath(path: Path, options?: any) {
  let i: number
  let j: number
  let max: number

  const opts = options ?? {}
  const type = opts.type || 'asymmetric'
  const segments = path._segments
  const { length } = segments
  const closed = path._closed
  const { from, to, loop } = getRange(path, opts.from, opts.to)

  if (/^(?:asymmetric|continuous)$/.test(type)) {
    // Continuous smoothing approach based on work by Lubos Brieda,
    // Particle In Cell Consulting LLC, but further simplified by
    // addressing handle symmetry across segments, and the possibility
    // to process x and y coordinates simultaneously. Also added
    // handling of closed paths.
    // https://www.particleincell.com/2012/bezier-splines/
    //
    // We use different parameters for the two supported smooth methods
    // that use path algorithm: continuous and asymmetric. asymmetric
    // was the only approach available in v0.9.25 & below.
    const asymmetric = type === 'asymmetric'
    const { min } = Math
    const amount = to - from + 1
    let n = amount - 1
    // Overlap by up to 4 points on closed paths since a current
    // segment is affected by its 4 neighbors on both sides (?).
    const padding = loop ? min(amount, 4) : 1
    let paddingLeft = padding
    let paddingRight = padding
    const knots: SegmentPoint[] = []
    if (!closed) {
      // If the path is open and a range is defined, try using a
      // padding of 1 on either side.
      paddingLeft = min(1, from)
      paddingRight = min(1, length - to - 1)
    }
    // Set up the knots array now, taking the paddings into account.
    n += paddingLeft + paddingRight
    if (n <= 1) return
    for (i = 0, j = from - paddingLeft; i <= n; i++, j++) {
      knots[i] = segments[(j < 0 ? j + length : j) % length]._point
    }

    // In the algorithm we treat these 3 cases:
    // - left most segment (L)
    // - internal segments (I)
    // - right most segment (R)
    //
    // In both the continuous and asymmetric method, c takes these
    // values and can hence be removed from the loop starting in n - 2:
    // c = 1 (L), 1 (I), 0 (R)
    //
    // continuous:
    // a = 0 (L), 1 (I), 2 (R)
    // b = 2 (L), 4 (I), 7 (R)
    // u = 1 (L), 4 (I), 8 (R)
    // v = 2 (L), 2 (I), 1 (R)
    //
    // asymmetric:
    // a = 0 (L), 1 (I), 1 (R)
    // b = 2 (L), 4 (I), 2 (R)
    // u = 1 (L), 4 (I), 3 (R)
    // v = 2 (L), 2 (I), 0 (R)

    // (L): u = 1, v = 2
    let x = knots[0]._x + 2 * knots[1]._x
    let y = knots[0]._y + 2 * knots[1]._y
    let f = 2
    const n_1 = n - 1
    const rx = [x]
    const ry = [y]
    const rf = [f]
    const px: number[] = []
    const py: number[] = []
    // Solve with the Thomas algorithm
    for (i = 1; i < n; i++) {
      const internal = i < n_1
      //  internal--(I)  asymmetric--(R) (R)--continuous
      const a = internal ? 1 : asymmetric ? 1 : 2
      const b = internal ? 4 : asymmetric ? 2 : 7
      const u = internal ? 4 : asymmetric ? 3 : 8
      const v = internal ? 2 : asymmetric ? 0 : 1
      const m = a / f
      f = rf[i] = b - m
      x = rx[i] = u * knots[i]._x + v * knots[i + 1]._x - m * x
      y = ry[i] = u * knots[i]._y + v * knots[i + 1]._y - m * y
    }

    px[n_1] = rx[n_1] / rf[n_1]
    py[n_1] = ry[n_1] / rf[n_1]
    for (i = n - 2; i >= 0; i--) {
      px[i] = (rx[i] - px[i + 1]) / rf[i]
      py[i] = (ry[i] - py[i + 1]) / rf[i]
    }
    px[n] = (3 * knots[n]._x - px[n_1]) / 2
    py[n] = (3 * knots[n]._y - py[n_1]) / 2

    // Now update the segments
    for (
      i = paddingLeft, max = n - paddingRight, j = from;
      i <= max;
      i++, j++
    ) {
      const segment = segments[j < 0 ? j + length : j]
      const point = segment._point
      const hx = px[i] - point._x
      const hy = py[i] - point._y
      if (loop || i < max) {
        segment.handleOut = new Point(hx, hy)
      }
      if (loop || i > paddingLeft) {
        segment.handleIn = new Point(-hx, -hy)
      }
    }
  } else {
    // All other smoothing methods are handled directly on the segments:
    for (i = from; i <= to; i++) {
      segments[i < 0 ? i + length : i].smooth(
        opts,
        !loop && i === from,
        !loop && i === to
      )
    }
  }
}

// Resolve the `from` and `to` options of smoothPath() and simplifyPath() to
// segment indices. Where a range on a closed path wraps around its end,
// `from` is negative.
function getRange(
  path: Path,
  from: number | Segment | Curve,
  to: number | Segment | Curve
): { from: number; to: number; loop: boolean } {
  const { length } = path._segments
  const closed = path._closed

  // Helper method to pick the right from / to indices.
  // Supports numbers and segment objects.
  // For numbers, the `to` index is exclusive, while for segments and
  // curves, it is inclusive, handled by the `offset` parameter.
  const getIndex = (value: any, _default: number) => {
    // Support both Segment and Curve through #index getter.
    let index = value?.index
    if (index != null) {
      // Make sure the segment / curve is not from a wrong path.
      const { path } = value
      if (path && path !== path) {
        throw new Error(
          `${value.className} ${index} of ${path} is not part of ${path}`
        )
      }
      // Add offset of 1 to curves to reach their end segment.
      if (_default && value instanceof Curve) {
        index++
      }
    } else {
      index = typeof value === 'number' ? value : _default
    }
    // Negative values count from the end. Ranges on closed paths are
    // allowed to wrap around the beginning/end (e.g. start near the
    // end, end near the beginning), see below, while ranges on open
    // paths stay within the path's open range.
    return Math.min(
      index >= 0
        ? index
        : closed
          ? (index % length + length) % length
          : index + length,
      length - 1
    )
  }

  const loop = closed && from === undefined && to === undefined
  let start = getIndex(from, 0)
  let end = getIndex(to, length - 1)

  if (start > end) {
    if (closed) {
      start -= length
    } else {
      const tmp = start
      start = end
      end = tmp
    }
  }
  return { from: start, to: end, loop }
}
