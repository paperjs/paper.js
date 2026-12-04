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
 * The boolean operations of path items, through the planar graph on plain
 * regions, see boolean/graph.ts.
 *
 * @author Harikrishnan Gopalakrishnan <hari.exeption@gmail.com>
 * @author Jan Boesenberg <jan.boesenberg@gmail.com>
 * @author Jürg Lehni <juerg@scratchdisk.com>
 */

import {
  CompoundPath,
  EPSILON,
  Item,
  Path,
  Point,
  getFeature,
  getPathValues,
  getRegion,
  getScope,
  getStrokeProfilePart,
  setStrokeProfileRuns,
  transformItem
} from '../internal.ts'
import type { Rectangle } from '../basic/Rectangle.ts'
import type { Operator } from '../boolean/graph.ts'
import type { PathItem } from './PathItem.ts'
import type { ProfilePart } from '../values/profile.ts'
import type { FillRule } from '../values/region.ts'

export type BooleanOperation =
  | 'unite'
  | 'intersect'
  | 'subtract'
  | 'exclude'
  | 'divide'

export type BooleanOptions = {
  insert?: boolean
  trace?: boolean
  stroke?: boolean
}

const { abs } = Math

// Returns a copy of the path item in its own coordinates, without its matrix,
// and without curves of zero length, which have no directions for joins and
// caps:
export function getLocalCopy(item: PathItem): PathItem {
  const copy = item.clone({ insert: false })
  copy.matrix.reset()
  return copy.reduce() as PathItem
}

// Returns a copy of the path item with all its matrices applied to its
// geometry, and without curves of zero length:
export function getAppliedCopy(
  item: PathItem,
  options?: { simplify?: boolean }
): PathItem {
  const copy = item.clone({ insert: false }).reduce(options) as PathItem
  return transformItem(copy, null, { recursively: true, setApplyMatrix: true })
}

/*
 * Closes the open paths of the path item with straight lines, as filling
 * them does.
 */
export function closePaths<T extends PathItem>(item: T): T {
  const paths = item._getPaths()
  for (let i = 0, l = paths.length; i < l; i++) {
    const path = paths[i]
    if (!path._closed && !path.isEmpty()) {
      // Close with epsilon tolerance, to avoid tiny straight
      // that would cause issues with intersection detection.
      // If the ends meet, this joins them and keeps the curve
      // that ends there. Only a new closing curve is straight
      // (#1929):
      const count = path._segments.length
      path.closePath(EPSILON)
      if (path._segments.length === count) {
        path.firstSegment.handleIn = [0, 0]
        path.lastSegment.handleOut = [0, 0]
      }
    }
  }
  return item
}

/*
 * Traces the outlines of the areas that the operator includes, see
 * traceGraph(), and returns them as paths. Where any of the operands' paths
 * has a stroke profile, each traced path takes the parts of the profiles of
 * the paths that it runs along.
 */
export function tracePaths(operands: PathItem[], operator: Operator): Path[] {
  const sources = operands.map(operand => operand._getPaths())
  const hasProfiles = sources.some(paths =>
    paths.some(path => path._strokeProfile)
  )
  // The profile of each path and the offsets of its curves, once needed:
  const profiles: Record<number, { part: ProfilePart; offsets: number[] }> = {}
  const getProfile = (path: Path) => {
    let offset = 0
    return (profiles[path.id] ??= {
      part: getStrokeProfilePart(path),
      offsets: path.curves.map(curve => {
        const start = offset
        offset += curve.length
        return start
      })
    })
  }

  const { traceGraph } = getFeature('boolean')
  const paths: Path[] = []
  for (const traced of traceGraph(operands.map(getRegion), operator)) {
    const path = new Path(Item.NO_INSERT)
    path.segments = traced.segments
    path.closed = true
    if (hasProfiles) {
      setStrokeProfileRuns(
        path,
        traced.sources.map(({ operand, path, curve, time1, time2 }) => {
          const source = sources[operand][path]
          const { part, offsets } = getProfile(source)
          const reversed = time1 > time2
          const from = reversed ? time2 : time1
          const { curves } = source
          return {
            part,
            start: offsets[curve] + curves[curve].getPartLength(0, from),
            length: curves[curve].getPartLength(from, reversed ? time1 : time2),
            reversed
          }
        })
      )
    }
    // Only add paths that cover an area to the result.
    if (path.area !== 0) {
      paths.push(path)
    }
  }
  return paths
}

