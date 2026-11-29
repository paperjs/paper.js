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

/**
 * The smoothing and simplifying of plain descriptions of paths, without the
 * items of the library, imported as `paper/smoothing`, with paths as in
 * {@link paper/boolean}, and with its `parseSVGPath()` and `formatSVGPath()`
 * for SVG path data.
 *
 * @example
 * import { simplify } from 'paper/smoothing'
 * const points = [[0, 0], [10, 4], [20, 6], [30, 5], [40, 1]]
 * const curve = simplify({ segments: points, closed: false })
 *
 * @module paper/smoothing
 */
import {
  fitRange,
  getPathSegments,
  smoothSegments
} from '../values/index.ts'
import type {
  PathValues,
  SimplifyOptions,
  SmoothOptions
} from '../values/index.ts'

export { formatSVGPath, parseSVGPath } from '../values/index.ts'
export type {
  PathValues,
  SimplifyOptions,
  SmoothOptions
} from '../values/index.ts'

/**
 * Returns the path with the handles of its segments set so that its curves
 * run smoothly through its points, as {@link PathItem#smooth()} does.
 *
 * @param path the path to smooth
 * @param options the type of smoothing, `'asymmetric'` (the default),
 *     `'continuous'`, `'catmull-rom'` or `'geometric'`, its `factor`, and
 *     the range of segments to smooth, `from` and `to`, the end included, as
 *     indices that count from the end where negative
 * @return the smoothed path
 */
export function smooth(path: PathValues, options?: SmoothOptions): PathValues {
  return {
    segments: smoothSegments(getPathSegments(path), path.closed, options),
    closed: path.closed
  }
}

/**
 * Returns the path with fewer segments, fitted to its points within the
 * tolerance, as {@link PathItem#simplify()} does.
 *
 * @param path the path to simplify
 * @param options the `tolerance`, the largest distance of the curves from the
 *     points, `2.5` by default, and the range of segments to simplify, `from`
 *     and `to`, as with {@link smooth}
 * @return the simplified path
 */
export function simplify(
  path: PathValues,
  options?: SimplifyOptions
): PathValues {
  const segments = getPathSegments(path)
  const { length } = segments
  const { closed } = path
  if (!length) {
    return { segments, closed }
  }
  const { fitted, from, to, loop } = fitRange(segments, closed, options)
  const hasNeighbors = closed || from > 0 || to < length - 1
  return {
    segments:
      loop || !hasNeighbors
        ? fitted
        : from < 0
          ? [...segments.slice(to + 1, from + length), ...fitted]
          : [...segments.slice(0, from), ...fitted, ...segments.slice(to + 1)],
    closed
  }
}
