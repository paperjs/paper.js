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
import { DrawEvent, Matrix, PaperScopeItem, Point, ToolEvent, defineEvents, registerClasses } from "../internal.js";
/**
 * The Tool object refers to a script that the user can interact with by
 * using the mouse and keyboard and can be accessed through the global
 * `tool` variable. All its properties are also available in the paper
 * scope.
 *
 * The global `tool` variable only exists in scripts that refer to `tool` or
 * contain mouse handler functions ({@link #onMouseMove}, {@link #onMouseDown},
 * {@link #onMouseDrag}, {@link #onMouseUp}, {@link #onMouseEnter},
 * {@link #onMouseLeave}) or keyboard handler functions ({@link #onKeyDown},
 * {@link #onKeyUp}), unless they create tools of their own.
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
    // The state of the mouse that ToolEvent reads, set by _handleMouseEvent()
    // before it emits any:
    _point = null;
    _lastPoint = null;
    _downPoint = null;
    _velocity = new Point();
    _elapsed = 0;
    // -1 so first event is 0:
    _moveCount = -1;
    _downCount = -1;
    #minDistance = null;
    #maxDistance = null;
    #time;
    // Unset until a press repeats. clearInterval() takes that, but the Node
    // types that tsc sees through happy-dom don't say so:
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
     * The maximum distance between two onMouseDrag events: longer moves fire
     * several events along the way.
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
     * {@link ToolEvent#delta}, and report the native event of the press, so
     * their {@link ToolEvent#time} and {@link ToolEvent#button} are the
     * press's. `null`, the default, or anything up to 0 turns it off.
     *
     * @default null
     *
     * @example
     * // Fire the onMouseDrag event 10 times a second, while the mouse button
     * // is held:
     * tool.eventInterval = 100;
     */
    eventInterval = null;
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
     * The name of the cursor that the tool shows while it is active, set e.g.
     * in {@link #onMouseMove} or {@link #onKeyDown}. In a browser, the elements
     * of the scope's views show it where it is a CSS cursor, and hosts show
     * their own cursors for the names that they know.
     *
     * @default null
     *
     * @example
     * tool.onMouseMove = function(event) {
     *     tool.cursor = project.hitTest(event.point) ? 'move' : 'crosshair';
     * }
     */
    get cursor() {
        return this._cursor;
    }
    set cursor(cursor) {
        this._cursor = cursor;
        if (this.isActive()) {
            setCursor(this._scope, cursor);
        }
    }
    /**
     * Asks the views to call {@link #onDraw} again, without any change to the
     * project, e.g. after the tool moved what it draws.
     */
    draw() {
        if (this.isActive()) {
            requestOverlay(this._scope);
        }
    }
    activate() {
        const isActivated = super.activate();
        if (isActivated) {
            setCursor(this._scope, this._cursor);
            requestOverlay(this._scope);
        }
        return isActivated;
    }
    remove() {
        const isActive = this.isActive();
        const isRemoved = super.remove();
        if (isActive) {
            setCursor(this._scope, null);
            requestOverlay(this._scope);
        }
        return isRemoved;
    }
    // Converts a point in project coordinates to those that new items have, see
    // Project#_toFocus(). Handlers can remove the project:
    _toFocus(point) {
        return this._scope.project?._toFocus(point) ?? point.clone();
    }
    // Lets the handlers draw over the project, in the coordinates of the view,
    // with the matrix from the coordinates of mouse events to these:
    _draw(ctx, matrix, pixelRatio, view) {
        this.emit('draw', new DrawEvent({
            item: null,
            context: ctx,
            matrix: matrix.appended(this._scope.project?._getFocusMatrix()),
            pixelRatio,
            view
        }));
    }
    // Returns true if at least one event handler was called:
    _handleMouseEvent(type, event, point) {
        // Update global reference to this scope.
        this._scope.activate();
        const isDown = type === 'mousedown';
        const isMove = type === 'mousemove' || type === 'mousedrag';
        // If there is no mousedrag event installed, fall back to mousemove,
        // with which we share the actual event handling code anyhow.
        if (type === 'mousedrag' && !this.responds(type)) {
            type = 'mousemove';
        }
        const responds = this.responds(type);
        let called = false;
        // The time and velocity since the last tool event, in seconds and
        // points per second, measured between the mouse reports, so the
        // steps that maxDistance interpolates along the way share them:
        const time = event.timeStamp / 1000;
        const elapsed = this.#time != null ? time - this.#time : 0;
        const velocity = !isDown && this._point && elapsed > 0
            ? point.subtract(this._point).divide(elapsed)
            : new Point();
        // Updates the tool's state, respecting minDistance and maxDistance by
        // interpolating "fake" events along the moved distance. Return true as
        // long as events should be fired, false when the target is reached:
        const update = () => {
            let current = point;
            // Set toolPoint to the previous point for moves or downPoint
            // for clicks, so mouseup has a delta spanning over the full
            // drag. Use the current point if this is the first mousedown,
            // so there's always a delta.
            const toolPoint = isMove ? this._point : this._downPoint ?? current;
            if (isMove) {
                // After first move event was emitted, tool._moveCount = 0, so
                // we need to include 0 in this check.
                if (this._moveCount >= 0 && current.equals(toolPoint)) {
                    return false;
                }
                const minDistance = this.#minDistance;
                const maxDistance = this.#maxDistance;
                if (toolPoint && (minDistance != null || maxDistance != null)) {
                    const vector = current.subtract(toolPoint);
                    // Measure in the coordinates that the events have:
                    const distance = this._toFocus(current).getDistance(this._toFocus(toolPoint));
                    if (distance < (minDistance || 0)) {
                        return false;
                    }
                    // Produce a new point on the way to point if point is
                    // further away than maxDistance
                    if (maxDistance && distance > maxDistance) {
                        current = toolPoint.add(vector.multiply(maxDistance / distance));
                    }
                }
                this._moveCount++;
            }
            this._point = current;
            this._lastPoint = toolPoint ?? current;
            this._velocity = velocity;
            this._elapsed = elapsed;
            this.#time = time;
            if (isDown) {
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
        if (type === 'mouseenter' || type === 'mouseleave') {
            // Entering and leaving the view are no moves of their own: they are
            // reported at their point, and leave the tool's state as it is.
            if (responds) {
                called = this.emit(type, new ToolEvent(this, type, event, point));
            }
        }
        else if (isDown) {
            update();
            emit();
            const interval = this.eventInterval;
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
        else if (type === 'mouseup') {
            clearInterval(this.#timer);
            update();
            emit();
        }
        else if (responds) {
            while (update()) {
                emit();
            }
        }
        return called;
    }
    static {
        registerClasses({ Tool: this });
        Object.assign(this.prototype, {
            _list: 'tools',
            _reference: 'tool',
            _cursor: null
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
            onKeyUp: {},
            onDraw: {
                install() {
                    this.draw();
                },
                uninstall() {
                    this.draw();
                }
            }
        });
    }
}
// Shows the cursor on the elements of the scope's views, where CSS knows it,
// as the style ignores names that it doesn't:
function setCursor(scope, cursor) {
    for (const project of scope.projects) {
        const style = project._view?._element?.style;
        if (style) {
            style.cursor = '';
            style.cursor = cursor ?? '';
        }
    }
}
// Asks the views of the scope to draw the active tool's overlay again:
function requestOverlay(scope) {
    for (const project of scope.projects) {
        const view = project._view;
        if (view) {
            view._needsOverlay = true;
            view.requestUpdate();
        }
    }
}
