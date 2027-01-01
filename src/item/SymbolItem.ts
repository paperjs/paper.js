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
  Group,
  Item,
  SymbolDefinition,
  checkCycle,
  cloneValue,
  drawGeometry,
  drawItem,
  isPlainObject,
  registerClasses,
  withInheritedStyle
} from '../internal.ts'
import type { ItemProps, Props } from './props.ts'
import type { Style, StyleKey } from '../style/Style.ts'
import type { Point, PointLike } from '../basic/Point.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { Rectangle } from '../basic/Rectangle.ts'
import type { BoundsOptions } from './Item.ts'
import type { HitResult, HitTestOptions } from './HitResult.ts'
import type { DrawParam } from './draw.ts'

/**
 * A symbol item represents an instance of a symbol which has been placed in a
 * Paper.js project. All instances share the symbol's definition. Like
 * `<use>` elements in SVG, styles set on a symbol item reach the items of the
 * definition where they leave them unset. Text styles don't: symbol items have
 * none.
 */
export class SymbolItem extends Item {
  /**
   * Creates a new symbol item.
   *
   * @param definition the definition to place or an item to place as a
   *     symbol
   * @param point the point where the definition's origin is placed
   *
   * @example {@paperscript split=true height=240}
   * // Placing 100 instances of a symbol:
   *
   * // Create a star shaped path at {x: 0, y: 0}:
   * var path = Path.star({
   *     center: new Point(0, 0),
   *     points: 6,
   *     radius1: 5,
   *     radius2: 13,
   *     fillColor: 'white',
   *     strokeColor: 'black'
   * });
   *
   * // Create a symbol definition from the path:
   * var definition = new SymbolDefinition(path);
   *
   * // Place 100 instances of the symbol:
   * for (var i = 0; i < 100; i++) {
   *     // Place an instance of the symbol in the project:
   *     var instance = new SymbolItem(definition);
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
  constructor(definition: SymbolDefinition | Item, point?: PointLike)
  /**
   * Creates a new symbol item from the properties described by an object
   * literal.
   *
   * @param object an object containing the properties to be set on the
   *     symbol item
   */
  constructor(object: ItemProps<SymbolItem>)
  constructor(definition: SymbolDefinition | Item | object, point?: PointLike) {
    // An object literal with the properties, or the definition, or the item
    // to define one with, and the point where it is placed:
    super(
      isPlainObject(definition)
        ? definition
        : {
            definition:
              definition instanceof SymbolDefinition
                ? definition
                : new SymbolDefinition(definition as Item)
          },
      point
    )
  }

  _equals(item: Item): boolean {
    return this._definition === item._definition
  }

  copyContent(source: this) {
    this.definition = source._definition
  }

  /**
   * The symbol definition that the placed symbol refers to.
   */
  get definition(): SymbolDefinition {
    return this._definition
  }

  set definition(definition: SymbolDefinition) {
    // Placements are inserted or part of a definition, see _installEvents():
    if (this._parent || this._symbol) {
      checkCycle(this, [definition._item], definition)
      this._definition?._placements.delete(this)
      definition._placements.add(this)
    }
    this._definition = definition
    this._changed(ChangeFlag.GEOMETRY)
  }

  // Inserted symbol items place their definition, which tells them of its
  // changes, see SymbolDefinition#_changed(). The constructor inserts them
  // before it sets their definition:
  // @override
  _installEvents(install: boolean) {
    super._installEvents(install)
    const placements = this._definition?._placements
    if (install) {
      placements?.add(this)
    } else {
      placements?.delete(this)
    }
  }

  isEmpty(): boolean {
    return this._definition._item.isEmpty()
  }

  _getBounds(
    matrix: Matrix | null,
    options: BoundsOptions
  ): { rect: Rectangle; nonscaling: boolean } {
    const item = this._definition._item
    // Redirect the call to the definition item to calculate the bounds, with
    // this item's style for what its content leaves unset:
    return withInheritedStyle(this._style, () =>
      item._getCachedBounds(item._matrix.prepended(matrix), options)
    )
  }

  _hitTestSelf(
    point: Point,
    options: HitTestOptions,
    viewMatrix?: Matrix | null
  ): HitResult | null {
    // We need to call definition item hit test with `options.all = false`,
    // as otherwise it would populate the array with its own matches.
    // Instead we want only one match per symbol-item, see #1680.
    // The filters apply to the symbol-item, not to the definition's items:
    const result = withInheritedStyle(this._style, () =>
      this._definition._item._hitTest(
        point,
        Object.assign(Object.create(options), {
          all: false,
          match: null,
          class: null
        }),
        viewMatrix
      )
    )
    if (result) {
      result.item = this
    }
    return result
  }

  _draw(ctx: CanvasRenderingContext2D, param: DrawParam) {
    // The definition's item is shared by all its symbol items, so don't let
    // them set its global matrix (#1684). Its content takes the values that
    // it leaves unset from this item's style, see Style#_get():
    withInheritedStyle(this._style, () =>
      drawItem(
        this._definition._item,
        ctx,
        Object.assign(Object.create(param), { updateMatrix: false })
      )
    )
  }

  _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null) {
    drawGeometry(this._definition._item, ctx, matrix)
  }

  /**
   * Replaces the symbol item with a copy of its definition's item, which
   * keeps the symbol item's appearance: its matrix is applied to the copy,
   * its opacity, visibility, blend mode and other attributes are combined
   * with the copy's, and its name, data and selection are passed on.
   *
   * @return the copy of the definition's item, or `null` if the symbol item
   *     has no parent
   */
  embed(): Item | null {
    const item = this._parent ? this._createEmbedded() : null
    return item && this.replaceWith(item) ? item : null
  }

  // Returns the copy of the definition's item that replaces the symbol item,
  // see #embed() and Item#expand():
  _createEmbedded(): Item {
    const item = this._definition._item.clone(false)
    // The copy takes the values that its content took from the symbol item:
    const values = this._style._values
    const keys = Object.keys(values) as StyleKey[]
    for (const child of [item, ...item.getItems({ match: () => true })]) {
      if (!(child instanceof Group)) {
        let props: Props<Style> | null = null
        for (const key of keys) {
          if (child._style._values[key] === undefined) {
            Reflect.set((props ??= {}), key, cloneValue(values[key]))
          }
        }
        if (props) {
          child._style.set(props)
        }
      }
    }
    // The copy applies the matrix to its content or its own matrix,
    // depending on its applyMatrix, as in Group#ungroup():
    item.transform(this._matrix)
    item._combineAppearance(this)
    return item
  }

  static {
    registerClasses({ SymbolItem: this })
    Object.assign(this.prototype, {
      _canApplyMatrix: false,
      // SymbolItem uses strokeBounds for bounds
      _boundsOptions: { stroke: true },
      // The definition's item casts the shadow, taking it from this item's
      // style where it sets none itself:
      _castsShadow: false,
      _serializeFields: {
        ...Item.prototype._serializeFields,
        definition: null
      }
    })
  }
}
