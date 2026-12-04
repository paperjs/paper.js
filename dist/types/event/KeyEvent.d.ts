import { Event } from '../internal.ts';
export type KeyEventType = 'keydown' | 'keyup';
/**
 * The KeyEvent object is received by the {@link Tool}'s keyboard
 * handlers {@link Tool#onKeyDown}, {@link Tool#onKeyUp}. The KeyEvent object is
 * the only parameter passed to these functions and contains information about
 * the keyboard event.
 */
export declare class KeyEvent extends Event {
    /**
     * The type of key event.
     *
     * @values 'keydown', 'keyup'
     */
    type: KeyEventType;
    /**
     * The character representation of the key that caused this key event,
     * taking into account the current key-modifiers (e.g. shift, control,
     * caps-lock, etc.)
     */
    character: string;
    /**
     * The key that caused this key event, either as a lower-case character or
     * special key descriptor.
     *
     * @values 'enter', 'space', 'shift', 'control', 'alt', 'meta', 'caps-lock',
     *     'left', 'up', 'right', 'down', 'escape', 'delete', ...
     */
    key: string;
    constructor(type: KeyEventType, event: globalThis.Event, key: string, character: string);
    /**
     * @return a string representation of the key event
     */
    toString(): string;
}
