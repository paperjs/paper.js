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
  Item,
  Key,
  KeyEvent,
  MouseEvent,
  Point,
  View,
  addEvents,
  getDocument,
  getStyles,
  getWindow,
  installKeyEvents,
  removeEvents
} from '../internal.ts'
import type { DispatchOptions, PointerOptions } from './View.ts'
import type { MouseEventType } from '../event/MouseEvent.ts'
import type { KeyEventType } from '../event/KeyEvent.ts'
import type { ToolEventType } from '../tool/ToolEvent.ts'
import type { Listener } from '../dom/domEvent.ts'

// The time in milliseconds and the distance within which a second click is a
// double-click. Firefox uses 300ms as the max time difference:
const doubleClickTime = 300
const doubleClickDistance = 3

// The input of a view: the state of the pointer on it, and the handling of
// its mouse and key events, from the DOM or from View#dispatchMouseEvent()
// and View#dispatchKeyEvent() for hosts without a DOM, which it delegates to
// items, the view and the tool. The views share the keyboard's focus:
export class ViewInput {
  #view: View
  // Count the installed native and virtual item events, see countItemEvent():
  itemEvents: {
    native: Record<string, number>
    virtual: Record<string, number>
  } = { native: {}, virtual: {} }
  // Whether a press started on the view, whether it had its default
  // prevented, see viewEvents.touchstart(), and the last point:
  isDragging = false
  isPressPrevented = false
  lastPoint: Point | null = null
  #called = false
  #prevented = false
  #wasInView = false
  #downPoint: Point | null = null
  #downItem: Item | null = null
  #overItem: Item | null = null
  #dragItem: Item | null = null
  #clickItem: Item | null = null
  #clickTime = 0
  #isDoubleClick = false

  constructor(view: View) {
    this.#view = view
  }