export function createResult(
  paths: PathItem[],
  simplify: boolean,
  path1: PathItem,
  path2: PathItem | PathItem[] | null | undefined,
  options?: BooleanOptions
): PathItem {
  let result = new CompoundPath(Item.NO_INSERT) as PathItem
  result.addChildren(paths)
  // See if the item can be reduced to just a simple Path.
  result = result.reduce({ simplify }) as PathItem
  return placeResult(
    path1,
    result,
    options,
    ([] as PathItem[]).concat(path2 ?? [])
  )
}

// Inserts the result unless the options say otherwise, above the item or
// whichever of the others that are its siblings appears furthest up in the
// stack, with the item's attributes:
export function placeResult<T extends Item>(
  item: PathItem,
  result: T,
  options?: { insert?: boolean } | null,
  others: PathItem[] = []
): T {
  const { insert = getScope().settings.insertItems } = options ?? {}
  if (insert) {
    let above = item
    for (const other of others) {
      // Siblings have indices:
      if (item.isSibling(other) && other.index! > above.index!) {
        above = other
      }
    }
    result.insertAbove(above)
  }
  result.copyAttributes(item, true)
  return result
}

export function traceBoolean(
  path1: PathItem,
  path2: PathItem | PathItem[] | null | undefined,
  operation: Exclude<BooleanOperation, 'divide'>,
  options?: BooleanOptions
): PathItem {
  // Only support subtract and intersect operations when computing stroke
  // based boolean operations (options.split = true).
  if (
    options &&
    (options.trace === false || options.stroke) &&
    /^(subtract|intersect)$/.test(operation)
  ) {
    return splitBoolean(path1, path2, operation, options)
  }
  const { booleanOperators } = getFeature('boolean')
  // We do not modify the operands themselves, but trace copies of them.
  // NOTE: The result paths might not belong to the same type i.e.
  // subtract(A:Path, B:Path):CompoundPath etc.
  let paths: Path[]
  if (operation === 'exclude' && Array.isArray(path2) && path2.length > 1) {
    // Resolved on its own, each path fills where its winding is odd.
    // So together, they fill where an odd number of them do, as one
    // compound path with the even-odd rule:
    const items = [path1].concat(path2)
    const compound = new CompoundPath(Item.NO_INSERT)
    compound.fillRule = 'evenodd'
    for (let i = 0, l = items.length; i < l; i++) {
      compound.addChildren(
        tracePaths(
          [closePaths(getAppliedCopy(items[i], { simplify: true }))],
          booleanOperators.unite
        )
      )
    }
    paths = tracePaths([compound], booleanOperators.unite)
  } else {
    paths = tracePaths(
      getOperands(path1, combinePaths(path2, operation)),
      booleanOperators[operation]
    )
  }
  return createResult(paths, true, path1, path2, options)
}

/*
 * Combines a list of paths into the one path that path1 is operated on
 * with, pairwise in a balanced tree so that each step only meets results
 * of similar size. To subtract them, we subtract their union.
 */
function combinePaths(
  paths: PathItem | PathItem[] | null | undefined,
  operation: BooleanOperation
): PathItem | null {
  const isUnite = operation === 'unite' || operation === 'subtract'

  type Entry = { path: PathItem; bounds: Rectangle; center: Point }

  function combine(entries: Entry[]): PathItem {
    if (entries.length > 1) {
      if (isUnite) {
        // Split the paths along the longer side of their bounds,
        // so each step unites paths that lie close to each other:
        let { bounds } = entries[0]
        for (let i = 1, l = entries.length; i < l; i++) {
          bounds = bounds.unite(entries[i].bounds)
        }
        const key = bounds.width > bounds.height ? 'x' : 'y'
        entries.sort(
          (entry1, entry2) => entry1.center[key] - entry2.center[key]
        )
      }
      const middle = entries.length >> 1
      return traceBoolean(
        combine(entries.slice(0, middle)),
        combine(entries.slice(middle)),
        // Besides those, only intersect combines several paths:
        isUnite ? 'unite' : 'intersect',
        { insert: false }
      )
    }
    return entries[0].path
  }

  const entries = ([] as PathItem[]).concat(paths ?? []).map(path => {
    const { bounds } = path
    return { path, bounds, center: bounds.center }
  })
  return entries.length ? combine(entries) : null
}

