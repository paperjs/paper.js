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
  createPathItem,
  getFeature,
  getPathArea,
  getPathValues,
  getPenPart,
  getProfileEntries,
  getRegion,
  setPenEntries,
  setTracedPens,
  shouldInsert,
  transformItem
} from '../internal.ts'
import type { Operator, Source } from '../boolean/graph.ts'
import type { PathItem } from './PathItem.ts'
import type { ProfilePart } from '../values/profile.ts'
import type { FillRule, RegionValues } from '../values/region.ts'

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

const { abs, min } = Math

// Returns a copy of the path item in its own coordinates, without its matrix
// but with those of its children applied, and without curves of zero length,
// which have no directions for joins and caps:
export function getLocalCopy(item: PathItem): PathItem {
  const copy = item.clone({ insert: false })
  copy.matrix.reset()
  if (copy._children) {
    transformItem(copy, null, { recursively: true, setApplyMatrix: true })
  }
  return copy.reduce()
}

// Returns a copy of the path item with all its matrices applied to its
// geometry, and without curves of zero length, in the coordinates of the
// target's parent if there is one:
export function getAppliedCopy(
  item: PathItem,
  options?: { simplify?: boolean },
  target?: PathItem
): PathItem {
  const copy = item.clone({ insert: false }).reduce(options)
  return transformItem(copy, target?._getMatrixFrom(item) ?? null, {
    recursively: true,
    setApplyMatrix: true
  })
}

// Closes the open paths of the path item with straight lines, as filling
// them does.
export function closePaths<T extends PathItem>(item: T): T {
  for (const path of item._getPaths()) {
    if (!path._closed && !path.isEmpty()) {
      // Close with epsilon tolerance, to avoid tiny straight curves
      // that would cause issues with intersection detection.
      // If the ends meet, this joins them and keeps the curve
      // that ends there. Only a new closing curve is straight
      // (#1929):
      const count = path._segments.length
      path.closePath(EPSILON)
      if (path._segments.length === count) {
        path.firstSegment!.handleIn = [0, 0]
        path.lastSegment!.handleOut = [0, 0]
      }
    }
  }
  return item
}

// Traces the outlines of the areas that the operator includes, see
// traceGraph(), and returns them as paths, with the pens of the paths that they
// run along.
export function tracePaths(operands: PathItem[], operator: Operator): Path[] {
  const { traceGraph } = getFeature('boolean')
  const traced = traceGraph(operands.map(getRegion), operator).map(
    ({ segments, sources }) => ({
      path: new Path({ segments, closed: true, insert: false }),
      sources
    })
  )
  const paths = operands.map(operand => operand._getPaths())
  setTracedPens(traced, ({ operand, path }) => paths[operand][path])
  // Only add paths that cover an area to the result.
  return traced.map(({ path }) => path).filter(path => path.area !== 0)
}

