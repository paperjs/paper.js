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
  getRange,
  smoothSegments
} from '../internal.ts'
import type { Path } from './Path.ts'
import type { SegmentValues } from '../values/path.ts'
import type { SmoothType } from '../values/smooth.ts'

// The segments or curves that the ranges of the options below start and end
// at, or their indices:
type RangeOption = number | Segment | Curve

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
  const opts =
    typeof options === 'number' ? { tolerance: options } : options ?? {}
  const segments = path._segments
  const { length } = segments
  if (!length) {
    return false
  }
  const { fitted, from, to, loop } = fitRange(
    getSegmentValues(path),
    path._closed,
    { tolerance: opts.tolerance, ...getIndices(path, opts) }
  )
  const created = fitted.map(
    ([point, handleIn, handleOut]) => new Segment(point, handleIn, handleOut)
  )
  const first = segments[from < 0 ? from + length : from]
  const last = segments[to]
  if (loop || !first.previous && !last.next) {
    path.segments = created
  } else {
    const { fullySelected } = path
    if (from < 0) {
      path.removeSegments(from + length)
      path.removeSegments(0, to + 1)
      path.addSegments(created)
    } else {
      path.removeSegments(from, to + 1)
      path.insertSegments(from, created)
    }
    if (fullySelected) {
      path.fullySelected = true
    }
  }
  return true
}

// NOTE: Documentation is in PathItem#smooth()
export function smoothPath(path: Path, options?: PathSmoothOptions) {
  const opts = options ?? {}
  const segments = path._segments
  const { length } = segments
  if (length) {
    const indices = getIndices(path, opts)
    const smoothed = smoothSegments(getSegmentValues(path), path._closed, {
      type: opts.type,
      factor: opts.factor,
      ...indices
    })
    const { from, to } = getRange(
      length,
      path._closed,
      indices.from,
      indices.to
    )
    for (let i = from; i <= to; i++) {
      const index = i < 0 ? i + length : i
      const [, handleIn, handleOut] = smoothed[index]
      const segment = segments[index]
      segment.handleIn = handleIn
      segment.handleOut = handleOut
    }
  }
}

function getSegmentValues(path: Path): SegmentValues[] {
  return path._segments.map(({ _point, _handleIn, _handleOut }) => [
    [_point._x, _point._y],
    [_handleIn._x, _handleIn._y],
    [_handleOut._x, _handleOut._y]
  ])
}

// Resolves the `from` and `to` options of smoothPath() and simplifyPath()
// to indices: segments by theirs, and curves by their first segment for
// `from` and their last one for `to`, so that the range includes them:
function getIndices(
  path: Path,
  { from, to }: { from?: RangeOption; to?: RangeOption }
): { from?: number; to?: number } {
  const getIndex = (value: any, isEnd: boolean): number | undefined => {
    const index = value?.index
    if (index == null) {
      return typeof value === 'number' ? value : undefined
    }
    // Make sure the segment / curve is not from a wrong path.
    const owner = value.path
    if (owner && owner !== path) {
      throw new Error(
        `${value.className} ${index} of ${owner} is not part of ${path}`
      )
    }
    return isEnd && value instanceof Curve ? index + 1 : index
  }
  return { from: getIndex(from, false), to: getIndex(to, true) }
}
