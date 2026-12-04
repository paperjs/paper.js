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

// The offsets and stroke outlines of path items, through the outlines of
// strokes on plain paths, see outlineStroke().

import {
  Group,
  Path,
  Point,
  createPathItem,
  getFeature,
  getPathValues,
  getRegion,
  getScope,
  getStrokeProfileEntries
} from '../internal.ts'
import type { Item } from '../item/Item.ts'
import type { Style } from '../style/Style.ts'
import type { StrokeProfileStop } from './StrokeProfileStop.ts'
import type { PathItem } from './PathItem.ts'
import type { OffsetOptions } from '../offset/offset.ts'
import type { OutlineOptions } from '../offset/outline.ts'

export type PathOffsetOptions = OffsetOptions & { insert?: boolean }

export type PathOutlineOptions = OutlineOptions & { insert?: boolean }

// A stop of a stroke profile taken off its path, see takeProfileStops():
type ProfileStop = { stop: StrokeProfileStop; point: Point; normal: Point }

const { abs } = Math

export function offsetPathItem(
  item: PathItem,
  distance: number,
  options?: PathOffsetOptions | null
): PathItem {
  const { offsetRegion, offsetPath } = getFeature('offset')
  const path = getAppliedCopy(item)
  const paths = path._getPaths()
  // The offset lies at the distance all along, whatever the stroke profiles
  // of the paths, and takes over their stops:
  const stops = distance ? takeProfileStops(paths) : []
  let result: PathItem
  if (!distance) {
    result = path
  } else if (item._children || (item as Path)._closed) {
    // Closed and compound paths grow or shrink by the distance:
    result = createPathItem(
      offsetRegion(getRegion(path), distance, options ?? {})
    ).reduce() as PathItem
  } else {
    // Open paths move to the side of their normals:
    result = createPathItem({
      paths: offsetPath(getPathValues(paths[0]), distance, options ?? {}),
      fillRule: path.fillRule
    }).reduce() as PathItem
  }
  if (stops.length) {
    setOffsetProfiles(result, stops, abs(distance))
  }
  return placeResult(item, result, options)
}

export function outlinePathItem(
  item: PathItem,
  options?: PathOutlineOptions | null
): PathItem {
  const { width, join, cap, miterLimit, dashArray, dashOffset } = options ?? {}
  // Strokes that scale are outlined in the item's own coordinates and
  // transformed by its matrix, as they are drawn, also where it scales
  // unevenly. Non-scaling strokes keep their width on the baked geometry:
  const isScaling = item.strokeScaling
  let result: PathItem
  if (
    !item._children &&
    (isScaling || item._matrix.isIdentity()) &&
    width == null &&
    join == null &&
    cap == null &&
    miterLimit == null &&
    dashArray == null &&
    dashOffset == null
  ) {
    // Paths keep the outline of their own stroke, see
    // Path#_getStrokeOutline():
    result = (item as Path)._getStrokeOutline().clone({ insert: false })
  } else {
    const { style } = item
    result = outlinePaths(
      isScaling
        ? getLocalCopy(item)
        : getAppliedCopy(item),
      {
        strokeWidth: width ?? style.strokeWidth,
        strokeJoin: join ?? style.strokeJoin,
        strokeCap: cap ?? style.strokeCap,
        miterLimit: miterLimit ?? style.miterLimit,
        dashArray: dashArray ?? style.dashArray,
        dashOffset: dashOffset ?? style.dashOffset
      }
    )
  }
  if (isScaling) {
    result.transform(item._matrix)
  }
  result = placeResult(item, result, options)
  result.fillColor = item.strokeColor
  result.strokeColor = null
  return result
}

// Returns the path with its stroke outlined next to its fill, as filled areas
// following its stroke profile, see the outline effect and Item#expand():
export function expandStroke(path: PathItem): Item {
  if (!path.hasStroke()) {
    return path
  }
  const outline = path.outline({ insert: false })
  if (!path.hasFill()) {
    return outline
  }
  path.strokeColor = null
  return new Group({ children: [path, outline], insert: false })
}

