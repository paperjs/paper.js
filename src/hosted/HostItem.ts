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

import { HitResult, Item, Rectangle, registerClasses } from '../internal.ts'
import { getHosting } from './Hosting.ts'
import type { BoundsOptions } from '../item/Item.ts'
import type { Project } from '../item/Project.ts'
import type { Point } from '../basic/Point.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { HitTestOptions } from '../item/HitResult.ts'

/**
 * A HostItem represents a node of a host document that has no counterpart in
 * Paper.js. Its bounds come from the host, it draws nothing, and only its
 * matrix and attributes can be changed. Hosts can extend it to expose their
 * own node kinds, storing their properties in `_values`, and declare
 * `_hasChildren: true` on the prototype for kinds that contain other items.
 */
export class HostItem extends Item {
  // The properties of the host's node kind:
  declare _values: Record<string, any>

  /**
   * Creates a host item from the properties described by an object literal.
   *
   * @param props the properties to be set on the item
   */
  constructor(props?: object) {
    super(props)
  }

  // @override
  _initializeContent(project: Project) {
    super._initializeContent(project)
    this._values = {}
  }

  _getBounds(matrix: Matrix | null, options: BoundsOptions): Rectangle {
    // The host's bounds also cover what it paints beyond the children:
    const rect = getHostBounds(this, options)
    return matrix ? matrix._transformBounds(rect) : rect
  }

  _hitTestSelf(point: Point, options: HitTestOptions): HitResult | null {
    const bounds = getHostBounds(this, { stroke: true, handle: true })
    return options.fill && bounds._containsPoint(point)
      ? new HitResult('fill', this)
      : null
  }

  // For nodes without children the host says so, and items without a host
  // are empty:
  // @override
  isEmpty(recursively?: boolean): boolean {
    return this._hasChildren
      ? super.isEmpty(recursively)
      : this._empty !== false
  }

  _draw() {
    // The host draws its own nodes.
  }

  static {
    registerClasses({ HostItem: this })
    Object.assign(this.prototype, {
      _canApplyMatrix: false
    })
  }
}

// Returns the bounds that the host gives, also of items outside a hosted
// project:
function getHostBounds(item: HostItem, options: BoundsOptions): Rectangle {
  return getHosting(item._project)?.getBounds(item, options) ?? new Rectangle()
}
