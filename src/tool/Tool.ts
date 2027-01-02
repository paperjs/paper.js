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
  DrawEvent,
  Matrix,
  PaperScopeItem,
  Point,
  ToolEvent,
  defineEvents,
  registerClasses
} from '../internal.ts'
import type { EventHandler, EventHandlers, EventType } from '../core/Emitter.ts'
import type { PaperScope } from '../scope/PaperScope.ts'
import type { KeyEvent } from '../event/KeyEvent.ts'
import type { ToolEventType } from './ToolEvent.ts'
import type { View } from '../view/View.ts'

type Handler = (this: Tool, ...args: any[]) => any

type ToolHandler = ((this: Tool, event: ToolEvent) => any) | null

type KeyHandler = ((this: Tool, event: KeyEvent) => any) | null

// The properties that the constructor and set() take:
export type ToolProps = Partial<
  Pick<
    Tool,
    | 'minDistance'
    | 'maxDistance'
    | 'fixedDistance'
    | 'eventInterval'
    | 'onMouseDown'
    | 'onMouseUp'
    | 'onMouseDrag'
    | 'onMouseMove'
    | 'onMouseEnter'
    | 'onMouseLeave'
    | 'onKeyDown'
    | 'onKeyUp'
    | 'onActivate'
    | 'onDeactivate'
    | 'onDraw'
  >
