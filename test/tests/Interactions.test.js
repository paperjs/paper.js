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

import { describe, expect } from 'vitest'
import paper, {
  Group,
  Key,
  Layer,
  Path,
  Point,
  Project,
  Size,
  Tool,
  registerClasses
} from 'paper'
import {
  equals,
  currentProject,
  isNodeContext,
  test,
  triggerKeyEvent,
  triggerPointerEvent
} from '../helpers.js'

const { document } = paper

/**
 * These tests are focused on user interactions.
 * They trigger events and check callbacks.
 * Warning: when running tests locally with `pnpm test:browser`, don't
 * move your mouse over the window because that could perturbate tests
 * execution.
 */
describe.skipIf(isNodeContext)('Interactions', () => {
  //
  // Mouse
  //
  test('Item#onMouseDown()', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    item.onMouseDown = event => {
      equals(event.type, 'mousedown')
      equals(event.point, point)
      equals(event.target, item)
      equals(event.currentTarget, item)
      equals(event.delta, null)
      done()
    }
    triggerPointerEvent('pointerdown', point)
  })

  test('Item#onMouseDown() with stroked item', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.strokeColor = 'red'
    const point = new Point(0, 0)
    item.onMouseDown = event => {
      equals(event.type, 'mousedown')
      equals(event.point, point)
      equals(event.target, item)
      equals(event.currentTarget, item)
      equals(event.delta, null)
      done()
    }
    triggerPointerEvent('pointerdown', point)
  })

  test('Item#onMouseDown() is not triggered when item is not filled', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.onMouseDown = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', new Point(5, 5))
    expect.assertions(0)
  })

  test('Item#onMouseDown() is not triggered when item is not visible', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.visible = false
    item.onMouseDown = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', new Point(5, 5))
    expect.assertions(0)
  })

  test('Item#onMouseDown() is not triggered when item is locked', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.locked = true
    item.onMouseDown = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', new Point(5, 5))
    expect.assertions(0)
  })

  test('Item#onMouseDown() is not triggered when another item is in front', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.clone()
    item.onMouseDown = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', new Point(5, 5))
    expect.assertions(0)
  })

  test('Item#onMouseDown() is not triggered if event target is document', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.onMouseDown = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', new Point(5, 5), document)
    expect.assertions(0)
  })

  test('Item#onMouseMove()', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    item.onMouseMove = event => {
      equals(event.type, 'mousemove')
      equals(event.point, point)
      equals(event.target, item)
      equals(event.currentTarget, item)
      equals(event.delta, null)
      done()
    }
    triggerPointerEvent('pointermove', point)
  })

  test('Item#onMouseMove() is not re-triggered if point is the same', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    0
    item.onMouseMove = () => {
      equals(true, true)
    }
    triggerPointerEvent('pointermove', point)
    triggerPointerEvent('pointermove', point)
    expect.assertions(1)
  })

  test('Item#onMouseUp()', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    item.onMouseUp = event => {
      equals(event.type, 'mouseup')
      equals(event.point, point)
      equals(event.target, item)
      equals(event.currentTarget, item)
      equals(event.delta, new Point(0, 0))
      done()
    }
    triggerPointerEvent('pointerdown', point)
    triggerPointerEvent('pointerup', point)
  })

  test('Item#onMouseUp() is only triggered after mouse down', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.onMouseUp = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerup', new Point(5, 5))
    expect.assertions(0)
  })

  test('Item#removeOnUp() / #removeOnDrag()', () => {
    // Moves are drags only for handlers of drags:
    const tool = new Tool({ onMouseDrag() {} })
    const up = Path.rectangle(new Point(0, 0), new Size(10))
    const drag = Path.rectangle(new Point(20, 0), new Size(10))
    up.removeOnUp()
    drag.removeOnDrag()
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointermove', new Point(6, 6))
    equals(drag.isInserted(), false)
    equals(up.isInserted(), true)
    triggerPointerEvent('pointerup', new Point(6, 6))
    equals(up.isInserted(), false)
    // Releasing the mouse without dragging forgets the items to remove on
    // drag:
    const stale = Path.rectangle(new Point(40, 0), new Size(10))
    stale.removeOnDrag()
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointerup', new Point(5, 5))
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointermove', new Point(6, 6))
    triggerPointerEvent('pointerup', new Point(6, 6))
    equals(stale.isInserted(), true)
    tool.remove()
  })

  test('Item#onClick()', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    item.onClick = event => {
      equals(event.type, 'click')
      equals(event.point, point)
      equals(event.target, item)
      equals(event.currentTarget, item)
      equals(event.delta, new Point(0, 0))
      done()
    }
    triggerPointerEvent('pointerdown', point)
    triggerPointerEvent('pointerup', point)
  })

  test('Item#onClick() is not triggered if up point is not on item', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.onClick = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointerup', new Point(15, 15))
    expect.assertions(0)
  })

  test('Item#onClick() is not triggered if down point is not on item', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.onClick = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', new Point(15, 15))
    triggerPointerEvent('pointerup', new Point(5, 5))
    expect.assertions(0)
  })

  test('Item#onDoubleClick()', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    item.onDoubleClick = event => {
      equals(event.type, 'doubleclick')
      equals(event.point, point)
      equals(event.target, item)
      equals(event.currentTarget, item)
      equals(event.delta, new Point(0, 0))
      done()
    }
    triggerPointerEvent('pointerdown', point)
    triggerPointerEvent('pointerup', point)
    triggerPointerEvent('pointerdown', point)
    triggerPointerEvent('pointerup', point)
  })

  test('Item#onDoubleClick() is not triggered if both clicks are not on same item', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.clone().translate(5)
    item.onDoubleClick = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointerup', new Point(5, 5))
    triggerPointerEvent('pointerdown', new Point(6, 6))
    triggerPointerEvent('pointerup', new Point(6, 6))
    expect.assertions(0)
  })

  test('Item#onDoubleClick() is not triggered if time between both clicks is too long', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    item.onDoubleClick = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', point)
    triggerPointerEvent('pointerup', point)
    setTimeout(() => {
      triggerPointerEvent('pointerdown', point)
      triggerPointerEvent('pointerup', point)
      done()
    }, 301)
    expect.assertions(0)
  })

  test('Item#onDoubleClick() is not triggered by a click after a dispatched one', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    item.onDoubleClick = () => {
      throw new Error('this should not be called')
    }
    // Dispatched and DOM events measure their times on the same clock:
    paper.view.dispatchMouseEvent('mousedown', point)
    paper.view.dispatchMouseEvent('mouseup', point)
    setTimeout(() => {
      triggerPointerEvent('pointerdown', point)
      triggerPointerEvent('pointerup', point)
      done()
    }, 301)
    expect.assertions(0)
  })

  test('Item#onDoubleClick() is not triggered if time between both mouse downs is too long (#1451)', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    item.onDoubleClick = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', point)
    setTimeout(() => {
      triggerPointerEvent('pointerup', point)
      triggerPointerEvent('pointerdown', point)
      triggerPointerEvent('pointerup', point)
      done()
    }, 301)
    expect.assertions(0)
  })

  test('Item#onDoubleClick() is triggered if the second mouse down is held long (#1451)', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    item.onDoubleClick = event => {
      equals(event.type, 'doubleclick')
      done()
    }
    triggerPointerEvent('pointerdown', point)
    triggerPointerEvent('pointerup', point)
    triggerPointerEvent('pointerdown', point)
    setTimeout(() => {
      triggerPointerEvent('pointerup', point)
    }, 301)
  })

  test('Item#onDoubleClick() is only triggered if both mouse downs are close (#1451)', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const types = []
    item.onClick = item.onDoubleClick = event => {
      types.push(event.type)
    }
    function click(x, y) {
      triggerPointerEvent('pointerdown', new Point(x, y))
      triggerPointerEvent('pointerup', new Point(x, y))
    }
    click(5, 5)
    click(8, 5) // 3 pixels away
    click(1, 1)
    click(3, 2) // sqrt(5) pixels away
    equals(types.join(), 'click,click,click,doubleclick')
  })

  test('Item#onDoubleClick() is not triggered again by a third click', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const types = []
    item.onClick = item.onDoubleClick = event => {
      types.push(event.type)
    }
    for (let i = 0; i < 4; i++) {
      triggerPointerEvent('pointerdown', new Point(5, 5))
      triggerPointerEvent('pointerup', new Point(5, 5))
    }
    equals(types.join(), 'click,doubleclick,click,doubleclick')
  })

  test('Item#onMouseEnter()', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point = new Point(5, 5)
    item.onMouseEnter = event => {
      equals(event.type, 'mouseenter')
      equals(event.point, point)
      equals(event.target, item)
      equals(event.currentTarget, item)
      equals(event.delta, null)
      done()
    }
    triggerPointerEvent('pointermove', point)
  })

  test('Item#onMouseEnter() is not triggered through covering elements (#992)', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const types = []
    item.onMouseEnter =
      item.onMouseLeave =
      item.onMouseMove =
        event => {
          types.push(event.type)
        }
    // An element such as a menu lies over the canvas, and gets the moves:
    const cover = document.createElement('div')
    document.body.appendChild(cover)
    triggerPointerEvent('pointermove', new Point(5, 5), cover)
    equals(types.join(), '', 'over the covering element')
    // Moving off it onto the canvas enters the item:
    triggerPointerEvent('pointermove', new Point(6, 6))
    equals(types.join(), 'mouseenter,mousemove', 'over the canvas')
    // Moving back onto the covering element leaves the canvas, and the item
    // with it, also at a point within the view:
    triggerPointerEvent('pointerleave', new Point(5, 5))
    equals(
      types.join(),
      'mouseenter,mousemove,mouseleave',
      'back over the covering element'
    )
    document.body.removeChild(cover)
  })

  test('Mouse events keep Key.modifiers in sync (#1140)', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const shift = []
    item.onMouseDown = item.onMouseUp = event => {
      shift.push(event.modifiers.shift)
    }
    // Shift was pressed while the page didn't have the focus, so no key event
    // told Paper.js about it, only the mouse events' flags:
    triggerPointerEvent('pointerdown', new Point(5, 5), null, {
      shiftKey: true
    })
    triggerPointerEvent('pointerup', new Point(5, 5), null, { shiftKey: true })
    equals(Key.modifiers.shift, true, 'pressed')
    // And released elsewhere:
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointerup', new Point(5, 5))
    equals(Key.modifiers.shift, false, 'released')
    equals(shift.join(), 'true,true,false,false')
  })

  test('Touches on empty canvas are left to the browser (#1930)', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.onMouseUp = () => {}
    // Browsers scroll the page with a touch unless its touchstart is
    // prevented, which follows its pointerdown:
    function touch(point) {
      const down = triggerPointerEvent('pointerdown', point)
      const start = new TouchEvent('touchstart', {
        bubbles: true,
        cancelable: true
      })
      paper.view.element.dispatchEvent(start)
      triggerPointerEvent('pointerup', point)
      return down.defaultPrevented + ' ' + start.defaultPrevented
    }

    // An item that responds to mouseup needs the press on it prevented, but
    // not one elsewhere, so the browser can scroll the page:
    equals(touch(new Point(5, 5)), 'true true', 'on the item')
    equals(touch(new Point(50, 50)), 'false false', 'on empty canvas')
    // A view that responds to mouseup needs it everywhere:
    paper.view.onMouseUp = () => {}
    equals(touch(new Point(50, 50)), 'true true', 'with a view handler')
  })

  test('Item#onMouseEnter() is only re-triggered after mouse leave', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.onMouseEnter = () => {
      equals(true, true)
    }
    // enter
    triggerPointerEvent('pointermove', new Point(5, 5))
    triggerPointerEvent('pointermove', new Point(6, 6))
    triggerPointerEvent('pointermove', new Point(7, 7))
    // leave
    triggerPointerEvent('pointermove', new Point(11, 11))
    // re-enter
    triggerPointerEvent('pointermove', new Point(10, 10))
    expect.assertions(2)
  })

  test('Item#onMouseLeave()', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point1 = new Point(5, 5)
    const point2 = new Point(15, 15)
    item.onMouseLeave = event => {
      equals(event.type, 'mouseleave')
      equals(event.point, point2)
      equals(event.target, item)
      equals(event.currentTarget, item)
      equals(event.delta, null)
      done()
    }
    triggerPointerEvent('pointermove', point1)
    triggerPointerEvent('pointermove', point2)
  })

  test('Item#onMouseLeave() when the pointer leaves the view', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point1 = new Point(5, 5)
    const point2 = new Point(-5, 5)
    item.onMouseLeave = event => {
      equals(event.type, 'mouseleave')
      equals(event.point, point2)
      equals(event.target, item)
      done()
    }
    triggerPointerEvent('pointermove', point1)
    triggerPointerEvent('pointerleave', point2)
  })

  test('Item#onMouseDrag()', assert => {
    const done = assert.async()
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const point1 = new Point(5, 5)
    const point2 = new Point(15, 15)
    item.onMouseDrag = event => {
      equals(event.type, 'mousedrag')
      equals(event.point, point2)
      equals(event.target, item)
      equals(event.currentTarget, item)
      equals(event.delta, new Point(10, 10))
      done()
    }
    triggerPointerEvent('pointerdown', point1)
    triggerPointerEvent('pointermove', point2)
  })

  test('Item#onMouseDrag() is not triggered after mouse up', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.onMouseDrag = () => {
      equals(true, true)
    }
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointermove', new Point(6, 6))
    triggerPointerEvent('pointerup', new Point(7, 7))
    triggerPointerEvent('pointermove', new Point(8, 8))
    expect.assertions(1)
  })

  test('Item#onMouseDrag() is not triggered if mouse down was on another item', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    const item2 = item.clone().translate(10)
    item2.onMouseDrag = () => {
      throw new Error('this should not be called')
    }
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointermove', new Point(11, 11))
    expect.assertions(0)
  })

  test('View#onMouseDrag() with a second touch (#1875)', () => {
    const events = []
    paper.view.onMouseDrag = paper.view.onMouseUp = event => {
      events.push(event.type + ' ' + event.point + ' ' + event.delta)
    }
    // Only the first touch is the primary pointer:
    const second = { pointerId: 2, isPrimary: false }
    triggerPointerEvent('pointerdown', new Point(10, 10))
    triggerPointerEvent('pointerdown', new Point(80, 80), null, second)
    // Moving the second touch doesn't drag:
    triggerPointerEvent('pointermove', new Point(90, 90), null, second)
    // Moving the first touch does:
    triggerPointerEvent('pointermove', new Point(20, 20))
    // Ending the second touch doesn't end the drag, ending the first does,
    // where it ended:
    triggerPointerEvent('pointerup', new Point(90, 90), null, second)
    triggerPointerEvent('pointerup', new Point(20, 20))
    equals(events, [
      'mousedrag { x: 20, y: 20 } { x: 10, y: 10 }',
      'mouseup { x: 20, y: 20 } { x: 10, y: 10 }'
    ])
  })

  test('View#onMouseUp() of a cancelled touch', () => {
    const events = []
    paper.view.onMouseUp = paper.view.onMouseLeave = event => {
      events.push(event.type + ' ' + event.point)
    }
    const touch = { pointerType: 'touch' }
    triggerPointerEvent('pointerdown', new Point(10, 10), null, touch)
    triggerPointerEvent('pointermove', new Point(20, 20), null, touch)
    // Browsers report no position for the pointer that they cancel, nor as
    // it leaves then:
    triggerPointerEvent('pointercancel', new Point(0, 0), null, touch)
    triggerPointerEvent('pointerleave', new Point(0, 0), null, touch)
    equals(events, ['mouseup { x: 20, y: 20 }', 'mouseleave { x: 20, y: 20 }'])
  })

  test('MouseEvent and ToolEvent with the details of the pointer (#1354)', () => {
    const tool = new Tool()
    const log = []
    paper.view.onMouseDown = tool.onMouseDown = event => {
      log.push(
        [event.button, event.buttons, event.pointerType, event.pressure].join(
          ' '
        )
      )
    }
    triggerPointerEvent('pointerdown', new Point(10, 10), null, {
      button: 0,
      buttons: 1,
      pointerType: 'pen',
      pressure: 0.25
    })
    triggerPointerEvent('pointerup', new Point(10, 10))
    equals(log, ['0 1 pen 0.25', '0 1 pen 0.25'])
    tool.remove()
  })

  test('ToolEvent#item of an item in a subclass of Group', () => {
    class Card extends Group {}
    registerClasses({ Card })
    const card = new Card([
      Path.rectangle({ point: [0, 0], size: [10, 10], fillColor: 'red' })
    ])
    const tool = new Tool()
    let item = null
    tool.onMouseDown = event => {
      item = event.item
    }
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointerup', new Point(5, 5))
    equals(item, card)
    tool.remove()
  })

  test('Tool#onMouseEnter() and #onMouseLeave() (#1462)', () => {
    const tool = new Tool()
    const log = []
    tool.onMouseEnter =
      tool.onMouseMove =
      tool.onMouseLeave =
        event => {
          log.push(`${event.type} ${event.point} ${event.delta}`)
        }
    triggerPointerEvent('pointermove', new Point(10, 10))
    triggerPointerEvent('pointermove', new Point(20, 20))
    triggerPointerEvent('pointerleave', new Point(-5, 20))
    triggerPointerEvent('pointermove', new Point(30, 20))
    // The tool enters before its first move, without a delta, and leaves
    // after its last one, with the deltas from the events before them:
    equals(log, [
      'mouseenter { x: 10, y: 10 } { x: 0, y: 0 }',
      'mousemove { x: 10, y: 10 } { x: 0, y: 0 }',
      'mousemove { x: 20, y: 20 } { x: 10, y: 10 }',
      'mousemove { x: -5, y: 20 } { x: -25, y: 0 }',
      'mouseleave { x: -5, y: 20 } { x: 0, y: 0 }',
      'mouseenter { x: 30, y: 20 } { x: 35, y: 0 }',
      'mousemove { x: 30, y: 20 } { x: 35, y: 0 }'
    ])
    tool.remove()
  })

  test('View#onMouseMove() of a locked pointer (#1802)', () => {
    const { element } = paper.view
    const events = []
    paper.view.onMouseMove = event => {
      events.push(event.point + ' ' + event.delta)
    }
    triggerPointerEvent('pointermove', new Point(10, 10))
    // Locking the pointer needs the user's consent, so stand in for the
    // document's report of it:
    Object.defineProperty(document, 'pointerLockElement', {
      configurable: true,
      get: () => element
    })
    // The locked pointer stays where it is, and reports its movement, which
    // may take it out of the view:
    const move = movement => {
      triggerPointerEvent('pointermove', new Point(10, 10), null, movement)
    }
    move({ movementX: 5, movementY: 0 })
    move({ movementX: 0, movementY: 0 })
    move({ movementX: -40, movementY: 20 })
    delete document.pointerLockElement
    equals(events, [
      '{ x: 10, y: 10 } null',
      '{ x: 15, y: 10 } { x: 5, y: 0 }',
      '{ x: -25, y: 30 } { x: -40, y: 20 }'
    ])
  })

  test('Canvas with input="off" (#1491)', () => {
    const canvas = document.createElement('canvas')
    canvas.setAttribute('input', 'off')
    document.body.appendChild(canvas)
    const project = new Project(canvas)
    const { view } = project
    const item = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: 'red'
    })
    const types = []
    item.onMouseDown = view.onMouseDown = event => {
      types.push(event.type)
    }
    // The pointer reaches no handler, but the host's events do:
    triggerPointerEvent('pointerdown', new Point(5, 5), canvas)
    triggerPointerEvent('pointerup', new Point(5, 5), canvas)
    equals(types.join(), '', 'pointer events')
    view.dispatchMouseEvent('mousedown', [5, 5])
    view.dispatchMouseEvent('mouseup', [5, 5])
    equals(types.join(), 'mousedown,mousedown', 'dispatched events')
    project.remove()
    document.body.removeChild(canvas)
  })

  test('View#onMouseEnter() is only triggered as the pointer enters', () => {
    const types = []
    paper.view.onMouseEnter = paper.view.onMouseLeave = event => {
      types.push(event.type)
    }
    // Not again after presses and releases:
    triggerPointerEvent('pointermove', new Point(10, 10))
    triggerPointerEvent('pointerdown', new Point(10, 10))
    triggerPointerEvent('pointermove', new Point(20, 20))
    triggerPointerEvent('pointerup', new Point(20, 20))
    triggerPointerEvent('pointermove', new Point(30, 30))
    triggerPointerEvent('pointerleave', new Point(-5, 30))
    equals(types.join(), 'mouseenter,mouseleave')
  })

  test('Item#onMouseDown() after moving it from a removed group to a new group (#1791)', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    let count = 0
    item.onMouseDown = () => {
      count++
    }
    const group = new Group(item)
    group.remove()
    new Group(item)
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointerup', new Point(5, 5))
    equals(count, 1)
  })

  test('Item#onMouseDown() after removing it from a removed group (#2079)', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    let count = 0
    item.onMouseDown = () => {
      count++
    }
    const group = new Group(item)
    group.remove()
    item.remove()
    paper.project.activeLayer.addChild(item)
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointerup', new Point(5, 5))
    equals(count, 1)
  })

  test('Item#onMouseDown() after removing the handler of an item in a removed group (#2079)', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(10))
    item.fillColor = 'red'
    item.onMouseDown = () => {
      throw new Error('this should not be called')
    }
    const group = new Group(item)
    group.remove()
    item.onMouseDown = null
    const item2 = Path.rectangle(new Point(0, 0), new Size(10))
    item2.fillColor = 'red'
    let count = 0
    item2.onMouseDown = () => {
      count++
    }
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointerup', new Point(5, 5))
    equals(count, 1)
  })

  test('Item#onMouseDown() after moving another item to another project', () => {
    const item1 = Path.rectangle(new Point(0, 0), new Size(10)),
      item2 = Path.rectangle(new Point(20, 20), new Size(10))
    item1.fillColor = item2.fillColor = 'red'
    let count1 = 0,
      count2 = 0
    item1.onMouseDown = () => {
      count1++
    }
    item2.onMouseDown = () => {
      count2++
    }
    const project1 = paper.project,
      project2 = new Project(new Size(100, 100))
    project2.activeLayer.addChild(item2)
    project1.activate()
    triggerPointerEvent('pointerdown', new Point(5, 5))
    triggerPointerEvent('pointerup', new Point(5, 5))
    triggerPointerEvent('pointerdown', new Point(25, 25), project2.view.element)
    triggerPointerEvent('pointerup', new Point(25, 25))
    project2.remove()
    equals(count1, 1, 'item1 in project1')
    equals(count2, 1, 'item2 in project2')
  })

  test('Item#onMouseDown() is counted once for inserted items', () => {
    // There's no public way to observe a surplus of counted handlers, so we
    // check the view's internal counters.
    function getCount() {
      return paper.view._input.itemEvents.native.mousedown || 0
    }

    const item = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      insert: false
    })
    item.onMouseDown = () => {}
    equals(getCount, 0)
    paper.project.activeLayer.addChild(item)
    equals(getCount, 1)
    item.remove()
    equals(getCount, 0)
    const layer = new Layer(item)
    equals(getCount, 1)
    layer.remove()
    equals(getCount, 0)
  })

  //
  // Key
  //
  const getKeyEvents = triggerKeyEvents => {
    // Key events are only emitted on views that are visible in the DOM.
    const { element } = paper.view,
      tool = new Tool(),
      events = []
    element.style.position = 'fixed'
    element.style.top = element.style.left = 0
    document.body.appendChild(element)
    tool.onKeyDown = tool.onKeyUp = event => {
      events.push(
        event.type +
        ' ' +
        event.key +
        (event.character ? ' ' + JSON.stringify(event.character) : '') +
        (event.modifiers.control ? ' +control' : '') +
        (event.modifiers.alt ? ' +alt' : '') +
        (event.modifiers.meta ? ' +meta' : '')
      )
    }
    triggerKeyEvents()
    tool.remove()
    document.body.removeChild(element)
    return events
  }

  test('Key events with control, alt and meta (#1997, #1871)', () => {
    for (const name of ['control', 'alt', 'meta']) {
      const modifierKey = name[0].toUpperCase() + name.slice(1),
        modifiers = {}
      modifiers[name === 'control' ? 'ctrlKey' : name + 'Key'] = true
      equals(
        getKeyEvents(() => {
          triggerKeyEvent('keydown', modifierKey, modifiers)
          triggerKeyEvent('keydown', 'a', modifiers)
          triggerKeyEvent('keyup', 'a', modifiers)
          triggerKeyEvent('keyup', modifierKey)
        }).join(', '),
        [
          'keydown ' + name + ' +' + name,
          'keydown a "a" +' + name,
          'keyup a "a" +' + name,
          'keyup ' + name
        ].join(', '),
        name
      )
    }
  })

  test('Key events for space released while holding alt on macOS (#1801)', () => {
    // macOS turns space into a non-breaking space while alt is pressed:
    equals(
      getKeyEvents(() => {
        triggerKeyEvent('keydown', ' ')
        triggerKeyEvent('keydown', 'Alt', { altKey: true })
        triggerKeyEvent('keyup', '\xA0', { altKey: true })
        triggerKeyEvent('keyup', 'Alt')
      }).join(', '),
      [
        'keydown space " "',
        'keydown alt +alt',
        'keyup space " " +alt',
        'keyup alt'
      ].join(', ')
    )
    equals(Key.modifiers.space, false, 'Key.modifiers.space')
    equals(Key.isDown('space'), false, `Key.isDown('space')`)
  })

  test('Key events are released when the window loses focus', () => {
    equals(
      getKeyEvents(() => {
        triggerKeyEvent('keydown', 'a')
        window.dispatchEvent(new window.FocusEvent('blur'))
      }).join(', '),
      'keydown a "a", keyup a "a"'
    )
    equals(Key.isDown('a'), false)
  })

  test('Key events are released with meta on macOS', () => {
    // macOS sends no keyup for keys released while meta is down, so they're
    // released after meta. Simulate it in any browser:
    const { agent } = paper
    const { mac } = agent
    agent.mac = true
    equals(
      getKeyEvents(() => {
        triggerKeyEvent('keydown', 'Meta', { metaKey: true })
        triggerKeyEvent('keydown', 'a', { metaKey: true })
        triggerKeyEvent('keyup', 'Meta')
      }).join(', '),
      'keydown meta +meta, keydown a "a" +meta, keyup a "a", keyup meta'
    )
    agent.mac = mac
  })

  test('Key events take their characters from keydown, without keypress', () => {
    equals(
      getKeyEvents(() => {
        triggerKeyEvent('keydown', 'a')
        triggerKeyEvent('keyup', 'a')
        triggerKeyEvent('keydown', 'Shift', { shiftKey: true })
        triggerKeyEvent('keydown', 'A', { shiftKey: true })
        triggerKeyEvent('keyup', 'A', { shiftKey: true })
        triggerKeyEvent('keyup', 'Shift')
        triggerKeyEvent('keydown', 'Control', { ctrlKey: true })
        triggerKeyEvent('keydown', 'a', { ctrlKey: true })
        triggerKeyEvent('keyup', 'a', { ctrlKey: true })
        triggerKeyEvent('keyup', 'Control')
      }).join(', '),
      [
        'keydown a "a"',
        'keyup a "a"',
        'keydown shift',
        'keydown a "A"',
        'keyup a "A"',
        'keyup shift',
        'keydown control +control',
        'keydown a "a" +control',
        'keyup a "a" +control',
        'keyup control'
      ].join(', ')
    )
  })

  const getViewKeyEvents = triggerKeyEvents => {
    // Insert a second view next to the one of the current project, both
    // visible, and log the key events that each of them receives.
    const view1 = paper.view,
      project2 = new Project(new Size(100, 100)),
      view2 = project2.view,
      events = []
    currentProject.activate()
    ;[view1, view2].forEach((view, index) => {
      const { element } = view,
        name = 'view' + (index + 1)
      element.style.position = 'fixed'
      element.style.top = element.style.left = 0
      document.body.appendChild(element)
      view.onKeyDown = view.onKeyUp = event => {
        events.push(name + ' ' + event.type + ' ' + event.key)
      }
    })
    triggerKeyEvents(view1, view2)
    document.body.removeChild(view1.element)
    document.body.removeChild(view2.element)
    project2.remove()
    return events.join(', ')
  }

  test('Key events reach the focused view when several are visible', () => {
    equals(
      getViewKeyEvents(() => {
        triggerKeyEvent('keydown', 'a')
        triggerKeyEvent('keyup', 'a')
      }),
      'view1 keydown a, view1 keyup a'
    )
  })

  test('Key events reach a newly visible view when the focused one is hidden (#1953)', () => {
    equals(
      getViewKeyEvents(view1 => {
        view1.element.style.display = 'none'
        triggerKeyEvent('keydown', 'a')
        triggerKeyEvent('keyup', 'a')
      }),
      'view2 keydown a, view2 keyup a'
    )
  })

  //
  // Tool
  //
  test('ToolEvent#count can be set', () => {
    const tool = new Tool(),
      counts = []
    tool.onMouseDrag = event => {
      counts.push(event.count)
      if (event.count === 1) {
        event.count = 10
      }
    }
    triggerPointerEvent('pointerdown', new Point(0, 0))
    triggerPointerEvent('pointermove', new Point(5, 5))
    triggerPointerEvent('pointermove', new Point(6, 6))
    triggerPointerEvent('pointermove', new Point(7, 7))
    triggerPointerEvent('pointerup', new Point(7, 7))
    tool.remove()
    equals(counts.join(), '0,1,11')
  })

  test('Tool#cursor shows on the view while the tool is active', () => {
    const { style } = paper.view.element
    const tool = new Tool()
    tool.activate()
    tool.cursor = 'crosshair'
    equals(style.cursor, 'crosshair')
    const other = new Tool({ cursor: 'move' })
    equals(style.cursor, 'crosshair', 'set on an inactive tool')
    other.activate()
    equals(style.cursor, 'move', 'other tool activated')
    other.cursor = null
    equals(style.cursor, '', 'cleared')
    tool.activate()
    equals(style.cursor, 'crosshair', 'activated again')
    tool.remove()
    equals(style.cursor, '', 'removed')
    other.remove()
  })

  if (!isNodeContext) {
    // Hosts show their own cursors for the names that CSS doesn't know:
    test('Tool#cursor keeps names that CSS does not know', () => {
      const { style } = paper.view.element
      const tool = new Tool()
      tool.activate()
      tool.cursor = 'move'
      tool.cursor = 'pen-add'
      equals(tool.cursor, 'pen-add')
      equals(style.cursor, '', 'not shown')
      tool.remove()
    })
  }

  if (!isNodeContext) {
    test('Tool#onDraw draws into an overlay over the view', () => {
      // A canvas with padding and border, in a positioned container:
      const container = document.createElement('div')
      container.style.cssText = 'position: relative; margin: 7px'
      const element = document.createElement('canvas')
      element.style.cssText = 'padding: 5px; border: 3px solid black'
      element.width = element.height = 100
      container.append(document.createElement('br'), element)
      document.body.append(container)
      const project = new Project(element)
      const { view } = project
      Path.rectangle({ point: [0, 0], size: [20, 20], fillColor: 'red' })
      view.zoom = 2
      view.center = [0, 0]
      view.update()
      const tool = new Tool()
      tool.activate()
      let calls = 0
      const matrices = []
      tool.onDraw = event => {
        calls++
        matrices.push(event.matrix)
        event.context.fillStyle = 'blue'
        event.context.fillRect(0, 0, 10, 10)
      }
      tool.draw()
      view.update()
      const overlay = element.nextElementSibling
      equals(overlay?.tagName, 'CANVAS', 'the overlay')
      equals(calls, 1, 'drawn when asked')
      equals(
        matrices[0].transform([10, 20]),
        view.projectToView([10, 20]),
        'event.matrix'
      )
      const { pixelRatio } = view
      const getPixel = (canvas, x, y) => [
        ...canvas
          .getContext('2d')
          .getImageData(x * pixelRatio, y * pixelRatio, 1, 1).data
      ]
      equals(getPixel(overlay, 5, 5), [0, 0, 255, 255], 'in view pixels')
      equals(getPixel(overlay, 15, 15), [0, 0, 0, 0], 'only there')
      // The overlay covers the view's content box:
      const bounds = element.getBoundingClientRect()
      const { left, top, width, height } = overlay.getBoundingClientRect()
      equals(
        [left - bounds.left, top - bounds.top, width, height],
        [8, 8, 100, 100],
        'over the view'
      )
      view.update()
      equals(calls, 1, 'not again without changes')
      view.translate(1, 0)
      view.update()
      equals(calls, 2, 'again after a change')
      tool.onDraw = null
      view.update()
      equals(element.nextElementSibling === overlay, false, 'gone without')
      let x = 0
      tool.onDraw = event => {
        calls++
        event.context.fillStyle = 'blue'
        event.context.fillRect(x, 0, 10, 10)
      }
      view.update()
      equals(calls, 3, 'drawn when the handler is set')
      const next = element.nextElementSibling
      x = 20
      tool.draw()
      view.update()
      equals(getPixel(next, 5, 5), [0, 0, 0, 0], 'cleared before drawing')
      equals(getPixel(next, 25, 5), [0, 0, 255, 255], 'drawn again')
      tool.remove()
      view.update()
      equals(element.nextElementSibling === next, false, 'removed')
      project.remove()
      container.remove()
    })
  }

  test('pointerleave after clicking keeps focus on the clicked view', () => {
    const view1 = paper.view
    const project2 = new Project(new Size(100, 100))
    const view2 = project2.view
    const keys = []
    currentProject.activate()
    ;[view1, view2].forEach((view, index) => {
      const { element } = view
      element.style.position = 'fixed'
      element.style.top = element.style.left = 0
      document.body.appendChild(element)
      view.onKeyDown = event => keys.push(`view${index + 1} ${event.key}`)
    })
    triggerPointerEvent('pointermove', new Point(10, 10), view2.element)
    triggerPointerEvent('pointerdown', new Point(10, 10), view2.element)
    triggerPointerEvent('pointerup', new Point(10, 10), view2.element)
    triggerPointerEvent('pointerleave', new Point(-5, 10), view2.element)
    triggerKeyEvent('keydown', 'a')
    triggerKeyEvent('keyup', 'a')
    equals(keys.join(), 'view2 a')
    document.body.removeChild(view1.element)
    document.body.removeChild(view2.element)
    project2.remove()
  })

  test('removing the focused view restores focus to a remaining view', () => {
    const view1 = paper.view
    const project2 = new Project(new Size(100, 100))
    const view2 = project2.view
    const keys = []
    currentProject.activate()
    ;[view1, view2].forEach((view, index) => {
      const { element } = view
      element.style.position = 'fixed'
      element.style.top = element.style.left = 0
      document.body.appendChild(element)
      view.onKeyDown = event => keys.push(`view${index + 1} ${event.key}`)
    })
    triggerPointerEvent('pointermove', new Point(10, 10), view2.element)
    triggerPointerEvent('pointerdown', new Point(10, 10), view2.element)
    triggerPointerEvent('pointerup', new Point(10, 10), view2.element)
    document.body.removeChild(view2.element)
    project2.remove()
    triggerKeyEvent('keydown', 'b')
    triggerKeyEvent('keyup', 'b')
    equals(keys.join(), 'view1 b')
    document.body.removeChild(view1.element)
  })

  test('Meta auto-repeat still releases previously pressed keys', () => {
    const { agent } = paper
    const { mac } = agent
    agent.mac = true
    try {
      triggerKeyEvent('keydown', 'Meta', { metaKey: true })
      triggerKeyEvent('keydown', 'a', { metaKey: true })
      triggerKeyEvent('keydown', 'Meta', { metaKey: true, repeat: true })
      equals(Key.isDown('a'), true)
      triggerKeyEvent('keyup', 'Meta')
      equals(Key.isDown('a'), false)
    } finally {
      agent.mac = mac
    }
  })
})
