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
  CanvasView,
  Change,
  Emitter,
  Item,
  KeyEvent,
  LinkedPoint,
  LinkedSize,
  Matrix,
  MouseEvent,
  PaperScope,
  Point,
  Rectangle,
  Size,
  ViewInput,
  addEvents,
  addView,
  createEvent,
  createTransform,
  defineEvents,
  getDocument,
  getDrawnBounds,
  getEventOffset,
  getInsets,
  getOffset,
  getOffsetPoint,
  getPaperAttribute,
  getWindow,
  handleKey,
  hasDisplay,
  hasPaperAttribute,
  isInserted,
  isInView,
  registerClasses,
  removeEvents,
  removeView,
  requestFrame,
  resetFocus,
  setPrefixed,
  updateFocus,
  maxPageSize
} from '../internal.ts'
import type { EventHandler, EventHandlers, EventType } from '../core/Emitter.ts'
import type { ViewUpdate } from '../item/draw.ts'
import type { PointLike } from '../basic/Point.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { RectangleLike } from '../basic/Rectangle.ts'
import type { Project } from '../item/Project.ts'
import type { KeyModifierName, KeyModifiers } from '../event/Key.ts'
import type { PointerType } from '../event/PointerEvent.ts'
import type { Listener } from '../dom/domEvent.ts'

const { abs, min, max, floor, ceil, sqrt } = Math

// Updates that change more items than this are drawn in full, which is faster
// than tracking the changes one by one, see View#_invalidate():
const maxTrackedChanges = 250
// The part of the area of each layer that the view has to cover for such
// updates to not skip the items outside of it either, see View#_takeUpdate():
const minCoveredArea = 0.75
// The most areas that an update draws apart from each other:
const maxUpdateAreas = 32

// The options of #dispatchMouseEvent() and #dispatchKeyEvent():
export type DispatchOptions = {
  modifiers?: Partial<Pick<KeyModifiers, KeyModifierName>>
  time?: number
}

export type PointerOptions = {
  button?: number
  buttons?: number
  pointerType?: PointerType
  pressure?: number
}

// The Stats.js library, if the page loads it:
declare const Stats: any

type Handler = (this: View, ...args: any[]) => any

// The mouse events of views have the item that was hit as their target, or
// the view itself:
type MouseHandler =
  | ((this: View, event: MouseEvent<Item | View>) => any)
  | null

type KeyHandler = ((this: View, event: KeyEvent) => any) | null

export type FrameEvent = { delta: number; time: number; count: number }

