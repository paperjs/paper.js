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
 * The boolean operations on plain descriptions of paths, without the items of
 * the library, imported as `paper/boolean`. A path is `{ segments, closed }`,
 * with each segment as its point `[x, y]`, or as `[point, handleIn,
 * handleOut]` with the handles relative to the point. A region is `{ paths,
 * fillRule }`: the paths that are filled as one by the fill rule, `'nonzero'`
 * or `'evenodd'`, with open paths closed by straight lines. The results have
 * their segments as `[point, handleIn, handleOut]`. `parseSVGPath()` reads
 * paths from SVG path data, and `formatSVGPath()` writes them as such.
 *
 * @example
 * import { unite } from 'paper/boolean'
 * const square = x => ({
 *   paths: [{
 *     segments: [[x, 0], [x + 100, 0], [x + 100, 100], [x, 100]],
 *     closed: true
 *   }],
 *   fillRule: 'nonzero'
 * })
 * const union = unite([square(0), square(50)])
 *
 * @example
 * import { formatSVGPath, parseSVGPath, subtract } from 'paper/boolean'
 * const getRegion = data => ({
 *   paths: parseSVGPath(data),
 *   fillRule: 'nonzero'
 * })
 * const { paths } = subtract(
 *   getRegion('M0,0h100v100h-100z'),
 *   getRegion('M50,50h100v100h-100z')
 * )
 * const data = formatSVGPath(paths)
 *
 * @example
 * // The functions need no window, so they also run in workers, on the
 * // regions of path items, see `PathItem#toRegion()`:
 * import * as boolean from 'paper/boolean'
 * onmessage = ({ data: { name, args } }) =>
 *   postMessage(boolean[name](...args))
 *
 * @example
 * // On the page, with the script above as worker.js:
 * const worker = new Worker(new URL('./worker.js', import.meta.url), {
 *   type: 'module'
 * })
 * worker.onmessage = ({ data }) => PathItem.create(data)
 * worker.postMessage({
 *   name: 'unite',
 *   args: [[path1.toRegion(), path2.toRegion()]]
 * })
 *
 * @module paper/boolean
 */
import { Point } from '../basic/Point.ts'
import { createGraph, traceGraph } from './graph.ts'
import { splitGraph } from './split.ts'
import {
  booleanOperators,
  combineBalanced,
  excludeRegions,
  subtractRegions,
  traceRegions,
  uniteRegions
} from './operations.ts'
import { containsPoint, getPathCurves } from '../values/index.ts'
import type { PathValues, RegionValues } from '../values/index.ts'

export { formatSVGPath, parseSVGPath } from '../values/index.ts'
export type { PathValues, RegionValues } from '../values/index.ts'

/**
 * Unites the regions.
 *
 * @param regions the regions to unite
 * @return the region that they cover together
 */
export function unite(regions: RegionValues[]): RegionValues {
  if (regions.length) {
    return uniteRegions(regions)
  } else {
    throw new TypeError('Invalid regions: none to unite.')
  }
}

/**
 * Subtracts the other regions from the region.
 *
 * @param region the region to subtract from
 * @param others the region or regions to subtract
 * @return the part of the region that the others don't cover
 */
export function subtract(
  region: RegionValues,
  others: RegionValues | RegionValues[]
): RegionValues {
  const list = toList(others)
  // The union of the others, as path items subtract it:
  return list.length
    ? subtractRegions(region, uniteRegions(list))
    : uniteRegions([region])
}

/**
 * Intersects the region with the other regions.
 *
 * @param region the region to intersect
 * @param others the region or regions to intersect it with
 * @return the part of the region that all others cover
 */
export function intersect(
  region: RegionValues,
  others: RegionValues | RegionValues[]
): RegionValues {
  const list = toList(others)
  return list.length
    ? list.reduce(
        (result, other) =>
          traceRegions(result, other, booleanOperators.intersect),
        region
      )
    : uniteRegions([region])
}

/**
 * Excludes the other regions from the region, and the region from them.
 *
 * @param region the region to exclude
 * @param others the region or regions to exclude it with
 * @return the parts that either the region or the others cover, not both
 */
export function exclude(
  region: RegionValues,
  others: RegionValues | RegionValues[]
): RegionValues {
  const list = toList(others)
  // Several others at once, as path items exclude them, and the region
  // resolved on its own without any:
  return list.length > 1
    ? excludeRegions([region, ...list])
    : traceRegions(region, list[0] ?? null, booleanOperators.exclude)
}

/**
 * Checks whether the region contains the point, which it also does on its
 * outline.
 *
 * @param region the region to check
 * @param point the point, as `[x, y]`
 * @return true if the region contains the point
 */
export function contains(region: RegionValues, [x, y]: number[]): boolean {
  return containsPoint(
    region.paths.flatMap(getPathCurves),
    region.fillRule,
    new Point(x, y)
  )
}

/**
 * Splits the paths where they cross the outline of the region. The pieces
 * along the outline count as inside of it.
 *
 * @param paths the paths to split, open or closed
 * @param region the region to split them by
 * @return the pieces inside the region and outside of it, in their order
 *     along the paths
 */
export function split(
  paths: PathValues[],
  region: RegionValues
): { inside: PathValues[]; outside: PathValues[] } {
  const inside: PathValues[] = []
  const outside: PathValues[] = []
  for (const { segments, closed, isInside } of splitGraph(paths, region)) {
    ;(isInside ? inside : outside).push({ segments, closed })
  }
  return { inside, outside }
}

function toList(others: RegionValues | RegionValues[]): RegionValues[] {
  return Array.isArray(others) ? others : [others]
}

/**
 * The boolean operations of path items, for `use(boolean)` with
 * `paper/core`, see the `use()` function there.
 */
export const boolean = {
  feature: {
    name: 'boolean' as const,
    booleanOperators,
    combineBalanced,
    createGraph,
    splitGraph,
    traceGraph,
    traceRegions
  }
}
