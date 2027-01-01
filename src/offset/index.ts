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
 * as in {@link paper/boolean}, and with its `parseSvgPath()` and
 * `formatSvgPath()` for SVG path data.
 *
 * @example
 * import { outline } from 'paper/offset'
 * const line = { segments: [[0, 0], [100, 0]], closed: false }
 * const stroke = outline([line], { width: 20, cap: 'round' })
 *
 * @module paper/offset
 */
import type { PathValues, RegionValues } from '../values/index.ts'
import { offsetPath } from './offset.ts'
import type { OffsetOptions } from './offset.ts'
import { outlineStroke } from './outline.ts'
import type { OutlineOptions, StrokePath } from './outline.ts'
import {
  booleanOperators,
  traceRegions,
  uniteRegions
} from '../boolean/operations.ts'

import { getPathDashes, getPathLength } from '../values/path.ts'
import { getProfileEntries, getProfilePens } from '../values/profile.ts'
import type { ProfileEntry } from '../values/profile.ts'

export { formatSvgPath, parseSvgPath } from '../values/index.ts'
export type { PathValues, RegionValues } from '../values/index.ts'
export { offsetPath }
export type { OffsetOptions } from './offset.ts'
export type { OutlineOptions } from './outline.ts'

const { abs } = Math

/**
 * A stop of the stroke profile of a path: the pen that draws its stroke at an
 * offset along it, an ellipse with a scale, a ratio and an angle, as the
 * {@link Segment#pen} of segments.
 */
export type ProfileStop = ProfileEntry

/**
 * A path to outline, with the stops of its stroke profile, if it has one.
 */
export type ProfilePath = PathValues & { profile?: ProfileStop[] }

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
  { join = 'miter', miterLimit = 10 }: OffsetOptions = {}
): RegionValues {
  if (distance) {
    // United with the outline of the region's strokes, or without it:
    const stroke = outlineStroke(
      region.paths,
      abs(distance),
      join,
      'butt',
      miterLimit
    )
    return distance > 0
      ? uniteRegions([region, stroke])
      : traceRegions(region, stroke, booleanOperators.subtract)
  } else {
    return region
  }
}

// The function also stands for offsetting in `use(offset)` with
// `paper/core`, with what the path items use of it:
offset.feature = {
  name: 'offset' as const,
  offset,
  offsetPath,
  outline
}

/**
 * Returns the outline of the strokes of the paths, as the region that they
 * cover.
 *
 * @param paths the paths to outline, each with its stroke profile as
 *     `profile`, if it has one
 * @param options the width of the strokes, their join, cap and miter limit,
 *     and their dashes as a dash array with its offset and alignment, as with
 *     {@link PathItem#outline()}
 * @return the region of the outline
 */
export function outline(
  paths: ProfilePath[],
  {
    width = 1,
    join = 'miter',
    cap = 'butt',
    miterLimit = 10,
    dashArray = [],
    dashOffset,
    dashAlignment
  }: OutlineOptions = {}
): RegionValues {
  const strokes = paths.flatMap((path): StrokePath | StrokePath[] => {
    const { closed, profile } = path
    const dashes = getPathDashes(path, dashArray, dashOffset, dashAlignment)
    if (!profile) return dashes ? dashes.map(dash => dash.path) : path
    const part = { entries: profile, length: getPathLength(path), closed }
    // Each dash keeps the part of the profile where it lies:
    return dashes
      ? dashes.map(({ path: dash, from, to }) => ({
          ...dash,
          pens: getProfilePens({
            entries: getProfileEntries(part, from, to),
            length: getPathLength(dash),
            closed: false
          })
        }))
      : { ...path, pens: getProfilePens(part) }
  })
  return outlineStroke(strokes, width / 2, join, cap, miterLimit)
}
