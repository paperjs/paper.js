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

import { inject } from '../util/object.ts'
import { Base } from './Base.ts'

type Handler = (this: any, ...args: any[]) => any

// The types of the events that an object has `on…` handler properties for,
// and the handler that the property of a type takes:
export type EventType<T> = {
  // Only `onName`, not on() or once():
  [K in keyof T]: K extends `on${infer N}`
    ? N extends Uncapitalize<N>
      ? never
      : Lowercase<N>
    : never
}[keyof T]
export type EventHandler<T, E> = {
  [K in keyof T]: K extends `on${infer N}`
    ? Lowercase<N> extends E
      ? NonNullable<T[K]>
      : never
    : never
}[keyof T]
// The handlers by type that the object forms of on() and off() take, typed
// for the object's event types, and with the handler H for any others:
export type EventHandlers<T, H> = {
  [K in EventType<T>]?: EventHandler<T, K>
} & Record<string, H>

// Any emitter class, whatever its constructor takes, and the handlers by type
// that its on() and off() take, for the events of its static `on…` properties:
type EmitterClass = { prototype: Emitter }
type ClassHandlers<T> = { [K in EventType<T>]?: EventHandler<T, K> }

export interface EventDeclaration {
  // Called when the first handler for the type is added, and when the last
  // one is removed:
  install?(this: any, type: string): void
  uninstall?(this: any, type: string): void
  // Whether handlers can be set on the class, for all its objects:
  classLevel?: boolean
}

/**
 * The base class of all objects that emit events: items, views, tools and
 * tweens.
 *
 * @private
 */
export class Emitter extends Base {
  /**
   * The declared event types of the class, keyed by type, see defineEvents().
   *
   * @internal
   */
  declare static events: Record<string, EventDeclaration>
  // The handlers by type, and the ones set through the on… properties. Not
  // private, as class-level handlers live on prototypes, which never get #
  // fields, and objects inherit the handlers of their prototypes:
  declare _callbacks: Record<string, Handler[]>
  declare _handlers: Record<string, Handler>

  on(type: string | Record<string, Handler>, func?: Handler): this {
    // If an object literal is passed, attach all callbacks defined in it
    if (typeof type !== 'string') {
      for (const [key, value] of Object.entries(type)) {
        this.on(key, value)
      }
    } else {
      const entry = (this.constructor as typeof Emitter).events?.[type]
      // Handlers on the prototype of a class are called for all its objects,
      // see Item.onDraw:
      if (this === this.constructor.prototype && !entry?.classLevel) {
        throw new Error(`Unsupported class-level event: '${type}'.`)
      }
      // Objects inherit the handlers of their prototypes, but keep their own:
      const callbacks: Record<string, Handler[]> = (
        getOwn(this, '_callbacks') ??
        (this._callbacks = {})
      )
      const handlers = (callbacks[type] ??= [])
      // The signatures of Item#on() require a handler with a type:
      if (!handlers.includes(func!)) {
        // Not added yet, add now.
        handlers.push(func!)
        // See if this is the first handler that we're attaching, and call
        // install if defined.
        if (handlers.length === 1) {
          entry?.install?.call(this, type)
        }
      }
    }
    return this
  }

  off(type: string | Record<string, Handler>, func?: Handler): this {
    // If an object literal is passed, detach all callbacks defined in it
    if (typeof type !== 'string') {
      for (const [key, value] of Object.entries(type)) {
        this.off(key, value)
      }
    } else {
      const handlers = getOwn(this, '_callbacks')?.[type]
      if (handlers) {
        const index = func ? handlers.indexOf(func) : -1
        // See if this is the last handler that we're detaching (or if we are
        // detaching all handlers), and call uninstall if defined.
        if (!func || index !== -1 && handlers.length === 1) {
          const entry = (this.constructor as typeof Emitter).events?.[type]
          entry?.uninstall?.call(this, type)
          // Delete handlers entry again, so responds() returns false.
          delete this._callbacks[type]
        } else if (index !== -1) {
          // Remove only this handler
          handlers.splice(index, 1)
        }
      }
      // Detaching the handler of the on… property clears the property too:
      const properties = getOwn(this, '_handlers')
      if (!func || properties?.[type] === func) {
        delete properties?.[type]
      }
    }
    return this
  }

  once(type: string, func: Handler): this {
    // Return the handler's result, so that returning false stops the event:
    const handler = function (this: Emitter, ...args: any[]) {
      const result = func.apply(this, args)
      this.off(type, handler)
      return result
    }
    return this.on(type, handler)
  }

