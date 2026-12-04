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
import { Item, Key, KeyEvent, MouseEvent, Point, Size, View, addEvents, defineEvents, getDocument, getInsets, getSize, getWindow, installKeyEvents } from "../internal.js";
// The time in milliseconds and the distance within which a second click is a
// double-click. Firefox uses 300ms as the max time difference:
const doubleClickTime = 300;
const doubleClickDistance = 3;
// The input of a view: the state of the pointer on it, and the handling of
// its mouse and key events, from the DOM or from View#dispatchMouseEvent()
// and View#dispatchKeyEvent() for hosts without a DOM, which it delegates to
// items, the view and the tool. The views share the keyboard's focus:
export class ViewInput {
    #view;
    // Count the installed native and virtual item events, see
    // countItemEvent():
    itemEvents = { native: {}, virtual: {} };
    // Whether a press started on the view, whether it had its default
    // prevented, see viewEvents.touchstart(), and the last point:
    dragging = false;
    isPrevented = false;
    lastPoint = null;
    #called = false;
    #prevented = false;
    #wasInView = false;
    #downPoint = null;
    #downItem = null;
    #overItem = null;
    #dragItem = null;
    #clickItem = null;
    #clickTime = null;
    #dblClick = false;
    constructor(view) {
        this.#view = view;
    }
    // Handles mouse events, and delegates them to items and tools:
    handleMouseEvent(type, event, point, dispatched) {
        const { itemEvents } = this;
        // Look up hitItems, which tells us whether a given native mouse
        // event requires an item hit-test or not, before changing type
        // to the virtual value (e.g. mousemove -> mousedrag):
        const hitItems = itemEvents.native[type];
        const nativeMove = type === 'mousemove';
        const { tool } = this.#view.scope;
        const responds = (type) => (itemEvents.virtual[type] ||
            this.#view.responds(type) ||
            tool?.responds(type));
        // Whether the press needs its default prevented for the events
        // that follow it: the view's or the tool's mouseup, or those of the
        // hit item and its ancestors. Presses elsewhere are left to the
        // browser, so touches can scroll the page (#1930):
        const needsUp = (hitItem) => {
            if (this.#view.responds('mouseup') || tool?.responds('mouseup')) {
                return true;
            }
            for (let item = hitItem; item; item = item._parent) {
                for (const key in itemEventsMap.mouseup) {
                    if (item.responds(key)) {
                        return true;
                    }
                }
            }
            return false;
        };
        // DOM events know the state of the modifier keys, also of those
        // pressed or released while the page didn't have the focus, so no
        // key event told us about them (#1140):
        if (event.shiftKey !== undefined) {
            Object.assign(Key.modifiers, {
                shift: event.shiftKey,
                control: event.ctrlKey,
                alt: event.altKey,
                meta: event.metaKey
            });
        }
        // If it's a native mousemove event but the mouse is down, and at
        // least one of the events responds to mousedrag, convert to it.
        // NOTE: #emitMouseEvent(), as well as Tool#_handleMouseEvent() fall
        // back to mousemove if the objects don't respond to mousedrag.
        if (nativeMove && this.dragging && responds('mousedrag')) {
            type = 'mousedrag';
        }
        // A pointer that is locked to the view's element stands still, and
        // reports how far it would have moved instead. Move its last point by
        // that, wherever this takes it, as it can't leave the view (#1802):
        const isLocked = (!dispatched &&
            !!this.lastPoint &&
            getDocument().pointerLockElement === this.#view._element);
        point ??= isLocked
            ? this.lastPoint.add(getOffsetPoint(this.#view, new Point(event.movementX, event.movementY)).subtract(getOffsetPoint(this.#view, new Point())))
            : this.#view.getEventPoint(event);
        // The view only receives the moves of pointers over it and of those
        // that it captured, which are still dragging outside of it. The last
        // one as the pointer leaves it is outside too, also where another
        // element covers the view there, such as a menu (#992):
        const inView = (dispatched ||
            isLocked ||
            event.type !== 'pointerleave' && this.#view.bounds.contains(point));
        // Run the hit-test on items first, but only if we're required
        // to do so for this given mouse event, see hitItems and
        // #countItemEvent():
        const hit = hitItems && inView
            ? // Removed views receive no events:
                this.#view._project.hitTest(point, {
                    tolerance: this.#view.scope.settings.hitTolerance,
                    fill: true,
                    stroke: true
                })
            : null;
        const hitItem = hit?.item ?? null;
        // Keep track if view event should be handled, so we can use it
        // to decide if tool._handleMouseEvent() shall be called after.
        let handle = false;
        // Create a simple lookup object to quickly check for different
        // mouse event types.
        const mouse = { [type.slice(5)]: true };
        // Handle mouseenter / leave between items and views first.
        if (hitItems && hitItem !== this.#overItem) {
            if (this.#overItem) {
                this.#emitMouseEvent(this.#overItem, null, 'mouseleave', event, point);
            }
            if (hitItem) {
                this.#emitMouseEvent(hitItem, null, 'mouseenter', event, point);
            }
            this.#overItem = hitItem;
        }
        // Handle mouseenter / leave on the view.
        const hasCrossed = this.#wasInView !== inView;
        if (hasCrossed) {
            this.#emitMouseEvent(this.#view, null, inView ? 'mouseenter' : 'mouseleave', event, point);
            handle = true; // To include the leaving move.
        }
        // Now handle the mousemove / mousedrag event.
        // Always call the view's mouse handlers first, as required by
        // CanvasView, and then handle the active tool after, if any.
        // mousedrag is allowed to leave the view and still triggers events,
        // but do not trigger two subsequent even with the same location.
        if ((inView || mouse.drag) && !point.equals(this.lastPoint)) {
            // Handle mousemove even if this is not actually a mousemove
            // event but the mouse has moved since the last event.
            this.#emitMouseEvents(hitItem, nativeMove ? type : 'mousemove', event, point, this.lastPoint);
            handle = true;
        }
        this.#wasInView = inView;
        // Now handle mousedown / mouseup
        // We emit mousedown only when in the view, and mouseup regardless,
        // as long as the mousedown event was inside.
        if (mouse.down && inView || mouse.up && this.#downPoint) {
            this.#emitMouseEvents(hitItem, type, event, point, this.#downPoint);
            if (mouse.down) {
                // See if we're clicking again on the same item, within the
                // double-click time and distance, measured from mousedown
                // to mousedown like native dblclick events, but not for a
                // third click:
                const time = Date.now();
                this.#dblClick = (!this.#dblClick &&
                    hitItem === this.#clickItem &&
                    time - this.#clickTime < doubleClickTime &&
                    point.getDistance(this.#downPoint) < doubleClickDistance);
                this.#downItem = this.#clickItem = hitItem;
                this.#clickTime = time;
                // Only start dragging if the mousedown event has not
                // prevented the default, and if the hitItem or any of its
                // parents actually respond to mousedrag events.
                if (!this.#prevented && hitItem) {
                    let item = hitItem;
                    while (item && !item.responds('mousedrag')) {
                        item = item._parent;
                    }
                    if (item) {
                        this.#dragItem = hitItem;
                    }
                }
                this.#downPoint = point;
            }
            else if (mouse.up) {
                // Emulate click / doubleclick, but only on the hit-item,
                // not the view.
                if (!this.#prevented && hitItem === this.#downItem) {
                    this.#emitMouseEvents(hitItem, this.#dblClick ? 'doubleclick' : 'click', event, point, this.#downPoint);
                }
                this.#downItem = this.#dragItem = null;
            }
            handle = true;
        }
        this.lastPoint = point;
        // Now finally call the tool events, but filter mouse move events
        // to only be fired if we're inside the view or if we just left it.
        // Prevent default if at least one handler was called, and none of
        // them enforces default, to prevent scrolling on touch devices.
        if (handle && tool) {
            // The tool enters the view before its move there, and leaves it after
            // the move that left:
            if (hasCrossed && inView) {
                tool._handleMouseEvent('mouseenter', event, point, { enter: true });
            }
            this.#called = (tool._handleMouseEvent(type, event, point, mouse) ||
                this.#called);
            if (hasCrossed && !inView) {
                tool._handleMouseEvent('mouseleave', event, point, { leave: true });
            }
        }
        // Now call `preventDefault()`, if any of these conditions are met:
        // - If any of the handlers were called, except for mousemove events
        //   which can call `preventDefault()` explicitly or return `false`.
        // - If this is a unhandled mousedown event, but what follows needs
        //   it, see needsUp().
        //
        // Some events are not cancelable anyway (like during a scroll
        // inertia on mobile) so trying to prevent default in those case
        // would result in no effect and an error.
        if (event.cancelable !== false &&
            (this.#called && !mouse.move || mouse.down && needsUp(hitItem))) {
            event.preventDefault();
        }
    }
    // Emit the event on the object and its parents, and return whether it was
    // stopped:
    #emitMouseEvent(obj, target, type, event, point, prevPoint, stopItem) {
        let stopped = false;
        let mouseEvent;
        // Returns true if the event was stopped, false otherwise.
        const emit = (obj, type) => {
            if (obj.responds(type)) {
                // Only produce the event object if we really need it, and then
                // reuse it if we're bubbling.
                mouseEvent ??= new MouseEvent(type, event, point, target || obj, 
                // Calculate delta if prevPoint was passed
                prevPoint ? point.subtract(prevPoint) : null);
                if (obj.emit(type, mouseEvent)) {
                    this.#called = true;
                    if (mouseEvent.prevented) {
                        this.#prevented = true;
                    }
                    // Bail out if propagation is stopped
                    if (mouseEvent.stopped) {
                        return (stopped = true);
                    }
                }
            }
            else {
                const fallback = fallbacks[type];
                if (fallback) {
                    return emit(obj, fallback);
                }
            }
            return false;
        };
        // Bubble up the parents and emit this event until we're told to stop.
        while (obj && obj !== stopItem) {
            if (emit(obj, type)) {
                break;
            }
            obj = obj._parent;
        }
        return stopped;
    }
    // Emit the event on the drag item, the hit item and the view, and return
    // whether it was stopped:
    #emitMouseEvents(hitItem, type, event, point, prevPoint) {
        // Before handling events, process removeOn() calls for cleanup.
        // NOTE: As soon as there is one event handler receiving mousedrag
        // events, non of the removeOnMove() items will be removed while the
        // user is dragging.
        this.#view._project.removeOn(type);
        // Set called and prevented to false, so they will reflect if the
        // following calls to #emitMouseEvent() have called a handler, and if
        // and of the handlers called event.preventDefault()
        this.#prevented = this.#called = false;
        // First handle the drag-item and its parents, through bubbling.
        return ((this.#dragItem &&
            this.#emitMouseEvent(this.#dragItem, null, type, event, point, prevPoint)) ||
            // Next handle the hit-item, if it's different from the drag-item
            // and not a descendant of it (in which case it would already have
            // received an event in the call above). Translate mousedrag to
            // mousemove, since drag is handled above.
            (hitItem &&
                hitItem !== this.#dragItem &&
                !hitItem.isDescendant(this.#dragItem) &&
                this.#emitMouseEvent(hitItem, null, type === 'mousedrag' ? 'mousemove' : type, event, point, prevPoint, this.#dragItem)) ||
            // Lastly handle the mouse events on the view, if we're still here.
            this.#emitMouseEvent(this.#view, this.#dragItem || hitItem || this.#view, type, event, point, prevPoint));
    }
    handleKeyEvent(type, event, key, character) {
        const { scope } = this.#view;
        const { tool } = scope;
        let keyEvent;
        const emit = (obj) => {
            if (obj.responds(type)) {
                // Update global reference to this scope.
                scope.activate();
                // Only produce the event object if we really need it.
                keyEvent ??= new KeyEvent(type, event, key, character);
                obj.emit(type, keyEvent);
            }
        };
        // Call the onKeyDown or onKeyUp handler if present
        emit(this.#view);
        if (tool?.responds(type)) {
            emit(tool);
        }
    }
    countItemEvent(type, sign) {
        // If the view requires counting of installed mouse events,
        // change the event counters now according to itemEventsMap
        // (defined in the code further below).
        const { native, virtual } = this.itemEvents;
        for (const key in itemEventsMap) {
            native[key] = (native[key] || 0) + (itemEventsMap[key][type] || 0) * sign;
        }
        // Also update the count of virtual events installed.
        virtual[type] = (virtual[type] || 0) + sign;
    }
}
// Returns the point in project coordinates at the offset from the top left
// of the view's element on screen:
export function getOffsetPoint(view, offset) {
    // Only views with elements receive the events of pointers:
    const element = view._element;
    const size = getSize(element);
    // Map the offset on screen, with CSS sizes and transforms applied, to
    // the content box in view coordinates (#549, #1729). Elements that
    // aren't rendered have no size to map from:
    if (!size.isZero()) {
        const cssSize = new Size(element.offsetWidth, element.offsetHeight);
        offset = offset
            .multiply(cssSize.divide(size))
            .subtract(getInsets(element, true))
            .multiply(view.viewSize.divide(cssSize.subtract(getInsets(element))));
    }
    return view.viewToProject(offset);
}
// Keep track of views internally, and of their elements, to find them from
// the DOM's events:
export const views = [];
export const viewsByElement = new WeakMap();
// Whether installEvents() has defined the events, and added the DOM's
// listeners for input, which the views that handle it share:
let isInstalled = false;
let hasInputEvents = false;
// The DOM's events, which installEvents() sets up, on the elements of the
// views that handle input:
export let viewEvents = {};
let prevFocus;
let tempFocus;
// Higher level event handling, hit-testing, and emitting of normal mouse
// events along with "virtual" events such as mouseenter, mouseleave,
// mousedrag, click, doubleclick, on both the hit-test item and the view,
// with support for bubbling (event-propagation).
// Event fallbacks for "virutal" events, e.g. if an item doesn't respond
// to doubleclick, fall back to click:
const fallbacks = {
    doubleclick: 'click',
    mousedrag: 'mousemove'
};
// Lookup defining which native events are required by which item events.
// Required by code that is counting the amount of required natives events.
// The mapping is native -> virtual.
const itemEventsMap = {
    // mouseup too, as the press needs the item for needsUp():
    mousedown: {
        mousedown: 1,
        mouseup: 1,
        mousedrag: 1,
        click: 1,
        doubleclick: 1
    },
    mouseup: {
        mouseup: 1,
        mousedrag: 1,
        click: 1,
        doubleclick: 1
    },
    mousemove: {
        mousedrag: 1,
        mousemove: 1,
        mouseenter: 1,
        mouseleave: 1
    }
};
// Declare the item events of views, which come from Item, and the listeners
// for the DOM's events, once, with the first view. Install the ones that all
// views share with the first one that handles input:
export function installEvents(hasInput) {
    if (!isInstalled) {
        isInstalled = true;
        defineEvents(View, Object.fromEntries(Item._itemHandlers.map(name => [name, {}])));
        // Pointer events cover mice, touches and pens alike. They are installed
        // on the elements of the views, as defined by viewEvents, and only the
        // primary pointer is handled: the mouse, a pen, or the first touch.
        viewEvents = {
            'pointerdown'(event) {
                if (event.isPrimary && !View._focused?._input.dragging) {
                    // Get the view from the event, and store a reference to the view
                    // that should receive keyboard input.
                    const view = (View._focused = getView(event));
                    view._input.dragging = true;
                    // Capture the pointer, to receive its moves and the end of the
                    // drag outside of the view too. Events that scripts dispatch
                    // have no pointer to capture:
                    if (event.isTrusted) {
                        view._element.setPointerCapture(event.pointerId);
                    }
                    view._input.handleMouseEvent('mousedown', event);
                    view._input.isPrevented = event.defaultPrevented;
                }
            },
            'pointermove'(event) {
                if (event.isPrimary) {
                    const view = getView(event);
                    if (View._focused?._input.dragging) {
                        View._focused._input.handleMouseEvent('mousemove', event);
                    }
                    else if (!event.buttons || view === View._focused) {
                        // Presses that started elsewhere don't switch views as they
                        // move over this one.
                        if (view !== View._focused) {
                            // Temporarily focus this view without making it sticky,
                            // so Key events are handled too during the mouse over.
                            prevFocus ??= View._focused;
                            View._focused = tempFocus = view;
                        }
                        view._input.handleMouseEvent('mousemove', event);
                    }
                }
            },
            'pointerleave'(event) {
                if (event.isPrimary && !View._focused?._input.dragging) {
                    // When the pointer leaves the view, handle one last move, to
                    // give items the chance to receive a mouseleave, etc. Touches
                    // leave by ending, where they were last:
                    const view = getView(event);
                    view._input.handleMouseEvent('mousemove', event, event.pointerType === 'touch' ? view._input.lastPoint : undefined);
                    if (tempFocus === view) {
                        // Clear temporary focus again and switch back to previous
                        // focus but only if it is still valid (still in the DOM).
                        View._focused = prevFocus?.isInserted() ? prevFocus : null;
                        prevFocus = null;
                        updateFocus();
                    }
                }
            },
            'pointerup pointercancel'(event) {
                const view = View._focused;
                if (event.isPrimary && view?._input.dragging) {
                    // Pointers that are cancelled, such as touches that browsers
                    // take over to scroll the page, report no position:
                    view._input.handleMouseEvent('mouseup', event, event.type === 'pointercancel' ? view._input.lastPoint : undefined);
                    view._input.dragging = false;
                }
            },
            // Browsers decide whether a touch scrolls the page before they send
            // its pointer events, unless its touchstart is prevented, which
            // comes after the pointerdown. Do so where the press was (#1930):
            'touchstart'(event) {
                if (View._focused?._input.isPrevented && event.cancelable) {
                    event.preventDefault();
                }
            }
        };
    }
    if (hasInput && !hasInputEvents) {
        hasInputEvents = true;
        installKeyEvents();
        addEvents(getDocument(), {
            scroll: updateFocus
        });
        addEvents(getWindow(), {
            load: updateFocus
        });
    }
}
function getView(event) {
    // The events are installed on the elements of views, see viewEvents:
    return viewsByElement.get(event.currentTarget);
}
export function updateFocus() {
    let view = View._focused;
    if (!view || !view.isVisible()) {
        // Find the first visible view that handles input
        for (view of views) {
            if (view._hasInput && view.isVisible()) {
                View._focused = tempFocus = view;
                break;
            }
        }
    }
}
// Stands in for the DOM event in View#dispatchMouseEvent() and
// View#dispatchKeyEvent(), with what the handling reads from it. Hosts can
// pass the state of the modifier keys, see Key.modifiers:
export function createEvent(type, options, view) {
    if (options.modifiers) {
        Object.assign(Key.modifiers, options.modifiers);
    }
    // The main button is down from the press to the release, as the DOM's
    // pointer events report it:
    const buttons = (options.buttons ?? (type === 'mousedown' || type === 'mousemove' && view._input.dragging
        ? 1
        : 0));
    return {
        type,
        timeStamp: options.time != null ? options.time * 1000 : Date.now(),
        button: options.button || 0,
        buttons,
        pointerType: options.pointerType || 'mouse',
        pressure: options.pressure ?? (buttons ? 0.5 : 0),
        cancelable: true,
        defaultPrevented: false,
        preventDefault() {
            this.defaultPrevented = true;
        },
        stopPropagation() { }
    };
}
// Clears the focus that the views share, see View._resetState():
export function resetFocus() {
    View._focused = prevFocus = tempFocus = null;
}