> & { insert?: boolean }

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
  _point: Point | null = null
  _lastPoint: Point | null = null
  _downPoint: Point | null = null
  _velocity = new Point()
  _elapsed = 0
  // -1 so first event is 0:
  _moveCount = -1
  _downCount = -1
  #minDistance: number | null = null
  #maxDistance: number | null = null
  #time: number | undefined
  // On the prototype, as PaperScopeItem activates tools in its constructor:
  declare _cursor: string | null
  // Unset until a press repeats. clearInterval() takes that, but the Node
  // types that tsc sees through happy-dom don't say so:
  #timer!: ReturnType<typeof setInterval>

  /**
   * Creates a tool, which receives the mouse and keyboard events of the
   * scope's views while it is active, see {@link #activate()}. The first tool
   * of a scope becomes the active one.
   *
   * @param [props] the properties to set on the tool, such as its handlers
   *     and {@link #minDistance}
   * @option [props.insert=true] {Boolean} `false` creates the tool outside
   *     its scope's {@link PaperScope#tools}, so that it never becomes active
   *     and views send it no events, for tools that code drives, as
   *     {@link ToolEffect} does
   */
  constructor(props?: ToolProps) {
    super(false, props?.insert ?? true)
    const { insert, ...rest } = props ?? {}
    this.set(rest)
  }

  /**
   * Sets the properties of the passed object literal on the tool.
   *
   * @param props an object describing the properties to set
   */
  set(props?: ToolProps): this {
    Object.assign(this, props)
    return this
  }

  /**
   * The minimum distance the mouse has to drag before firing the onMouseDrag
   * event, since the last onMouseDrag event.
   */
  get minDistance(): number | null {
    return this.#minDistance
  }

  set minDistance(minDistance: number | null) {
    this.#minDistance = minDistance
    if (
      minDistance != null &&
      this.#maxDistance != null &&
      minDistance > this.#maxDistance
    ) {
      this.#maxDistance = minDistance
    }
  }

  /**
   * The maximum distance between two onMouseDrag events: longer moves fire
   * several events along the way.
   */
  get maxDistance(): number | null {
    return this.#maxDistance
  }

  set maxDistance(maxDistance: number | null) {
    this.#maxDistance = maxDistance
    if (
      this.#minDistance != null &&
      maxDistance != null &&
      maxDistance < this.#minDistance
    ) {
      this.#minDistance = maxDistance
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
  eventInterval: number | null = null

  /**
   * The fixed distance between the mouse drag events, by setting
   * {@link #minDistance} and {@link #maxDistance} to the same value, or
   * `null` if they differ.
   *
   * @default null
   */
  get fixedDistance(): number | null {
    return this.#minDistance === this.#maxDistance ? this.#minDistance : null
  }

  set fixedDistance(distance: number | null) {
    this.#minDistance = this.#maxDistance = distance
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
  get cursor(): string | null {
    return this._cursor
  }

  set cursor(cursor: string | null) {
    this._cursor = cursor
    if (this.isActive()) {
      setCursor(this._scope, cursor)
    }
  }

  /**
   * Asks the views to call {@link #onDraw} again, without any change to the
   * project, e.g. after the tool moved what it draws.
   */
  draw() {
    if (this.isActive()) {
      requestOverlay(this._scope)
    }
  }

  override activate(): boolean {
    const isActivated = super.activate()
    if (isActivated) {
      setCursor(this._scope, this._cursor)
      requestOverlay(this._scope)
    }
    return isActivated
  }

  override remove(): boolean {
    const isActive = this.isActive()
    const isRemoved = super.remove()
    if (isActive) {
      setCursor(this._scope, null)
      requestOverlay(this._scope)
    }
    return isRemoved
  }

  // Converts a point in project coordinates to those that new items have, see
  // Project#_toFocus(). Handlers can remove the project:
  _toFocus(point: Point): Point {
    return this._scope.project?._toFocus(point) ?? point.clone()
  }

  // Lets the handlers draw over the project, in the coordinates of the view,
  // with the matrix from the coordinates of mouse events to these:
  _draw(
    ctx: CanvasRenderingContext2D,
    matrix: Matrix,
    pixelRatio: number,
    view: View | null
  ) {
    this.emit(
      'draw',
      new DrawEvent({
        item: null,
        context: ctx,
        matrix: matrix.appended(this._scope.project?._getFocusMatrix()),
        pixelRatio,
        view
      })
    )
  }

  // Returns true if at least one event handler was called. The properties
  // are added to the tool events as their own, where they can also stand in
  // for those of ToolEvent, as the modifiers of ToolEffect's events do:
  _handleMouseEvent(
    type: ToolEventType,
    event: PointerEvent,
    point: Point,
    props?: object
  ): boolean {
    // Update global reference to this scope.
    this._scope.activate()
    const isDown = type === 'mousedown'
    const isMove = type === 'mousemove' || type === 'mousedrag'
    // If there is no mousedrag event installed, fall back to mousemove,
    // with which we share the actual event handling code anyhow.
    if (type === 'mousedrag' && !this.responds(type)) {
      type = 'mousemove'
    }
    const responds = this.responds(type)
    let called = false
    // The time and velocity since the last tool event, in seconds and
    // points per second, measured between the mouse reports, so the
    // steps that maxDistance interpolates along the way share them:
    const time = event.timeStamp / 1000
    const elapsed = this.#time != null ? time - this.#time : 0
    const velocity =
      !isDown && this._point && elapsed > 0
        ? point.subtract(this._point).divide(elapsed)
        : new Point()

    // Updates the tool's state, respecting minDistance and maxDistance by
    // interpolating "fake" events along the moved distance. Return true as
    // long as events should be fired, false when the target is reached:
    const update = () => {
      let current = point
      // Set toolPoint to the previous point for moves or downPoint
      // for clicks, so mouseup has a delta spanning over the full
      // drag. Use the current point if this is the first mousedown,
      // so there's always a delta.
      const toolPoint = isMove ? this._point : this._downPoint ?? current
      if (isMove) {
        // After first move event was emitted, tool._moveCount = 0, so
        // we need to include 0 in this check.
        if (this._moveCount >= 0 && current.equals(toolPoint)) {
          return false
        }
        const minDistance = this.#minDistance
        const maxDistance = this.#maxDistance
        if (toolPoint && (minDistance != null || maxDistance != null)) {
          const vector = current.subtract(toolPoint)
          // Measure in the coordinates that the events have:
          const distance = this._toFocus(current).getDistance(
            this._toFocus(toolPoint)
          )
          if (distance < (minDistance || 0)) {
            return false
          }
          // Produce a new point on the way to point if point is
          // further away than maxDistance
          if (maxDistance && distance > maxDistance) {
            current = toolPoint.add(vector.multiply(maxDistance / distance))
          }
        }
        this._moveCount++
      }
      this._point = current
      this._lastPoint = toolPoint ?? current
      this._velocity = velocity
      this._elapsed = elapsed
      this.#time = time
      if (isDown) {
        this._moveCount = -1
        this._downPoint = current
        this._downCount++
      }
      return true
    }

    const createToolEvent = (point?: Point) => {
      const toolEvent = new ToolEvent(this, type, event, point)
      return props
        ? Object.defineProperties(
            toolEvent,
            Object.getOwnPropertyDescriptors(props)
          )
        : toolEvent
    }

    const emit = () => {
      if (responds) {
        called = this.emit(type, createToolEvent()) || called
      }
    }

    if (type === 'mouseenter' || type === 'mouseleave') {
      // Entering and leaving the view are no moves of their own: they are
      // reported at their point, and leave the tool's state as it is.
      if (responds) {
        called = this.emit(type, createToolEvent(point))
      }
    } else if (isDown) {
      update()
      emit()
      const interval = this.eventInterval
      if (interval && interval > 0) {
        // Repeat mousedrag at the last point while the mouse is held,
        // until the mouse is released or another tool takes over:
        clearInterval(this.#timer)
        this.#timer = setInterval(() => {
          if (this.isActive()) {
            this._scope.activate()
            this._lastPoint = this._point
            // Not moving, but keep the time of the last report:
            this._velocity = new Point()
            this._elapsed = interval / 1000
            this._moveCount++
            if (this.responds('mousedrag')) {
              this.emit('mousedrag', new ToolEvent(this, 'mousedrag', event))
            }
          } else {
            clearInterval(this.#timer)
          }
        }, interval)
      }
    } else if (type === 'mouseup') {
      clearInterval(this.#timer)
      update()
      emit()
    } else if (responds) {
      while (update()) {
        emit()
      }
    }
    return called
  }

  static {
    registerClasses({ Tool: this })
    Object.assign(this.prototype, {
      _list: 'tools',
      _reference: 'tool',
      _cursor: null
    })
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
        install(this: Tool) {
          this.draw()
        },

        uninstall(this: Tool) {
          this.draw()
        }
      }
    })
  }
}

