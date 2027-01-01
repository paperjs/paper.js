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

import { ItemDefinition, TextItem } from '../internal.ts'
import type { Item } from './Item.ts'
import type { HostDefinition } from './hosting.ts'
import type { Color } from '../style/Color.ts'

// Adds the definitions that the item and its children use to the set, inner
// ones before those that hold them. Items that a host hasn't loaded yet use only
// the host's definitions, whose content isn't searched, as the host lists what
// they hold itself:
export function addDefinitions(
  definitions: Set<HostDefinition>,
  item: Item,
  shouldAddChildren: (item: Item) => boolean = () => true
) {
  function addDefinition(definition: HostDefinition | null | undefined) {
    if (definition && !definitions.has(definition)) {
      // Add it before its content too, which may use it itself:
      definitions.add(definition)
      if (definition instanceof ItemDefinition && definition._key == null) {
        addItem(definition._item)
        definitions.delete(definition)
        definitions.add(definition)
      }
    }
  }

  function addColor(color: Color) {
    if (color.type === 'gradient') {
      for (const stop of color.gradient!.stops) {
        addColor(stop.color)
      }
    }
    addDefinition(color.type === 'pattern' ? color.pattern : null)
    addDefinition(color.swatch)
  }

  function addItem(item: Item) {
    if (!item._shell) {
      addDefinition(item._definition)
      getColors(item, true).forEach(addColor)
      if (item._children && shouldAddChildren(item)) {
        item._children.forEach(addItem)
      }
    }
  }

  addItem(item)
}

// Returns the fill and stroke colors of an item, with those of the runs of its
// text and of the points of freeform gradients. Linked text shares its runs with
// the other items of its story, so only those who read the colors include them:
export function getColors(item: Item, includeLinked = false): Color[] {
  const styles = [item._style]
  const colors: Color[] = []
  if (item instanceof TextItem && (includeLinked || !item.isLinked())) {
    for (const run of item._story._runs) {
      styles.push(run.style)
    }
  }
  for (const style of styles) {
    for (const key of ['fillColor', 'strokeColor'] as const) {
      const color = style._getOwn(key)
      if (color) {
        colors.push(color)
        if (color.type === 'freeform') {
          colors.push(...color.points.map(point => point.color))
        }
      }
    }
  }
  return colors
}

// Throws if the items use the definition that holds the owner, if any, as it
// would then draw itself without end. `placed` is the definition that the owner
// is about to place:
export function checkCycle(
  owner: Item,
  items: Item[],
  placed?: HostDefinition
) {
  let root = owner
  while (root._parent) {
    root = root._parent
  }
  // Only items in definitions need the search:
  const definition = root._symbol as HostDefinition | null | undefined
  if (definition) {
    const used = new Set<HostDefinition>(placed ? [placed] : [])
    for (const item of items) {
      addDefinitions(used, item)
    }
    if (used.has(definition)) {
      throw new Error('Unable to use a definition inside itself.')
    }
  }
}
