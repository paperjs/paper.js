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
import { PaperScopeItem, Point, ToolEvent, defineEvents, registerClasses } from "../internal.js";
/**
 * The Tool object refers to a script that the user can interact with by
 * using the mouse and keyboard and can be accessed through the global
 * `tool` variable. All its properties are also available in the paper
 * scope.
 *
 * The global `tool` variable only exists in scripts that contain mouse handler
 * functions ({@link #onMouseMove}, {@link #onMouseDown}, {@link #onMouseDrag},
 * {@link #onMouseUp}, {@link #onMouseEnter}, {@link #onMouseLeave}) or a
 * keyboard handler function ({@link #onKeyDown}, {@link #onKeyUp}).
 *
 * @classexample {@paperscript height=300}
 * var path;
 *
 * // Only execute onMouseDrag when the mouse
 * // has moved at least 10 points:
 * tool.minDistance = 10;
 *
 * tool.onMouseDown = function(event) {
 *     // Create a new path every time the mouse is clicked
 *     path = new Path();
 *     path.add(event.point);
 *     path.strokeColor = 'black';
 * }
 *
 * tool.onMouseDrag = function(event) {
 *     // Add a point to the path every time the mouse is dragged
 *     path.add(event.point);
 * }
 */
export class Tool extends PaperScopeItem {
    // The state of the mouse that ToolEvent reads, set by #_handleMouseEvent()
    // before it emits any:
    _point;
    _lastPoint;
    _downPoint;
    _velocity;
    _elapsed;
    // -1 so first event is 0:
    _moveCount = -1;
    _downCount = -1;
    #minDistance = null;
    #maxDistance = null;
    #eventInterval = null;
    #time;
    // Not set until the first repeat, which clearInterval() accepts too:
    #timer;
    /**
     * Creates a tool, which receives the mouse and keyboard events of the
     * scope's views while it is active, see {@link #activate()}. The first tool
     * of a scope becomes the active one.
     *
     * @param [props] the properties to set on the tool, such as its handlers
     *     and {@link #minDistance}
     */
    constructor(props) {
        super();
        this.set(props);
    }
    /**
     * Sets the properties of the passed object literal on the tool.
     *
     * @param props an object describing the properties to set
     */
    set(props) {
        Object.assign(this, props);
        return this;
    }
    /**
     * The minimum distance the mouse has to drag before firing the onMouseDrag
     * event, since the last onMouseDrag event.
     */
    get minDistance() {
        return this.#minDistance;
    }
    set minDistance(minDistance) {
        this.#minDistance = minDistance;
        if (minDistance != null &&
            this.#maxDistance != null &&
            minDistance > this.#maxDistance) {
            this.#maxDistance = minDistance;
        }
    }
    /**
     * The maximum distance the mouse has to drag before firing the onMouseDrag
     * event, since the last onMouseDrag event.
     */
    get maxDistance() {
        return this.#maxDistance;
    }
    set maxDistance(maxDistance) {
        this.#maxDistance = maxDistance;
        if (this.#minDistance != null &&
            maxDistance != null &&
            maxDistance < this.#minDistance) {
            this.#minDistance = maxDistance;
        }
    }
    /**
     * The interval in milliseconds at which the onMouseDrag event fires again
     * while the mouse button is held, also when the mouse doesn't move. The
     * repeated events are at the last point, with a zero
     * {@link ToolEvent#delta}. `null`, the default, or anything up to 0 turns
     * it off.
     *
     * @default null
     *
     * @example
     * // Fire the onMouseDrag event 10 times a second, while the mouse button
     * // is held:
     * tool.eventInterval = 100;
     */
    get eventInterval() {
        return this.#eventInterval;
    }
    set eventInterval(interval) {
        this.#eventInterval = interval;
    }
    /**
     * The fixed distance between the mouse drag events, by setting
     * {@link #minDistance} and {@link #maxDistance} to the same value, or
     * `null` if they differ.
     *
     * @default null
     */
    get fixedDistance() {
        return this.#minDistance === this.#maxDistance ? this.#minDistance : null;
    }
    set fixedDistance(distance) {
        this.#minDistance = this.#maxDistance = distance;
    }
    /**
     * Private method to handle tool-events.
     *
     * @return {@true if at least one event handler was called}.
     */
    _handleMouseEvent(type, event, point, mouse) {
        // Update global reference to this scope.
        this._scope.activate();
        // If there is no mousedrag event installed, fall back to mousemove,
        // with which we share the actual event handling code anyhow.
        if (mouse.drag && !this.responds(type)) {
            type = 'mousemove';
        }
        const move = mouse.move || mouse.drag;
        const responds = this.responds(type);
        let called = false;
        // The time and velocity since the last tool event, in seconds and
        // points per second, measured between the mouse reports, so the
        // steps that maxDistance interpolates along the way share them:
        const time = event.timeStamp / 1000;
        const elapsed = this.#time != null ? time - this.#time : 0;
        const velocity = !mouse.down && this._point && elapsed > 0
            ? point.subtract(this._point).divide(elapsed)
            : new Point();
        // Updates the internal tool state, taking into account minDistance and
        // maxDistance and interpolating "fake" events along the moved distance
        // to respect their settings, if necessary.
        // Returns true as long as events should be fired, false when the target
        // is reached.
        const update = (minDistance, maxDistance) => {
            let current = point;
            // Set toolPoint to the  previous point for moves or downPoint
            // for clicks, so mouseup has a delta spanning over the full
            // drag. Use the current point if this is the first mousedown,
            // so there's always a delta.
            const toolPoint = move ? this._point : this._downPoint ?? current;
            if (move) {
                // After first move event was emitted, tool._moveCount = 0, so
                // we need to include 0 in this check.
                if (this._moveCount >= 0 && current.equals(toolPoint)) {
                    return false;
                }
                if (toolPoint && (minDistance != null || maxDistance != null)) {
                    const vector = current.subtract(toolPoint);
                    const distance = vector.length;
                    if (distance < (minDistance || 0)) {
                        return false;
                    }
                    // Produce a new point on the way to point if point is
                    // further away than maxDistance
                    if (maxDistance) {
                        current = toolPoint.add(vector.normalize(Math.min(distance, maxDistance)));
                    }
                }
                this._moveCount++;
            }
            this._point = current;
            this._lastPoint = toolPoint ?? current;
            this._velocity = velocity;
            this._elapsed = elapsed;
            this.#time = time;
            if (mouse.down) {
                this._moveCount = -1;
                this._downPoint = current;
                this._downCount++;
            }
            return true;
        };
        const emit = () => {
            if (responds) {
                called = this.emit(type, new ToolEvent(this, type, event)) || called;
            }
        };
        if (mouse.enter || mouse.leave) {
            // Entering and leaving the view are no moves of their own: they are
            // reported at their point, and leave the tool's state as it is.
            if (responds) {
                const toolEvent = new ToolEvent(this, type, event);
                toolEvent.point = point;
                called = this.emit(type, toolEvent);
            }
        }
        else if (mouse.down) {
            update();
            emit();
            const interval = this.#eventInterval;
            if (interval && interval > 0) {
                // Repeat mousedrag at the last point while the mouse is held,
                // until the mouse is released or another tool takes over:
                clearInterval(this.#timer);
                this.#timer = setInterval(() => {
                    if (this.isActive()) {
                        this._scope.activate();
                        this._lastPoint = this._point;
                        // Not moving, but keep the time of the last report:
                        this._velocity = new Point();
                        this._elapsed = interval / 1000;
                        this._moveCount++;
                        if (this.responds('mousedrag')) {
                            this.emit('mousedrag', new ToolEvent(this, 'mousedrag', event));
                        }
                    }
                    else {
                        clearInterval(this.#timer);
                    }
                }, interval);
            }
        }
        else if (mouse.up) {
            clearInterval(this.#timer);
            update(null, this.#maxDistance);
            emit();
        }
        else if (responds) {
            while (update(this.#minDistance, this.#maxDistance)) {
                emit();
            }
        }
        return called;
    }
    static {
        registerClasses({ Tool: this });
        Object.assign(this.prototype, {
            _list: 'tools',
            _reference: 'tool'
        });
        defineEvents(this, {
            onMouseDown: {},
            onMouseUp: {},
            onMouseDrag: {},
            onMouseMove: {},
            onMouseEnter: {},
            onMouseLeave: {},
            onActivate: {},
            onDeactivate: {},
            onEditOptions: {},
            onKeyDown: {},
            onKeyUp: {}
        });
    }
}