export function getStrokeOutline(item: PathItem): PathItem {
  // The style of the compound path, for its children:
  return outlinePaths(getLocalCopy(item), item.style)
}

// Outlines the strokes of the paths of the path item, a copy, with the style,
// cut into their dashes first, see outline() of paper/offset:
function outlinePaths(
  item: PathItem,
  style: Pick<
    Style,
    | 'strokeWidth'
    | 'strokeJoin'
    | 'strokeCap'
    | 'miterLimit'
    | 'dashArray'
    | 'dashOffset'
  >
): PathItem {
  const region = getFeature('offset').outline(
    item._getPaths().map(path => ({
      ...getPathValues(path),
      profile: path._strokeProfile ? getStrokeProfileEntries(path) : undefined
    })),
    {
      width: style.strokeWidth,
      join: style.strokeJoin,
      cap: style.strokeCap,
      miterLimit: style.miterLimit,
      dashArray: style.dashArray,
      dashOffset: style.dashOffset
    }
  )
  return (
    region.paths.length ? createPathItem(region) : new Path({ insert: false })
  ).reduce() as PathItem
}

// Takes the stroke profiles off the paths, as their stops with the points
// and normals of the paths there:
function takeProfileStops(paths: Path[]): ProfileStop[] {
  const stops: ProfileStop[] = []
  for (const path of paths) {
    for (const stop of path.strokeProfile ?? []) {
      // The stops lie on the path:
      const { point, normal } = path.getLocationAt(stop.offset)!
      stops.push({ stop: stop.clone(), point, normal: normal! })
    }
    path.strokeProfile = null
  }
  return stops
}

// Sets the stroke profiles of the paths of an offset at the distance, from
// the stops of the paths that were offset: each along its normal, on either
// side, as closed paths are offset to the side that they are oriented to,
// at the nearest point of the offset. That is also where the stops of
// stretches end up that the offset leaves out, and those at corners:
function setOffsetProfiles(
  result: PathItem,
  stops: ProfileStop[],
  distance: number
) {
  const profiles: Record<number, StrokeProfileStop[]> = {}
  for (const { stop, point, normal } of stops) {
    const vector = normal.multiply(distance)
    const loc1 = result.getNearestLocation(point.add(vector))
    const loc2 = result.getNearestLocation(point.subtract(vector))
    const loc =
      (loc1?.distance ?? Infinity) < (loc2?.distance ?? Infinity)
        ? loc1
        : loc2 ?? loc1
    if (loc) {
      stop.offset = loc.offset
      ;(profiles[loc.path!.id] ??= []).push(stop)
    }
  }
  for (const path of result._getPaths()) {
    path.strokeProfile = profiles[path.id] ?? null
  }
}

// Returns a copy of the path item in its own coordinates, without its matrix,
// and without curves of zero length, which have no directions for joins and
// caps:
export function getLocalCopy(item: PathItem): PathItem {
  const copy = item.clone({ insert: false })
  copy.matrix.reset()
  return copy.reduce() as PathItem
}

// Returns a copy of the path item with its matrix applied, and without
// curves of zero length, which have no directions for joins and caps:
export function getAppliedCopy(item: PathItem): PathItem {
  return item
    .clone({ insert: false })
    ._transform(null, { recursively: true, setApplyMatrix: true })
    .reduce() as PathItem
}

// Inserts the result above the item unless the options say otherwise, with
// the item's attributes:
export function placeResult<T extends Item>(
  item: PathItem,
  result: T,
  options?: { insert?: boolean } | null
): T {
  const { insert = getScope().settings.insertItems } = options ?? {}
  if (insert) {
    result.insertAbove(item)
  }
  result.copyAttributes(item, true)
  return result
}
