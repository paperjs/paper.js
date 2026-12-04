import { Event, Point } from '../internal.ts';
import type { Item } from '../item/Item.ts';
import type { Tool } from './Tool.ts';
import type { MouseEventType } from '../event/MouseEvent.ts';
export type ToolEventType = Exclude<MouseEventType, 'click' | 'doubleclick'>;
/**
 * The ToolEvent object is received by the {@link Tool}'s mouse event handlers
 * {@link Tool#onMouseDown}, {@link Tool#onMouseDrag},
 * {@link Tool#onMouseMove} and {@link Tool#onMouseUp}. The ToolEvent
 * object is the only parameter passed to these functions and contains
 * information about the mouse event.
 */
export declare class ToolEvent extends Event {
    #private;
    event: PointerEvent;
    /**
     * The type of tool event.
     *
     * @values 'mousedown', 'mouseup', 'mousemove', 'mousedrag', 'mouseenter',
     *     'mouseleave'
     */
    type: ToolEventType;
    /**
     * The tool that fired the event.
     */
    tool: Tool;
    constructor(tool: Tool, type: ToolEventType, event: PointerEvent);
    /**
     * The position of the mouse in project coordinates when the event was
     * fired.
     *
     * @example
     * function onMouseDrag(event) {
     *     // the position of the mouse when it is dragged
     *     console.log(event.point);
     * }
     *
     * function onMouseUp(event) {
     *     // the position of the mouse when it is released
     *     console.log(event.point);
     * }
     */
    get point(): Point;
    set point(point: Point);
    /**
     * The position of the mouse in project coordinates when the previous
     * event was fired.
     */
    get lastPoint(): Point;
    set lastPoint(lastPoint: Point);
    /**
     * The position of the mouse in project coordinates when the mouse button
     * was last clicked.
     */
    get downPoint(): Point | null;
    set downPoint(downPoint: Point);
    /**
     * The point in the middle between {@link #lastPoint} and
     * {@link #point}. This is a useful position to use when creating
     * artwork based on the moving direction of the mouse, as returned by
     * {@link #delta}.
     */
    get middlePoint(): Point;
    set middlePoint(middlePoint: Point);
    /**
     * The difference between the current position and the last position of the
     * mouse when the event was fired. In case of the mouseup event, the
     * difference to the mousedown position is returned.
     */
    get delta(): Point;
    set delta(delta: Point);
    /**
     * The velocity of the mouse, in points per second: the distance it moved
     * since the last tool event, divided by the time between them, so it
     * points in the direction of the move, and its length is the speed. It
     * stays even when the system misses a mouse report. The events that
     * {@link Tool#maxDistance} adds along one move share its velocity, and the
     * repeats of {@link Tool#eventInterval} have none. On mousedown, and when
     * no time passed, it's zero.
     */
    get velocity(): Point;
    set velocity(velocity: Point);
    /**
     * The time since the last tool event, in seconds, measured between the
     * reports of the mouse as {@link #velocity} is: the events that
     * {@link Tool#maxDistance} adds along one move share it, and the repeats
     * of {@link Tool#eventInterval} have the interval. It's zero on the first
     * event.
     */
    get elapsed(): number;
    set elapsed(elapsed: number);
    /**
     * The number of times the mouse event was fired.
     */
    get count(): number;
    set count(count: number);
    /**
     * The item at the position of the mouse (if any).
     *
     * If the item is contained within one or more {@link Group} or
     * {@link CompoundPath} items, the most top level group or compound path
     * that it is contained within is returned.
     */
    get item(): Item | null;
    set item(item: Item);
    /**
     * The button that the event is about: `0` for the main button, usually
     * the left one, `1` for the middle and `2` for the secondary one, and
     * `-1` for moves, during which no button changes.
     */
    get button(): number;
    /**
     * The buttons that are down during the event, as the sum of `1` for the
     * main button, `2` for the secondary and `4` for the middle one.
     * Touches and pens in contact count as the main button.
     */
    get buttons(): number;
    /**
     * The kind of pointer that caused the event.
     *
     * @values 'mouse', 'touch', 'pen'
     */
    get pointerType(): string;
    /**
     * The pressure of the pointer, between `0` and `1`. Pointers that
     * don't measure it report `0.5` while a button is down or they are in
     * contact, and `0` otherwise.
     */
    get pressure(): number;
    /**
     * @return a string representation of the tool event
     */
    toString(): string;
}
