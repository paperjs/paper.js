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
import { CanvasView, Change, Emitter, Item, KeyEvent, LinkedPoint, LinkedSize, Matrix, MouseEvent, PaperScope, Point, Rectangle, Size, ViewInput, addEvents, createEvent, createTransform, defineEvents, hasDisplay, getDocument, getEventOffset, getInsets, getOffset, getOffsetPoint, getPaperAttribute, getWindow, handleKey, hasPaperAttribute, installEvents, isInserted, isInView, registerClasses, removeEvents, requestFrame, resetFocus, setPrefixed, updateFocus, viewEvents, views, viewsByElement } from "../internal.js";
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
export class View extends Emitter {
    // The view that receives keyboard input:
    static _focused = null;
    // Removed views have no project:
    _project;
    // Views in workers have no element:
    _element;
    // The context of the element, which also measures text:
    _context;
    _pixelRatio;
    _viewSize;
    _matrix;
    _autoUpdate;
    _needsUpdate = false;
    _requested = false;
    // Whether the view handles the user's input, see installEvents():
    _hasInput = false;
    // The state of the pointer and the handling of the input, see input.ts:
    _input = new ViewInput(this);
    #scope;
    #windowEvents;
    #stats;
    #bounds;
    #decomposed;
    // Items that need the onFrame handler called on them
    #frameItems = {};
    #frameItemCount = 0;
    #animate = false;
    #time = 0;
    #count = 0;
    #last = 0;
    constructor(project, element) {
        super();
        const window = getWindow();
        let size;
        if (window && element) {
            const canvas = element;
            const getSizeAttribute = (name) => (canvas[name] || parseInt(canvas.getAttribute(name) ?? '', 10));
            const getCanvasSize = () => {
                // Try the CSS size first, since that will help handling previously
                // scaled canvases (e.g. when dealing with pixel-ratio), without the
                // padding and border (#1160, #2033), and without the transforms of
                // ancestors, which only scale the canvas on screen:
                const size = new Size(canvas.offsetWidth, canvas.offsetHeight);
                return size.isNaN() || size.isZero()
                    ? // If the element is invisible, we cannot directly access
                        // element.width / height, because they would appear 0.
                        // Reading the attributes should still work.
                        new Size(getSizeAttribute('width'), getSizeAttribute('height'))
                    : size.subtract(getInsets(canvas));
            };
            // Options that the canvas's attributes switch off, such as hidpi="off":
            const isOff = (name) => /^(off|false)$/.test(getPaperAttribute(canvas, name) ?? '');
            // Handle the user's input, unless the canvas says input="off":
            this._hasInput = !isOff('input');
            if (this._hasInput) {
                installEvents();
                addEvents(canvas, viewEvents);
                // Borrowed from Hammer.js:
                const none = 'none';
                setPrefixed(canvas.style, {
                    userDrag: none,
                    userSelect: none,
                    touchCallout: none,
                    tapHighlightColor: 'rgba(0,0,0,0)'
                });
            }
            // If the element has the resize attribute, listen to resize events
            // and update its coordinate space accordingly
            if (hasPaperAttribute(canvas, 'resize')) {
                this.#windowEvents = {
                    resize: () => {
                        this.viewSize = getCanvasSize();
                    }
                };
                addEvents(window, this.#windowEvents);
            }
            size = getCanvasSize();
            if (hasPaperAttribute(canvas, 'stats') &&
                typeof Stats !== 'undefined') {
                this.#stats = new Stats();
                // Align top-left to the element
                const stats = this.#stats.domElement;
                const { style } = stats;
                const offset = getOffset(canvas);
                style.position = 'absolute';
                style.left = `${offset.x}px`;
                style.top = `${offset.y}px`;
                getDocument().body.appendChild(stats);
            }
            this._element = canvas;
            this._context = canvas.getContext('2d');
            // Hi-DPI Canvas support based on:
            // https://www.html5rocks.com/en/tutorials/canvas/hidpi/
            this._pixelRatio = isOff('hidpi') ? 1 : window.devicePixelRatio || 1;
        }
        else {
            // For web-workers: Allow calling of `paper.setup(new Size(x, y));`
            size = new Size(element);
            this._element = null;
            this._context = null;
            this._pixelRatio = 1;
        }
        // Store reference to the currently active global paper scope, and the
        // active project, which will be represented by this view
        this._project = project;
        this.#scope = project._scope;
        // Set canvas size even if we just determined the size from it, since
        // it might have been set to a % size, in which case it would use some
        // default internal size (300x150 on WebKit) and scale up the pixels.
        // We also need this call here for HiDPI support.
        this._setElementSize(size.width, size.height);
        this._viewSize = size;
        // Keep track of views internally, and find them from their elements:
        views.push(this);
        if (this._element) {
            viewsByElement.set(this._element, this);
        }
        this._matrix = new Matrix();
        this._matrix._owner = this;
        // Make sure the first view is focused for keyboard input straight away
        if (this._hasInput) {
            View._focused ??= this;
        }
        // Without a display, as on Node.js, views don't update by themselves:
        this._autoUpdate = hasDisplay();
    }
    /**
     * Removes this view from the project and frees the associated element.
     */
    remove() {
        if (!this._project) {
            return false;
        }
        // Clear focus if removed view had it
        if (View._focused === this) {
            View._focused = null;
        }
        // Remove view from internal structures
        views.splice(views.indexOf(this), 1);
        if (this._element) {
            viewsByElement.delete(this._element);
        }
        // Unlink from project
        const project = this._project;
        if (project._view === this) {
            project._view = null;
        }
        // Uninstall event handlers again for this view.
        if (this._element) {
            removeEvents(this._element, viewEvents);
        }
        if (this.#windowEvents) {
            removeEvents(getWindow(), this.#windowEvents);
        }
        this._element = this._project = null;
        // Stop the animation, which the frame handlers keep running. The other
        // handlers receive no more events:
        this.off('frame');
        this.#animate = false;
        this.#frameItems = {};
        return true;
    }
    /**
     * Controls whether the view is automatically updated in the next animation
     * frame on changes, or whether you prefer to manually call
     * {@link #update()} or {@link #requestUpdate()} after changes.
     * Note that this is `true` by default, except for Node.js, where manual
     * updates make more sense.
     */
    get autoUpdate() {
        return this._autoUpdate;
    }
    set autoUpdate(autoUpdate) {
        this._autoUpdate = autoUpdate;
        if (autoUpdate) {
            this.requestUpdate();
        }
    }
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
    // @overridable
    update(force) {
        // To be overridden in sub-classes.
        return false;
    }
    /**
     * Requests an update of the view if there are changes through the browser's
     * requestAnimationFrame() mechanism for smooth animation. Note that when
     * using built-in event handlers for interaction, animation and load events,
     * updates are invoked for you automatically at the end.
     */
    requestUpdate() {
        // Without a display, as on Node.js, there are no frames to update, and
        // frame requests would keep the process running:
        if (!this._requested && hasDisplay()) {
            requestFrame(() => {
                this._requested = false;
                // Only handle the frame and request the next one if we don't
                // need to stop, e.g.  due to a call to pause(), or a request
                // for a single redraw.
                if (this.#animate) {
                    // Request next update before handling the current frame
                    this.requestUpdate();
                    const element = this._element;
                    // Only keep animating if we're allowed to, based on whether
                    // the document is visible and the setting of keepalive. We
                    // keep requesting frame regardless though, so the animation
                    // picks up again as soon as the view is visible. Views
                    // without an element, as in web workers, always animate.
                    if (!element || ((!getDocument().hidden ||
                        getPaperAttribute(element, 'keepalive') === 'true') &&
                        isInView(element))) {
                        this.#handleFrame();
                    }
                }
                // Even if we're not animating, update the view now since this
                // might have been a request for a single redraw after a change.
                // NOTE: If nothing has changed (e.g. #handleFrame() wasn't
                // called above), then this does not actually do anything.
                if (this._autoUpdate) {
                    this.update();
                }
            });
            this._requested = true;
        }
    }
    /**
     * Makes all animation play by adding the view to the request animation
     * loop.
     */
    play() {
        this.#animate = true;
        // Request a frame handler straight away to initialize the
        // sequence of onFrame calls.
        this.requestUpdate();
    }
    /**
     * Makes all animation pause by removing the view from the request animation
     * loop.
     */
    pause() {
        this.#animate = false;
    }
    #handleFrame() {
        // Set the global paper object to the current scope
        this.#scope.activate();
        const now = Date.now() / 1000;
        const delta = this.#last ? now - this.#last : 0;
        this.#last = now;
        this.emit('frame', {
            // Time elapsed since last frame in seconds:
            delta,
            // Total since first frame in seconds:
            time: (this.#time += delta),
            count: this.#count++
        });
        this.#stats?.update();
    }
    _animateItem(item, animate) {
        const items = this.#frameItems;
        if (animate) {
            items[item.id] = {
                item,
                // Additional information for the event callback
                time: 0,
                count: 0
            };
            if (++this.#frameItemCount === 1) {
                this.on('frame', this.#handleFrameItems);
            }
        }
        else {
            delete items[item.id];
            if (--this.#frameItemCount === 0) {
                // If this is the last one, just stop animating straight away.
                this.off('frame', this.#handleFrameItems);
            }
        }
    }
    // Handles #frameItems and fires the 'frame' event on them.
    #handleFrameItems(event) {
        for (const entry of Object.values(this.#frameItems)) {
            entry.item.emit('frame', {
                ...event,
                // Time since first call of frame() in seconds:
                time: (entry.time += event.delta),
                count: entry.count++
            });
        }
    }
    // The view's matrix changed, see Matrix:
    _matrixChanged() {
        this._changed();
    }
    _changed() {
        this._project?._changed(Change.VIEW);
        // Force recalculation of these values next time they are requested.
        this.#bounds = this.#decomposed = undefined;
    }
    /**
     * The underlying native element.
     */
    get element() {
        return this._element;
    }
    /**
     * The project that this view displays.
     */
    get project() {
        return this._project;
    }
    /**
     * The scope that this view belongs to.
     */
    get scope() {
        return this.#scope;
    }
    /**
     * The ratio between physical pixels and device-independent pixels (DIPs)
     * of the underlying canvas / device.
     * It is `1` for normal displays, and `2` or more for
     * high-resolution displays.
     */
    get pixelRatio() {
        return this._pixelRatio;
    }
    /**
     * The resolution of the underlying canvas / device in pixel per inch (DPI).
     * It is `72` for normal displays, and `144` for high-resolution
     * displays with a pixel-ratio of `2`.
     */
    get resolution() {
        return this._pixelRatio * 72;
    }
    /**
     * The size of the view. Changing the view's size will resize its
     * underlying element.
     */
    get viewSize() {
        const { width, height } = this._viewSize;
        return new LinkedSize(width, height, this, 'viewSize');
    }
    set viewSize(size) {
        const viewSize = Size.from(size);
        const delta = viewSize.subtract(this._viewSize);
        if (delta.isZero())
            return;
        this._setElementSize(viewSize.width, viewSize.height);
        this._viewSize.set(viewSize);
        this._changed();
        // Emit resize event on any size changes.
        this.emit('resize', { size: viewSize, delta });
        if (this._autoUpdate) {
            // Update right away, don't wait for the next animation frame as
            // otherwise the view would flicker during resizes, see #1126
            this.update();
        }
    }
    /**
     * Private method, overridden in CanvasView for HiDPI support.
     */
    _setElementSize(width, height) {
        const element = this._element;
        if (element) {
            if (element.width !== width) {
                element.width = width;
            }
            if (element.height !== height) {
                element.height = height;
            }
        }
    }
    /**
     * The bounds of the currently visible area in project coordinates.
     * Setting them fits the view to the given rectangle, as
     * {@link #fitBounds(rectangle)} does. Since the view keeps its aspect
     * ratio, the bounds read back can be larger than the rectangle in one
     * direction.
     */
    get bounds() {
        // Views only scale by positive zooms, so their matrices invert:
        this.#bounds ??= this._matrix
            .inverted()
            ._transformBounds(new Rectangle(new Point(), this._viewSize));
        return this.#bounds;
    }
    set bounds(rect) {
        this.fitBounds(rect);
    }
    /**
     * The size of the visible area in project coordinates.
     */
    get size() {
        return this.bounds.size;
    }
    /**
     * Checks whether the view is currently visible within the current browser
     * viewport.
     *
     * @return {@true if the view is visible}
     */
    isVisible() {
        return !!this._element && isInView(this._element);
    }
    /**
     * Checks whether the view is inserted into the browser DOM.
     *
     * @return  {@true if the view is inserted}
     */
    isInserted() {
        return !!this._element && isInserted(this._element);
    }
    #decompose() {
        this.#decomposed ??= this._matrix.decompose();
        return this.#decomposed;
    }
    /**
     * {@grouptitle Transform Functions}
     *
     * Translates (scrolls) the view by the given offset vector.
     *
     * @param delta the offset to translate the view by, or one distance for
     *     both directions
     */
    translate(delta, y) {
        this.transform(new Matrix().translate(Point.coerce(delta, y)));
    }
    /**
     * The center of the visible area in project coordinates.
     */
    get center() {
        return this.bounds.center;
    }
    set center(center) {
        this.translate(this.center.subtract(Point.from(center)));
    }
    /**
     * The view's zoom factor by which the project coordinates are magnified.
     * Setting it to a value that isn't a positive number has no effect.
     *
     * @see #scaling
     */
    get zoom() {
        const { scaling } = this.#decompose();
        // Use average since it can be non-uniform, and ignore mirroring.
        return (Math.abs(scaling.x) + Math.abs(scaling.y)) / 2;
    }
    set zoom(zoom) {
        // Zooming to 0 can't be undone and leaves the view's matrix without an
        // inverse (#1433):
        if (zoom > 0 && isFinite(zoom)) {
            this.transform(new Matrix().scale(zoom / this.zoom, this.center));
        }
    }
    /**
     * The current rotation angle of the view, as described by its
     * {@link #matrix}.
     */
    get rotation() {
        return this.#decompose().rotation;
    }
    set rotation(rotation) {
        const current = this.rotation;
        if (current != null && rotation != null) {
            // Rotate around the center in view coordinates, so the rotation
            // adds to the decomposed one, also on mirrored views (#1893):
            this._matrix.prepend(new Matrix().rotate(rotation - current, this.projectToView(this.center)));
        }
    }
    /**
     * The current scale factor of the view, as described by its
     * {@link #matrix}.
     *
     * @see #zoom
     */
    get scaling() {
        const { scaling } = this.#decompose();
        return new LinkedPoint(scaling.x, scaling.y, this, 'scaling');
    }
    set scaling(scaling) {
        if (scaling != null) {
            const current = this.scaling;
            const { x, y } = Point.coerce(scaling);
            this.scale(x / current.x, y / current.y);
        }
    }
    /**
     * The view's transformation matrix, defining the view onto the project's
     * contents (position, zoom level, rotation, etc).
     */
    get matrix() {
        return this._matrix;
    }
    set matrix(matrix) {
        // Use Matrix#set() to easily copy over values.
        // NOTE: calling set() also calls #_changed() for us.
        this._matrix.set(matrix);
    }
    /**
     * Transform the view.
     *
     * @param matrix the matrix by which the view shall be transformed
     */
    transform(matrix) {
        this._matrix.append(matrix);
    }
    /**
     * Rotates the view by a given angle around the given center point.
     *
     * Angles are oriented clockwise and measured in degrees.
     *
     * @param angle the rotation angle
     * @param [center={@link View#center}]
     * @see Matrix#rotate(angle[, center])
     */
    rotate(angle, center) {
        this.transform(new Matrix().rotate(angle, center ?? this.center));
    }
    scale(value, ver, center) {
        this.transform(createTransform('scale', value, ver, center, this.center));
    }
    shear(value, ver, center) {
        this.transform(createTransform('shear', value, ver, center, this.center));
    }
    skew(value, ver, center) {
        this.transform(createTransform('skew', value, ver, center, this.center));
    }
    /**
     * Transform the view so that the specified rectangle is centered in it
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
    fitBounds(rectangle, fit) {
        const rect = Rectangle.from(rectangle);
        // Compare the rectangle with the view in view coordinates, so that
        // rotated views show all of it as well, and scale both axes of the view
        // to the same amount, so that the rectangle keeps its aspect ratio,
        // also if the view was stretched before:
        const matrix = this._matrix;
        const size = this._viewSize;
        const bounds = matrix._transformBounds(rect);
        const scaleX = new Point(matrix.a, matrix.c).length;
        const scaleY = new Point(matrix.b, matrix.d).length;
        // Empty sides of the rectangle give ratios of Infinity, which can't
        // scale the view, so only use the others:
        const ratios = [
            size.width / bounds.width * scaleX,
            size.height / bounds.height * scaleY
        ].filter(ratio => ratio > 0 && isFinite(ratio));
        this.center = rect.center;
        if (ratios.length) {
            const amount = fit === 'cover' ? Math.max(...ratios) : Math.min(...ratios);
            // Scale around the view's center in view coordinates, along the
            // view's own axes:
            matrix.prepend(new Matrix().scale(new Point(amount / scaleX, amount / scaleY), size.divide(2)));
        }
    }
    /**
     * Converts the passed point from project coordinate space to view
     * coordinate space, which is measured in browser pixels in relation to the
     * position of the view element.
     *
     * @param point the point in project coordinates to be converted
     * @return the point converted into view coordinates
     */
    projectToView(point, y) {
        return this._matrix._transformPoint(Point.from(point, y));
    }
    /**
     * Converts the passed point from view coordinate space to project
     * coordinate space.
     *
     * @param point the point in view coordinates to be converted
     * @return the point converted into project coordinates
     */
    viewToProject(point, y) {
        return this._matrix._inverseTransform(Point.from(point, y));
    }
    /**
     * Determines and returns the event location in project coordinate space.
     *
     * @param event the native event object for which to determine the
     *     location.
     * @return the event point in project coordinates.
     */
    getEventPoint(event) {
        return getOffsetPoint(this, getEventOffset(event, this._element));
    }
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
     *     see {@link Key.modifiers}
     * @option [options.button=0] {Number} the mouse button, see
     *     {@link MouseEvent#button}
     * @option [options.buttons] {Number} the buttons that are down, see
     *     {@link MouseEvent#buttons}. By default, the main button from
     *     mousedown to mouseup
     * @option [options.pointerType='mouse'] {String} the kind of pointer:
     *     {@values 'mouse', 'touch', 'pen'}
     * @option [options.pressure] {Number} the pressure of the pointer, see
     *     {@link MouseEvent#pressure}
     * @option [options.time=Date.now() / 1000] {Number} the time of the
     *     event in seconds, see {@link Event#time}
     *
     * @param type the type of the event: {@values 'mousedown',
     *     'mousemove', 'mouseup'}
     * @param point the location of the mouse in project coordinates
     * @param [options] the details of the event
     * @return {@true if a handler prevented the event's default}
     */
    dispatchMouseEvent(type, point, options) {
        if (!/^mouse(down|move|up)$/.test(type)) {
            throw new Error(`Unknown mouse event type: '${type}'.`);
        }
        const event = createEvent(type, options || {}, this);
        // Track presses and drags as the DOM events do:
        if (type === 'mousedown') {
            View._focused = this;
            this._input.dragging = true;
        }
        this._input.handleMouseEvent(type, event, new Point(point), true);
        if (type === 'mouseup') {
            this._input.dragging = false;
        }
        return event.defaultPrevented;
    }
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
     *     see {@link Key.modifiers}
     * @option [options.time=Date.now() / 1000] {Number} the time of the
     *     event in seconds, see {@link Event#time}
     *
     * @param type the type of the event: {@values 'keydown',
     *     'keyup'}
     * @param key the key, as in {@link KeyEvent#key}
     * @param [options] the details of the event
     * @return {@true if a handler prevented the event's default}
     */
    dispatchKeyEvent(type, key, options) {
        if (!/^key(down|up)$/.test(type)) {
            throw new Error(`Unknown key event type: '${type}'.`);
        }
        const event = createEvent(type, options || {}, this);
        handleKey(type === 'keydown', key, options?.character ?? null, event, this);
        return event.defaultPrevented;
    }
    // The class of the views of canvases, where an entry has its own, as
    // paper/node:
    static _canvasView;
    static create(project, element) {
        const document = getDocument();
        const canvas = document && typeof element === 'string'
            ? document.getElementById(element)
            : element;
        // Factory to provide the right View subclass for a given element.
        // Produces only canvas views, or View items for workers, for now:
        const ctor = getWindow() ? View._canvasView ?? CanvasView : View;
        return new ctor(project, canvas);
    }
    /**
     * Loops through all views and sets the focus on the first
     * active one.
     */
    static updateFocus() {
        updateFocus();
    }
    /**
     * Clear the focus that the views share, as each view's input keeps the
     * rest of the state of the events. Made for testing purpose, to have a way to start
     * with a fresh state before each test.
     *
     * @private
     */
    static _resetState() {
        resetFocus();
    }
    static {
        registerClasses({ View: this });
        defineEvents(this, {
            onFrame: {
                install() {
                    this.play();
                },
                uninstall() {
                    this.pause();
                }
            },
            onResize: {},
            onKeyDown: {},
            onKeyUp: {},
            ...Object.fromEntries(Item._itemHandlers.map(name => [name, {}]))
        });
    }
}