  // Handles mouse events, and delegates them to items and tools:
  handleMouseEvent(
    type: ToolEventType,
    event: PointerEvent,
    point?: Point | null
  ) {
    const { itemEvents } = this
    // The stand-ins of View#dispatchMouseEvent() keep the mouse event's type,
    // see createEvent():
    const isDispatched = event.type === type
    // Look up hitItems, which tells us whether a given native mouse
    // event requires an item hit-test or not, before changing type
    // to the virtual value (e.g. mousemove -> mousedrag):
    const hitItems = itemEvents.native[type]
    const isMove = type === 'mousemove'
    const isDown = type === 'mousedown'
    const { tool } = this.#view.scope

    const responds = (type: string) => (
      itemEvents.virtual[type] ||
      this.#view.responds(type) ||
      tool?.responds(type)
    )

    // Checks whether the press needs its default prevented for the events
    // that follow it: the view's or the tool's mouseup, or those of the
    // hit item and its ancestors. Presses elsewhere are left to the
    // browser, so touches can scroll the page (#1930):
    const needsUp = (hitItem: Item | null) => {
      if (this.#view.responds('mouseup') || tool?.responds('mouseup')) {
        return true
      }
      for (let item: Item | null = hitItem; item; item = item._parent) {
        for (const key of itemEventsMap.mouseup) {
          if (item.responds(key)) {
            return true
          }
        }
      }
      return false
    }

    // DOM events know the state of the modifier keys, also of those
    // pressed or released while the page didn't have the focus, so no
    // key event told us about them (#1140):
    if (event.shiftKey !== undefined) {
      Object.assign(Key.modifiers, {
        shift: event.shiftKey,
        control: event.ctrlKey,
        alt: event.altKey,
        meta: event.metaKey
      })
    }
    // If it's a native mousemove event but the mouse is down, and at
    // least one of the events responds to mousedrag, convert to it.
    // NOTE: #emitMouseEvent(), as well as Tool#_handleMouseEvent() fall
    // back to mousemove if the objects don't respond to mousedrag.
    if (isMove && this.isDragging && responds('mousedrag')) {
      type = 'mousedrag'
    }
    // A pointer that is locked to the view's element stands still, and
    // reports how far it would have moved instead. Move its last point by
    // that, wherever this takes it, as it can't leave the view (#1802):
    const isLocked = (
      !isDispatched &&
      !!this.lastPoint &&
      getDocument()!.pointerLockElement === this.#view._element
    )
    if (!point) {
      if (isLocked) {
        const rect = this.#view._element!.getBoundingClientRect()
        point = this.lastPoint!.add(
          getOffsetPoint(
            this.#view,
            new Point(event.movementX, event.movementY),
            rect
          ).subtract(getOffsetPoint(this.#view, new Point(), rect))
        )
      } else {
        point = this.#view.getEventPoint(event)
      }
    }

    // The view only receives the moves of pointers over it and of those
    // that it captured, which are still dragging outside of it. The last
    // one as the pointer leaves it is outside too, also where another
    // element covers the view there, such as a menu (#992):
    const inView = (
      isDispatched ||
      isLocked ||
      event.type !== 'pointerleave' && this.#view.bounds.contains(point)
    )
    // The pressed view receives the keyboard input, and drags until release:
    if (isDown && inView) {
      focusedView = this.#view
      prevFocus = tempFocus = null
      this.isDragging = true
    }
    // Run the hit-test on items first, but only if this mouse event
    // requires it, see hitItems and countItemEvent():
    const hit =
      hitItems && inView
        ? // Removed views receive no events:
          this.#view._project!.hitTest(point, {
            fill: true,
            stroke: true
          })
        : null
    const hitItem = hit?.item ?? null
    // Keep track if view event should be handled, so we can use it
    // to decide if tool._handleMouseEvent() shall be called after.
    let shouldHandleTool = false

    // Handle mouseenter / leave between items and views first.
    if (hitItems && hitItem !== this.#overItem) {
      if (this.#overItem) {
        this.#emitMouseEvent(this.#overItem, 'mouseleave', event, point)
      }
      if (hitItem) {
        this.#emitMouseEvent(hitItem, 'mouseenter', event, point)
      }
      this.#overItem = hitItem
    }
    // Handle mouseenter / leave on the view.
    const hasCrossed = this.#wasInView !== inView
    if (hasCrossed) {
      this.#emitMouseEvent(
        this.#view,
        inView ? 'mouseenter' : 'mouseleave',
        event,
        point
      )
      shouldHandleTool = true // To include the leaving move.
    }
    // Handle the mousemove / mousedrag event.
    // Always call the view's mouse handlers first, as required by
    // CanvasView, and then handle the active tool after, if any.
    // mousedrag is allowed to leave the view and still triggers events,
    // but do not trigger two subsequent events with the same location.
    if ((inView || type === 'mousedrag') && !point.equals(this.lastPoint)) {
      // Handle mousemove even if this is not actually a mousemove
      // event but the mouse has moved since the last event.
      this.#emitMouseEvents(
        hitItem,
        isMove ? type : 'mousemove',
        event,
        point,
        this.lastPoint
      )
      shouldHandleTool = true
    }
    this.#wasInView = inView
    // Handle mousedown / mouseup
    // We emit mousedown only when in the view, and mouseup anywhere after
    // a press, as #downPoint is kept across presses for MouseEvent#delta.
    if (isDown && inView || type === 'mouseup' && this.#downPoint) {
      this.#emitMouseEvents(hitItem, type, event, point, this.#downPoint)
      if (isDown) {
        // See if we're clicking again on the same item, within the
        // double-click time and distance, measured from mousedown
        // to mousedown like native dblclick events, but not for a
        // third click:
        this.#isDoubleClick = (
          !!this.#downPoint &&
          !this.#isDoubleClick &&
          hitItem === this.#clickItem &&
          event.timeStamp - this.#clickTime < doubleClickTime &&
          point.getDistance(this.#downPoint) < doubleClickDistance
        )
        this.#downItem = this.#clickItem = hitItem
        this.#clickTime = event.timeStamp
        // Only start dragging if the mousedown event has not
        // prevented the default, and if the hitItem or any of its
        // parents actually respond to mousedrag events.
        if (!this.#prevented && hitItem) {
          let item: Item | null = hitItem
          while (item && !item.responds('mousedrag')) {
            item = item._parent
          }
          if (item) {
            this.#dragItem = hitItem
          }
        }
        this.#downPoint = point
      } else {
        // Emulate click / doubleclick, but only when released inside the view
        // on the hit-item (or empty view background):
        if (!this.#prevented && inView && hitItem === this.#downItem) {
          this.#emitMouseEvents(
            hitItem,
            this.#isDoubleClick ? 'doubleclick' : 'click',
            event,
            point,
            this.#downPoint
          )
        }
        this.#downItem = this.#dragItem = null
      }
      shouldHandleTool = true
    }
    this.lastPoint = point
    // Finally call the tool events, but filter mouse move events
    // to only be fired if we're inside the view or if we just left it.
    // Prevent default if at least one handler was called, and none of
    // them enforces default, to prevent scrolling on touch devices.
    if (shouldHandleTool && tool) {
      // The tool enters the view before its move there, and leaves it after
      // the move that left:
      if (hasCrossed && inView) {
        tool._handleMouseEvent('mouseenter', event, point)
      }
      this.#called = tool._handleMouseEvent(type, event, point) || this.#called
      if (hasCrossed && !inView) {
        tool._handleMouseEvent('mouseleave', event, point)
      }
    }

    // Call `preventDefault()` if any of these conditions are met:
    // - If any of the handlers were called, except for mousemove events
    //   which can call `preventDefault()` explicitly or return `false`.
    // - If this is an unhandled mousedown event, but what follows needs
    //   it, see needsUp().
    //
    // Some events are not cancelable anyway (like during a scroll
    // inertia on mobile) so trying to prevent default in those cases
    // would result in no effect and an error.
    if (
      event.cancelable !== false &&
      (this.#called && type !== 'mousemove' || isDown && needsUp(hitItem))
    ) {
      event.preventDefault()
    }
    if (type === 'mouseup') {
      this.isDragging = false
    }
  }

  // Emits the event on the object and its parents, and returns whether it was
  // stopped:
  #emitMouseEvent(
    obj: View | Item | null,
    type: MouseEventType,
    event: PointerEvent,
    point: Point,
    prevPoint?: Point | null,
    stopItem?: Item | null,
    target?: View | Item
  ): boolean {
    let mouseEvent: MouseEvent<Item | View>

    const emit = (obj: View | Item, type: MouseEventType): boolean => {
      const fallback = fallbacks[type]
      if (obj.responds(type)) {
        // Only produce the event object if we really need it, and then
        // reuse it if we're bubbling.
        mouseEvent ??= new MouseEvent(
          type,
          event,
          point,
          target || obj,
          // Calculate delta if prevPoint was passed
          prevPoint ? point.subtract(prevPoint) : null
        )
        if (obj.emit(type, mouseEvent)) {
          this.#called = true
          this.#prevented ||= mouseEvent.prevented
          return mouseEvent.stopped
        }
      } else if (fallback) {
        return emit(obj, fallback)
      }
      return false
    }

    // Bubble up the parents and emit this event until we're told to stop.
    while (obj && obj !== stopItem) {
      if (emit(obj, type)) {
        return true
      }
      obj = obj instanceof Item ? obj._parent : null
    }
    return false
  }

  // Emits the event on the drag item, the hit item and the view:
  #emitMouseEvents(
    hitItem: Item | null,
    type: MouseEventType,
    event: PointerEvent,
    point: Point,
    prevPoint: Point | null
  ) {
    const dragItem = this.#dragItem
    // Before handling events, process removeOn() calls for cleanup.
    // NOTE: As soon as there is one event handler receiving mousedrag
    // events, none of the removeOnMove() items will be removed while the
    // user is dragging.
    this.#view._project!._removeOn(type)
    // Set called and prevented to false, so they will reflect if the
    // following calls to #emitMouseEvent() have called a handler, and if
    // any of the handlers called event.preventDefault()
    this.#prevented = this.#called = false
    if (
      // First handle the drag-item and its parents, through bubbling...
      !this.#emitMouseEvent(dragItem, type, event, point, prevPoint) &&
      // ...then the hit-item, unless it is the drag-item or a descendant of
      // it, which received the event above already. Translate mousedrag to
      // mousemove, since drag is handled above:
      (
        !hitItem ||
        hitItem === dragItem ||
        hitItem.isDescendant(dragItem) ||
        !this.#emitMouseEvent(
          hitItem,
          type === 'mousedrag' ? 'mousemove' : type,
          event,
          point,
          prevPoint,
          dragItem
        )
      )
    ) {
      // ...and lastly the view, if we're still here:
      this.#emitMouseEvent(
        this.#view,
        type,
        event,
        point,
        prevPoint,
        null,
        dragItem || hitItem || this.#view
      )
    }
  }

  handleKeyEvent(
    type: KeyEventType,
    event: globalThis.Event,
    key: string,
    character: string
  ) {
    const { scope } = this.#view
    const { tool } = scope
    let keyEvent: KeyEvent

    const emit = (obj: View | typeof tool) => {
      if (obj.responds(type)) {
        // Update global reference to this scope.
        scope.activate()
        // Only produce the event object if we really need it.
        keyEvent ??= new KeyEvent(type, event, key, character)
        obj.emit(type, keyEvent)
      }
    }

    // Call the onKeyDown or onKeyUp handler if present
    emit(this.#view)
    if (tool) {
      emit(tool)
    }
  }

  countItemEvent(type: string, sign: number) {
    // If the view requires counting of installed mouse events,
    // change the event counters now according to itemEventsMap:
    const { native, virtual } = this.itemEvents
    for (const [key, types] of Object.entries(itemEventsMap)) {
      native[key] = (native[key] || 0) + (types.includes(type) ? sign : 0)
    }
    // Also update the count of virtual events installed.
    virtual[type] = (virtual[type] || 0) + sign
  }
}

