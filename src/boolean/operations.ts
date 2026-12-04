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
import { traceGraph } from './graph.ts'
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

// Unites the regions. The first one is united with the union of the others,
// and resolved on its own if it is the only one. Between the steps, the results
// are reduced as path items are:
export function uniteRegions(regions: RegionValues[]): RegionValues {
  const [first, ...others] = regions
  return unite(
    first,
    others.length ? combineBalanced(others, unite, getRegionBounds) : null
  )
}

// Excludes the regions from each other: Resolved on its own, each region fills
// where its winding is odd, so together they fill where an odd number of them
// do, as one region with the even-odd rule:
export function excludeRegions(regions: RegionValues[]): RegionValues {
  const paths = regions.flatMap(region => unite(region, null).paths)
  return {
    ...unite({ paths, fillRule: 'evenodd' }, null),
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
        for (let i = 1, l = entries.length; i < l; i++) {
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

// Subtracts the second region from the first one:
export function subtractRegions(
  region1: RegionValues,
  region2: RegionValues
): RegionValues {
  return traceRegions(region1, region2, booleanOperators.subtract)
}

// Unites the two regions, or resolves the first one on its own:
function unite(
  region1: RegionValues,
  region2: RegionValues | null
): RegionValues {
  return traceRegions(region1, region2, booleanOperators.unite)
}

// Traces the areas of the regions that the operator includes, reducing them
// before and the result after, as path items are, and leaving out paths
// without an area:
export function traceRegions(
  region1: RegionValues,
  region2: RegionValues | null,
  operator: Operator
): RegionValues {
  const operands = [reduceRegion(region1)]
  if (region2) {
    operands.push(reduceRegion(region2))
  }
  const paths: PathValues[] = []
  for (const { segments } of traceGraph(operands, operator)) {
    const path = { segments, closed: true }
    if (getPathArea(path) !== 0) {
      paths.push(path)
    }
  }
  return reduceRegion({ paths, fillRule: region1.fillRule })
}
