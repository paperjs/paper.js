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
  ItemDefinition,
  SymbolItem,
  countDrawHandlers,
  registerClasses,
  serialize
} from '../internal.ts'
import type { PointLike } from '../basic/Point.ts'
import type { Item } from './Item.ts'
import type { Project } from './Project.ts'
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts'

/**
 * Symbols allow you to place multiple instances of an item in your project.
 * This can save memory, since all instances of a symbol simply refer to the
 * original item and it can speed up moving around complex objects, since
 * internal properties such as segment lists and gradient positions don't need
 * to be updated with every transformation.
 */
export class SymbolDefinition extends ItemDefinition {
  static {
    registerClasses({ SymbolDefinition: this })
  }

  // The inserted symbol items that place the definition, including those in
  // the items of other definitions, see SymbolItem#_installEvents():
  _placements = new Set<SymbolItem>()

  /**
   * Creates a Symbol definition.
   *
   * The item keeps its place: its coordinates are the symbol's own, and
   * {@link #place(position)} puts their origin at the position.
   *
   * @param item the source item which is removed from the scene graph and
   *     becomes the symbol's definition.
   *
   * @example {@paperscript split=true height=240}
   * // Placing 100 instances of a symbol:
   * var path = Path.star(new Point(0, 0), 6, 5, 13);
   * path.style = {
   *     fillColor: 'white',
   *     strokeColor: 'black'
   * };
   *
   * // Create a symbol definition from the path:
   * var definition = new SymbolDefinition(path);
   *
   * // Place 100 instances of the symbol definition:
   * for (var i = 0; i < 100; i++) {
   *     // Place an instance of the symbol definition in the project:
   *     var instance = definition.place();
   *
   *     // Move the instance to a random position within the view:
   *     instance.position = Point.random() * view.size;
   *
   *     // Rotate the instance by a random amount between
   *     // 0 and 360 degrees:
   *     instance.rotate(Math.random() * 360);
   *
   *     // Scale the instance between 0.25 and 1:
   *     instance.scale(0.25 + Math.random() * 0.75);
   * }
   */
  constructor(item: Item)
  /**
   * Creates a Symbol definition with the properties that JSON passes.
   *
   * @param item the source item which is removed from the scene graph and
   *     becomes the symbol's definition.
   * @param props the properties to set on the definition
   * @option [props.name] {String} the name of the symbol
   */
  constructor(item: Item, props: { name?: string | null })
  constructor(item?: Item, props?: { name?: string | null }) {
    super()
    if (item) {
      this._setItem(item)
    }
    this.set(props)
  }

  // @override
  _setItem(item: Item) {
    this.#countDrawHandlers(-1)
    super._setItem(item)
    this.#countDrawHandlers(1)
  }

  #countDrawHandlers(sign: number) {
    if (this._item) {
      const items = this._item.getItems({ match: () => true })
      for (const item of [this._item, ...items]) {
        if (Object.hasOwn(item, '_callbacks') && item._callbacks.draw) {
          countDrawHandlers(item, sign)
        }
      }
    }
  }

  // @override
  _changed(flags: number) {
    super._changed(flags)
    if (flags & ~ChangeFlag.METADATA) {
      // To the items that place it, the definition's item is their geometry,
      // unless only its paint changed:
      const placedFlags =
        flags & ~ChangeFlag.PAINT
          ? ChangeFlag.GEOMETRY
          : ChangeFlag.PAINT
      this._notifyUsers(() => {
        for (const placement of this._placements) {
          placement._changed(placedFlags)
        }
      })
    }
  }

  // @override
  _serializeDefinition(options: JsonOptions, dictionary: JsonDictionary) {
    return dictionary.add(this, () => {
      const json: any[] = [this.className, this._item]
      if (this._name) {
        json.push({ name: this._name })
      }
      return serialize(json, options, false, dictionary)
    })
  }

  /**
   * Places an instance of the symbol in the project.
   *
   * @param position the point where the definition's origin is placed
   */
  place(position?: PointLike): SymbolItem {
    return new SymbolItem(this, position)
  }

  /**
   * Returns a copy of the symbol, with a copy of its item and its name.
   */
  clone(): SymbolDefinition {
    return new SymbolDefinition(this._item.clone(false), {
      name: this._name
    })
  }

  /**
   * Checks whether the symbol's definition is equal to the supplied symbol.
   *
   * @param symbol the symbol definition to compare with
   * @return {@true if they are equal}
   */
  equals(symbol: SymbolDefinition): boolean {
    return (
      symbol === this ||
      (symbol instanceof SymbolDefinition && this._item.equals(symbol._item))
    )
  }
}

// The members that Definition and ItemDefinition define:
export interface SymbolDefinition {
  /**
   * The project that this symbol belongs to.
   *
   * @readonly
   */
  readonly project: Project

  /**
   * The name of the symbol.
   */
  get name(): string | null
  set name(name: string | null)

  /**
   * The item used as the symbol's definition.
   */
  get item(): Item
  set item(item: Item)
}