// Returns the point in project coordinates at the offset from the top left
// of the view's element on screen:
export function getOffsetPoint(
  view: View,
  offset: Point,
  rect?: DOMRect
): Point {
  // Only views with elements receive the events of pointers:
  const element = view._element!
  const { width, height } = rect ?? element.getBoundingClientRect()
  // Map the offset on screen, with CSS sizes and transforms applied, to
  // the content box in view coordinates (#549, #1729). Elements that
  // aren't rendered have no size to map from:
  if (width || height) {
    const htmlElement = element as HTMLElement
    const { offsetWidth: cssWidth, offsetHeight: cssHeight } = htmlElement
    const style = getStyles(element) as Record<string, any>
    const left = (
      parseFloat(style.paddingLeft) +
      parseFloat(style.borderLeftWidth)
    )
    const top = parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth)
    const right = (
      parseFloat(style.paddingRight) +
      parseFloat(style.borderRightWidth)
    )
    const bottom = (
      parseFloat(style.paddingBottom) +
      parseFloat(style.borderBottomWidth)
    )
    const { width: viewWidth, height: viewHeight } = view.viewSize
    return view.viewToProject(
      new Point(
        (offset.x * (cssWidth / width) - left) *
        (viewWidth / (cssWidth - (left + right))),
        (offset.y * (cssHeight / height) - top) *
        (viewHeight / (cssHeight - (top + bottom)))
      )
    )
  }
  return view.viewToProject(offset)
}

