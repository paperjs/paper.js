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
  Definition,
  Item,
  SymbolItem,
  checkCycle,
  clearBoundsCache,
  equals,
  serialize
} from '../internal.ts'
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts'

// The private base of SymbolDefinition and PatternDefinition, which hold an
// item outside of the scene graph that other items draw. The item refers back
// to its definition through Item#_symbol, which Item#_changed() notifies:
export class ItemDefinition extends Definition {
  // The bounds cache of the items that draw the definition, see
  // updateBoundsCache():
  declare _boundsCache?: Set<Item>
  declare _bounds: Item['_bounds']
  declare _position: Item['_position']
  // Set by the constructors of the subclasses, once their own fields exist, as
  // setting it calls #_changed():
  _item!: Item

  // Called whenever the definition's item changes:
  // @override
  _changed(flags: number) {
    if (
      flags &
      (ChangeFlag.GEOMETRY | ChangeFlag.TRANSFORM | ChangeFlag.CHILDREN)
    ) {
      // Clear cached bounds of all items that this definition is linked to.
      clearBoundsCache(this)
    }
    super._changed(flags)
  }

  get item(): Item {
    return this._item
  }

  set item(item: Item) {
    this._setItem(item)
  }

  _setItem(item: Item) {
    if (this._item) {
      checkCycle(this._item, [item])
    }
    // Make sure we're not stealing another definition's item
    if (item._symbol) {
      item = item.clone(false)
    }
    // The placements in the item draw as part of the definition, see
    // SymbolItem#_installEvents():
    const getPlacements = (item: Item) => {
      const placements = item.getItems({ class: SymbolItem }) as SymbolItem[]
      if (item instanceof SymbolItem) {
        placements.push(item)
      }
      return placements
    }
    // Remove previous item's reference to this definition
    if (this._item) {
      this._item._symbol = null
      for (const placement of getPlacements(this._item)) {
        placement._definition?._placements.delete(placement)
      }
    }
    this._item = item
    // Remove item from the scene graph, as it's embedded in the definition now.
    item.remove()
    item.fullySelected = false
    item._symbol = this
    for (const placement of getPlacements(item)) {
      placement._definition?._placements.add(placement)
    }
    this._changed(ChangeFlag.GEOMETRY)
  }

  // Returns the subclass's options as its constructor takes them:
  // @overridable
  _getOptions(): Record<string, unknown> {
    return {}
  }

  // @override
  _serializeDefinition(options: JsonOptions, dictionary: JsonDictionary) {
    return dictionary.add(this, () => {
      const json: unknown[] = [this._item]
      // Leave out the options that are the defaults:
      const entries = Object.entries(this._getOptions())
      const Ctor = this.constructor as new () => ItemDefinition
      const defaults = entries.length ? new Ctor()._getOptions() : null
      const props: Record<string, unknown> = Object.fromEntries(
        entries.filter(([key, value]) => !equals(value, defaults![key]))
      )
      if (this._name) {
        props.name = this._name
      }
      if (Object.keys(props).length) {
        json.push(props)
      }
      return serialize(
        json,
        { ...options, isInDefinition: true },
        false,
        dictionary
      )
    })
  }

  clone(): ItemDefinition {
    const Ctor = this.constructor as new (
      item: Item,
      options?: Record<string, unknown>
    ) => ItemDefinition
    return new Ctor(this._item.clone(false), {
      ...this._getOptions(),
      name: this._name
    })
  }

  equals(definition: ItemDefinition): boolean {
    return (
      definition === this || (
        definition instanceof ItemDefinition &&
        definition.constructor === this.constructor &&
        this._item.equals(definition._item) &&
        equals(this._getOptions(), definition._getOptions())
      )
    )
  }
}
