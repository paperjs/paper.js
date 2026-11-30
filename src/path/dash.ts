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
  Group,
  Path,
  getAppliedCopy,
  getPathDashes,
  getPathValues,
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
    ? (item.clone({ insert: false }).reduce() as PathItem)
    : getAppliedCopy(item)
  let result = new Group({
    children: getDashes(
      path._getPaths(),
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

// Returns the dashes of the paths as open paths, see getPathDashes(), or the
// paths themselves if the pattern leaves them as they are. The dashes keep
// the parts of the stroke profiles of their paths:
export function getDashes(
  paths: Path[],
  dashArray: number[],
  dashOffset: number
): Path[] {
  return paths.flatMap(path => {
    const dashes = getPathDashes(getPathValues(path), dashArray, dashOffset)
    if (!dashes) return path
    const profile = path._strokeProfile && takeStrokeProfile(path)
    return dashes.map(({ path: { segments }, from, to }) => {
      const dash = new Path({ segments, insert: false })
      if (profile) {
        setStrokeProfileRuns(dash, [
          { part: profile, start: from, length: to - from }
        ])
      }
      return dash
    })
  })
}
