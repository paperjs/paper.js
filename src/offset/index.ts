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
 * The offsets and stroke outlines of plain descriptions of paths, without the
 * items of the library, imported as `paper/offset`, with paths and regions
 * as in {@link paper/boolean}, and with its `parseSVGPath()` and
 * `formatSVGPath()` for SVG path data.
 *
 * @example
 * import { outline } from 'paper/offset'
 * const line = { segments: [[0, 0], [100, 0]], closed: false }
 * const stroke = outline([line], { width: 20, cap: 'round' })
 *
 * @module paper/offset
 */
import type { PathValues, RegionValues } from '../values/index.ts'
import { offsetPath, offsetRegion } from './offset.ts'
import type { OffsetOptions } from './offset.ts'
import { outlineStroke } from './outline.ts'
import type { OutlineOptions } from './outline.ts'

import { getPathDashes } from '../values/path.ts'

export { formatSVGPath, parseSVGPath } from '../values/index.ts'
export type { PathValues, RegionValues } from '../values/index.ts'
export { offsetPath }
export type { OffsetOptions } from './offset.ts'
export type { OutlineOptions } from './outline.ts'

/**
 * Returns the region grown by the distance, or shrunk where it is negative.
 *
 * @param region the region to offset
 * @param distance the distance to offset it by
 * @param options the join at corners, `'miter'`, `'round'` or `'bevel'`,
 *     and the miter limit, as with {@link PathItem#offset()}
 * @return the offset region
 */
export function offset(
  region: RegionValues,
  distance: number,
  options?: OffsetOptions
): RegionValues {
  return offsetRegion(region, distance, options)
}

// The function also stands for offsetting in `use(offset)` with
// `paper/core`, with what the path items use of it:
offset.feature = {
  name: 'offset' as const,
  offsetRegion,
  offsetPath,
  outlineStroke
}

/**
 * Returns the outline of the strokes of the paths, as the region that they
 * cover.
 *
 * @param paths the paths to outline
 * @param options the width of the strokes, their join, cap and miter limit,
 *     and their dashes as a dash array with its offset, as with
 *     {@link PathItem#outline()}
 * @return the region of the outline
 */
export function outline(
  paths: PathValues[],
  {
    width = 1,
    join = 'miter',
    cap = 'butt',
    miterLimit = 10,
    dashArray = [],
    dashOffset
  }: OutlineOptions = {}
): RegionValues {
  const dashed = paths.flatMap(path => {
    const dashes = getPathDashes(path, dashArray, dashOffset)
    return dashes ? dashes.map(dash => dash.path) : path
  })
  return outlineStroke(dashed, width / 2, join, cap, miterLimit)
}