// Keep track of views internally, and of their elements, to find them from
// the DOM's events:
const views: View[] = []
const viewsByElement = new WeakMap<Element, View>()
// Whether addView() has added the DOM's listeners for input, which the views
// that handle it share:
let isInstalled = false
// The view that receives keyboard input, and while the pointer is over
// another one that it focuses temporarily, the view to return to:
let focusedView: View | null = null
let prevFocus: View | null
let tempFocus: View | null

// Event fallbacks for "virtual" events, e.g. if an item doesn't respond
// to doubleclick, fall back to click:
const fallbacks: { [type in MouseEventType]?: MouseEventType } = {
  doubleclick: 'click',
  mousedrag: 'mousemove'
}
// Lookup defining which native events are required by which item events.
// Required by code that is counting the amount of required native events.
// The mapping is native -> virtual.
const itemEventsMap: Record<string, string[]> = {
  // mouseup too, as the press needs the item for needsUp():
  mousedown: ['mousedown', 'mouseup', 'mousedrag', 'click', 'doubleclick'],
  mouseup: ['mouseup', 'mousedrag', 'click', 'doubleclick'],
  mousemove: ['mousedrag', 'mousemove', 'mouseenter', 'mouseleave']
}

// The DOM's events on the elements of the views that handle input.
// Pointer events cover mice, touches and pens alike, and only the primary
// pointer is handled: the mouse, a pen, or the first touch.
const viewEvents: Record<string, Listener> = {
  'pointerdown'(event: PointerEvent) {
    if (event.isPrimary && !focusedView?._input.isDragging) {
      const view = getView(event)
      // Capture the pointer, to receive its moves and the end of the
      // drag outside of the view too. Events that scripts dispatch
      // have no pointer to capture:
      if (event.isTrusted) {
        view._element!.setPointerCapture(event.pointerId)
      }
      view._input.handleMouseEvent('mousedown', event)
      view._input.isPressPrevented = event.defaultPrevented
    }
  },

  'pointermove'(event: PointerEvent) {
    if (event.isPrimary) {
      const view = getView(event)
      if (focusedView?._input.isDragging) {
        focusedView._input.handleMouseEvent('mousemove', event)
      } else if (!event.buttons || view === focusedView) {
        // Presses that started elsewhere don't switch views as they
        // move over this one.
        if (view !== focusedView) {
          // Temporarily focus this view without making it sticky,
          // so Key events are handled too during the mouse over.
          prevFocus ??= focusedView
          focusedView = tempFocus = view
        }
        view._input.handleMouseEvent('mousemove', event)
      }
    }
  },

  'pointerleave'(event: PointerEvent) {
    if (event.isPrimary && !focusedView?._input.isDragging) {
      // When the pointer leaves the view, handle one last move, to
      // give items the chance to receive a mouseleave, etc. Touches
      // leave by ending, where they were last:
      const view = getView(event)
      view._input.handleMouseEvent(
        'mousemove',
        event,
        event.pointerType === 'touch' ? view._input.lastPoint : undefined
      )
      if (tempFocus === view) {
        // Clear temporary focus again and switch back to previous
        // focus but only if it is still valid (still in the DOM).
        focusedView = prevFocus?.isInserted() ? prevFocus : null
        prevFocus = tempFocus = null
        updateFocus()
      }
    }
  },

  'pointerup pointercancel'(event: PointerEvent) {
    const view = focusedView
    if (event.isPrimary && view?._input.isDragging) {
      // Pointers that are cancelled, such as touches that browsers
      // take over to scroll the page, report no position:
      view._input.handleMouseEvent(
        'mouseup',
        event,
        event.type === 'pointercancel' ? view._input.lastPoint : undefined
      )
    }
  },

  // Browsers decide whether a touch scrolls the page before they send
  // its pointer events, unless its touchstart is prevented, which
  // comes after the pointerdown. Do so where the press was (#1930):
  'touchstart'(event: TouchEvent) {
    if (focusedView?._input.isPressPrevented && event.cancelable) {
      event.preventDefault()
    }
  }
}

