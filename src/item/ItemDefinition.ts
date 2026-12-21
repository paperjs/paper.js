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
  clearBoundsCache
} from '../internal.ts'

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
}
