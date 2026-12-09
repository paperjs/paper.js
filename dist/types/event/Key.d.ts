import { View } from '../internal.ts';
import type { KeyEventType } from './KeyEvent.ts';
/**
 * The state of the keyboard modifiers, see {@link Key.modifiers} and
 * {@link Event#modifiers}.
 *
 * @private
 */
export declare class KeyModifiers {
    shift: boolean;
    control: boolean;
    alt: boolean;
    meta: boolean;
    capsLock: boolean;
    space: boolean;
    constructor(modifiers?: KeyModifiers);
    get option(): boolean;
    get command(): boolean;
    toString(): string;
}
export type KeyModifierName = Exclude<keyof KeyModifiers, 'command' | 'option' | 'toString'>;
/**
 * The Key object gives access to the state of the keyboard: the modifier keys
 * that are held, and whether a key is pressed.
 */
export declare const Key: {
    /**
     * The current state of the keyboard modifiers.
     *
     * @option modifiers.shift {Boolean} {@true if the shift key is
     *     pressed}.
     * @option modifiers.control {Boolean} {@true if the control key is
     *     pressed}.
     * @option modifiers.alt {Boolean} {@true if the alt/option key is
     *     pressed}.
     * @option modifiers.meta {Boolean} {@true if the meta/windows/command
     *     key is pressed}.
     * @option modifiers.capsLock {Boolean} {@true if the caps-lock key is
     *     active}.
     * @option modifiers.space {Boolean} {@true if the space key is
     *     pressed}.
     * @option modifiers.option {Boolean} {@true if the alt/option key is
     *     pressed}. This is the same as `modifiers.alt`
     * @option modifiers.command {Boolean} {@true if the meta key is pressed
     *     on Mac, or the control key is pressed on Windows and Linux}.
     */
    modifiers: KeyModifiers;
    /**
     * Checks whether the specified key is pressed.
     *
     * @param key any character or special key descriptor:
     *     {@values 'enter', 'space', 'shift', 'control', 'alt', 'meta',
     *     'caps-lock', 'left', 'up', 'right', 'down', 'escape', 'delete',
     *     ...}
     * @return {@true if the key is pressed}
     *
     * @example
     * // Whenever the user clicks, create a circle shaped path. If the
     * // 'a' key is pressed, fill it with red, otherwise fill it with blue:
     * function onMouseDown(event) {
     *     var path = Path.circle(event.point, 10);
     *     if (Key.isDown('a')) {
     *         path.fillColor = 'red';
     *     } else {
     *         path.fillColor = 'blue';
     *     }
     * }
     */
    isDown(key: string): boolean;
};
/**
 * Installs the listeners for the DOM's key events, once, with the first
 * {@link View}.
 *
 * @private
 */
export declare function installKeyEvents(): void;
/**
 * Handles a key going down or up, from the DOM's key events or from
 * {@link View#dispatchKeyEvent(type, key[, options])}.
 *
 * @private
 */
export declare function handleKey(type: KeyEventType, key: string, character: string | null, event: Event, view?: View | null): void;
