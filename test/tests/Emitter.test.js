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

import { describe } from 'vitest'
import { Item, Path } from 'paper'
import { equals, test } from '../helpers.js'

describe('Emitter', () => {
  test('on()', () => {
    let installed
    // Fake event type registration, in a class of its own:
    const emitter = new (class extends Item {
      static events = {
        mousemove: {
          install() {
            installed = true
          }
        }
      }
    })()
    equals(() => !emitter.responds('mousemove'), true)

    emitter.on('mousemove', () => {})
    equals(() => emitter.responds('mousemove'), true)
    equals(() => installed, true)

    // one time installation only
    installed = false
    emitter.on('mousemove', () => {})
    equals(() => !installed, true)

    emitter.on('customUnregistered', () => {})
    equals(() => emitter.responds('customUnregistered'), true)
  })

  test('off()', () => {
    let uninstalled
    let called = 0

    const handler = () => {
      called++
    }

    const handler2 = () => {}

    const emitter = new (class extends Item {
      static events = {
        mousemove: {
          uninstall() {
            uninstalled = true
          }
        }
      }
    })()

    emitter.on('mousemove', handler)
    emitter.on('mousemove', handler2)
    emitter.on('custom', handler)
    emitter.emit('mousemove')
    equals(() => called === 1, true)

    emitter.off('mousemove', handler2)
    emitter.emit('mousemove')
    equals(() => called === 2, true)
    equals(() => !uninstalled, true)

    emitter.off('mousemove', handler)
    emitter.emit('mousemove')
    equals(() => called === 2, true)
    equals(() => uninstalled, true)

    called = 0
    emitter.emit('custom')
    equals(() => called === 1, true)
    emitter.off('custom', handler)
    emitter.emit('custom')
    equals(() => called === 1, true)
  })

  test('off() detaches the on… handlers too', () => {
    const path = new Path()
    const handler = () => {}
    const other = () => {}
    path.onMouseDown = handler
    path.on('mousedown', other)
    path.off('mousedown', other)
    equals(() => path.onMouseDown === handler, true)
    path.off('mousedown', handler)
    equals(() => path.onMouseDown, null)
    path.onMouseDown = handler
    path.off('mousedown')
    equals(() => path.onMouseDown, null)
  })

  test('emit()', () => {
    let called

    const handler = e => {
      called = e
    }

    // Fake event type registration, in a class of its own:
    const emitter = new (class extends Item {
      static events = { mousemove: {} }
    })()
    emitter.on('mousemove', handler)
    emitter.on('custom', handler)

    emitter.emit('mousemove', 'mousemove')
    equals(() => called === 'mousemove', true)

    emitter.emit('custom', 'custom')
    equals(() => called === 'custom', true)
  })

  test('emit() stops only at handlers that return false', () => {
    const emitter = new Item()
    const calls = []
    emitter.on('custom', () => calls.push(1) && 0)
    emitter.on('custom', () => calls.push(2) && false)
    emitter.on('custom', () => calls.push(3))
    emitter.emit('custom')
    equals(calls, [1, 2])
  })

  test('once() handlers that return false stop the event too', () => {
    const emitter = new Item()
    const calls = []
    emitter.once('custom', () => calls.push(1) && false)
    emitter.on('custom', () => calls.push(2))
    emitter.emit('custom')
    emitter.emit('custom')
    equals(calls, [1, 2])
  })
})
