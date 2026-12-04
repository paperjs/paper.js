import { KeyModifiers } from '../internal.ts';
/**
 * The Event object is the base class for any of the other event types,
 * such as {@link MouseEvent}, {@link ToolEvent} and {@link KeyEvent}.
 */
export declare class Event {
    #private;
    event: globalThis.Event;
    type: string;
    prevented: boolean;
    stopped: boolean;
    constructor(event: globalThis.Event);
    /**
     * Cancels the event if it is cancelable, without stopping further
     * propagation of the event.
     */
    preventDefault(): void;
    /**
     * Prevents further propagation of the current event.
     */
    stopPropagation(): void;
    /**
     * Cancels the event if it is cancelable, and stops further propagation of
     * the event. This has the same effect as calling both
     * {@link #stopPropagation()} and {@link #preventDefault()}.
     *
     * Any handler can also return `false` to indicate that `stop()` should be
     * called right after.
     */
    stop(): void;
    /**
     * The time at which the event was created, in seconds, as the times of
     * frame events are. Browsers count from the page's time origin, as
     * `performance.now()` does, while
     * {@link View#dispatchMouseEvent(type, point[, options])} and
     * {@link View#dispatchKeyEvent(type, key[, options])} use `Date.now()`
     * unless the host passes a time, so only compare the times of events from
     * the same source.
     */
    get time(): number;
    /**
     * The state of the keyboard modifiers when the event happened.
     *
     * @see Key.modifiers
     */
    get modifiers(): KeyModifiers;
}
