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
  ChangeFlag,
  Item,
  Layer,
  Project,
  checkCycle,
  findFeature,
  getScope,
  splice
} from '../internal.ts'
import type { InsertOptions } from './props.ts'

/**
 * Inserts the items that the owner takes as its children. Those that it
 * doesn't take stay where they are, as does what would contain itself. Throws if
 * a definition would contain itself through its symbol items or patterns.
 *
 * @private
 */
export function insertItems<T extends Item>(
  owner: Item | Project,
  index: number | undefined,
  items: (T | null)[]
): T[] | null {
  const accepted: (T | null)[] = owner._acceptItems(items)
  // Copy the items without the missing ones, as they may be an Item#children
  // array, and only insert those once that are included multiple times:
  const unique = accepted.length > 1 ? [...new Set(accepted)] : accepted
  const list = unique.filter(
    (item): item is T => (
      item != null &&
      item !== owner &&
      !(owner instanceof Item && owner.isDescendant(item))
    )
  )
  if (owner instanceof Item) {
    checkCycle(owner, list)
  }
  return moveItems(owner, index, list)
}

/**
 * Inserts one item as insertItems() does, where there is an owner. Projects
 * only hold layers, so other items go into their active one.
 *
 * @private
 */
export function insertItem<T extends Item>(
  owner: Item | Project | null,
  index: number | undefined,
  item: T
): T | null {
  const container =
    owner instanceof Project && !(item instanceof Layer)
      ? (owner._focusedGroup ?? owner.activeLayer)
      : owner
  return container && insertItems(container, index, [item])?.[0] || null
}

/**
 * Tells whether an item that is created from another one is inserted.
 *
 * @private
 */
export function shouldInsert(options?: InsertOptions | null): boolean {
  const insert = typeof options === 'boolean' ? options : options?.insert
  return insert ?? getScope().settings.insertItems
}

/**
 * Moves the items into the owner, without asking whether it takes them.
 *
 * @private
 */
export function moveItems<T extends Item>(
  owner: Item | Project,
  index: number | undefined,
  items: T[]
): T[] | null {
  if (!items.length) {
    return null
  }
  const parent = owner instanceof Item ? owner : null
  const project = parent ? parent._project : (owner as Project)
  const move = () => {
    const active = project._activeLayer
    const focusedGroup = project._focusedGroup
    // Remove the items from their parents first, since they might be inserted
    // into their own parents, affecting indices. Don't notify them yet, as
    // we're doing so after adding them to the new owner below. Start with the
    // last, so that the others don't move down each time:
    for (let i = items.length - 1; i >= 0; i--) {
      items[i]._remove({ notifySelf: false })
    }
    splice(owner._children!, items, index, 0)
    for (const item of items) {
      item._parent = parent
      item._setProject(project)
      item._installEvents(true)
      // Set the name again to make sure all name lookup structures are kept
      // in sync.
      if (item._name) {
        item.name = item._name
      }
      // See Item#_remove() for an explanation of this:
      if (project._changes) {
        item._changed(ChangeFlag.STRUCTURE)
      }
      project._view?._invalidate(item)
    }
    // The active layer stays active when it moves, also inside another item:
    if (active?.isInserted()) {
      project._activeLayer = active
    } else if (!parent) {
      project._activeLayer ??= items[0] as Item as Layer
    }
    // As does the focused group, unless it moves to another project:
    if (focusedGroup?.isInserted() && focusedGroup._project === project) {
      project._focusedGroup = focusedGroup
    }
    owner._changed(ChangeFlag.CHILDREN)
    return items
  }
  // Items of a host reorder the children they leave and join, and items
  // from another host bring copies of its definitions, see paper/hosted:
  const hosted = findFeature('hosted')
  return hosted ? hosted.insert(owner, items, move) : move()
}

/**
 * Removes the children from `start` up to and excluding `end`.
 *
 * @private
 */
export function removeItems(
  owner: Item | Project,
  start = 0,
  end?: number | null
): Item[] {
  const children = owner._children ?? []
  const items = children.slice(start, end ?? undefined)
  for (let i = items.length - 1; i >= 0; i--) {
    // Don't notify the owner each time, notify it separately after.
    items[i]._remove({ notifyOwner: false, splice: false })
  }
  if (items.length) {
    const index = items[0]._index!
    splice(children, null, index, items.length)
    updateActiveLayer(owner, index)
    owner._changed(ChangeFlag.CHILDREN)
  }
  return items
}

/**
 * Hands the active state on after the children at the index were removed, if
 * the active layer was among them or inside them: to the next layer beside
 * them, the previous one, or the one around them.
 *
 * @private
 */
export function updateActiveLayer(owner: Item | Project, index: number) {
  const project = owner instanceof Item ? owner._project : owner
  if (project._focusedGroup?.isInserted() === false) {
    project.focusedGroup = null
  }
  const active = project._activeLayer
  if (active && !active.isInserted()) {
    const children: Item[] = owner._children!
    const parent = owner instanceof Item ? owner : null
    const candidates = [
      ...children.slice(index),
      ...children.slice(0, index).reverse(),
      parent,
      parent?.layer
    ]
    project._activeLayer = (
      candidates.find(item => item instanceof Layer) ?? null
    )
  }
}