export function createResult(
  paths: PathItem[],
  reduceOptions: { simplify: boolean },
  path1: PathItem,
  path2: PathItem | PathItem[] | null | undefined,
  options?: BooleanOptions
): PathItem {
  const compoundPath = new CompoundPath(Item.NO_INSERT)
  compoundPath.addChildren(paths)
  // See if the item can be reduced to a simple Path.
  const result = compoundPath.reduce(reduceOptions)
  return placeResult(path1, result, options, [path2 ?? []].flat())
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
  if (shouldInsert(options)) {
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
  // Only subtract and intersect split by strokes:
  if (
    options &&
    (options.trace === false || options.stroke) &&
    (operation === 'subtract' || operation === 'intersect')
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
    const compound = new CompoundPath(Item.NO_INSERT)
    compound.fillRule = 'evenodd'
    const items = [path1, ...path2]
    const target = getTarget(items)
    for (const item of items) {
      compound.addChildren(
        tracePaths([getOperand(item, target)], booleanOperators.unite)
      )
    }
    paths = tracePaths([compound], booleanOperators.unite)
  } else {
    const operand2 = combinePaths(path1, path2, operation)
    // Without other paths, each operation resolves the path on its own:
    paths = tracePaths(
      getOperands(path1, operand2),
      booleanOperators[operand2 ? operation : 'unite']
    )
  }
  return createResult(paths, { simplify: true }, path1, path2, options)
}

// Combines a list of paths into the one path that the item is operated on
// with, see uniteRegions() and combineBalanced(). To subtract them, we subtract
// their union.
function combinePaths(
  item: PathItem,
  paths: PathItem | PathItem[] | null | undefined,
  operation: BooleanOperation
): PathItem | null {
  const list = [paths ?? []].flat()
  const { booleanOperators, combineBalanced, traceRegions, uniteRegions } =
    getFeature('boolean')
  const target = getTarget([item, ...list])
  const getOperandRegion = (path: PathItem) =>
    getRegion(getOperand(path, target))
  // Besides those, only intersect combines several paths:
  const isUnite = operation === 'unite' || operation === 'subtract'
  const combination = isUnite ? 'unite' : 'intersect'
  return list.length < 2
    ? (list[0] ?? null)
    : list.some(item => item.hasPen())
      ? // Pens need the items of each step:
        combineBalanced(
          list.map(path =>
            target._getMatrixFrom(path)
              ? getAppliedCopy(path, {}, target)
              : path
          ),
          (path1: PathItem, path2: PathItem) =>
            traceBoolean(path1, path2, combination, { insert: false }),
          isUnite ? (path: PathItem) => path.bounds : undefined
        )
      : // Without them, the steps combine regions, and only the result
        // becomes an item:
        createPathItem(
          isUnite
            ? uniteRegions(list.map(getOperandRegion))
            : combineBalanced(
                list.map(getOperandRegion),
                (region1: RegionValues, region2: RegionValues) =>
                  traceRegions(region1, region2, booleanOperators.intersect)
              )
        )
}

export function splitBoolean(
  path1: PathItem,
  path2: PathItem | PathItem[] | null | undefined,
  operation: BooleanOperation,
  options?: BooleanOptions
): PathItem {
  const operand1 = getAppliedCopy(path1, { simplify: true })
  const operand2 = combinePaths(path1, path2, operation)
  const sources = operand1._getPaths()
  const parts: Record<number, ProfilePart> = {}
  const paths: Path[] = []
  const { splitGraph } = getFeature('boolean')
  const pieces = splitGraph(
    getRegion(operand1).paths,
    // Without a second path, all pieces lie outside of it:
    operand2
      ? getRegion(getAppliedCopy(operand2, { simplify: true }, path1))
      : { fillRule: 'nonzero', paths: [] }
  )
  for (const piece of pieces) {
    // Without a second path, each operation keeps all pieces:
    if (
      !operand2 ||
      operation === 'divide' ||
      piece.isInside !== (operation === 'subtract')
    ) {
      const source = sources[piece.source]
      if (piece.isWhole) {
        paths.push(source)
      } else {
        const path = new Path({ segments: piece.segments, insert: false })
        // The pieces keep the pens of their paths:
        if (source.hasPen()) {
          const part = (parts[piece.source] ??= getPenPart(source))
          const { offset } = piece
          setPenEntries(
            path,
            getProfileEntries(part, offset, offset + path.length)
          )
        }
        paths.push(path)
      }
    }
  }
  return createResult(paths, { simplify: false }, path1, path2, options)
}

// Reorients the paths so that they fill the same area by any fill rule as
// they do by the given one: The graph traces the outlines of that area, and
// each path that an outline runs along takes its orientation, or is left out
// if none does. Outlines that run along several paths, which touch or cross
// there, or along parts of one, replace them. The outer paths get the given
// orientation, by default that of the largest path.
export function reorientPaths(
  paths: Path[],
  fillRule: FillRule,
  clockwise?: boolean
): Path[] {
  if (paths.length) {
    // As the children of a compound path, through their matrices:
    const values = paths.map(path =>
      getPathValues(path, path._matrix._orNullIfIdentity())
    )
    const largest = values
      .map(getPathArea)
      .reduce((largest, area) => (abs(area) > abs(largest) ? area : largest))
    clockwise ??= largest >= 0
    const outlines = getFeature('boolean').traceGraph(
      [
        {
          fillRule,
          paths: values.map(path => ({ ...path, closed: true }))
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
    const traced: { path: Path; sources: Source[] }[] = []
    for (const { segments, sources } of outlines) {
      const indices = [...new Set(sources.map(source => source.path))]
      const index = min(...indices)
      let path = paths[index]
      // The graph traces outer paths clockwise:
      if (indices.length === 1 && counts[index] === 1) {
        const { time1, time2 } = sources[0]
        if (time1 > time2 === clockwise) {
          path.reverse()
        }
      } else {
        path = new Path({ segments, closed: true, insert: false })
        traced.push({ path, sources })
      }
      results[index].push(path)
    }
    setTracedPens(traced, source => paths[source.path])
    for (const { path } of traced) {
      path.clockwise = path.clockwise === clockwise
    }
    return results.flat()
  } else {
    return paths
  }
}

// Prepares the operands of a boolean operation. Without path2, the
// operation resolves path1 on its own.
export function getOperands(
  path1: PathItem,
  path2?: PathItem | null
): PathItem[] {
  return path2
    ? [getOperand(path1), getOperand(path2, path1)]
    : [getOperand(path1)]
}

function getOperand(item: PathItem, target?: PathItem): PathItem {
  return closePaths(getAppliedCopy(item, { simplify: true }, target))
}

// Returns the path whose parent's coordinates the operation takes place in,
// see Item#_getMatrixFrom():
function getTarget(items: PathItem[]): PathItem {
  return items.find(item => item._parent) ?? items[0]
}
