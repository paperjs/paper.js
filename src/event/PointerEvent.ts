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

import { Event } from '../internal.ts'

export type PointerType = 'mouse' | 'touch' | 'pen'

// The base class of MouseEvent and ToolEvent, for the properties of the
// pointer that caused them:
export class PointerEvent extends Event {
  declare event: globalThis.PointerEvent

  /**
   * The button that the event is about: `0` for the main button, usually
   * the left one, `1` for the middle and `2` for the secondary one, and
   * `-1` for moves, during which no button changes.
   */
  get button(): number {
    return this.event.button
  }

  /**
   * The buttons that are down during the event, as the sum of `1` for the
   * main button, `2` for the secondary and `4` for the middle one.
   * Touches and pens in contact count as the main button.
   */
  get buttons(): number {
    return this.event.buttons
  }

  /**
   * The kind of pointer that caused the event.
   *
   * @values 'mouse', 'touch', 'pen'
   */
  get pointerType(): PointerType {
    return this.event.pointerType as PointerType
  }

  /**
   * The pressure of the pointer, between `0` and `1`. Pointers that
   * don't measure it report `0.5` while a button is down or they are in
   * contact, and `0` otherwise.
   */
  get pressure(): number {
    return this.event.pressure
  }
}
