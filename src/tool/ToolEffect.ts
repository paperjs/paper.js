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

import {
  Effect,
  Group,
  KeyModifiers,
  Path,
  Project,
  Tool,
  createEvent,
  getScope,
  registerClasses
} from '../internal.ts'
import type { EffectEvent, EffectProps } from '../item/Effect.ts'
import type { EffectInstance } from '../item/EffectInstance.ts'
import type { Item } from '../item/Item.ts'
import type { ToolEvent, ToolEventType } from './ToolEvent.ts'
import type { ToolProps } from './Tool.ts'

/**
 * The events that the tool of a {@link ToolEffect} receives: tool events
 * with the `path` that the hand draws along, the `effect` instance with its
 * parameters, and `random()`, which returns the same random numbers each time
 * the effect applies. They have no keyboard modifiers.
 */
export type ToolEffectEvent = ToolEvent & {
  path: Path
  effect: EffectInstance
  random: () => number
}

type ToolEffectProps = Omit<EffectProps, 'onApply'> & {
  tool: Tool | ToolProps
}

const { abs, ceil, imul, max, min, round, sqrt } = Math

/**
 * An effect that draws the paths that it gets with a mouse tool, as if drawn
 * by hand along them, so that tools written for the mouse become brushes.
 * The tool receives the mouse events of a hand that moves at most at its
 * `speed`, slows down in turns as a car does with its `grip`, stops at
 * corners, and changes its speed with its `acceleration`, see
 * {@link #constructor(props)}. What the tool draws is the output. Its events
 * also have the `path` that the hand draws along, the `effect` instance with
 * its parameters, and `random()`, see {@link ToolEffectEvent}.
 *
 * The tool itself never receives these events: each time the effect applies,
 * a copy of it draws into a project of its own, so that what it creates
 * doesn't land in the document, and neither the scope's projects nor its
 * tools change.
 *
 * @example
 * // Draws a circle at every step of the hand:
 * new ToolEffect({
 *     type: 'dots',
 *     tool: {
 *         minDistance: 10,
 *         onMouseDrag: function(event) {
 *             Path.circle({
 *                 center: event.point,
 *                 radius: event.delta.length * event.random() / 2,
 *                 fillColor: event.path.strokeColor
 *             });
 *         }
 *     }
 * });
 * path.addEffect({ type: 'dots' });
 */
export class ToolEffect extends Effect {
  static {
    registerClasses({ ToolEffect: this })
  }

  #tool: Tool | ToolProps

  /**
   * Creates a tool effect and registers it under its type, as
   * {@link Effect} does, with the `tool` that draws it. The effect declares
   * the parameters of the hand in addition to its own: `speed`, the fastest
   * the hand moves in points per second (`300`); `grip`, how fast it takes
   * turns: in a turn of radius r, it moves at most at the square root of r
   * times the grip (`2000`); `acceleration`, how fast it changes its speed
   * in points per second squared (`3000`), where `Infinity` starts and stops
   * it in motion; and `seed`, the seed of the numbers that `event.random()`
   * returns (`1`).
   *
   * @param props the properties of {@link Effect} without `onApply`, and the
   *     `tool`, or a plain object with its handlers and distances
   */
  constructor({ tool, parameters, ...props }: ToolEffectProps) {
    super({
      ...props,
      parameters: {
        speed: { label: 'Speed', type: 'number', value: 300 },
        grip: { label: 'Grip', type: 'number', value: 2000 },
        acceleration: { label: 'Acceleration', type: 'number', value: 3000 },
        seed: { label: 'Seed', type: 'number', value: 1 },
        ...parameters
      },
      onApply(this: EffectInstance | Effect, event: EffectEvent) {
        return applyTool(this as EffectInstance, event.art)
      }
    })
    this.#tool = tool
  }

  /**
   * The tool that draws the effect, or the plain object with its handlers
   * and distances.
   */
  get tool(): Tool | ToolProps {
    return this.#tool
  }
}

// Draws the paths in the art with a copy of the effect's tool, in a project
// of its own that the scope doesn't switch to, and returns what it drew:
function applyTool(instance: EffectInstance, art: Item): Item {
  const effect = instance.effect as ToolEffect
  const { speed, grip, acceleration, seed } = instance.parameters as Record<
    string,
    number
  >
  // The hand has to move to get anywhere:
  for (const [name, value] of Object.entries({ speed, grip, acceleration })) {
    if (!(value > 0)) {
      throw new Error(`Invalid ${name}: '${value}'.`)
    }
  }
  const tool = copyTool(effect.tool)
  const scope = getScope()
  const { project } = scope
  const scratch = new Project(null, { activate: false })
  // Nothing draws it, and its view is removed before any frame:
  scratch.view.autoUpdate = false
  if (project) {
    scratch.currentStyle = project.currentStyle
  }
  const paths = (
    art instanceof Path ? [art] : (art.getItems({ class: Path }) as Path[])
  ).filter(path => path.curves.length)
  // Draw into the project without activating it, and remove it again also
  // when a handler throws:
  try {
    scope.project = scratch
    let time = 0
    for (const [index, path] of paths.entries()) {
      time = drawPath(
        tool,
        path,
        time,
        {
          path,
          effect: instance,
          random: createRandom(seed + imul(index, 0x9e3779b9)),
          modifiers: new KeyModifiers()
        },
        { speed, grip, acceleration }
      )
    }
    return new Group({
      children: scratch.layers.flatMap(layer => layer.removeChildren() ?? []),
      insert: false
    })
  } finally {
    scope.project = project
    scratch.remove()
  }
}

