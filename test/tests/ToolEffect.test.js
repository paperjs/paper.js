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

import { describe, expect, onTestFinished } from 'vitest'
import paper, {
  CompoundPath,
  Key,
  Path,
  Point,
  Project,
  Tool,
  ToolEffect
} from 'paper'
import { equals, test } from '../helpers.js'

describe('ToolEffect', () => {
  // The events that the tools of the effects receive:
  let events = []

  // Define an effect that records the events of its tool and draws a dot at
  // each drag, and remove it again after the test:
  function defineEffect(props = {}) {
    const effect = new ToolEffect({
      type: 'recording',
      parameters: { size: { value: 2 } },
      tool: {
        onMouseDown(event) {
          events.push(event)
        },
        onMouseDrag(event) {
          events.push(event)
          Path.circle({
            center: event.point,
            radius: event.effect.size * event.random(),
            fillColor: 'black'
          })
        },
        onMouseUp(event) {
          events.push(event)
        }
      },
      ...props
    })
    onTestFinished(() => effect.remove())
    events = []
    return effect
  }

  function createLine(length, parameters, type = 'recording') {
    return new Path({
      segments: [[0, 0], [length, 0]],
      strokeColor: 'black',
      effects: [{ type, parameters }]
    })
  }

  const getDrags = () => events.filter(event => event.type === 'mousedrag')

  test('The tool draws along the path, outside of the document', () => {
    defineEffect()
    const path = createLine(100, { acceleration: Infinity })
    const { project } = paper
    const projects = paper.projects.slice()
    const tools = paper.tools.slice()
    let activations = 0
    const count = () => activations++
    Project.on({ activate: count, deactivate: count })
    onTestFinished(() => Project.off({ activate: count, deactivate: count }))
    const output = path.getEffectOutput()
    equals(events[0].type, 'mousedown')
    equals(events[0].point, path.firstSegment.point)
    const last = events.at(-1)
    equals([last.type, last.point], ['mouseup', path.lastSegment.point])
    equals(
      [last.path !== path, last.path.pathData],
      [true, path.pathData],
      'the art'
    )
    equals(output.children.length, getDrags().length, 'a dot per drag')
    equals(project.activeLayer.children.length, 1, 'only the path')
    equals(paper.project === project, true, 'the active project')
    equals([paper.projects, paper.tools], [projects, tools], 'the lists')
    equals(activations, 0, 'no activations')
  })

  test('The hand moves at its speed, every frame', () => {
    defineEffect()
    createLine(100, { speed: 600, acceleration: Infinity }).getEffectOutput()
    // 600 points per second are 10 points per frame:
    const drags = getDrags()
    equals(drags.length, 10)
    equals(drags[0].delta.length, 10, null, { tolerance: 1e-6 })
    equals(drags[0].velocity.length, 600, null, { tolerance: 1e-3 })
  })

  test('The hand accelerates from rest and slows down in turns', () => {
    defineEffect()
    createLine(300, { speed: 600, acceleration: 3000 }).getEffectOutput()
    const deltas = getDrags().map(event => event.delta.length)
    equals(deltas[0] < deltas[5], true, 'accelerating')
    equals(deltas.at(-2) < deltas[5], true, 'braking')
    // A turn of radius 20 is taken at √(20 · 2000) = 200 points per second:
    events = []
    Path.arc({
      from: [0, 0],
      through: [20, 20],
      to: [40, 0],
      effects: [
        {
          type: 'recording',
          parameters: { speed: 600, acceleration: Infinity }
        }
      ]
    }).getEffectOutput()
    equals(getDrags()[1].delta.length * 60, 200, null, { tolerance: 1 })
  })

  test('The hand stops at corners', () => {
    defineEffect()
    new Path({
      segments: [[0, 0], [200, 0], [200, 200]],
      effects: [{ type: 'recording', parameters: { speed: 600 } }]
    }).getEffectOutput()
    const drags = getDrags()
    const corner = drags.findIndex(event => event.point.y > 0)
    const deltas = drags.map(event => event.delta.length)
    equals(deltas[corner - 1] < deltas[corner - 10] / 4, true, 'braking')
    equals(deltas[corner] < deltas[corner + 10] / 4, true, 'starting again')
  })

  test('Paths no longer than a step end', () => {
    defineEffect()
    createLine(1).getEffectOutput()
    equals(events.map(event => event.type).at(-1), 'mouseup')
    events = []
    createLine(0).getEffectOutput()
    equals(events.length > 0, true, 'without length')
    events = []
    new Path({ effects: [{ type: 'recording' }] }).getEffectOutput()
    equals(events.length, 0, 'without curves')
  })

  test('The hand has to move', () => {
    defineEffect()
    for (const name of ['speed', 'grip', 'acceleration']) {
      expect(() => createLine(100, { [name]: 0 }).getEffectOutput()).toThrow(
        `Invalid ${name}: '0'.`
      )
    }
  })

  test('event.random() returns the same numbers each time', () => {
    defineEffect()
    const path = createLine(100)
    const output = path.getEffectOutput().exportJSON()
    const { random } = Math
    path.effects[0].size = 3
    path.effects[0].size = 2
    equals(path.getEffectOutput().exportJSON(), output)
    equals(Math.random === random, true, 'Math.random() is left alone')
    path.effects[0].seed = 2
    equals(path.getEffectOutput().exportJSON() !== output, true, 'the seed')
  })

  test('Each path of compound paths is drawn on its own', () => {
    defineEffect()
    const getDownPaths = () =>
      events
        .filter(event => event.type === 'mousedown')
        .map(event => event.path)
    new CompoundPath({
      children: [
        new Path({ segments: [[0, 0], [100, 0]] }),
        new Path({ segments: [[0, 50], [100, 50]] })
      ],
      effects: [{ type: 'recording' }]
    }).getEffectOutput()
    const [first, second] = getDownPaths()
    equals([first.firstSegment.point.y, second.firstSegment.point.y], [0, 50])
    // The hand lifts after the first path and starts the second one later:
    const up = events.find(event => event.type === 'mouseup')
    const down = events.findLast(event => event.type === 'mousedown')
    equals(down.time >= up.time && down.elapsed >= 0, true, 'time goes on')
  })

  test('The events have no keyboard modifiers', () => {
    defineEffect()
    Key.modifiers.shift = true
    onTestFinished(() => (Key.modifiers.shift = false))
    createLine(100).getEffectOutput()
    equals(
      events.some(event => event.modifiers.shift),
      false
    )
  })

  test('Effects draw with copies of existing tools', () => {
    const received = []
    const tool = new Tool({
      minDistance: 20,
      onMouseDrag(event) {
        received.push(event)
      }
    })
    onTestFinished(() => tool.remove())
    const effect = defineEffect({ type: 'existing', tool })
    equals(effect.tool === tool, true)
    equals(effect.parameters.speed.value, 300)
    // The effect applies while the user drags with the tool:
    tool.activate()
    paper.view.dispatchMouseEvent('mousedown', [10, 10])
    paper.view.dispatchMouseEvent('mousemove', [40, 10])
    const start = received.length
    const tools = paper.tools.slice()
    createLine(100, null, 'existing').getEffectOutput()
    const points = received.slice(start).map(event => event.point)
    const gaps = points.slice(1).map((point, i) => point.x - points[i].x)
    equals(gaps.length > 2 && Math.min(...gaps) >= 20, true, 'its distances')
    paper.view.dispatchMouseEvent('mousemove', [70, 10])
    const { downPoint, lastPoint, count } = received.at(-1)
    equals(
      [downPoint, lastPoint, count],
      [new Point(10, 10), new Point(40, 10), 1],
      'its drag'
    )
    equals(paper.tools, tools, 'the tools')
    equals(tool.isActive(), true, 'still active')
    paper.view.dispatchMouseEvent('mouseup', [70, 10])
  })
})