// Inherited members and event handlers:
export interface Tool {
  /**
   * The scope that this tool belongs to.
   *
   * @readonly
   */
  get scope(): PaperScope

  /**
   * Activates this tool, meaning {@link PaperScope#tool} will
   * point to it and it will be the one that receives tool events.
   */
  activate(): boolean

  /**
   * Removes this tool from the {@link PaperScope#tools} list.
   */
  remove(): boolean

  /**
   * {@grouptitle Mouse Event Handlers}
   *
   * The function to be called when the mouse button is pushed down. The
   * function receives a {@link ToolEvent} object which contains information
   * about the tool event.
   *
   * @example {@paperscript}
   * // Creating circle shaped paths where the user presses the mouse button:
   * tool.onMouseDown = function(event) {
   *     // Create a new circle shaped path with a radius of 10
   *     // at the position of the mouse (event.point):
   *     var path = Path.circle({
   *         center: event.point,
   *         radius: 10,
   *         fillColor: 'black'
   *     });
   * }
   */
  onMouseDown: ToolHandler

  /**
   * The function to be called when the mouse position changes while the mouse
   * is being dragged. The function receives a {@link ToolEvent} object which
   * contains information about the tool event.
   *
   * @example {@paperscript}
   * // Draw a line by adding a segment to a path on every mouse drag event:
   *
   * // Create an empty path:
   * var path = new Path({
   *     strokeColor: 'black'
   * });
   *
   * tool.onMouseDrag = function(event) {
   *     // Add a segment to the path at the position of the mouse:
   *     path.add(event.point);
   * }
   */
  onMouseDrag: ToolHandler

  /**
   * The function to be called when the mouse moves within the project view.
   * The function receives a {@link ToolEvent} object which contains
   * information about the tool event.
   *
   * While the mouse button is held down, the tool calls {@link #onMouseDrag}
   * instead, if it defines one, and `onMouseMove` only otherwise.
   *
   * @example {@paperscript}
   * // Moving a path to the position of the mouse:
   *
   * // Create a circle shaped path with a radius of 10 at {x: 0, y: 0}:
   * var path = Path.circle({
   *     center: [0, 0],
   *     radius: 10,
   *     fillColor: 'black'
   * });
   *
   * tool.onMouseMove = function(event) {
   *     // Whenever the user moves the mouse, move the path
   *     // to that position:
   *     path.position = event.point;
   * }
   */
  onMouseMove: ToolHandler

