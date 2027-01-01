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
  Segment,
  fitRange,
  getSegmentValues,
  keepPens,
  smoothSegments
} from '../internal.ts'
import type { Path } from './Path.ts'
import type { SmoothType } from '../values/smooth.ts'

// The segments or curves that the ranges of the options below start and end
// at, or their indices:
type RangeOption = number | Segment | Curve | null

export type PathSimplifyOptions = {
  tolerance?: number
  from?: RangeOption
  to?: RangeOption
}

export type PathSmoothOptions = {
  type?: SmoothType
  factor?: number
  from?: RangeOption
  to?: RangeOption
}

// NOTE: Documentation is in PathItem#simplify()
export function simplifyPath(
  path: Path,
  options?: PathSimplifyOptions | number
): boolean {
  const { tolerance, ...range } =
    typeof options === 'number' ? { tolerance: options } : options ?? {}
  const segments = path._segments
  const { length } = segments
  if (length) {
    const { fitted, from, to, loop } = fitRange(
      getSegmentValues(path),
      path._closed,
      { tolerance, ...getIndices(path, range) }
    )
    const created = fitted.map(
      ([point, handleIn, handleOut]) => new Segment(point, handleIn, handleOut)
    )
    const first = segments[from < 0 ? from + length : from]
    const last = segments[to]
    const setPens = path.hasPen()
      ? keepPens(path, from, to, tolerance)
      : null
    if (loop || !first.previous && !last.next) {
      path.segments = created
    } else {
      const { fullySelected } = path
      if (from < 0) {
        path._removeSegments(from + length)
        path._removeSegments(0, to + 1)
        path.addSegments(created)
      } else {
        path._removeSegments(from, to + 1)
        path.insertSegments(from, created)
      }
      if (fullySelected) {
        path.fullySelected = true
      }
    }
    setPens?.(created)
    return true
  }
  return false
}

// NOTE: Documentation is in PathItem#smooth()
export function smoothPath(path: Path, options: PathSmoothOptions = {}) {
  const segments = path._segments
  const { length } = segments
  const { type, factor, ...range } = options
  const { smoothed, from, to } = smoothSegments(
    getSegmentValues(path),
    path._closed,
    { type, factor, ...getIndices(path, range) }
  )
  for (let i = from; i <= to; i++) {
    const index = i < 0 ? i + length : i
    const [, handleIn, handleOut] = smoothed[index]
    const segment = segments[index]
    segment.handleIn = handleIn
    segment.handleOut = handleOut
  }
}

// Resolves the `from` and `to` options of smoothPath() and simplifyPath()
// to indices: segments by theirs, and curves by their first segment for
// `from` and their last one for `to`, so that the range includes them:
function getIndices(
  path: Path,
  { from, to }: { from?: RangeOption; to?: RangeOption }
): { from?: number; to?: number } {
  const getIndex = (value?: RangeOption): number | undefined => {
    if (value instanceof Segment || value instanceof Curve) {
      // Make sure the segment / curve is not from a wrong path:
      const { index, path: owner } = value
      if (owner && owner !== path) {
        throw new Error(
          `Invalid range: ${value.className} ${index} of ${owner}, not ${path}.`
        )
      }
      return index ?? undefined
    }
    return value ?? undefined
  }
  const range = { from: getIndex(from), to: getIndex(to) }
  if (range.to != null && to instanceof Curve) {
    // Curves end the range with their last segment, which wraps around to the
    // first one on closed paths, where a range over all curves is the loop:
    range.to = (range.to + 1) % path._segments.length
    if (path._closed && range.to === (range.from ?? 0)) return {}
  }
  return range
}