  emit(type: string, event?: unknown, ...args: unknown[]): boolean
  emit(type: string, event?: any, ...args: any[]): boolean {
    if (!this._callbacks) return false
    const handlers = collectHandlers(this, type)
    if (!handlers) return false
    // Set the current target to `this` if the event object defines #target
    // but not #currentTarget.
    const setTarget = event?.target && !event.currentTarget
    if (setTarget) {
      event.currentTarget = this
    }
    const hasArgs = args.length > 0
    for (const handler of handlers) {
      const result = hasArgs
        ? handler.call(this, event, ...args)
        : handler.call(this, event)
      if (result === false) {
        // If the handler returns false, prevent the default behavior and stop
        // propagation of the event by calling stop()
        event?.stop?.()
        break
      }
    }
    if (setTarget) {
      delete event.currentTarget
    }
    return true
  }

  responds(type: string): boolean {
    // Drawing asks every item, so check the object's own handlers first, and
    // only walk up its prototypes while there are handlers above:
    const callbacks = this._callbacks
    if (callbacks) {
      if (getOwn(this, '_callbacks')?.[type]) return true
      for (
        let obj = this.constructor.prototype;
        obj?._callbacks;
        obj = Object.getPrototypeOf(obj)
      ) {
        if (getOwn(obj, '_callbacks')?.[type]) {
          return true
        }
      }
    }
    return false
  }

  // Collects the object's own handlers and then the ones of its prototypes, in
  // a new list that changes caused by on / off won't affect. Not private, as
  // hosted shells of items are created without the constructor:
  _getHandlers(type: string): Handler[] {
    return collectHandlers(this, type) ?? []
  }

  _installEvents(install: boolean) {
    // Only the object's own handlers, not the ones of its prototypes:
    const { events } = this.constructor as typeof Emitter
    const callbacks = getOwn(this, '_callbacks')
    const key = install ? 'install' : 'uninstall'
    if (events && callbacks) {
      for (const type in callbacks) {
        events[type]?.[key]?.call(this, type)
      }
    }
  }

  // Attaches and detaches handlers for all objects of the class and its
  // subclasses, for the event types that declare `classLevel: true`:
  static on<T extends EmitterClass, K extends EventType<T>>(
    this: T,
    type: K,
    func: EventHandler<T, K>
  ): T
  static on<T extends EmitterClass>(this: T, handlers: ClassHandlers<T>): T
  static on(this: EmitterClass, type: any, func?: Handler) {
    this.prototype.on(type, func)
    return this
  }

  static off<T extends EmitterClass, K extends EventType<T>>(
    this: T,
    type: K,
    func?: EventHandler<T, K>
  ): T
  static off<T extends EmitterClass>(this: T, handlers: ClassHandlers<T>): T
  static off(this: EmitterClass, type: any, func?: Handler) {
    this.prototype.off(type, func)
    return this
  }
}

/**
 * Declares the events of an emitter class by their handler names, e.g.
 * `onMouseDown`, and adds the class's `events` table keyed by type
 * (`mousedown`), and the accessors for the handler properties, on the class
 * too for the `classLevel` events.
 *
 * @private
 */
export function defineEvents(
  // Any emitter class, whatever its constructor takes:
  ctor: { prototype: Emitter; events?: Record<string, EventDeclaration> },
  declarations: Record<string, EventDeclaration>
) {
  // Inherit the events of the superclass:
  const events = { ...ctor.events }
  for (const [name, entry] of Object.entries(declarations)) {
    const type = name.slice(2).toLowerCase()
    events[type] = entry
    inject(ctor.prototype, {
      get [name]() {
        // Only the object's own handler, not its prototype's:
        return getOwn(this, '_handlers')?.[type] || null
      },
      set [name](func: Handler) {
        // Detach the previous handler, if there was one.
        const previous = Reflect.get(this, name)
        if (previous) {
          this.off(type, previous)
        }
        if (func) {
          this.on(type, func)
        }
        const handlers = getOwn(this, '_handlers') ?? (this._handlers = {})
        handlers[type] = func
      }
    })
    // And on the class, for the types that support it:
    if (entry.classLevel) {
      inject(ctor, {
        get [name]() {
          return Reflect.get(this.prototype, name)
        },
        set [name](func: Handler) {
          Reflect.set(this.prototype, name, func)
        }
      })
    }
  }
  ctor.events = events
}

// Collects the own and prototype handlers matching `type` without invoking
// private brand checks on hosted shells created via Object.create():
function collectHandlers(
  emitter: Emitter,
  type: string
): Handler[] | undefined {
  let handlers: Handler[] | undefined
  for (
    let obj: Emitter | null = emitter;
    obj?._callbacks;
    obj = Object.getPrototypeOf(obj)
  ) {
    const callbacks = getOwn(obj, '_callbacks')?.[type]
    if (callbacks?.length) {
      if (handlers) {
        handlers.push(...callbacks)
      } else {
        handlers = callbacks.slice()
      }
    }
  }
  return handlers
}

// Class-level handlers live on prototypes, which objects inherit from, so
// read only the object's own:
function getOwn<T, K extends keyof T>(obj: T, key: K): T[K] | null {
  return Object.hasOwn(obj as object, key) ? obj[key] : null
}
