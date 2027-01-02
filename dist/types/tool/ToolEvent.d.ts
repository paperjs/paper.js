import { Point, PointerEvent } from '../internal.ts';
import type { Item } from '../item/Item.ts';
import type { Tool } from './Tool.ts';
import type { MouseEventType } from '../event/MouseEvent.ts';
export type ToolEventType = Exclude<MouseEventType, 'click' | 'doubleclick'>;
/**
 * The ToolEvent object is received by the {@link Tool}'s mouse event handlers
 * {@link Tool#onMouseDown}, {@link Tool#onMouseDrag},
 * {@link Tool#onMouseMove}, {@link Tool#onMouseUp}, {@link Tool#onMouseEnter}
 * and {@link Tool#onMouseLeave}. The ToolEvent object is the only parameter
 * passed to these functions and contains information about the mouse event.
 */
export declare class ToolEvent extends PointerEvent {
    #private;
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
    /**
     * The position of the mouse in project coordinates when the event was
     * fired, or in those of the {@link Project#focusedGroup}, if there is one.
     * The same goes for the other points and distances of the event.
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
    point: Point;
    /**
     * The position of the mouse in project coordinates when the previous
     * event was fired, or its current position when the mouse enters the view
     * before any. Tools follow only the moves they handle, so on mouseenter
     * and mouseleave of a tool without a mousemove handler, it's the position
     * of the last press or drag.
     */
    lastPoint: Point;
    /**
     * The position of the mouse in project coordinates when the mouse button
     * was last clicked.
     */
    downPoint: Point | null;
    /**
     * The velocity of the mouse, in points per second: the distance it moved
     * since the last tool event, divided by the time between them, so it
     * points in the direction of the move, and its length is the speed. It
     * stays even when the system misses a mouse report. The events that
     * {@link Tool#maxDistance} adds along one move share its velocity, and the
     * repeats of {@link Tool#eventInterval} have none. On mousedown, and when
     * no time passed, it's zero.
     */
    velocity: Point;
    /**
     * The time since the last tool event, in seconds, measured between the
     * reports of the mouse as {@link #velocity} is: the events that
     * {@link Tool#maxDistance} adds along one move share it, and the repeats
     * of {@link Tool#eventInterval} have the interval. It's zero on the first
     * event.
     */
    elapsed: number;
    constructor(tool: Tool, type: ToolEventType, event: globalThis.PointerEvent, point?: Point);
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
     * @return a string representation of the tool event
     */
    toString(): string;
}
