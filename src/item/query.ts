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

import {
  Matrix,
  Path,
  Rectangle,
  capitalize,
  equals,
  intersectsItem,
  isPlainObject
} from '../internal.ts'
import type { Item } from './Item.ts'
import type { Project } from './Project.ts'
import type { RectangleLike } from '../basic/Rectangle.ts'

// The criteria of Item#getItems() and Item#matches(): these options, and any
// property of the items with the value to match:
export type MatchOptions = {
  recursive?: boolean
  match?: (item: Item) => boolean
  class?: string | (abstract new (...args: any[]) => Item)
  inside?: RectangleLike
  overlapping?: RectangleLike
  [name: string]: unknown
}

// NOTE: Documentation is in Item#matches()
export function matchItem(
  item: Item,
  name: string | MatchOptions | ((item: Item) => boolean),
  compare?: any
): boolean {
  if (typeof name === 'object') {
    // `name` is the match object, not a string
    for (const key in name) {
      if (Object.hasOwn(name, key) && !matchItem(item, key, name[key])) {
        return false
      }
    }
    return true
  } else if (typeof name === 'function') {
    return name(item)
  } else if (name === 'match') {
    return compare(item)
  } else {
    let value = /^(empty|editable)$/.test(name)
      ? // Handle boolean test functions separately, by calling them
        // to get the value.
        (item as Record<string, any>)['is' + capitalize(name)]()
      : (item as Record<string, any>)[name]
    if (name === 'class') {
      if (typeof compare === 'function') {
        return item instanceof compare
      }
      // Compare further with the className property value instead.
      value = item.className
    }
    if (typeof compare === 'function') {
      return !!compare(value)
    } else if (compare) {
      if (compare.test) {
        // RegExp-ish
        return compare.test(value)
      } else if (isPlainObject(compare)) {
        return value != null && matchObject(compare, value)
      }
    }
    return equals(value, compare)
  }
}

// NOTE: Documentation is in Item#getItems()
// The owner is an item, or the project with its layers as children:
export function getItems(
  owner: Item | Project,
  options: MatchOptions | ((item: Item) => boolean),
  matrix?: Matrix | null,
  limit?: number
): Item[] {
  const items: Item[] = []
  const { recursive, inside, overlapping, ...rest } =
    typeof options === 'function' ? { match: options } : options
  // If overlapping is set, we also perform the inside check:
  const bounds = overlapping || inside
  const rect = bounds && Rectangle.from(bounds)
  const path = overlapping && Path.rectangle({ rectangle: rect, insert: false })
  // Match against the other criteria, leaving out undefined ones:
  const criteria = Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== undefined)
  )

  const collect = (item: Item | Project, matrix?: Matrix | null) => {
    const transform = rect ? (matrix ?? new Matrix()) : null
    for (const child of item._children ?? []) {
      const childMatrix = transform?.appended(child._matrix)
      let isIncluded = true
      if (rect) {
        const bounds = child.getBounds(childMatrix)
        // Regardless of the setting of inside / overlapping, if the
        // bounds don't even intersect, we can skip this child.
        if (!rect.intersects(bounds)) {
          continue
        }
        // If the rect fully contains the bounds, we are always overlapping,
        // otherwise perform a proper #intersects() check:
        isIncluded = (
          rect.contains(bounds) ||
          !!path && intersectsItem(path, child, childMatrix)
        )
      }
      if (isIncluded && matchItem(child, criteria)) {
        items.push(child)
        if (items.length === limit) {
          break
        }
      }
      // Only into the children that the item shows:
      if (recursive !== false && child.children) {
        collect(child, childMatrix)
      }
      if (items.length === limit) {
        break
      }
    }
  }

  collect(owner, matrix)
  return items
}

// Matches against objects in a nested manner, as for Item#data:
function matchObject(
  obj1: Record<string, any>,
  obj2: Record<string, any>
): boolean {
  for (const key in obj1) {
    if (Object.hasOwn(obj1, key)) {
      const value1 = obj1[key]
      const value2 = obj2[key]
      if (isPlainObject(value1) && isPlainObject(value2)) {
        if (!matchObject(value1, value2)) {
          return false
        }
      } else if (!equals(value1, value2)) {
        return false
      }
    }
  }
  return true
}
