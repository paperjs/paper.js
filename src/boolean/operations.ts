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

// The operations on regions through the planar graph, for the steps between
// which no path items are needed.
import { Point } from '../basic/Point.ts'
import { Rectangle } from '../basic/Rectangle.ts'
import { findBoundsCollisions } from '../util/collisions.ts'
import { getOperandsEpsilon, traceGraph } from './graph.ts'
import type { Operator } from './graph.ts'
import { getPathArea, getRegionBounds, reduceRegion } from '../values/index.ts'
import type { PathValues, RegionValues } from '../values/index.ts'

// The boolean operators decide if an area is part of the result, from
// whether it is inside each of the two operands:
export const booleanOperators: Record<
  'unite' | 'intersect' | 'subtract' | 'exclude',
  Operator
> = {
  unite: (inside1, inside2) => inside1 || inside2,
  intersect: (inside1, inside2) => inside1 && inside2,
  subtract: (inside1, inside2) => inside1 && !inside2,
  exclude: (inside1, inside2) => inside1 !== inside2
}

// Unites the regions, in the groups whose bounds meet, as those of different
// groups can't change each other. In each group, the first region is united with
// the union of the others, and resolved on its own if it is the only one.
// Between the steps, the results are reduced as path items are:
export function uniteRegions(regions: RegionValues[]): RegionValues {
  const paths = groupRegions(regions.map(reduceRegion)).flatMap(
    ([first, ...others]) =>
      trace(
        first,
        others.length
          ? combineBalanced(
              others,
              (region1, region2) =>
                trace(region1, region2, booleanOperators.unite),
              getRegionBounds
            )
          : null,
        booleanOperators.unite
      ).paths
  )
  return { paths, fillRule: regions[0].fillRule }
}

// Splits the regions into groups that are connected through bounds that meet,
// keeping their order:
function groupRegions(regions: RegionValues[]): RegionValues[][] {
  const bounds = regions.map(region => {
    const { left, top, right, bottom } = getRegionBounds(region)
    return [left, top, right, bottom]
  })
  // The graphs of the groups look for collisions within twice their epsilon,
  // which is never larger than that of all regions:
  const collisions = findBoundsCollisions(
    bounds,
    bounds,
    2 * getOperandsEpsilon(regions)
  )
  const groups: RegionValues[][] = []
  const isGrouped: boolean[] = []
  for (let i = 0; i < regions.length; i++) {
    if (!isGrouped[i]) {
      isGrouped[i] = true
      // The group grows while we go through it:
      const group = [i]
      for (const index of group) {
        for (const other of collisions[index]) {
          if (!isGrouped[other]) {
            isGrouped[other] = true
            group.push(other)
          }
        }
      }
      group.sort((index1, index2) => index1 - index2)
      groups.push(group.map(index => regions[index]))
    }
  }
  return groups
}

// Intersects the regions in order, reducing each operand once:
export function intersectRegions(regions: RegionValues[]): RegionValues {
  const [first, ...others] = regions.map(reduceRegion)
  return others.length
    ? others.reduce(
        (result, other) => trace(result, other, booleanOperators.intersect),
        first
      )
    : trace(first, null, booleanOperators.intersect)
}

// Excludes the regions from each other: Resolved on its own, each region fills
// where its winding is odd, so together they fill where an odd number of them
// do, as one region with the even-odd rule:
export function excludeRegions(regions: RegionValues[]): RegionValues {
  const paths = regions.flatMap(
    region => traceRegions(region, null, booleanOperators.unite).paths
  )
  return {
    ...trace({ paths, fillRule: 'evenodd' }, null, booleanOperators.unite),
    fillRule: regions[0].fillRule
  }
}

// Combines the values pairwise in a balanced tree, so that each step only
// meets results of similar size. With their bounds, the values are split
// along the longer side of the bounds of them all, so each step combines
// values that lie close to each other:
export function combineBalanced<T>(
  values: T[],
  combine: (value1: T, value2: T) => T,
  getBounds?: (value: T) => Rectangle
): T {
  type Entry = { value: T; bounds?: Rectangle; center?: Point }

  function combineEntries(entries: Entry[]): T {
    if (entries.length > 1) {
      if (getBounds) {
        let bounds = entries[0].bounds!
        for (let i = 1; i < entries.length; i++) {
          bounds = bounds.unite(entries[i].bounds!)
        }
        const key = bounds.width > bounds.height ? 'x' : 'y'
        entries.sort(
          (entry1, entry2) => entry1.center![key] - entry2.center![key]
        )
      }
      const middle = entries.length >> 1
      return combine(
        combineEntries(entries.slice(0, middle)),
        combineEntries(entries.slice(middle))
      )
    } else {
      return entries[0].value
    }
  }

  return combineEntries(
    values.map(value => {
      const bounds = getBounds?.(value)
      return { value, bounds, center: bounds?.center }
    })
  )
}

// Traces the areas of the reduced regions that the operator includes, reducing
// the result after, as path items are, and leaving out paths without an area:
function trace(
  region1: RegionValues,
  region2: RegionValues | null,
  operator: Operator
): RegionValues {
  const operands = region2 ? [region1, region2] : [region1]
  const paths: PathValues[] = []
  for (const { segments } of traceGraph(operands, operator)) {
    const path = { segments, closed: true }
    if (getPathArea(path) !== 0) {
      paths.push(path)
    }
  }
  return reduceRegion({ paths, fillRule: region1.fillRule })
}

// Traces the areas of the regions that the operator includes, reducing them
// before and the result after:
export function traceRegions(
  region1: RegionValues,
  region2: RegionValues | null,
  operator: Operator
): RegionValues {
  return trace(
    reduceRegion(region1),
    region2 && reduceRegion(region2),
    operator
  )
}