// Keeps track of the view, and of its element to find it from the DOM's
// events. Views that handle input install their listeners, the first one also
// those that all views share, and receives the keyboard input straight away:
export function addView(view: View) {
  const element = view._element
  views.push(view)
  if (element) {
    viewsByElement.set(element, view)
  }
  if (view._hasInput) {
    if (!isInstalled) {
      isInstalled = true
      installKeyEvents()
      addEvents(getDocument()!, {
        scroll: updateFocus
      })
      addEvents(getWindow()!, {
        load: updateFocus
      })
    }
    addEvents(element!, viewEvents)
    focusedView ??= view
  }
}

export function removeView(view: View) {
  const element = view._element
  const index = views.indexOf(view)
  if (index !== -1) {
    views.splice(index, 1)
  }
  if (element) {
    viewsByElement.delete(element)
    removeEvents(element, viewEvents)
  }
  if (prevFocus === view) {
    prevFocus = null
  }
  if (tempFocus === view) {
    tempFocus = null
  }
  if (focusedView === view) {
    focusedView = null
    updateFocus()
  }
}

function getView(event: Event): View {
  // The events are installed on the elements of views, see viewEvents:
  return viewsByElement.get(event.currentTarget as Element)!
}

// Returns the focused view, after focusing the first visible view that
// handles input if it is hidden:
export function updateFocus() {
  if (!focusedView?.isVisible()) {
    for (const view of views) {
      if (view._hasInput && view.isVisible()) {
        focusedView = tempFocus = view
        break
      }
    }
  }
  return focusedView
}

// Stands in for the DOM event in View#dispatchMouseEvent() and
// View#dispatchKeyEvent(), with what the handling reads from it. Hosts can
// pass the state of the modifier keys, see Key.modifiers:
export function createEvent(
  type: string,
  options: DispatchOptions & PointerOptions,
  view: View
) {
  if (options.modifiers) {
    Object.assign(Key.modifiers, options.modifiers)
  }
  // The main button is down from the press to the release, as the DOM's
  // pointer events report it:
  const buttons = (
    options.buttons ?? (
      type === 'mousedown' || type === 'mousemove' && view._input.isDragging
        ? 1
        : 0
    )
  )
  return {
    type,
    // Count from the page's time origin as the DOM's events do, so the times
    // of both compare, see Event#time:
    timeStamp: options.time != null ? options.time * 1000 : performance.now(),
    button: options.button ?? (type === 'mousemove' ? -1 : 0),
    buttons,
    pointerType: options.pointerType || 'mouse',
    pressure: options.pressure ?? (buttons ? 0.5 : 0),
    cancelable: true,
    defaultPrevented: false,
    preventDefault(this: { defaultPrevented: boolean }) {
      this.defaultPrevented = true
    },
    stopPropagation() {}
  } as unknown as PointerEvent
}

// Clears the focus that the views share, see View._resetState():
export function resetFocus() {
  focusedView = prevFocus = tempFocus = null
}
