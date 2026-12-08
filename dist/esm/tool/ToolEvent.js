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
import { CompoundPath, Event, Group, Layer, Point, registerClasses } from "../internal.js";
/**
 * The ToolEvent object is received by the {@link Tool}'s mouse event handlers
 * {@link Tool#onMouseDown}, {@link Tool#onMouseDrag},
 * {@link Tool#onMouseMove} and {@link Tool#onMouseUp}. The ToolEvent
 * object is the only parameter passed to these functions and contains
 * information about the mouse event.
 */
export class ToolEvent extends Event {
    static {
        registerClasses({ ToolEvent: this });
    }
    /**
     * The tool that fired the event.
     */
    tool;
    // The values of the tool when it fired the event, as the tool changes
    // them with the next one, and the values that scripts set:
    #point;
    #lastPoint;
    #downPoint;
    #middlePoint;
    #delta;
    #velocity;
    #elapsed;
    #count;
    // Have ToolEvent#item fall back to returning null, not undefined.
    #item = null;
    constructor(tool, type, event) {
        super(event);
        this.tool = tool;
        this.type = type;
        // The tool sets its points before it fires most events, but not
        // before the first click or the first move into the view:
        this.#point = tool._point?.clone() ?? null;
        this.#lastPoint = tool._lastPoint?.clone() ?? null;
        this.#downPoint = tool._downPoint?.clone() ?? null;
        this.#velocity = tool._velocity?.clone() ?? new Point();
        this.#elapsed = tool._elapsed ?? 0;
        this.#count = tool[this.#getCountName()];
    }
    /**
     * The position of the mouse in project coordinates when the event was
     * fired.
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
    get point() {
        return this.#point;
    }
    set point(point) {
        this.#point = point;
    }
    /**
     * The position of the mouse in project coordinates when the previous
     * event was fired.
     */
    get lastPoint() {
        return this.#lastPoint;
    }
    set lastPoint(lastPoint) {
        this.#lastPoint = lastPoint;
    }
    /**
     * The position of the mouse in project coordinates when the mouse button
     * was last clicked.
     */
    get downPoint() {
        return this.#downPoint;
    }
    set downPoint(downPoint) {
        this.#downPoint = downPoint;
    }
    /**
     * The point in the middle between {@link #lastPoint} and
     * {@link #point}. This is a useful position to use when creating
     * artwork based on the moving direction of the mouse, as returned by
     * {@link #delta}.
     */
    get middlePoint() {
        // Calculated each time unless set, as delta is, and null before the
        // tool has a last point:
        const lastPoint = this.#lastPoint;
        return (this.#middlePoint ??
            (lastPoint && this.#point.add(lastPoint).divide(2)));
    }
    set middlePoint(middlePoint) {
        this.#middlePoint = middlePoint;
    }
    /**
     * The difference between the current position and the last position of the
     * mouse when the event was fired. In case of the mouseup event, the
     * difference to the mousedown position is returned.
     */
    get delta() {
        // Calculated each time unless set, so scripts can change the result
        // without changing the points:
        const lastPoint = this.#lastPoint;
        return this.#delta ?? (lastPoint && this.#point.subtract(lastPoint));
    }
    set delta(delta) {
        this.#delta = delta;
    }
    /**
     * The velocity of the mouse, in points per second: the distance it moved
     * since the last tool event, divided by the time between them, so it
     * points in the direction of the move, and its length is the speed. It
     * stays even when the system misses a mouse report. The events that
     * {@link Tool#maxDistance} adds along one move share its velocity, and the
     * repeats of {@link Tool#eventInterval} have none. On mousedown, and when
     * no time passed, it's zero.
     */
    get velocity() {
        return this.#velocity;
    }
    set velocity(velocity) {
        this.#velocity = velocity;
    }
    /**
     * The time since the last tool event, in seconds, measured between the
     * reports of the mouse as {@link #velocity} is: the events that
     * {@link Tool#maxDistance} adds along one move share it, and the repeats
     * of {@link Tool#eventInterval} have the interval. It's zero on the first
     * event.
     */
    get elapsed() {
        return this.#elapsed;
    }
    set elapsed(elapsed) {
        this.#elapsed = elapsed;
    }
    /**
     * The number of times the mouse event was fired.
     */
    get count() {
        return this.#count;
    }
    // Setting the count also sets the tool's, which the next events count on:
    set count(count) {
        this.#count = this.tool[this.#getCountName()] = count;
    }
    #getCountName() {
        // Use downCount for both mouse down and up, since the count is the
        // same.
        return /^mouse(down|up)$/.test(this.type) ? '_downCount' : '_moveCount';
    }
    /**
     * The item at the position of the mouse (if any).
     *
     * If the item is contained within one or more {@link Group} or
     * {@link CompoundPath} items, the most top level group or compound path
     * that it is contained within is returned.
     */
    get item() {
        if (!this.#item) {
            const result = this.tool.scope.project.hitTest(this.point);
            if (result) {
                let { item } = result;
                // Find group parent, but exclude layers
                let parent = item._parent;
                while (parent instanceof Group && !(parent instanceof Layer) ||
                    parent instanceof CompoundPath) {
                    item = parent;
                    parent = parent._parent;
                }
                this.#item = item;
            }
        }
        return this.#item;
    }
    set item(item) {
        this.#item = item;
    }
    /**
     * The button that the event is about: `0` for the main button, usually
     * the left one, `1` for the middle and `2` for the secondary one, and
     * `-1` for moves, during which no button changes.
     */
    get button() {
        return this.event.button;
    }
    /**
     * The buttons that are down during the event, as the sum of `1` for the
     * main button, `2` for the secondary and `4` for the middle one.
     * Touches and pens in contact count as the main button.
     */
    get buttons() {
        return this.event.buttons;
    }
    /**
     * The kind of pointer that caused the event.
     *
     * @values 'mouse', 'touch', 'pen'
     */
    get pointerType() {
        return this.event.pointerType;
    }
    /**
     * The pressure of the pointer, between `0` and `1`. Pointers that
     * don't measure it report `0.5` while a button is down or they are in
     * contact, and `0` otherwise.
     */
    get pressure() {
        return this.event.pressure;
    }
    /**
     * @return a string representation of the tool event
     */
    toString() {
        return (`{ type: ${this.type}, point: ${this.point}, ` +
            `count: ${this.count}, modifiers: ${this.modifiers} }`);
    }
}