// A picture of the project on a canvas of the size of the view's, with the
// matrix that it was drawn for, the one that the view had when it was
// started, how many updates it took to draw, and its steps while it is being
// drawn:
export type Picture = {
  ctx: CanvasRenderingContext2D
  matrix: Matrix
  from: Matrix
  updates: number
  steps: Generator<void> | null
}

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
  // Removed views have no project:
  _project: Project | null
  // Views in workers have no element:
  _element: HTMLCanvasElement | null
  // The context of the element, which also measures text:
  _context: CanvasRenderingContext2D | null
  _pixelRatio: number
  _viewSize: Size
  _matrix: Matrix
  _autoUpdate: boolean
  _needsUpdate = false
  // Whether the active tool asked to draw again, see Tool#draw():
  _needsOverlay = false
  _requested = false
  _partialUpdate = true
  // What the next update draws again: everything, or the area that the
  // changed items covered, in project coordinates, and where these items
  // are by then, see #_takeUpdate():
  _updateAll = true
  _updateAreas: Rectangle[] = []
  _updateItems = new Set<Item>()
  // The matrix of the last update that kept the areas of the items, see
  // Item#_drawnBounds:
  _drawnMatrix: Matrix | null = null
  _fastZoom = false
  // The last picture that was drawn in full, while fast zooms show it
  // scaled, see CanvasView#update():
  _kept: Picture | null = null
  // Whether the view handles the user's input, see addView():
  _hasInput = false
  // The state of the pointer and the handling of the input, see input.ts:
  _input = new ViewInput(this)
  #scope: PaperScope
  #windowEvents: Record<string, Listener> | undefined
  #stats: any
  #bounds: Rectangle | undefined
  #decomposed: ReturnType<Matrix['decompose']> | undefined
  // Items that need the onFrame handler called on them
  #frameItems = new Map<Item, { time: number; count: number }>()
  #animate = false
  #time = 0
  #count = 0
  #last = 0

  constructor(project: Project, element: HTMLCanvasElement | SizeLike) {
    super()
    const window = getWindow()
    let size: Size
    if (window && element) {
      const canvas = element as HTMLCanvasElement

      const getSizeAttribute = (name: 'width' | 'height') => (
        canvas[name] || parseInt(canvas.getAttribute(name) ?? '', 10)
      )

      const getCanvasSize = () => {
        // Try the CSS size first, since that will help handling previously
        // scaled canvases (e.g. when dealing with pixel-ratio), without the
        // padding and border (#1160, #2033), and without the transforms of
        // ancestors, which only scale the canvas on screen:
        const size = new Size(canvas.offsetWidth, canvas.offsetHeight)
        return size.isNaN() || size.isZero()
          ? // If the element is invisible, we cannot directly access
            // element.width / height, because they would appear 0.
            // Reading the attributes should still work.
            new Size(getSizeAttribute('width'), getSizeAttribute('height'))
          : size.subtract(getInsets(canvas).total)
      }

      // Options that the canvas's attributes switch off, such as hidpi="off":
      const isOff = (name: string) =>
        /^(off|false)$/.test(getPaperAttribute(canvas, name) ?? '')

      // Handle the user's input, unless the canvas says input="off":
      this._hasInput = !isOff('input')
      if (this._hasInput) {
        setPrefixed(canvas.style, {
          userDrag: 'none',
          userSelect: 'none',
          touchCallout: 'none',
          tapHighlightColor: 'rgba(0,0,0,0)'
        })
      }

      // If the element has the resize attribute, listen to resize events
      // and update its coordinate space accordingly
      if (hasPaperAttribute(canvas, 'resize')) {
        this.#windowEvents = {
          resize: () => {
            this.viewSize = getCanvasSize()
          }
        }
        addEvents(window, this.#windowEvents)
      }

      size = getCanvasSize()

      if (
        hasPaperAttribute(canvas, 'stats') &&
        typeof Stats !== 'undefined'
      ) {
        this.#stats = new Stats()
        // Align top-left to the element
        const stats = this.#stats.domElement
        const { style } = stats
        const offset = getOffset(canvas)
        style.position = 'absolute'
        style.left = `${offset.x}px`
        style.top = `${offset.y}px`
        getDocument()!.body.appendChild(stats)
      }
      this._element = canvas
      this._context = canvas.getContext('2d')
      // Hi-DPI Canvas support based on:
      // https://www.html5rocks.com/en/tutorials/canvas/hidpi/
      this._pixelRatio = isOff('hidpi') ? 1 : window.devicePixelRatio || 1
    } else {
      // For web-workers: Allow calling of `paper.setup(new Size(x, y));`
      size = new Size(element as SizeLike)
      this._element = null
      this._context = null
      this._pixelRatio = 1
    }
    // Store reference to the currently active global paper scope, and the
    // active project, which will be represented by this view
    this._project = project
    this.#scope = project._scope
    // Set canvas size even if we just determined the size from it, since
    // it might have been set to a % size, in which case it would use some
    // default internal size (300x150 on WebKit) and scale up the pixels.
    // We also need this call here for HiDPI support.
    this._setElementSize(size.width, size.height)
    this._viewSize = size
    addView(this)
    this._matrix = new Matrix()
    this._matrix._owner = this
    // Without a display, as on Node.js, views don't update by themselves:
    this._autoUpdate = hasDisplay()
  }

  /**
   * Removes this view from the project and frees the associated element.
   */
  remove(): boolean {
    if (!this._project) {
      return false
    }
    removeView(this)
    // Unlink from project
    const project = this._project
    if (project._view === this) {
      project._view = null
    }
    if (this.#windowEvents) {
      removeEvents(getWindow(), this.#windowEvents)
    }
    this._element = this._project = null
    // Stop the animation, which the frame handlers keep running. The other
    // handlers receive no more events:
    this.off('frame')
    this.#animate = false
    this.#frameItems.clear()
    return true
  }

  /**
   * Controls whether the view is automatically updated in the next animation
   * frame on changes, or whether you prefer to manually call
   * {@link #update()} after changes. When `false`, {@link #requestUpdate()}
   * does not update the view either.
   * Note that this is `true` by default, except for Node.js, where manual
   * updates make more sense.
   */
  get autoUpdate(): boolean {
    return this._autoUpdate
  }

  set autoUpdate(autoUpdate: boolean) {
    this._autoUpdate = autoUpdate
    if (autoUpdate) {
      this.requestUpdate()
    }
  }

  /**
   * Controls whether updates only draw the areas of the view again in which
   * items changed, or all of the view. This is `true` by default. Views that
   * are shifted by whole pixels then move their picture as well, and only
   * draw the areas that this uncovers. Projects with {@link Item#onDraw} or
   * {@link Item#onDrawSelection} handlers, which may draw anywhere, are
   * always drawn in full.
   */
  get partialUpdate(): boolean {
    return this._partialUpdate
  }

  set partialUpdate(partialUpdate: boolean) {
    this._partialUpdate = partialUpdate
  }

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
  get fastZoom(): boolean {
    return this._fastZoom
  }

  set fastZoom(fastZoom: boolean) {
    this._fastZoom = fastZoom
    if (!fastZoom && this._kept) {
      this._needsUpdate = true
      if (!this._requested && this._autoUpdate) {
        this.requestUpdate()
      }
    }
  }

  // Adds the area that a changed item covered when it was drawn last to what
  // the next update draws again, and the item to those whose new area is
  // added then:
  _invalidate(item: Item) {
    // The items are only kept up to the limit, to tell when it is passed:
    const items = this._updateItems
    const isTracked = items.size <= maxTrackedChanges
    // The picture that fast zooms are drawn from doesn't show the change:
    if (!isTracked || this._kept) {
      this._updateAll = true
    }
    if (this._updateAll) {
      item._drawnBounds = null
      if (isTracked) {
        items.add(item)
      }
    } else {
      // Clip items and the content of items with effects change all of what
      // these draw:
      let owner = (item._clipMask && item._parent) || item
      for (let parent = owner._parent; parent; parent = parent._parent) {
        if (parent._effects?.length) {
          owner = parent
        }
      }
      const bounds = owner._drawnBounds
      if (bounds) {
        this._updateAreas.push(bounds)
      }
      item._drawnBounds = owner._drawnBounds = null
      items.add(owner)
    }
  }

  // Returns how far the handles and the cross of the position of selected
  // items reach beyond their bounds, in project coordinates:
  _getPadding(matrix: Matrix): number {
    const [a, b, c, d] = matrix._values
    const { handleSize } = this._project!._scope.settings
    return (handleSize + 2) / sqrt(abs(a * d - b * c))
  }

  // Returns what the update that follows needs to draw, for Project#draw(),
  // and starts collecting the changes anew: the areas in project coordinates
  // outside of which items are skipped, and for partial updates the clips,
  // the same in view coordinates, aligned to the pixels of the canvas.
  _takeUpdate(force?: boolean): ViewUpdate | undefined {
    const project = this._project!
    const matrix = this._matrix
    const [a, b, c, d] = matrix._values
    let isAll = this._updateAll || force || !this._partialUpdate
    // Draw handlers may draw anywhere, so their projects are drawn in full
    // without keeping the areas of their items, as are those that only call
    // the handlers, see Project#host:
    const hosting = project._hosting
    const isPlain = (
      !!hosting && !hosting.shouldDrawItems ||
      project._hasDrawHandlers() ||
      // Finding the new areas of many changed items takes a quarter of the
      // time of drawing them, so it only pays where the view skips more than
      // that, going by the areas of the layers when they were last kept:
      this._updateItems.size > maxTrackedChanges &&
      project._children.every(layer => {
        const bounds = layer._drawnBounds
        const view = this.bounds
        return bounds
          ? (view.intersects(bounds) ? view.intersect(bounds).area : 0) >=
            bounds.area * minCoveredArea
          : !layer._visible
      })
    )
    let update: ViewUpdate | undefined
    if (!isPlain) {
      const padding = this._getPadding(matrix)
      let clips: Rectangle[] | undefined
      // Where only the matrix of the view changed, the picture may move
      // along, which leaves the areas beside it to draw:
      const drawn = this._drawnMatrix
      const uncovered =
        isAll || !drawn
          ? null
          : matrix.equals(drawn)
            ? []
            : this._movePicture(matrix, drawn)
      isAll = !uncovered
      if (uncovered) {
        const areas = this._updateAreas
        for (const item of this._updateItems) {
          if (item._visible && item._project === project && item.isInserted()) {
            areas.push(
              getDrawnBounds(
                item,
                item._parent?._getGlobalMatrix() ?? new Matrix(),
                padding
              )
            )
          }
        }
        // Take one more pixel on each side, for antialiasing. What changed
        // outside of the view leaves nothing to draw:
        const ratio = this._pixelRatio
        const { width, height } = this._viewSize
        clips = []
        for (const area of areas) {
          const { left, top, right, bottom } = matrix._transformBounds(area)
          const x1 = max((floor(left * ratio) - 1) / ratio, 0)
          const y1 = max((floor(top * ratio) - 1) / ratio, 0)
          const x2 = min((ceil(right * ratio) + 1) / ratio, width)
          const y2 = min((ceil(bottom * ratio) + 1) / ratio, height)
          if (x2 > x1 && y2 > y1) {
            addClip(clips, new Rectangle(x1, y1, x2 - x1, y2 - y1))
          }
        }
        // These overlap at the corners of the picture, and are drawn one
        // after the other:
        clips.push(...uncovered)
        // Parts larger than the canvases that drawing keeps are drawn in
        // pieces, so that the items that cover them still fit there:
        clips = clips.flatMap(clip => splitClip(clip, ratio))
      }
      // Strokes that don't scale change their areas with the zoom:
      const values = drawn?._values
      const inverse = clips && matrix.inverted()!
      update = {
        areas: clips
          ? clips.map(clip => inverse!._transformBounds(clip))
          : [this.bounds],
        clips,
        padding,
        isMoved: !(
          values &&
          a === values[0] &&
          b === values[1] &&
          c === values[2] &&
          d === values[3]
        )
      }
    }
    this._drawnMatrix = isPlain ? null : matrix.clone()
    this._updateAll = isPlain
    this._updateAreas = []
    this._updateItems.clear()
    return update
  }

  // Moves the picture that the view shows from the matrix that it was drawn
  // with to that of the view now, and returns the areas that it leaves
  // uncovered, in view coordinates and with a pixel more for antialiasing, or
  // null if the picture can't be moved.
  // @overridable
  _movePicture(matrix: Matrix, drawn: Matrix): Rectangle[] | null {
    return null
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
  update(force?: boolean): boolean {
    // To be overridden in sub-classes.
    return false
  }

  /**
   * Requests an update of the view if there are changes through the browser's
   * requestAnimationFrame() mechanism for smooth animation. Note that when
   * using built-in event handlers for interaction, animation and load events,
   * updates are invoked for you automatically at the end. With
   * {@link #autoUpdate} set to `false`, the frame only emits the `frame`
   * events of a playing animation, and changes wait for {@link #update()}.
   */
  requestUpdate() {
    // Without a display, as on Node.js, there are no frames to update, and
    // frame requests would keep the process running:
    if (!this._requested && hasDisplay()) {
      requestFrame(() => {
        this._requested = false
        // Only handle the frame and request the next one if we don't
        // need to stop, e.g. due to a call to pause(), or a request
        // for a single redraw.
        if (this.#animate) {
          // Request next update before handling the current frame
          this.requestUpdate()
          const element = this._element
          // Only keep animating if we're allowed to, based on whether
          // the document is visible and the setting of keepalive. We
          // keep requesting frame regardless though, so the animation
          // picks up again as soon as the view is visible. Views
          // without an element, as in web workers, always animate.
          if (
            !element || (
              (
                !getDocument()!.hidden ||
                getPaperAttribute(element, 'keepalive') === 'true'
              ) &&
              isInView(element)
            )
          ) {
            this.#handleFrame()
          }
        }
        // Even if we're not animating, update the view now since this
        // might have been a request for a single redraw after a change.
        // NOTE: If nothing has changed (e.g. #handleFrame() wasn't
        // called above), then this does not actually do anything.
        if (this._autoUpdate) {
          this.update()
        }
      })
      this._requested = true
    }
  }

  /**
   * Makes all animation play by adding the view to the request animation
   * loop.
   */
  play() {
    this.#animate = true
    // Request a frame handler straight away to initialize the
    // sequence of onFrame calls.
    this.requestUpdate()
  }

  /**
   * Makes all animation pause by removing the view from the request animation
   * loop.
   */
  pause() {
    this.#animate = false
  }

  #handleFrame() {
    // Set the global paper object to the current scope
    this.#scope.activate()
    const now = Date.now() / 1000
    const delta = this.#last ? now - this.#last : 0
    this.#last = now
    this.emit('frame', {
      // Time elapsed since last frame in seconds:
      delta,
      // Total since first frame in seconds:
      time: (this.#time += delta),
      count: this.#count++
    })
    this.#stats?.update()
  }

  _animateItem(item: Item, animate: boolean) {
    const items = this.#frameItems
    if (animate) {
      items.set(item, { time: 0, count: 0 })
      if (items.size === 1) {
        this.on('frame', this.#handleFrameItems)
      }
    } else {
      items.delete(item)
      if (!items.size) {
        // If this is the last one, stop animating straight away.
        this.off('frame', this.#handleFrameItems)
      }
    }
  }

  // Fires the 'frame' event on #frameItems:
  #handleFrameItems(event: FrameEvent) {
    for (const [item, entry] of this.#frameItems) {
      item.emit('frame', {
        ...event,
        // Time since first call of frame() in seconds:
        time: (entry.time += event.delta),
        count: entry.count++
      })
    }
  }

  // The view's matrix changed, see Matrix:
  _matrixChanged() {
    this._changed()
  }

  _changed() {
    this._project?._changed(Change.VIEW)
    // Force recalculation of these values next time they are requested.
    this.#bounds = this.#decomposed = undefined
  }

  /**
   * The underlying native element.
   */
  get element(): HTMLCanvasElement | null {
    return this._element
  }

  /**
   * The project that this view displays.
   */
  get project(): Project | null {
    return this._project
  }

  /**
   * The scope that this view belongs to.
   */
  get scope(): PaperScope {
    return this.#scope
  }

  /**
   * The ratio between physical pixels and device-independent pixels (DIPs)
   * of the underlying canvas / device.
   * It is `1` for normal displays, and `2` or more for
   * high-resolution displays.
   */
  get pixelRatio(): number {
    return this._pixelRatio
  }

  /**
   * The resolution of the underlying canvas / device in pixel per inch (DPI).
   * It is `72` for normal displays, and `144` for high-resolution
   * displays with a pixel-ratio of `2`.
   */
  get resolution(): number {
    return this._pixelRatio * 72
  }

  /**
   * The size of the view. Changing the view's size will resize its
   * underlying element.
   */
  get viewSize(): Size {
    const { width, height } = this._viewSize
    return new LinkedSize(width, height, this, 'viewSize')
  }

  set viewSize(size: SizeLike) {
    const viewSize = Size.from(size)
    const delta = viewSize.subtract(this._viewSize)
    if (!delta.isZero()) {
      this._setElementSize(viewSize.width, viewSize.height)
      this._viewSize.set(viewSize)
      this._updateAll = true
      this._changed()
      // Emit resize event on any size changes.
      this.emit('resize', { size: viewSize, delta })
      if (this._autoUpdate) {
        // Update right away, don't wait for the next animation frame as
        // otherwise the view would flicker during resizes, see #1126
        this.update()
      }
    }
  }

  // @overridable
  _setElementSize(width: number, height: number) {
    const element = this._element
    if (element) {
      if (element.width !== width) {
        element.width = width
      }
      if (element.height !== height) {
        element.height = height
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
  get bounds(): Rectangle {
    // Views don't support singular matrices, which transform() refuses:
    this.#bounds ??= this._matrix
      .inverted()!
      ._transformBounds(new Rectangle(new Point(), this._viewSize))
    return this.#bounds
  }

  set bounds(rect: RectangleLike) {
    this.fitBounds(rect)
  }

  /**
   * The size of the visible area in project coordinates.
   */
  get size(): Size {
    return this.bounds.size
  }

  /**
   * Checks whether the view is currently visible within the current browser
   * viewport.
   *
   * @return {@true if the view is visible}
   */
  isVisible(): boolean {
    return !!this._element && isInView(this._element)
  }

  /**
   * Checks whether the view is inserted into the browser DOM.
   *
   * @return  {@true if the view is inserted}
   */
  isInserted(): boolean {
    return !!this._element && isInserted(this._element)
  }

  #decompose() {
    this.#decomposed ??= this._matrix.decompose()
    return this.#decomposed
  }

  /**
   * {@grouptitle Transform Functions}
   *
   * Translates (scrolls) the view by the given offset vector.
   *
   * @param delta the offset to translate the view by, or one distance for
   *     both directions
   */
  translate(delta: PointLike | number, y?: number) {
    this.transform(new Matrix().translate(Point.coerce(delta, y)))
  }

  /**
   * The center of the visible area in project coordinates.
   */
  get center(): Point {
    return this.bounds.center
  }

  set center(center: PointLike) {
    this.translate(this.center.subtract(Point.from(center)))
  }

  /**
   * The view's zoom factor by which the project coordinates are magnified.
   * Setting it to a value that isn't a positive number has no effect.
   *
   * @see #scaling
   */
  get zoom(): number {
    const { scaling } = this.#decompose()
    // Use average since it can be non-uniform, and ignore mirroring.
    return (abs(scaling.x) + abs(scaling.y)) / 2
  }

  set zoom(zoom: number) {
    // Negative factors would turn the view upside down, and infinite ones
    // leave no inverse (#1433):
    if (zoom > 0 && zoom < Infinity) {
      const matrix = this._matrix
      const [a, b, c, d] = matrix._values
      const { center } = this
      if (b === 0 && c === 0 && abs(a) === abs(d)) {
        // Set the scaling of views without rotation directly, keeping the
        // center in place, as scaling by zoom / this.zoom rounds it off:
        const { x, y } = matrix._transformPoint(center)
        const sx = a > 0 ? zoom : -zoom
        const sy = d > 0 ? zoom : -zoom
        matrix._set(sx, 0, 0, sy, x - sx * center.x, y - sy * center.y)
      } else {
        this.transform(new Matrix().scale(zoom / this.zoom, center))
      }
    }
  }

  /**
   * The current rotation angle of the view, as described by its
   * {@link #matrix}.
   */
  get rotation(): number {
    return this.#decompose().rotation
  }

  set rotation(rotation: number) {
    // Rotate around the center in view coordinates, so the rotation
    // adds to the decomposed one, also on mirrored views (#1893):
    const current = this.rotation
    this._matrix.prepend(
      new Matrix().rotate(rotation - current, this.projectToView(this.center))
    )
  }

  /**
   * The current scale factor of the view, as described by its
   * {@link #matrix}. Setting it to a value with a component that is 0 or not
   * a finite number has no effect.
   *
   * @see #zoom
   */
  get scaling(): Point {
    const { scaling } = this.#decompose()
    return new LinkedPoint(scaling.x, scaling.y, this, 'scaling')
  }

  set scaling(scaling: PointLike | number) {
    const current = this.scaling
    const { x, y } = Point.coerce(scaling)
    this.scale(x / current.x, y / current.y)
  }

  /**
   * The view's transformation matrix, defining the view onto the project's
   * contents (position, zoom level, rotation, etc). Views don't support
   * singular matrices: setting or changing the matrix directly is up to the
   * caller to keep it invertible.
   */
  get matrix(): Matrix {
    return this._matrix
  }

  set matrix(matrix: Matrix | number[]) {
    // Matrix#set() copies the values and calls #_matrixChanged():
    this._matrix.set(matrix)
  }

  /**
   * Transforms the view. Matrices without an inverse, such as those of a
   * scaling by 0, have no effect.
   *
   * @param matrix the matrix by which the view shall be transformed
   */
  transform(matrix: Matrix) {
    // Views need the inverse of their matrix, see bounds:
    if (matrix.isInvertible()) {
      this._matrix.append(matrix)
    }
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
  rotate(angle: number, center?: PointLike) {
    this.transform(new Matrix().rotate(angle, center ?? this.center))
  }

  /**
   * Scales the view by the given value from its center point, or optionally
   * from a supplied point.
   *
   * @param scale the scale factor
   * @param [center={@link View#center}]
   */
  scale(scale: PointLike | number, center?: PointLike): void
  /**
   * Scales the view by the given values from its center point, or optionally
   * from a supplied point.
   *
   * @param hor the horizontal scale factor
   * @param ver the vertical scale factor
   * @param [center={@link View#center}]
   */
  scale(hor: number, ver: number, center?: PointLike): void
  scale(
    value: PointLike | number,
    ver?: PointLike | number,
    center?: PointLike
  ) {
    this.transform(createTransform('scale', value, ver, center, this.center))
  }

  /**
   * Shears the view by the given value from its center point, or optionally
   * by a supplied point.
   *
   * @param shear the horizontal and vertical shear factors as a point
   * @param [center={@link View#center}]
   * @see Matrix#shear(shear[, center])
   */
  shear(shear: PointLike | number, center?: PointLike): void
  /**
   * Shears the view by the given values from its center point, or optionally
   * by a supplied point.
   *
   * @param hor the horizontal shear factor
   * @param ver the vertical shear factor
   * @param [center={@link View#center}]
   * @see Matrix#shear(hor, ver[, center])
   */
  shear(hor: number, ver: number, center?: PointLike): void
  shear(
    value: PointLike | number,
    ver?: PointLike | number,
    center?: PointLike
  ) {
    this.transform(createTransform('shear', value, ver, center, this.center))
  }

  /**
   * Skews the view by the given angles from its center point, or optionally
   * by a supplied point.
   *
   * @param skew the horizontal and vertical skew angles in degrees
   * @param [center={@link View#center}]
   * @see Matrix#skew(skew[, center])
   */
  skew(skew: PointLike | number, center?: PointLike): void
  /**
   * Skews the view by the given angles from its center point, or optionally
   * by a supplied point.
   *
   * @param hor the horizontal skew angle in degrees
   * @param ver the vertical skew angle in degrees
   * @param [center={@link View#center}]
   * @see Matrix#skew(hor, ver[, center])
   */
  skew(hor: number, ver: number, center?: PointLike): void
  skew(
    value: PointLike | number,
    ver?: PointLike | number,
    center?: PointLike
  ) {
    this.transform(createTransform('skew', value, ver, center, this.center))
  }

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
  fitBounds(rectangle: RectangleLike, fit?: 'contain' | 'cover') {
    const rect = Rectangle.from(rectangle)
    // Compare the rectangle with the view in view coordinates, so that
    // rotated views show all of it as well, and scale both axes of the view
    // to the same amount, so that the rectangle keeps its aspect ratio,
    // also if the view was stretched before:
    const matrix = this._matrix
    const size = this._viewSize
    const bounds = matrix._transformBounds(rect)
    const scaleX = new Point(matrix.a, matrix.c).length
    const scaleY = new Point(matrix.b, matrix.d).length
    // Empty sides of the rectangle give ratios of Infinity, which can't
    // scale the view, so only use the others:
    const ratios = [
      size.width / bounds.width * scaleX,
      size.height / bounds.height * scaleY
    ].filter(ratio => ratio > 0 && isFinite(ratio))
    this.center = rect.center
    if (ratios.length) {
      const amount = fit === 'cover' ? max(...ratios) : min(...ratios)
      // Scale around the view's center in view coordinates, along the
      // view's own axes:
      matrix.prepend(
        new Matrix().scale(
          new Point(amount / scaleX, amount / scaleY),
          size.divide(2)
        )
      )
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
  projectToView(point: PointLike | number, y?: number): Point {
    return this._matrix._transformPoint(Point.from(point, y))
  }

  /**
   * Converts the passed point from view coordinate space to project
   * coordinate space.
   *
   * @param point the point in view coordinates to be converted
   * @return the point converted into project coordinates
   */
  viewToProject(point: PointLike | number, y?: number): Point {
    return this._matrix._inverseTransform(Point.from(point, y))!
  }

  /**
   * Determines and returns the event location in project coordinate space.
   *
   * @param event the native event object for which to determine the
   *     location.
   * @return the event point in project coordinates.
   */
  getEventPoint(event: globalThis.MouseEvent): Point {
    return getOffsetPoint(this, getEventOffset(event, this._element))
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
  dispatchMouseEvent(
    type: 'mousedown' | 'mousemove' | 'mouseup',
    point: PointLike,
    options?: DispatchOptions & PointerOptions
  ): boolean {
    if (!/^mouse(down|move|up)$/.test(type)) {
      throw new Error(`Unknown mouse event type: '${type}'.`)
    }
    const event = createEvent(type, options || {}, this)
    this._input.handleMouseEvent(type, event, new Point(point))
    return event.defaultPrevented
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
  dispatchKeyEvent(
    type: 'keydown' | 'keyup',
    key: string,
    options?: DispatchOptions & { character?: string }
  ): boolean {
    if (!/^key(down|up)$/.test(type)) {
      throw new Error(`Unknown key event type: '${type}'.`)
    }
    const event = createEvent(type, options || {}, this)
    handleKey(type, key, options?.character ?? null, event, this)
    return event.defaultPrevented
  }

  // The class of the views of canvases, where an entry has its own, as
  // paper/node:
  static _canvasView: typeof CanvasView | undefined

  static create(
    project: Project,
    element: HTMLCanvasElement | OffscreenCanvas | string | SizeLike | null
  ): View {
    const document = getDocument()
    let canvas = element
    if (document && typeof element === 'string') {
      canvas = document.getElementById(element) as HTMLCanvasElement | null
      if (!canvas) {
        throw new Error(`Unable to find canvas with id '${element}'.`)
      }
    }
    // Canvas views, or plain views for workers without a window:
    const ViewClass = getWindow() ? View._canvasView ?? CanvasView : View
    return new ViewClass(project, canvas as HTMLCanvasElement | SizeLike)
  }

  /**
   * Loops through all views and sets the focus on the first
   * active one.
   */
  static updateFocus() {
    updateFocus()
  }

  /**
   * Clears the focus that the views share, as each view's input keeps the
   * rest of the state of the events. Made for tests, to start each with a
   * fresh state.
   *
   * @private
   */
  static _resetState() {
    resetFocus()
  }

  static {
    registerClasses({ View: this })
    defineEvents(this, {
      onFrame: {
        install(this: View) {
          this.play()
        },

        uninstall(this: View) {
          this.pause()
        }
      },
      onResize: {},
      onKeyDown: {},
      onKeyUp: {},
      ...Object.fromEntries(Item._itemHandlers.map(name => [name, {}]))
    })
  }
}

// The event handlers, defined by defineEvents():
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
  onFrame: ((this: View, event: FrameEvent) => any) | null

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
  onResize: ((this: View, event: { size: Size; delta: Size }) => any) | null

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
  onMouseDown: MouseHandler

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
  onMouseDrag: MouseHandler

  /**
   * The function to be called when the mouse button is released over the view.
   * The function receives a {@link MouseEvent} object which contains
   * information about the mouse event.
   *
   * @see Item#onMouseUp
   */
  onMouseUp: MouseHandler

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
  onClick: MouseHandler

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
  onDoubleClick: MouseHandler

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
  onMouseMove: MouseHandler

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
  onMouseEnter: MouseHandler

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
  onMouseLeave: MouseHandler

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
   * view.onKeyUp = function(event) {
   *     if (event.key == 'space') {
   *         console.log('The spacebar was released!');
   *     }
   * }
   */
  onKeyUp: KeyHandler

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
  on<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this
  on(type: string, func: Handler): this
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
  on(param: EventHandlers<this, Handler>): this
  once<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this
  once(type: string, func: Handler): this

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
  off(type: string, func?: Handler): this
  /**
   * Detaches one or more event handlers from the view.
   *
   * @param param an object literal containing one or more of the
   *     following properties: {@values frame, resize,
   *     mousedown, mouseup, mousedrag, click, doubleclick, mousemove,
   *     mouseenter, mouseleave, keydown, keyup}
   * @return this view itself, so calls can be chained
   */
  off(param: EventHandlers<this, Handler>): this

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
  emit(type: string, event?: unknown): boolean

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
  responds(type: string): boolean
}

// Splits a clip into pieces that the canvases which drawing shares can hold,
// on whole pixels, with the pixels that items take around a clip, see
// drawItem():
export function splitClip(clip: Rectangle, pixelRatio: number): Rectangle[] {
  const { x, y, width, height } = clip
  const size = floor(maxPageSize - 6 * pixelRatio) / pixelRatio
  const pieces = []
  for (let top = 0; top < height; top += size) {
    for (let left = 0; left < width; left += size) {
      pieces.push(
        new Rectangle(
          x + left, y + top, min(size, width - left), min(size, height - top)
        )
      )
    }
  }
  return pieces
}

// Adds a clip to those of an update, united with the ones that it touches, so
// that no two overlap, and where there are too many with the one that grows
// the least by it:
function addClip(clips: Rectangle[], clip: Rectangle) {
  for (let i = clips.length - 1; i >= 0; i--) {
    if (clip.intersects(clips[i])) {
      clip = clip.unite(clips.splice(i, 1)[0])
      // The united clip may touch those that the clip didn't:
      i = clips.length
    }
  }
  if (clips.length < maxUpdateAreas) {
    clips.push(clip)
  } else {
    let nearest = 0
    let least = Infinity
    clips.forEach((other, index) => {
      const growth = clip.unite(other).area - other.area
      if (growth < least) {
        least = growth
        nearest = index
      }
    })
    addClip(clips, clip.unite(clips.splice(nearest, 1)[0]))
  }
}
