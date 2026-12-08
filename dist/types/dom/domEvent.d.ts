import { Point } from '../internal.ts';
type Listener = (event: any) => void;
/**
 * Adds the listeners to the element, keyed by their event types, several of
 * them separated by spaces or commas.
 *
 * @private
 */
export declare function addEvents(element: EventTarget | null, events: Record<string, Listener>): void;
/**
 * Removes the listeners that {@link addEvents()} added.
 *
 * @private
 */
export declare function removeEvents(element: EventTarget | null, events: Record<string, Listener>): void;
/**
 * Returns the position of the event in the coordinates of its target element.
 *
 * @private
 */
export declare function getEventOffset(event: MouseEvent, target?: Element | null): Point;
/**
 * Calls the callback in the next animation frame, or where there are none,
 * through an interval timer.
 *
 * @private
 */
export declare function requestFrame(callback: () => void): void;
export {};