  /**
   * The function to be called when the mouse button is released. The function
   * receives a {@link ToolEvent} object which contains information about the
   * tool event.
   *
   * @example {@paperscript}
   * // Creating circle shaped paths where the user releases the mouse:
   * tool.onMouseUp = function(event) {
   *     // Create a new circle shaped path with a radius of 10
   *     // at the position of the mouse (event.point):
   *     var path = Path.circle({
   *         center: event.point,
   *         radius: 10,
   *         fillColor: 'black'
   *     });
   * }
   */
  onMouseUp: ToolHandler

  /**
   * The function to be called when the mouse moves into the project view.
   * The function receives a {@link ToolEvent} object which contains
   * information about the tool event.
   */
  onMouseEnter: ToolHandler

  /**
   * The function to be called when the mouse moves out of the project view.
   * The function receives a {@link ToolEvent} object which contains
   * information about the tool event.
   */
  onMouseLeave: ToolHandler

  /**
   * {@grouptitle Keyboard Event Handlers}
   *
   * The function to be called when the user presses a key on the keyboard.
   * The function receives a {@link KeyEvent} object which contains
   * information about the keyboard event.
   *
   * If the function returns `false`, the keyboard event will be prevented
   * from bubbling up. This can be used for example to stop the window from
   * scrolling, when you need the user to interact with arrow keys.
   *
   * @example {@paperscript}
   * // Scaling a path whenever the user presses the space bar:
   *
   * // Create a circle shaped path:
   * var path = Path.circle({
   *     center: new Point(50, 50),
   *     radius: 30,
   *     fillColor: 'red'
   * });
   *
   * tool.onKeyDown = function(event) {
   *     if (event.key == 'space') {
   *         // Scale the path by 110%:
   *         path.scale(1.1);
   *
   *         // Prevent the key event from bubbling
   *         return false;
   *     }
   * }
   */
  onKeyDown: KeyHandler

  /**
   * The function to be called when the user releases a key on the keyboard.
   * The function receives a {@link KeyEvent} object which contains
   * information about the keyboard event.
   *
   * If the function returns `false`, the keyboard event will be prevented
   * from bubbling up. This can be used for example to stop the window from
   * scrolling, when you need the user to interact with arrow keys.
   *
   * @example
   * tool.onKeyUp = function(event) {
   *     if (event.key == 'space') {
   *         console.log('The spacebar was released!');
   *     }
   * }
   */
  onKeyUp: KeyHandler

  /**
   * The function to be called while the tool is active, to draw over the
   * project what belongs to the tool, such as a marquee or the handles of
   * a gesture, after each update of the view and after {@link #draw()}. In a
   * browser it draws into a canvas of its own over the view's, so it doesn't
   * change what the view draws. That canvas is placed after the view's, at
   * its offset, and doesn't follow CSS transforms of the view's canvas.
   *
   * The function receives a {@link DrawEvent} object with these fields:
   *
   * @option event.context {CanvasRenderingContext2D} the canvas context, in
   *     the pixels of the view, so sizes are the same whatever the zoom
   * @option event.matrix {Matrix} the matrix from the coordinates of mouse
   *     events, those of the project or of its {@link Project#focusedGroup},
   *     to the pixels of the view
   * @option event.pixelRatio {Number} the device pixels per pixel
   * @option event.view {View} the view drawn over
   *
   * @example
   * var points = null;
   * tool.onMouseDrag = function(event) {
   *     points = [event.downPoint, event.point];
   *     tool.draw();
   * }
   * tool.onMouseUp = function() {
   *     points = null;
   *     tool.draw();
   * }
   * tool.onDraw = function(event) {
   *     if (points) {
   *         var ctx = event.context,
   *             rect = new Rectangle(
   *                 event.matrix.transform(points[0]),
   *                 event.matrix.transform(points[1])
   *             );
   *         ctx.setLineDash([4, 4]);
   *         ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
   *     }
   * }
   */
  onDraw: ((this: Tool, event: DrawEvent) => any) | null

