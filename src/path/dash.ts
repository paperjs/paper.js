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

// The dashes of path items, as the canvas draws them.

import {
  GEOMETRIC_EPSILON,
  Group,
  Path,
  Point,
  Segment,
  getAppliedCopy,
  getCurvePart,
  getCurveTimeAt,
  placeResult,
  setStrokeProfileRuns,
  takeStrokeProfile
} from '../internal.ts'
import type { PathItem } from './PathItem.ts'

export type DashOptions = {
  dashArray?: number[]
  dashOffset?: number
  insert?: boolean
}

export function dashPathItem(
  item: PathItem,
  options?: DashOptions | null
): Group {
  // As in outlinePathItem(), dashes that scale are cut in the item's own
  // coordinates, and the group keeps the item's matrix, as the item does:
  const isScaling = item.strokeScaling
  const path = isScaling
    ? item.clone({ insert: false }).reduce()
    : getAppliedCopy(item)
  let result = new Group({
    children: getDashes(
      (path._children ?? [path]) as Path[],
      options?.dashArray ?? item.dashArray,
      options?.dashOffset ?? item.dashOffset
    ),
    insert: false
  })
  result = placeResult(item, result, options)
  result.dashArray = []
  if (isScaling) {
    result.transform(item._matrix)
  }
  return result
}

// Returns the dashes of the paths as open paths, as the canvas draws them:
// the pattern starts over on each path, an odd number of lengths repeats
// to alternate dashes and gaps, and patterns without lengths leave the
// paths as they are. Each path is cut in one pass along its curves, and
// the dashes keep the parts of its stroke profile:
export function getDashes(
  paths: Path[],
  dashArray: number[],
  dashOffset: number
): Path[] {
  const count = dashArray.length
  const isDashed = dashArray.some(dash => dash > 0)
  const dashes: Path[] = []

  function getDash(i: number): number {
    return dashArray[((i % count) + count) % count]
  }

  function addDashes(path: Path) {
    const { curves, length } = path
    const profile = path._strokeProfile && takeStrokeProfile(path)
    let index = 0
    let start = 0
    let from = -dashOffset
    let j = 0

    // The curve and its time at the offset, walking on from the last
    // one, as the offsets only grow:
    function getLocation(offset: number): { index: number; time: number } {
      let curve = curves[index]
      while (index < curves.length - 1 && start + curve.length < offset) {
        start += curve.length
        curve = curves[++index]
      }
      return {
        index,
        time: getCurveTimeAt(
          curve.values,
          Math.min(offset - start, curve.length)
        ) || 0
      }
    }

    function addDash(from: number, to: number) {
      const a = getLocation(from)
      const b = getLocation(to)
      const segments: Segment[] = []
      for (let i = a.index; i <= b.index; i++) {
        const v = getCurvePart(
          curves[i].values,
          i === a.index ? a.time : 0,
          i === b.index ? b.time : 1
        )
        if (segments.length) {
          segments.at(-1)!.handleOut = new Point(
            v[2] - v[0],
            v[3] - v[1]
          )
        } else {
          segments.push(
            new Segment(
              new Point(v[0], v[1]),
              null,
              new Point(v[2] - v[0], v[3] - v[1])
            )
          )
        }
        segments.push(
          new Segment(
            new Point(v[6], v[7]),
            new Point(v[4] - v[6], v[5] - v[7])
          )
        )
      }
      const dash = new Path({ segments, insert: false })
      if (profile) {
        setStrokeProfileRuns(dash, [
          { part: profile, start: from, length: to - from }
        ])
      }
      dashes.push(dash)
    }

    // Step back in the pattern to where it starts before the path:
    while (from > 0) {
      from -= getDash(--j) + getDash(--j)
    }
    while (from < length) {
      const to = from + getDash(j++)
      if (Math.min(to, length) - Math.max(from, 0) > GEOMETRIC_EPSILON) {
        addDash(Math.max(from, 0), Math.min(to, length))
      }
      from = to + getDash(j++)
    }
  }

  for (let i = 0, l = paths.length; i < l; i++) {
    if (isDashed) {
      addDashes(paths[i])
    } else {
      dashes.push(paths[i])
    }
  }
  return dashes
}
