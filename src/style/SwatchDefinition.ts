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
  Change,
  Color,
  Definition,
  Gradient,
  registerClasses,
  serialize,
  withoutChangeLogging
} from '../internal.ts'
import type { ColorLike } from './Color.ts'
import type { GradientLike } from './Gradient.ts'
import type { Project } from '../item/Project.ts'
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts'

/**
 * A swatch definition is a named color or gradient that colors refer to, see
 * {@link Color#swatch}. Changing the swatch's color or gradient changes all
 * the colors that refer to it, and with them the items that they fill and
 * stroke.
 *
 * @classexample {@paperscript}
 * // Two circles painted with the same swatch, which both change with it:
 * var ink = new SwatchDefinition({ color: 'red', name: 'Ink' });
 *
 * Path.circle({
 *     center: [80, 50],
 *     radius: 30,
 *     fillColor: { swatch: ink }
 * });
 * Path.circle({
 *     center: [180, 50],
 *     radius: 30,
 *     fillColor: { swatch: ink, tint: 0.5 }
 * });
 *
 * ink.color = 'blue';
 */
export class SwatchDefinition extends Definition {
  static {
    registerClasses({ SwatchDefinition: this })
  }

  #color: Color | null = null
  #gradient: Gradient | null = null
  // The colors that refer to the swatch:
  #owners = new Set<Color>()

  /**
   * Creates a swatch definition.
   *
   * @param props the color or gradient of the swatch, and its name
   * @option [props.color] {Color} the color of a solid swatch
   * @option [props.gradient] {Gradient} the gradient of a gradient swatch
   * @option [props.name] {String} the name of the swatch
   */
  constructor(props?: {
    color?: ColorLike | null
    gradient?: GradientLike | null
    name?: string | null
  }) {
    super()
    if (props) {
      this.set(props)
    }
  }

  // @override
  _serializeDefinition(options: JSONOptions, dictionary: JSONDictionary) {
    return dictionary.add(this, () =>
      serialize([this._getProps()], options, true, dictionary)
    )
  }

  // Returns the properties that the swatch's JSON holds, as its constructor
  // takes them:
  // @overridable
  _getProps(): Record<string, unknown> {
    const props: Record<string, unknown> = this.#gradient
      ? { gradient: this.#gradient }
      : { color: this.#color }
    if (this._name) {
      props.name = this._name
    }
    return props
  }

  // Gradients pass on their changes without flags. The colors that refer to
  // the swatch take its color again, and the project redraws the items that
  // use them, as for patterns. Suppress change logging so referring items and
  // definitions clear their caches without logging changes of their own:
  // @override
  _changed(flags: number = Change.STYLE) {
    withoutChangeLogging(() => {
      for (const color of this.#owners) {
        color._swatchChanged()
      }
    })
    super._changed(flags)
  }

  /**
   * Returns a copy of the swatch, which colors don't refer to.
   *
   * @return a copy of the swatch
   */
  clone(): SwatchDefinition {
    return new SwatchDefinition({
      color: this.#color?.clone(),
      gradient: this.#gradient?.clone(),
      name: this._name
    })
  }

  // Makes the colors that refer to the swatch colors of their own, which keep
  // its color:
  _unlink() {
    for (const color of this.#owners) {
      color.swatch = null
    }
  }

  // Called by Color when it starts and stops referring to the swatch:
  _addOwner(color: Color) {
    this.#owners.add(color)
  }

  _removeOwner(color: Color) {
    this.#owners.delete(color)
  }

  // Whether colors can refer to the swatch, or take its color instead, see
  // paper/hosted:
  // @overridable
  _isReferable(): boolean {
    return true
  }

  /**
   * The color of a solid swatch, or `null` for a gradient swatch. Setting it
   * makes the swatch a solid one.
   */
  get color(): Color | null {
    return this.#color
  }

  set color(color: ColorLike | null) {
    if (this.#color) {
      Color._setOwner(this.#color, null)
    }
    let value = color == null ? null : Color.from(color)
    // Swatches hold colors of their own, not references to other swatches:
    if (value?.swatch) {
      value = value.clone()
      value.swatch = null
    }
    if (value && /^(gradient|pattern)$/.test(value.type)) {
      throw new Error(`Invalid swatch color: '${value.type}'.`)
    }
    this.#color = value && Color._setOwner(value, this)
    if (value) {
      this.#setGradient(null)
    }
    this._changed(Change.STYLE)
  }

  /**
   * The gradient of a gradient swatch, or `null` for a solid swatch. Setting
   * it makes the swatch a gradient one. The colors that refer to it share it,
   * so changing its stops changes all of them.
   */
  get gradient(): Gradient | null {
    return this.#gradient
  }

  set gradient(gradient: GradientLike | null) {
    this.#setGradient(gradient == null ? null : Gradient.from(gradient))
    if (gradient != null && this.#color) {
      Color._setOwner(this.#color, null)
      this.#color = null
    }
    this._changed(Change.STYLE)
  }

  #setGradient(gradient: Gradient | null) {
    if (gradient !== this.#gradient) {
      // The swatch hears of changes to its gradient's stops, as colors do:
      this.#gradient?._removeOwner(this)
      gradient?._addOwner(this)
      this.#gradient = gradient
    }
  }
}

// The members that Definition defines:
export interface SwatchDefinition {
  /**
   * The project that this swatch belongs to.
   *
   * @readonly
   */
  readonly project: Project

  /**
   * The name of the swatch.
   */
  get name(): string | null
  set name(name: string | null)
}
