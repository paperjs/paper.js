import {
  View,
  addEvents,
  camelize,
  getDocument,
  getAgent,
  getWindow,
  hyphenate
} from '../internal.ts'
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

/**
 * The state of the keyboard modifiers, see {@link Key.modifiers} and
 * {@link Event#modifiers}.
 *
 * @private
 */
export class KeyModifiers {
  shift = false
  control = false
  alt = false
  meta = false
  capsLock = false
  space = false

  constructor(modifiers?: KeyModifiers) {
    if (modifiers) {
      Object.assign(this, modifiers)
    }
  }

  // Short-cut to alt for backward compatibility:
  get option(): boolean {
    return this.alt
  }

  // Platform independent short-cut to control or meta, based on whichever
  // key is used for commands:
  get command(): boolean {
    return getAgent().mac ? this.meta : this.control
  }

  toString(): string {
    return `{ ${
      Object.entries(this)
        .map(([key, value]) => `${key}: ${value}`)
        .join(', ')
    } }`
  }
}

const keyLookup: Record<string, string> = {
  // Unify different key identifier naming schemes, e.g. on Gecko, IE:
  '\t': 'tab',
  ' ': 'space',
  '\xA0': 'space', // Option + Space on macOS = non-breaking space.
  '\b': 'backspace',
  '\x7f': 'delete',
  'Spacebar': 'space',
  'Del': 'delete',
  'Win': 'meta',
  'Esc': 'escape'
}
// To find corresponding characters for special keys in keydown events:
const charLookup: Record<string, string> = {
  tab: '\t',
  space: ' ',
  enter: '\r'
}
// Map for currently pressed keys:
const keyMap: Record<string, boolean> = {}
// key -> char mappings for pressed keys:
const charMap: Record<string, string> = {}
// Keys that will not receive keyup events due to Mac bug:
let metaFixMap: Record<string, string> | null
// Whether installKeyEvents() has added the DOM's listeners:
let isInstalled = false

const modifiers = new KeyModifiers()

/**
 * The Key object gives access to the state of the keyboard: the modifier keys
 * that are held, and whether a key is pressed.
 */
export const Key = {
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
  modifiers,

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
  isDown(key: string): boolean {
    return !!keyMap[key]
  }
}

/**
 * Installs the listeners for the DOM's key events, once, with the first
 * {@link View}.
 *
 * @private
 */
export function installKeyEvents() {
  if (!isInstalled) {
    isInstalled = true
    addEvents(getDocument()!, {
      keydown(event: KeyboardEvent) {
        // The key of a character is the character, with the modifiers
        // applied, and keys that type none have names, see getKey():
        const { key } = event
        handleKey(true, getKey(event), isCharacter(key) ? key : null, event)
      },

      keyup(event: KeyboardEvent) {
        const key = getKey(event)
        if (key in charMap) {
          handleKey(false, key, charMap[key], event)
        }
      }
    })

    addEvents(getWindow()!, {
      blur(event: FocusEvent) {
        // Emit key-up events for all currently pressed keys.
        for (const key in charMap) {
          handleKey(false, key, charMap[key], event)
        }
      }
    })
  }
}

/**
 * Handles a key going down or up, from the DOM's key events or from
 * {@link View#dispatchKeyEvent(type, key[, options])}.
 *
 * @private
 */
export function handleKey(
  down: boolean,
  key: string,
  character: string | null,
  event: Event,
  view?: View | null
) {
  // View#dispatchKeyEvent() passes its view. For the DOM's key events, the
  // focused view may have been hidden since the last mouse event, while
  // another one became visible (#1953), and only visible views get them:
  if (!view) {
    View.updateFocus()
    view = View._focused
    if (view && !view.isVisible()) {
      view = null
    }
  }
  // The keydown handler and View#dispatchKeyEvent() can leave out the
  // character, which keyup takes from keydown, as the DOM's keyup does:
  if (character == null) {
    character = down
      ? charLookup[key] || (isCharacter(key) ? key : '')
      : charMap[key] || ''
  }
  keyMap[key] = down
  // Link the key from keydown with its character, so keyup
  // can retrieve the character again.
  // Use delete instead of setting to null, so charMap only contains keys
  // that are currently pressed, allowing the use of `key in charMap`
  // checks and enumeration over pressed keys, e.g. in the blur event.
  if (down) {
    charMap[key] = character
  } else {
    delete charMap[key]
  }
  // Detect modifiers and mark them as pressed / released
  const name = !isCharacter(key) && camelize(key)
  if (name && name in modifiers) {
    ;(modifiers as Record<string, any>)[name] = down
    if (name === 'meta' && getAgent().mac) {
      // Fix a strange behavior on Mac where no keyup events are
      // received for any keys pressed while the meta key is down.
      // Keep track of the normal keys being pressed and trigger keyup
      // events for all these keys when meta is released:
      if (down) {
        metaFixMap = {}
      } else {
        for (const pressed in metaFixMap) {
          // Make sure it wasn't released already in the meantime:
          if (pressed in charMap) {
            handleKey(false, pressed, metaFixMap[pressed], event, view)
          }
        }
        metaFixMap = null
      }
    }
  } else if (down && metaFixMap) {
    // A normal key, add it to metaFixMap if that's defined.
    metaFixMap[key] = character
  }
  if (view) {
    view._input.handleKeyEvent(
      down ? 'keydown' : 'keyup',
      event,
      key,
      character
    )
  }
}

function isCharacter(key: string): boolean {
  return /^.$/u.test(key)
}

function getKey(event: KeyboardEvent): string {
  let { key } = event
  // Use short version for arrow keys: ArrowLeft -> Left
  key = /^Arrow[A-Z]/.test(key)
    ? key.substr(5)
    : // This is far from ideal, but what else can we do?
      key === 'Unidentified' || key === undefined
      ? String.fromCharCode(event.keyCode)
      : key
  return (
    keyLookup[key] ||
    // Hyphenate camel-cased special keys, lower-case characters:
    (isCharacter(key) ? key.toLowerCase() : hyphenate(key))
  )
}
