import { PointerEvent } from '../internal.ts';
import type { Point } from '../basic/Point.ts';
import type { Item } from '../item/Item.ts';
import type { View } from '../view/View.ts';
export type MouseEventType = 'mousedown' | 'mouseup' | 'mousedrag' | 'click' | 'doubleclick' | 'mousemove' | 'mouseenter' | 'mouseleave';
/**
 * The MouseEvent object is received by the {@link Item}'s mouse event
 * handlers {@link Item#onMouseDown}, {@link Item#onMouseDrag},
 * {@link Item#onMouseMove}, {@link Item#onMouseUp}, {@link Item#onClick},
 * {@link Item#onDoubleClick}, {@link Item#onMouseEnter} and
 * {@link Item#onMouseLeave}. The MouseEvent object is the only parameter passed
 * to these functions and contains information about the mouse event.
 */
export declare class MouseEvent<T extends Item | View = Item> extends PointerEvent {
    /**
     * The type of mouse event.
     *
     * @values 'mousedown', 'mouseup', 'mousedrag', 'click', 'doubleclick',
     *     'mousemove', 'mouseenter', 'mouseleave'
     */
    type: MouseEventType;
    /**
     * The position of the mouse in project coordinates when the event was
     * fired, or in those of the {@link Project#focusedGroup}, if there is one.
     */
    point: Point;
    /**
     * The item that dispatched the event, or the view for the events of views
     * that hit no item. It is different from
     * {@link #currentTarget} when the event handler is called during
     * the bubbling phase of the event.
     */
    target: T;
    /**
     * The current target for the event, as the event traverses the scene graph.
     * It always refers to the element the event handler has been attached to as
     * opposed to {@link #target} which identifies the element on
     * which the event occurred.
     */
    currentTarget: T;
    /**
     * How far the mouse moved: since the previous event for moves and drags,
     * since the mousedown for mouseup, click and doubleclick, and since the
     * previous mousedown for mousedown, or `null` where there is no such
     * point, as for the first mousedown.
     */
    delta: Point | null;
    constructor(type: MouseEventType, event: globalThis.PointerEvent, point: Point, target: T, delta?: Point | null);
    /**
     * @return a string representation of the mouse event
     */
    toString(): string;
}
