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
  CompoundPath,
  Group,
  Path,
  Point,
  createPathItem,
  getAppliedCopy,
  getFeature,
  getLocalCopy,
  getPathValues,
  getRegion,
  getStrokeAlignment,
  getStrokeProfileEntries,
  placeResult,
  transformItem
} from '../internal.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { Item } from '../item/Item.ts'
import type { StrokeProfileStop } from './StrokeProfileStop.ts'
import type { PathItem } from './PathItem.ts'
import type { OffsetOptions } from '../offset/offset.ts'
import type { OutlineOptions } from '../offset/outline.ts'
import type { StrokeAlignment } from '../values/path.ts'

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
  const { offset, offsetPath } = getFeature('offset')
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
      offset(getRegion(path), distance, options ?? {})
    ).reduce()
  } else {
    // Open paths move to the side of their normals:
    result = createPathItem({
      paths: offsetPath(getPathValues(paths[0]), distance, options ?? {}),
      fillRule: path.fillRule
    }).reduce()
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
  const { insert, ...strokeOptions } = options ?? {}
  // Strokes that scale are outlined in the item's own coordinates and
  // transformed by its matrix, as they are drawn, also where it scales
  // unevenly. Non-scaling strokes keep their width on the baked geometry:
  const isScaling = item.strokeScaling
  let result: PathItem
  if (
    !item._children &&
    (isScaling || item._matrix.isIdentity()) &&
    Object.values(strokeOptions).every(value => value == null)
  ) {
    // Paths keep the outline of their own stroke, see
    // Path#_getStrokeOutline():
    result = (item as Path)._getStrokeOutline().clone({ insert: false })
  } else {
    result = outlinePaths(
      isScaling ? getLocalCopy(item) : getAppliedCopy(item),
      getStrokeOptions(item, strokeOptions),
      getStrokeAlignment(item)
    )
  }
  if (isScaling) {
    transformItem(result, item._matrix)
  }
  result = placeResult(item, result, { insert })
  // Gradients that fit the stroke stay where they are:
  result.fillColor = item.strokeColor?._fitTo() ?? null
  result.strokeColor = null
  return result
}

// Returns the path with its stroke outlined next to its fill in its paint
// order, as filled areas following its stroke profile, see the outline effect,
// Item#expand() and PathItem#_applyEffects():
export function expandStroke(
  path: PathItem,
  matrix?: Matrix | null,
  source: PathItem = path
): Item {
  if (path.hasStroke()) {
    let outline: PathItem
    if (source !== path || matrix && !path.strokeScaling) {
      outline = source._getStrokeOutline(matrix).clone({ insert: false })
      outline.set({ fillColor: path.strokeColor!._fitTo(), strokeColor: null })
      if (source === path) {
        transformItem(outline, path._matrix)
      }
    } else {
      // path.outline() handles path._matrix (which _getStrokeOutline() skips):
      outline = path.outline({ insert: false })
    }
    if (path.hasFill()) {
      path.strokeColor = null
      return new Group({
        children:
          path.paintOrder === 'stroke' ? [outline, path] : [path, outline],
        insert: false
      })
    }
    return outline
  }
  return path
}

export function getStrokeOutline(
  item: PathItem,
  matrix?: Matrix | null
): PathItem {
  const mx = matrix?._orNullIfIdentity()?._shiftless()
  const inv = mx?.inverted()
  const copy = getLocalCopy(item)
  const alignment = getStrokeAlignment(item)
  // The paths of compound paths are aligned to the whole compound path:
  const parent = item._parent
  const area =
    alignment !== 'center' && parent instanceof CompoundPath
      ? getLocalCopy(parent)
      : copy
  if (mx && inv) {
    transformItem(copy, mx, { recursively: true, setApplyMatrix: true })
    if (area !== copy) {
      transformItem(
        area,
        item._matrix.isIdentity() ? mx : mx.appended(item._matrix.inverted()!),
        { recursively: true, setApplyMatrix: true }
      )
    }
  }
  const outline = outlinePaths(copy, getStrokeOptions(item), alignment, area)
  return mx && inv
    ? transformItem(outline, inv, { recursively: true, setApplyMatrix: true })
    : outline
}

// Outlines the strokes of the paths of the path item, a copy, cut into their
// dashes first, see outline() of paper/offset. Aligned strokes are outlined
// at twice their width, and intersected with the area that the fill covers,
// or subtracted from it:
function outlinePaths(
  item: PathItem,
  options: OutlineOptions,
  alignment: StrokeAlignment,
  area: PathItem = item
): PathItem {
  const isAligned = alignment !== 'center'
  const region = getFeature('offset').outline(
    item._getPaths().map(path => ({
      ...getPathValues(path),
      profile: path._strokeProfile ? getStrokeProfileEntries(path) : undefined
    })),
    isAligned ? { ...options, width: options.width! * 2 } : options
  )
  let result: PathItem = region.paths.length
    ? createPathItem(region)
    : new Path({ insert: false })
  if (isAligned) {
    result =
      alignment === 'inside'
        ? result.intersect(area, { insert: false })
        : result.subtract(area, { insert: false })
  }
  return result.reduce()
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
    const nearest1 = result.getNearestLocation(point.add(vector))
    const nearest2 = result.getNearestLocation(point.subtract(vector))
    // Both are null only for a result without curves:
    const nearest = (
      nearest1 &&
      (nearest1.distance! < nearest2!.distance! ? nearest1 : nearest2)
    )
    if (nearest) {
      stop.offset = nearest.offset
      ;(profiles[nearest.path!.id] ??= []).push(stop)
    }
  }
  for (const path of result._getPaths()) {
    path.strokeProfile = profiles[path.id] ?? null
  }
}

// Returns the stroke options of the item's style, also for the children of a
// compound path, overlaid with the options that are set:
function getStrokeOptions(
  item: PathItem,
  options: OutlineOptions = {}
): OutlineOptions {
  const { style } = item
  return {
    width: options.width ?? style.strokeWidth,
    join: options.join ?? style.strokeJoin,
    cap: options.cap ?? style.strokeCap,
    miterLimit: options.miterLimit ?? style.miterLimit,
    dashArray: options.dashArray ?? style.dashArray,
    dashOffset: options.dashOffset ?? style.dashOffset,
    dashAlignment: options.dashAlignment ?? style.dashAlignment
  }
}
