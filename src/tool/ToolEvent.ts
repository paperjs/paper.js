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
  CompoundPath,
  Group,
  Layer,
  Point,
  PointerEvent,
  registerClasses
} from '../internal.ts'
import type { Item } from '../item/Item.ts'
import type { Tool } from './Tool.ts'
import type { MouseEventType } from '../event/MouseEvent.ts'

export type ToolEventType = Exclude<MouseEventType, 'click' | 'doubleclick'>

/**
 * The ToolEvent object is received by the {@link Tool}'s mouse event handlers
 * {@link Tool#onMouseDown}, {@link Tool#onMouseDrag},
 * {@link Tool#onMouseMove}, {@link Tool#onMouseUp}, {@link Tool#onMouseEnter}
 * and {@link Tool#onMouseLeave}. The ToolEvent object is the only parameter
 * passed to these functions and contains information about the mouse event.
 */
export class ToolEvent extends PointerEvent {
  static {
    registerClasses({ ToolEvent: this })
  }

  /**
   * The type of tool event.
   *
   * @values 'mousedown', 'mouseup', 'mousemove', 'mousedrag', 'mouseenter',
   *     'mouseleave'
   */
  declare type: ToolEventType

  /**
   * The tool that fired the event.
   */
  tool: Tool

  /**
   * The position of the mouse in project coordinates when the event was
   * fired, or in those of the {@link Project#focusedGroup}, if there is one.
   * The same goes for the other points and distances of the event.
   *
   * @example
   * function onMouseDrag(event) {
   *     // the position of the mouse when it is dragged
   *     console.log(event.point);
   * }
   *
   * function onMouseUp(event) {
   *     // the position of the mouse when it is released
   *     console.log(event.point);
   * }
   */
  point: Point

  /**
   * The position of the mouse in project coordinates when the previous
   * event was fired, or its current position when the mouse enters the view
   * before any. Tools follow only the moves they handle, so on mouseenter
   * and mouseleave of a tool without a mousemove handler, it's the position
   * of the last press or drag.
   */
  lastPoint: Point

  /**
   * The position of the mouse in project coordinates when the mouse button
   * was last clicked.
   */
  downPoint: Point | null

  /**
   * The velocity of the mouse, in points per second: the distance it moved
   * since the last tool event, divided by the time between them, so it
   * points in the direction of the move, and its length is the speed. It
   * stays even when the system misses a mouse report. The events that
   * {@link Tool#maxDistance} adds along one move share its velocity, and the
   * repeats of {@link Tool#eventInterval} have none. On mousedown, and when
   * no time passed, it's zero.
   */
  velocity: Point

  /**
   * The time since the last tool event, in seconds, measured between the
   * reports of the mouse as {@link #velocity} is: the events that
   * {@link Tool#maxDistance} adds along one move share it, and the repeats
   * of {@link Tool#eventInterval} have the interval. It's zero on the first
   * event.
   */
  elapsed: number

  #count: number
  // What scripts set to override the computed values:
  #middlePoint: Point | undefined
  #delta: Point | undefined
  // Have ToolEvent#item fall back to returning null, not undefined.
  #item: Item | null = null

  constructor(
    tool: Tool,
    type: ToolEventType,
    event: globalThis.PointerEvent,
    // The tool sets its point before it fires its events, except for the
    // moves into and out of the view, which pass theirs and leave the tool's
    // point as the last one:
    point?: Point
  ) {
    super(event)
    this.tool = tool
    this.type = type
    // The tool keeps its points in project coordinates, as the focused group
    // can change between its events:
    const { _downPoint: downPoint } = tool
    this.point = tool._toFocus(point ?? tool._point!)
    this.lastPoint = tool._toFocus(
      point ? tool._point ?? point : tool._lastPoint!
    )
    this.downPoint = downPoint && tool._toFocus(downPoint)
    this.velocity = tool
      ._toFocus(tool._velocity)
      .subtract(tool._toFocus(new Point()))
    this.elapsed = tool._elapsed
    this.#count = tool[this.#getCountName()]
  }

  /**
   * The point in the middle between {@link #lastPoint} and
   * {@link #point}. This is a useful position to use when creating
   * artwork based on the moving direction of the mouse, as returned by
   * {@link #delta}.
   */
  get middlePoint(): Point {
    // Calculated each time unless set, as delta is:
    return this.#middlePoint ?? this.point.add(this.lastPoint).divide(2)
  }

  set middlePoint(middlePoint: Point) {
    this.#middlePoint = middlePoint
  }

  /**
   * The difference between the current position and the last position of the
   * mouse when the event was fired. In case of the mouseup event, the
   * difference to the mousedown position is returned.
   */
  get delta(): Point {
    // Calculated each time unless set, so scripts can change the result
    // without changing the points:
    return this.#delta ?? this.point.subtract(this.lastPoint)
  }

  set delta(delta: Point) {
    this.#delta = delta
  }

  /**
   * The number of times the mouse event was fired.
   */
  get count(): number {
    return this.#count
  }

  // Setting the count also sets the tool's, which the next events count on:
  set count(count: number) {
    this.#count = this.tool[this.#getCountName()] = count
  }

  #getCountName(): '_downCount' | '_moveCount' {
    // Use downCount for both mouse down and up, since the count is the same.
    return /^mouse(down|up)$/.test(this.type) ? '_downCount' : '_moveCount'
  }

  /**
   * The item at the position of the mouse (if any).
   *
   * If the item is contained within one or more {@link Group} or
   * {@link CompoundPath} items, the most top level group or compound path
   * that it is contained within is returned.
   */
  get item(): Item | null {
    if (!this.#item) {
      const result = this.tool.scope.project.hitTest(this.point)
      if (result) {
        let { item } = result
        const { focusedGroup } = this.tool.scope.project
        // Find group parent, but exclude layers, and stay in the focused group:
        let parent = item._parent
        while (
          parent !== focusedGroup && (
            parent instanceof Group && !(parent instanceof Layer) ||
            parent instanceof CompoundPath
          )
        ) {
          item = parent
          parent = parent._parent
        }
        this.#item = item
      }
    }
    return this.#item
  }

  set item(item: Item) {
    this.#item = item
  }

  /**
   * @return a string representation of the tool event
   */
  toString(): string {
    return (
      `{ type: ${this.type}, point: ${this.point}, ` +
      `count: ${this.count}, modifiers: ${this.modifiers} }`
    )
  }
}