export function splitBoolean(
  path1: PathItem,
  path2: PathItem | PathItem[] | null | undefined,
  operation: BooleanOperation,
  options?: BooleanOptions
): PathItem {
  const _path1 = getAppliedCopy(path1, { simplify: true })
  // Splitting needs a second path:
  const _path2 = getAppliedCopy(combinePaths(path2, operation)!, {
    simplify: true
  })
  const sources = _path1._getPaths()
  const parts: Record<number, ProfilePart> = {}
  const paths: Path[] = []
  const { splitGraph } = getFeature('boolean')
  for (const piece of splitGraph(getRegion(_path1).paths, getRegion(_path2))) {
    if (
      operation === 'divide' ||
      piece.isInside !== (operation === 'subtract')
    ) {
      const source = sources[piece.source]
      if (piece.isWhole) {
        paths.push(source)
      } else {
        const path = new Path({ segments: piece.segments, insert: false })
        // The pieces keep the parts of the profiles of their paths:
        if (source._strokeProfile) {
          setStrokeProfileRuns(path, [
            {
              part: (parts[piece.source] ??= getStrokeProfilePart(source)),
              start: piece.offset,
              length: path.length
            }
          ])
        }
        paths.push(path)
      }
    }
  }
  return createResult(paths, false, path1, path2, options)
}

/*
 * Reorients the paths so that they fill the same area by any fill rule as
 * they do by the given one: The graph traces the outlines of that area, and
 * each path that an outline runs along takes its orientation, or is left out
 * if none does. Outlines that run along several paths, which touch or cross
 * there, or along parts of one, replace them. The outer paths get the given
 * orientation, by default that of the largest path.
 */
export function reorientPaths(
  paths: Path[],
  fillRule: FillRule,
  clockwise?: boolean
): Path[] {
  if (paths.length) {
    clockwise ??= paths.reduce((largest, path) =>
      abs(path.area) > abs(largest.area) ? path : largest
    ).clockwise
    const outlines = getFeature('boolean').traceGraph(
      [
        {
          fillRule,
          paths: paths.map(path => ({
            ...getPathValues(path),
            closed: true
          }))
        }
      ],
      inside => inside
    )
    // How many outlines run along each path:
    const counts = paths.map(() => 0)
    for (const { sources } of outlines) {
      for (const index of new Set(sources.map(source => source.path))) {
        counts[index]++
      }
    }
    // The paths of the result at the index of the first path that their
    // outline runs along, to keep their order:
    const results: Path[][] = paths.map(() => [])
    for (const { segments, sources } of outlines) {
      const indices = [...new Set(sources.map(source => source.path))]
      const index = Math.min(...indices)
      let path = paths[index]
      if (indices.length === 1 && counts[index] === 1) {
        // The graph traces outer paths clockwise:
        const { time1, time2 } = sources[0]
        if (time1 > time2 === clockwise) {
          path.reverse()
        }
      } else {
        path = new Path(Item.NO_INSERT)
        path.segments = segments
        path.closed = true
        path.clockwise = path.clockwise === clockwise
      }
      results[index].push(path)
    }
    return results.flat()
  } else {
    return paths
  }
}

/*
 * Prepares the operands of a boolean operation. Without path2, the
 * operation resolves path1 on its own.
 */
export function getOperands(
  path1: PathItem,
  path2?: PathItem | null
): PathItem[] {
  const operands = [closePaths(getAppliedCopy(path1, { simplify: true }))]
  if (path2) {
    operands.push(closePaths(getAppliedCopy(path2, { simplify: true })))
  }
  return operands
}
