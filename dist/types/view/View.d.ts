import { Emitter, Item, KeyEvent, Matrix, MouseEvent, PaperScope, Point, Rectangle, Size, ViewInput } from '../internal.ts';
import type { EventHandler, EventHandlers, EventType } from '../core/Emitter.ts';
import type { RendererPreference, ViewRenderer, ViewRendererFactory } from '../core/renderers.ts';
import type { PointLike } from '../basic/Point.ts';
import type { SizeLike } from '../basic/Size.ts';
import type { RectangleLike } from '../basic/Rectangle.ts';
import type { Project } from '../item/Project.ts';
import type { KeyModifierName, KeyModifiers } from '../event/Key.ts';
import type { PointerType } from '../event/PointerEvent.ts';
import type { CanvasView } from './CanvasView.ts';
export type DispatchOptions = {
    modifiers?: Partial<Pick<KeyModifiers, KeyModifierName>>;
    time?: number;
};
export type PointerOptions = {
    button?: number;
    buttons?: number;
    pointerType?: PointerType;
    pressure?: number;
};
type Handler = (this: View, ...args: any[]) => any;
type MouseHandler = ((this: View, event: MouseEvent<Item | View>) => any) | null;
type KeyHandler = ((this: View, event: KeyEvent) => any) | null;
export type FrameEvent = {
    delta: number;
    time: number;
    count: number;
};
export type Picture = {
    ctx: CanvasRenderingContext2D;
    matrix: Matrix;
    from: Matrix;
    updates: number;
    steps: Generator<void> | null;
};
/**
 * The View object wraps an HTML element and handles drawing and user
 * interaction through mouse and keyboard for it. It offers means to scroll the
 * view, find the currently visible bounds in project coordinates, or the
 * center, both useful for constructing artwork that should appear centered on
 * screen.
 *
 * If the canvas element has a `resize` or `data-paper-resize` attribute, the
 * view adjusts its size to the size of the element whenever the window is
 * resized. The element itself needs to be sized through CSS, e.g. with
 * `html, body { height: 100%; }` and `canvas[resize] { width: 100%; height:
 * 100%; }` for a canvas that fills the window. Without such CSS, the view does
 * not follow the window, and on HiDPI screens it grows with each resize.
 * Without the attribute, the view sets the element's CSS width and height to
 * its own size, see {@link #viewSize}.
 *
 * If the canvas element has an `input="off"` or `data-paper-input="off"`
 * attribute, the view doesn't handle the user's input: it installs no
 * listeners for the pointer and the keyboard, and never takes the keyboard's
 * focus. Its drawing, {@link #onFrame}, {@link #onResize}, hit-tests and
 * {@link #dispatchMouseEvent()} work as before.
 */