// Returns a tool outside of the scope with the handlers and distances of the
// tool, for the events of the hand, which then leave the tool's own state
// alone, e.g. while the user draws with it:
function copyTool(tool: Tool | ToolProps): Tool {
  if (tool instanceof Tool) {
    const copy = new Tool({
      minDistance: tool.minDistance,
      maxDistance: tool.maxDistance,
      insert: false
    })
    for (const type of ['mousedown', 'mousedrag', 'mousemove', 'mouseup']) {
      for (const handler of tool._getHandlers(type)) {
        copy.on(type, handler)
      }
    }
    return copy
  } else {
    return new Tool({ ...tool, insert: false })
  }
}

// Sends the tool the mouse events of a hand drawing the path, at 60 frames
// per second from the time, and returns the time when it lifts the hand:
function drawPath(
  tool: Tool,
  path: Path,
  start: number,
  props: object,
  hand: { speed: number; grip: number; acceleration: number }
): number {
  const { speed, grip, acceleration } = hand
  const { length } = path
  const frame = 1 / 60
  const count = max(1, ceil(length / 2))
  const step = length / count

  // The speeds at the steps: as a car in a turn of radius r, v = √(μ · r · g):
  const speeds: number[] = []
  for (let i = 0; i <= count; i++) {
    const curvature = abs(path.getCurvatureAt(i * step) || 0)
    speeds.push(curvature ? min(speed, sqrt(grip / curvature)) : speed)
  }
  // Corners are turns without a radius, where the hand stops:
  let offset = 0
  for (const curve of path.curves) {
    const { next } = curve
    offset += curve.length
    const tangent1 = curve.getTangentAtTime(1)
    const tangent2 = next?.getTangentAtTime(0)
    if (
      tangent1 &&
      tangent2 &&
      !tangent1.isZero() &&
      !tangent2.isZero() &&
      (!tangent1.isCollinear(tangent2) || tangent1.dot(tangent2) < 0)
    ) {
      speeds[min(count, round(offset / step))] = 0
    }
  }
  // Without a limit to the acceleration, it starts and stops in motion:
  if (acceleration < Infinity) {
    speeds[0] = speeds[count] = 0
    // Limit the speeds by how fast the hand reaches and leaves them, from the
    // start on and from the end back:
    const accelerate = (from: number, to: number, direction: number) => {
      for (let i = from; i !== to; i += direction) {
        const j = i + direction
        speeds[j] = min(
          speeds[j],
          sqrt(speeds[i] ** 2 + 2 * acceleration * step)
        )
      }
    }
    accelerate(0, count, 1)
    accelerate(count, 0, -1)
  }
  // The times at the steps, from the average speeds between them. Between
  // two stops, the hand speeds up for half the step and slows down again:
  const times = [start]
  for (let i = 1; i <= count; i++) {
    const average = (speeds[i - 1] + speeds[i]) / 2
    times.push(
      times[i - 1] + (average ? step / average : 2 * sqrt(step / acceleration))
    )
  }
  const end = times[count]

  const emit = (type: ToolEventType, time: number, offset: number) => {
    const event = createEvent(
      type === 'mousedrag' ? 'mousemove' : type,
      { time, buttons: type === 'mouseup' ? 0 : 1 },
      tool.view
    )
    tool._handleMouseEvent(
      type,
      event,
      path.getPointAt(min(offset, length))!,
      props
    )
  }

  emit('mousedown', start, 0)
  // The positions of the hand at each frame, between the steps:
  for (let n = 1, i = 1; start + n * frame < end; n++) {
    const time = start + n * frame
    while (i < count && times[i] < time) {
      i++
    }
    const t0 = times[i - 1]
    const t1 = times[i]
    const fraction = t1 > t0 ? min((time - t0) / (t1 - t0), 1) : 1
    emit('mousedrag', time, (i - 1 + fraction) * step)
  }
  emit('mousedrag', end, length)
  emit('mouseup', end, length)
  return end
}

// Returns a function that returns numbers in [0, 1), the same ones for the
// same seed (mulberry32):
function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = imul(state ^ (state >>> 15), state | 1)
    value ^= value + imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}