  /**
   * {@grouptitle Activation Event Handlers}
   *
   * The function to be called when the tool is activated through
   * {@link #activate()}. The function receives the previously active tool,
   * which is the tool itself when it was already active.
   *
   * @example
   * tool.onActivate = function(previous) {
   *     if (previous == tool) {
   *         console.log('The tool was activated again!');
   *     }
   * }
   */
  onActivate: ((this: Tool, previous: Tool) => any) | null

  /**
   * The function to be called when another tool is activated through
   * {@link #activate()} while this one is active, or when this one is
   * removed while active.
   */
  onDeactivate: ((this: Tool) => any) | null

  /**
   * The function that hosts call when the user edits the options of the
   * tool, to show them. Paper.js itself doesn't call it, as with
   * {@link Effect#onEditParameters}.
   */
  onEditOptions: Handler | null

  /**
   * {@grouptitle Event Handling}
   *
   * Attach an event handler to the tool.
   *
   * @param type the event type: {@values 'mousedown', 'mouseup',
   *     'mousedrag', 'mousemove', 'mouseenter', 'mouseleave', 'keydown',
   *     'keyup', 'activate', 'deactivate', 'editoptions'}
   * @param func the function to be called when the event
   *     occurs, receiving a {@link ToolEvent} object as its sole argument
   * @return this tool itself, so calls can be chained
   */
  on<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this
  on(type: string, func: Handler): this
  /**
   * Attaches one or more event handlers to the tool.
   *
   * @param param an object literal containing one or more of the
   *     following properties: {@values mousedown, mouseup, mousedrag,
   *     mousemove, mouseenter, mouseleave, keydown, keyup, activate,
   *     deactivate, editoptions}
   * @return this tool itself, so calls can be chained
   */
  on(param: EventHandlers<this, Handler>): this
  once<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this
  once(type: string, func: Handler): this

  /**
   * Detaches an event handler from the tool.
   *
   * @param type the event type: {@values 'mousedown', 'mouseup',
   *     'mousedrag', 'mousemove', 'mouseenter', 'mouseleave', 'keydown',
   *     'keyup', 'activate', 'deactivate', 'editoptions'}
   * @param func the function to be detached
   * @return this tool itself, so calls can be chained
   */
  off(type: string, func?: Handler): this
  /**
   * Detaches one or more event handlers from the tool.
   *
   * @param param an object literal containing one or more of the
   *     following properties: {@values mousedown, mouseup, mousedrag,
   *     mousemove, mouseenter, mouseleave, keydown, keyup, activate,
   *     deactivate, editoptions}
   * @return this tool itself, so calls can be chained
   */
  off(param: EventHandlers<this, Handler>): this

  /**
   * Emits an event on the tool.
   *
   * @param type the event type: {@values 'mousedown', 'mouseup',
   *     'mousedrag', 'mousemove', 'mouseenter', 'mouseleave', 'keydown',
   *     'keyup', 'activate', 'deactivate', 'editoptions'}
   * @param event an object literal containing properties describing
   * the event
   * @return {@true if the event had listeners}
   */
  emit(type: string, event?: unknown): boolean

  /**
   * Checks if the tool has one or more event handlers of the specified type.
   *
   * @param type the event type: {@values 'mousedown', 'mouseup',
   *     'mousedrag', 'mousemove', 'mouseenter', 'mouseleave', 'keydown',
   *     'keyup', 'activate', 'deactivate', 'editoptions'}
   * @return {@true if the tool has one or more event handlers of
   * the specified type}
   */
  responds(type: string): boolean
}

// Shows the cursor on the elements of the scope's views, where CSS knows it,
// as the style ignores names that it doesn't:
function setCursor(scope: PaperScope, cursor: string | null) {
  for (const project of scope.projects) {
    const style = project._view?._element?.style
    if (style) {
      style.cursor = ''
      style.cursor = cursor ?? ''
    }
  }
}

// Asks the views of the scope to draw the active tool's overlay again:
function requestOverlay(scope: PaperScope) {
  for (const project of scope.projects) {
    const view = project._view
    if (view) {
      view._needsOverlay = true
      view.requestUpdate()
    }
  }
}
