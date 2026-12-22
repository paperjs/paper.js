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

/*
 * The outlines of strokes, with the offsets of curves after kurbo by Raph
 * Levien and the Linebender contributors, and the areas of tight turns after
 * "Converting Stroked Primitives to Filled Primitives" by Diego Nehab. They
 * work on plain paths, without path items.
 *
 * @author Jan Bösenberg <jan.boesenberg@gmail.com>
 * @author Jürg Lehni <juerg@scratchdisk.com>
 */

import { uniteRegions } from '../boolean/operations.ts'
import { Point } from '../basic/Point.ts'
import {
  getCurve,
  getPathSegments,
  isStraightCurve
} from '../values/index.ts'
import type {
  PathValues,
  RegionValues,
  SegmentValues
} from '../values/index.ts'
import { ProfileSweep } from './profile.ts'
import type { StrokePens } from '../values/profile.ts'
import { RoundSweep } from './round.ts'
import { isThin } from './curves.ts'
import type { DashAlignment, StrokeCap, StrokeJoin } from '../values/path.ts'
import type { OffsetOptions } from './offset.ts'

export type OutlineOptions = OffsetOptions & {
  width?: number
  cap?: StrokeCap
  dashArray?: readonly number[]
  dashOffset?: number
  dashAlignment?: DashAlignment
}

// A path to outline the stroke of, with the pens of its stroke profile:
export type StrokePath = PathValues & { pens?: StrokePens }

const { min, max } = Math

// The largest error of the offsets, and of their radius for small ones:
const errorThreshold = 0.1
const errorRatio = 0.01

// Returns the outline of the strokes of the paths, as the union of the areas
// that their pens sweep, see Sweep. The curves are split into parts that
// each sweep in one direction, so that no opposite windings cancel.
export function outlineStroke(
  paths: StrokePath[],
  radius: number,
  join: StrokeJoin,
  cap: StrokeCap,
  miterLimit: number
): RegionValues {
  const tolerance = min(errorThreshold, radius * errorRatio)
  const stroke = { radius, tolerance, join, cap, miterLimit }
  const areas: RegionValues[] = []
  for (const path of paths) {
    const sweep = path.pens
      ? new ProfileSweep(path, path.pens, stroke)
      : new RoundSweep(path, stroke)
    areas.push(...sweep.sweep())
  }
  return areas.length
    ? removeHairlines(uniteRegions(areas), tolerance)
    : { paths: [], fillRule: 'nonzero' }
}

// Removes the contours of no area that the union keeps where the edges of the
// areas lie within the tolerance of each other without meeting, as at the
// ends of folds in stroke profiles: paths thinner than the tolerance, and
// spikes, where a path runs out and back along itself:
function removeHairlines(
  { paths, fillRule }: RegionValues,
  tolerance: number
): RegionValues {
  const result: PathValues[] = []
  for (const path of paths) {
    const segments = removeSpikes(getPathSegments(path), tolerance)
    const cleaned = { segments, closed: path.closed }
    if (!isThin({ paths: [cleaned], fillRule }, tolerance)) {
      result.push(cleaned)
    }
  }
  return { paths: result, fillRule }
}

// Returns the segments of the closed path without its spikes: straight lines
// out to a tip beyond the tolerance and back within it, as the ends of strips
// leave them. Curved pieces and shorter ones are left as they are:
function removeSpikes(
  segments: SegmentValues[],
  tolerance: number
): SegmentValues[] {
  const result = segments.slice()
  for (let i = 0; i < result.length && result.length > 2;) {
    const { length } = result
    const previous = (i + length - 1) % length
    const next = (i + 1) % length
    const point1 = new Point(result[previous][0])
    const point2 = new Point(result[next][0])
    const isSpike = (
      isStraightCurve(getCurve(result[previous], result[i])) &&
      isStraightCurve(getCurve(result[i], result[next])) &&
      point1.isClose(point2, tolerance) &&
      !point1.isClose(new Point(result[i][0]), tolerance)
    )
    if (isSpike) {
      // The tip and the segment after it go, and the one before it takes the
      // handle out of the one after it:
      const [point, handleIn] = result[previous]
      result[previous] = [point, handleIn, result[next][2]]
      result.splice(max(i, next), 1)
      result.splice(min(i, next), 1)
      i = 0
    } else {
      i++
    }
  }
  return result
}