export declare class View extends Emitter {
    #private;
    _project: Project | null;
    _element: HTMLCanvasElement | null;
    _renderer: ViewRenderer | null;
    _pixelRatio: number;
    _viewSize: Size;
    _matrix: Matrix;
    _autoUpdate: boolean;
    _needsUpdate: boolean;
    _needsOverlay: boolean;
    _requested: boolean;
    _partialUpdate: boolean;
    _fastZoom: boolean;
    _hasInput: boolean;
    _input: ViewInput;
    constructor(project: Project, element: HTMLCanvasElement | OffscreenCanvas | SizeLike | null, factory?: ViewRendererFactory | null);
    /**
     * The 2D rendering context of the view's canvas, or `null` for renderers
     * that don't draw with one, such as WebGPU.
     */
    get context(): CanvasRenderingContext2D | null;
    /**
     * The name of the view's renderer, e.g. `'canvas'` or `'webgpu'`,
     * or `null` for views without one, as in workers.
     */
    get renderer(): string | null;
    _setRenderer(factory: ViewRendererFactory): void;
    /**
     * Removes this view from the project and frees the associated element.
     */
    remove(): boolean;
    /**
     * Controls whether the view is automatically updated in the next animation
     * frame on changes, or whether you prefer to manually call
     * {@link #update()} after changes. When `false`, {@link #requestUpdate()}
     * does not update the view either.
     * Note that this is `true` by default, except for Node.js, where manual
     * updates make more sense.
     */
    get autoUpdate(): boolean;
    set autoUpdate(autoUpdate: boolean);
    /**
     * Controls whether updates only draw the areas of the view again in which
     * items changed, or all of the view. This is `true` by default. Views that
     * are shifted by whole pixels then move their picture as well, and only
     * draw the areas that this uncovers. Projects with {@link Item#onDraw} or
     * {@link Item#onDrawSelection} handlers, which may draw anywhere, are
     * always drawn in full.
     */
    get partialUpdate(): boolean;
    set partialUpdate(partialUpdate: boolean);
    /**
     * Controls whether updates that follow a change of the zoom show the last
     * picture of the view scaled instead of drawing it anew, while the next
     * picture is drawn behind it over as many frames as it takes, and shown
     * once it is complete. While zooming out, a picture of all items shows
     * around it. Set it to `true` while the user zooms the view, so
     * that each frame of the gesture is quick to draw, and back to `false` at
     * its end, which draws the view in full again. Changes to items during the
     * gesture draw the view in full too. This has no effect while
     * {@link #partialUpdate} is `false`.
     *
     * @default false
     */
    get fastZoom(): boolean;
    set fastZoom(fastZoom: boolean);
    _invalidate(item?: Item, flags?: number): void;
    /**
     * Updates the view if there are changes. Note that when using built-in
     * event handlers for interaction, animation and load events, this method is
     * invoked for you automatically at the end.
     *
     * @param [force=false] whether to redraw the view even if nothing
     * has changed, e.g. after a web font used by text items has finished
     * loading, also in buffered groups, see {@link Group#buffered}
     * @return {@true if the view was updated}
     */
    update(force?: boolean): boolean;
    /**
     * Requests an update of the view if there are changes through the browser's
     * requestAnimationFrame() mechanism for smooth animation. Note that when
     * using built-in event handlers for interaction, animation and load events,
     * updates are invoked for you automatically at the end. With
     * {@link #autoUpdate} set to `false`, the frame only emits the `frame`
     * events of a playing animation, and changes wait for {@link #update()}.
     */
    requestUpdate(): void;
    /**
     * Makes all animation play by adding the view to the request animation
     * loop.
     */
    play(): void;
    /**
     * Makes all animation pause by removing the view from the request animation
     * loop.
     */
    pause(): void;
    _animateItem(item: Item, animate: boolean): void;
    _matrixChanged(): void;
    _changed(): void;
    /**
     * The underlying native element.
     */
    get element(): HTMLCanvasElement | null;
    /**
     * The project that this view displays.
     */
    get project(): Project | null;
    /**
     * The scope that this view belongs to.
     */
    get scope(): PaperScope;
    /**
     * The ratio between physical pixels and device-independent pixels (DIPs)
     * of the underlying canvas / device.
     * It is `1` for normal displays, and `2` or more for
     * high-resolution displays.
     */
    get pixelRatio(): number;
    /**
     * The resolution of the underlying canvas / device in pixel per inch (DPI).
     * It is `72` for normal displays, and `144` for high-resolution
     * displays with a pixel-ratio of `2`.
     */
    get resolution(): number;
    /**
     * The size of the view. Changing the view's size will resize its
     * underlying element.
     */
    get viewSize(): Size;
    set viewSize(size: SizeLike);
    _setElementSize(width: number, height: number): void;
    /**
     * The bounds of the currently visible area in project coordinates.
     * Setting them fits the view to the given rectangle, as
     * {@link #fitBounds(rectangle)} does. Since the view keeps its aspect
     * ratio, the bounds read back can be larger than the rectangle in one
     * direction.
     */
    get bounds(): Rectangle;
    set bounds(rect: RectangleLike);
    /**
     * The size of the visible area in project coordinates.
     */
    get size(): Size;
    /**
     * Checks whether the view is currently visible within the current browser
     * viewport.
     *
     * @return {@true if the view is visible}
     */
    isVisible(): boolean;
    /**
     * Checks whether the view is inserted into the browser DOM.
     *
     * @return  {@true if the view is inserted}
     */
    isInserted(): boolean;
    /**
     * {@grouptitle Transform Functions}
     *
     * Translates (scrolls) the view by the given offset vector.
     *
     * @param delta the offset to translate the view by, or one distance for
     *     both directions
     */
    translate(delta: PointLike | number, y?: number): void;
    /**
     * The center of the visible area in project coordinates.
     */
    get center(): Point;
    set center(center: PointLike);
    /**
     * The view's zoom factor by which the project coordinates are magnified.
     * Setting it to a value that isn't a positive number has no effect.
     *
     * @see #scaling
     */
    get zoom(): number;
    set zoom(zoom: number);
    /**
     * The current rotation angle of the view, as described by its
     * {@link #matrix}.
     */
    get rotation(): number;
    set rotation(rotation: number);
    /**
     * The current scale factor of the view, as described by its
     * {@link #matrix}. Setting it to a value with a component that is 0 or not
     * a finite number has no effect.
     *
     * @see #zoom
     */
    get scaling(): Point;
    set scaling(scaling: PointLike | number);
    /**
     * The view's transformation matrix, defining the view onto the project's
     * contents (position, zoom level, rotation, etc). Views don't support
     * singular matrices: setting or changing the matrix directly is up to the
     * caller to keep it invertible.
     */
    get matrix(): Matrix;
    set matrix(matrix: Matrix | number[]);
    /**
     * Transforms the view. Matrices without an inverse, such as those of a
     * scaling by 0, have no effect.
     *
     * @param matrix the matrix by which the view shall be transformed
     */
    transform(matrix: Matrix): void;
    /**
     * Rotates the view by a given angle around the given center point.
     *
     * Angles are oriented clockwise and measured in degrees.
     *
     * @param angle the rotation angle
     * @param [center={@link View#center}]
     * @see Matrix#rotate(angle[, center])
     */
    rotate(angle: number, center?: PointLike): void;
    /**
     * Scales the view by the given value from its center point, or optionally
     * from a supplied point.
     *
     * @param scale the scale factor
     * @param [center={@link View#center}]
     */
    scale(scale: PointLike | number, center?: PointLike): void;
    /**
     * Scales the view by the given values from its center point, or optionally
     * from a supplied point.
     *
     * @param hor the horizontal scale factor
     * @param ver the vertical scale factor
     * @param [center={@link View#center}]
     */
    scale(hor: number, ver: number, center?: PointLike): void;
    /**
     * Shears the view by the given value from its center point, or optionally
     * by a supplied point.
     *
     * @param shear the horizontal and vertical shear factors as a point
     * @param [center={@link View#center}]
     * @see Matrix#shear(shear[, center])
     */
    shear(shear: PointLike | number, center?: PointLike): void;
    /**
     * Shears the view by the given values from its center point, or optionally
     * by a supplied point.
     *
     * @param hor the horizontal shear factor
     * @param ver the vertical shear factor
     * @param [center={@link View#center}]
     * @see Matrix#shear(hor, ver[, center])
     */
    shear(hor: number, ver: number, center?: PointLike): void;
    /**
     * Skews the view by the given angles from its center point, or optionally
     * by a supplied point.
     *
     * @param skew the horizontal and vertical skew angles in degrees
     * @param [center={@link View#center}]
     * @see Matrix#skew(skew[, center])
     */
    skew(skew: PointLike | number, center?: PointLike): void;
    /**
     * Skews the view by the given angles from its center point, or optionally
     * by a supplied point.
     *
     * @param hor the horizontal skew angle in degrees
     * @param ver the vertical skew angle in degrees
     * @param [center={@link View#center}]
     * @see Matrix#skew(hor, ver[, center])
     */
    skew(hor: number, ver: number, center?: PointLike): void;
    /**
     * Transforms the view so that the specified rectangle is centered in it
     * and fitted to it as described by `fit`, keeping the view's rotation and
     * mirroring.
     *
     * @param rectangle the rectangle to fit, in project
     * coordinates
     * @param [fit='contain'] how to fit the rectangle, as in CSS's
     * `object-fit`: `'contain'` shows all of it, and `'cover'` fills the
     * whole view with it, cropping the parts that don't fit
     *
     * @example {@paperscript height=100}
     * // Fitting the view to the bounds of an item:
     *
     * // Create a circle shaped path around the top left corner of the view:
     * var path = Path.circle({
     *     center: [0, 0],
     *     radius: 50,
     *     fillColor: 'orange'
     * });
     *
     * // Make the view show the whole circle:
     * view.fitBounds(path.bounds);
     */
    fitBounds(rectangle: RectangleLike, fit?: 'contain' | 'cover'): void;
    /**
     * Converts the passed point from project coordinate space to view
     * coordinate space, which is measured in browser pixels in relation to the
     * position of the view element.
     *
     * @param point the point in project coordinates to be converted
     * @return the point converted into view coordinates
     */
    projectToView(point: PointLike | number, y?: number): Point;
    /**
     * Converts the passed point from view coordinate space to project
     * coordinate space.
     *
     * @param point the point in view coordinates to be converted
     * @return the point converted into project coordinates
     */
    viewToProject(point: PointLike | number, y?: number): Point;
    /**
     * Determines and returns the event location in project coordinate space.
     *
     * @param event the native event object for which to determine the
     *     location.
     * @return the event point in project coordinates.
     */
    getEventPoint(event: globalThis.MouseEvent): Point;
    /**
     * Handles a mouse event that the host provides, for hosts without a
     * DOM, such as workers, or with their own event source. It runs the
     * same handling as the DOM's mouse events: the active tool's handlers,
     * with {@link Tool#minDistance} and the like, then those of the items
     * under the point and of the view, including the events that Paper.js
     * derives itself: `'mousedrag'`, `'click'`, `'doubleclick'`,
     * `'mouseenter'` and `'mouseleave'`. Points outside the view's bounds
     * are handled too, since the host decides which events belong to its
     * drawing surface.
     *
     * @option [options.modifiers] {Object} the state of the modifier keys,
     *     see {@link Key.modifiers}, without `command` and `option`,
     *     which follow from the others
     * @option [options.button] {Number} the mouse button, see
     *     {@link MouseEvent#button}. By default `-1` for mousemove and `0`
     *     for the others
     * @option [options.buttons] {Number} the buttons that are down, see
     *     {@link MouseEvent#buttons}. By default, the main button from
     *     mousedown to mouseup
     * @option [options.pointerType='mouse'] {String} the kind of pointer:
     *     {@values 'mouse', 'touch', 'pen'}
     * @option [options.pressure] {Number} the pressure of the pointer, see
     *     {@link MouseEvent#pressure}
     * @option [options.time=performance.now() / 1000] {Number} the time of the
     *     event in seconds, see {@link Event#time}
     *
     * @param type the type of the event: {@values 'mousedown',
     *     'mousemove', 'mouseup'}
     * @param point the location of the mouse in project coordinates
     * @param [options] the details of the event
     * @return {@true if Paper.js handled the event, so the host should prevent
     *     its own default}
     */
    dispatchMouseEvent(type: 'mousedown' | 'mousemove' | 'mouseup', point: PointLike, options?: DispatchOptions & PointerOptions): boolean;
    /**
     * Handles a key event that the host provides, for hosts without a DOM,
     * such as workers, or with their own event source. It updates
     * {@link Key.modifiers} and {@link Key.isDown(key)}, and calls the
     * view's and the active tool's handlers, as the DOM's key events do.
     *
     * @option [options.character] {String} the character that the key
     *     produces. By default, keydown takes the key itself if it is a
     *     single character, the space, carriage return and tab characters
     *     for 'space', 'enter' and 'tab', and keyup the character of its
     *     keydown
     * @option [options.modifiers] {Object} the state of the modifier keys,
     *     see {@link Key.modifiers}, without `command` and `option`,
     *     which follow from the others
     * @option [options.time=performance.now() / 1000] {Number} the time of the
     *     event in seconds, see {@link Event#time}
     *
     * @param type the type of the event: {@values 'keydown',
     *     'keyup'}
     * @param key the key, as in {@link KeyEvent#key}
     * @param [options] the details of the event
     * @return {@true if a handler prevented the event's default}
     */
    dispatchKeyEvent(type: 'keydown' | 'keyup', key: string, options?: DispatchOptions & {
        character?: string;
    }): boolean;
    static _canvasView: typeof CanvasView | undefined;
    static create(project: Project, element: HTMLCanvasElement | OffscreenCanvas | string | SizeLike | null, options?: {
        renderer?: RendererPreference;
    }): View;
    /**
     * Loops through all views and sets the focus on the first
     * active one.
     */
    static updateFocus(): void;
    /**
     * Clears the focus that the views share, as each view's input keeps the
     * rest of the state of the events. Made for tests, to start each with a
     * fresh state.
     *
     * @private
     */
    static _resetState(): void;
}
export interface View {
    /**
     * {@grouptitle Event Handlers}
     * Handler function to be called on each frame of an animation.
     *
     * Like the other `on…` properties of the view, it holds a single handler:
     * setting it replaces the one set before. Where several scripts or parts of
     * an application share a view, add handlers with `view.on('frame', handler)`
     * instead, and remove them with `view.off('frame', handler)`.
     *
     * The function receives an event object which contains information about
     * the frame event:
     *
     * @option event.count {Number} the number of times the frame event was
     * fired
     * @option event.time {Number} the total amount of time passed since the
     * first frame event in seconds
     * @option event.delta {Number} the time passed in seconds since the last
     * frame event
     *
     * @see Item#onFrame
     *
     * @example {@paperscript}
     * // Creating an animation:
     *
     * // Create a rectangle shaped path with its top left point at:
     * // {x: 50, y: 25} and a size of {width: 50, height: 50}
     * var path = Path.rectangle(new Point(50, 25), new Size(50, 50));
     * path.fillColor = 'black';
     *
     * view.onFrame = function(event) {
     *     // Every frame, rotate the path by 3 degrees:
     *     path.rotate(3);
     * }
     */
    onFrame: ((this: View, event: FrameEvent) => any) | null;
    /**
     * Handler function that is called whenever a view is resized.
     *
     * @example
     * // Repositioning items when a view is resized:
     *
     * // Create a circle shaped path in the center of the view:
     * var path = Path.circle(view.bounds.center, 30);
     * path.fillColor = 'red';
     *
     * view.onResize = function(event) {
     *     // Whenever the view is resized, move the path to its center:
     *     path.position = view.center;
     * }
     */
    onResize: ((this: View, event: {
        size: Size;
        delta: Size;
    }) => any) | null;
    /**
     * The function to be called when the mouse button is pushed down on the
     * view. The function receives a {@link MouseEvent} object which contains
     * information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy, reaching
     * the view at the end, unless they are stopped before with {@link
     * Event#stopPropagation()} or by returning `false` from a handler.
     *
     * @see Item#onMouseDown
     */
    onMouseDown: MouseHandler;
    /**
     * The function to be called when the mouse position changes while the mouse
     * is being dragged over the view. The function receives a {@link
     * MouseEvent} object which contains information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy, reaching
     * the view at the end, unless they are stopped before with {@link
     * Event#stopPropagation()} or by returning `false` from a handler.
     *
     * @see Item#onMouseDrag
     */
    onMouseDrag: MouseHandler;
    /**
     * The function to be called when the mouse button is released over the view.
     * The function receives a {@link MouseEvent} object which contains
     * information about the mouse event.
     *
     * @see Item#onMouseUp
     */
    onMouseUp: MouseHandler;
    /**
     * The function to be called when the mouse clicks on the view. The function
     * receives a {@link MouseEvent} object which contains information about the
     * mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy, reaching
     * the view at the end, unless they are stopped before with {@link
     * Event#stopPropagation()} or by returning `false` from a handler.
     *
     * @see Item#onClick
     */
    onClick: MouseHandler;
    /**
     * The function to be called when the mouse double clicks on the view. The
     * function receives a {@link MouseEvent} object which contains information
     * about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy, reaching
     * the view at the end, unless they are stopped before with {@link
     * Event#stopPropagation()} or by returning `false` from a handler.
     *
     * @see Item#onDoubleClick
     */
    onDoubleClick: MouseHandler;
    /**
     * The function to be called repeatedly while the mouse moves over the
     * view. The function receives a {@link MouseEvent} object which contains
     * information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy, reaching
     * the view at the end, unless they are stopped before with {@link
     * Event#stopPropagation()} or by returning `false` from a handler.
     *
     * @see Item#onMouseMove
     */
    onMouseMove: MouseHandler;
    /**
     * The function to be called when the mouse moves over the view. This
     * function will only be called again, once the mouse moved outside of the
     * view first. The function receives a {@link MouseEvent} object which
     * contains information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy, reaching
     * the view at the end, unless they are stopped before with {@link
     * Event#stopPropagation()} or by returning `false` from a handler.
     *
     * @see Item#onMouseEnter
     */
    onMouseEnter: MouseHandler;
    /**
     * The function to be called when the mouse moves out of the view.
     * The function receives a {@link MouseEvent} object which contains
     * information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy, reaching
     * the view at the end, unless they are stopped before with {@link
     * Event#stopPropagation()} or by returning `false` from a handler.
     *
     * @see Item#onMouseLeave
     */
    onMouseLeave: MouseHandler;
    /**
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
     * view.onKeyDown = function(event) {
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
     * view.onKeyUp = function(event) {
     *     if (event.key == 'space') {
     *         console.log('The spacebar was released!');
     *     }
     * }
     */
    onKeyUp: KeyHandler;
    /**
     * {@grouptitle Event Handling}
     *
     * Attach an event handler to the view.
     *
     * @param type the type of event: {@values 'frame', 'resize',
     *     'mousedown', 'mouseup', 'mousedrag', 'click', 'doubleclick',
     *     'mousemove', 'mouseenter', 'mouseleave', 'keydown', 'keyup'}
     * @param func the function to be called when the event
     *     occurs, receiving a {@link MouseEvent} or {@link Event} object as its
     *     sole argument
     * @return this view itself, so calls can be chained
     *
     * @example {@paperscript}
     * // Create a rectangle shaped path with its top left point at:
     * // {x: 50, y: 25} and a size of {width: 50, height: 50}
     * var path = Path.rectangle(new Point(50, 25), new Size(50, 50));
     * path.fillColor = 'black';
     *
     * var frameHandler = function(event) {
     *     // Every frame, rotate the path by 3 degrees:
     *     path.rotate(3);
     * };
     *
     * view.on('frame', frameHandler);
     */
    on<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this;
    on(type: string, func: Handler): this;
    /**
     * Attaches one or more event handlers to the view.
     *
     * @param param an object literal containing one or more of the
     *     following properties: {@values frame, resize,
     *     mousedown, mouseup, mousedrag, click, doubleclick, mousemove,
     *     mouseenter, mouseleave, keydown, keyup}
     * @return this view itself, so calls can be chained
     *
     * @example {@paperscript}
     * // Create a rectangle shaped path with its top left point at:
     * // {x: 50, y: 25} and a size of {width: 50, height: 50}
     * var path = Path.rectangle(new Point(50, 25), new Size(50, 50));
     * path.fillColor = 'black';
     *
     * var frameHandler = function(event) {
     *     // Every frame, rotate the path by 3 degrees:
     *     path.rotate(3);
     * };
     *
     * view.on({
     *     frame: frameHandler
     * });
     */
    on(param: EventHandlers<this, Handler>): this;
    once<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this;
    once(type: string, func: Handler): this;
    /**
     * Detaches an event handler from the view.
     *
     * @param type the event type: {@values 'frame', 'resize',
     *     'mousedown', 'mouseup', 'mousedrag', 'click', 'doubleclick',
     *     'mousemove', 'mouseenter', 'mouseleave', 'keydown', 'keyup'}
     * @param func the function to be detached
     * @return this view itself, so calls can be chained
     *
     * @example {@paperscript}
     * // Create a rectangle shaped path with its top left point at:
     * // {x: 50, y: 25} and a size of {width: 50, height: 50}
     * var path = Path.rectangle(new Point(50, 25), new Size(50, 50));
     * path.fillColor = 'black';
     *
     * var frameHandler = function(event) {
     *     // Every frame, rotate the path by 3 degrees:
     *     path.rotate(3);
     * };
     *
     * view.on({
     *     frame: frameHandler
     * });
     *
     * // When the user presses the mouse,
     * // detach the frame handler from the view:
     * function onMouseDown(event) {
     *     view.off('frame');
     * }
     */
    off(type: string, func?: Handler): this;
    /**
     * Detaches one or more event handlers from the view.
     *
     * @param param an object literal containing one or more of the
     *     following properties: {@values frame, resize,
     *     mousedown, mouseup, mousedrag, click, doubleclick, mousemove,
     *     mouseenter, mouseleave, keydown, keyup}
     * @return this view itself, so calls can be chained
     */
    off(param: EventHandlers<this, Handler>): this;
    /**
     * Emits an event on the view.
     *
     * @param type the event type: {@values 'frame', 'resize',
     *     'mousedown', 'mouseup', 'mousedrag', 'click', 'doubleclick',
     *     'mousemove', 'mouseenter', 'mouseleave', 'keydown', 'keyup'}
     * @param event an object literal containing properties describing
     * the event
     * @return {@true if the event had listeners}
     */
    emit(type: string, event?: unknown): boolean;
    /**
     * Checks if the view has one or more event handlers of the specified type.
     * For `'frame'`, the handlers of items count as well, see
     * {@link Item#onFrame}.
     *
     * @param type the event type: {@values 'frame', 'resize',
     *     'mousedown', 'mouseup', 'mousedrag', 'click', 'doubleclick',
     *     'mousemove', 'mouseenter', 'mouseleave', 'keydown', 'keyup'}
     * @return {@true if the view has one or more event handlers of
     * the specified type}
     */
    responds(type: string): boolean;
}
export {};
