import { DrawEvent, Matrix, PaperScopeItem, Point, ToolEvent } from '../internal.ts';
import type { EventHandler, EventHandlers, EventType } from '../core/Emitter.ts';
import type { PaperScope } from '../scope/PaperScope.ts';
import type { KeyEvent } from '../event/KeyEvent.ts';
import type { ToolEventType } from './ToolEvent.ts';
import type { View } from '../view/View.ts';
type Handler = (this: Tool, ...args: any[]) => any;
type ToolHandler = ((this: Tool, event: ToolEvent) => any) | null;
type KeyHandler = ((this: Tool, event: KeyEvent) => any) | null;
type ToolProps = Partial<Pick<Tool, 'minDistance' | 'maxDistance' | 'fixedDistance' | 'eventInterval' | 'onMouseDown' | 'onMouseUp' | 'onMouseDrag' | 'onMouseMove' | 'onMouseEnter' | 'onMouseLeave' | 'onKeyDown' | 'onKeyUp' | 'onActivate' | 'onDeactivate' | 'onDraw'>>;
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
export declare class Tool extends PaperScopeItem {
    #private;
    _point: Point | null;
    _lastPoint: Point | null;
    _downPoint: Point | null;
    _velocity: Point;
    _elapsed: number;
    _moveCount: number;
    _downCount: number;
    _cursor: string | null;
    /**
     * Creates a tool, which receives the mouse and keyboard events of the
     * scope's views while it is active, see {@link #activate()}. The first tool
     * of a scope becomes the active one.
     *
     * @param [props] the properties to set on the tool, such as its handlers
     *     and {@link #minDistance}
     */
    constructor(props?: ToolProps);
    /**
     * Sets the properties of the passed object literal on the tool.
     *
     * @param props an object describing the properties to set
     */
    set(props?: ToolProps): this;
    /**
     * The minimum distance the mouse has to drag before firing the onMouseDrag
     * event, since the last onMouseDrag event.
     */
    get minDistance(): number | null;
    set minDistance(minDistance: number | null);
    /**
     * The maximum distance between two onMouseDrag events: longer moves fire
     * several events along the way.
     */
    get maxDistance(): number | null;
    set maxDistance(maxDistance: number | null);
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
    eventInterval: number | null;
    /**
     * The fixed distance between the mouse drag events, by setting
     * {@link #minDistance} and {@link #maxDistance} to the same value, or
     * `null` if they differ.
     *
     * @default null
     */
    get fixedDistance(): number | null;
    set fixedDistance(distance: number | null);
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
    get cursor(): string | null;
    set cursor(cursor: string | null);
    /**
     * Asks the views to call {@link #onDraw} again, without any change to the
     * project, e.g. after the tool moved what it draws.
     */
    draw(): void;
    _toFocus(point: Point): Point;
    _draw(ctx: CanvasRenderingContext2D, matrix: Matrix, pixelRatio: number, view: View | null): void;
    _handleMouseEvent(type: ToolEventType, event: PointerEvent, point: Point): boolean;
}
export interface Tool {
    /**
     * The scope that this tool belongs to.
     *
     * @readonly
     */
    get scope(): PaperScope;
    /**
     * Activates this tool, meaning {@link PaperScope#tool} will
     * point to it and it will be the one that receives tool events.
     */
    activate(): boolean;
    /**
     * Removes this tool from the {@link PaperScope#tools} list.
     */
    remove(): boolean;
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
    onMouseDown: ToolHandler;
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
    onMouseDrag: ToolHandler;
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
    onMouseMove: ToolHandler;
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
    onMouseUp: ToolHandler;
    /**
     * The function to be called when the mouse moves into the project view.
     * The function receives a {@link ToolEvent} object which contains
     * information about the tool event.
     */
    onMouseEnter: ToolHandler;
    /**
     * The function to be called when the mouse moves out of the project view.
     * The function receives a {@link ToolEvent} object which contains
     * information about the tool event.
     */
    onMouseLeave: ToolHandler;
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
    onKeyDown: KeyHandler;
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
    onKeyUp: KeyHandler;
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
    onDraw: ((this: Tool, event: DrawEvent) => any) | null;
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
    onActivate: ((this: Tool, previous: Tool) => any) | null;
    /**
     * The function to be called when another tool is activated through
     * {@link #activate()} while this one is active, or when this one is
     * removed while active.
     */
    onDeactivate: ((this: Tool) => any) | null;
    /**
     * The function that hosts call when the user edits the options of the
     * tool, to show them. Paper.js itself doesn't call it, as with
     * {@link Effect#onEditParameters}.
     */
    onEditOptions: Handler | null;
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
    on<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this;
    on(type: string, func: Handler): this;
    /**
     * Attaches one or more event handlers to the tool.
     *
     * @param param an object literal containing one or more of the
     *     following properties: {@values mousedown, mouseup, mousedrag,
     *     mousemove, mouseenter, mouseleave, keydown, keyup, activate,
     *     deactivate, editoptions}
     * @return this tool itself, so calls can be chained
     */
    on(param: EventHandlers<this, Handler>): this;
    once<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this;
    once(type: string, func: Handler): this;
    /**
     * Detaches an event handler from the tool.
     *
     * @param type the event type: {@values 'mousedown', 'mouseup',
     *     'mousedrag', 'mousemove', 'mouseenter', 'mouseleave', 'keydown',
     *     'keyup', 'activate', 'deactivate', 'editoptions'}
     * @param func the function to be detached
     * @return this tool itself, so calls can be chained
     */
    off(type: string, func?: Handler): this;
    /**
     * Detaches one or more event handlers from the tool.
     *
     * @param param an object literal containing one or more of the
     *     following properties: {@values mousedown, mouseup, mousedrag,
     *     mousemove, mouseenter, mouseleave, keydown, keyup, activate,
     *     deactivate, editoptions}
     * @return this tool itself, so calls can be chained
     */
    off(param: EventHandlers<this, Handler>): this;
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
    emit(type: string, event?: unknown): boolean;
    /**
     * Checks if the tool has one or more event handlers of the specified type.
     *
     * @param type the event type: {@values 'mousedown', 'mouseup',
     *     'mousedrag', 'mousemove', 'mouseenter', 'mouseleave', 'keydown',
     *     'keyup', 'activate', 'deactivate', 'editoptions'}
     * @return {@true if the tool has one or more event handlers of
     * the specified type}
     */
    responds(type: string): boolean;
}
export {};
