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

import { describe, onTestFinished } from 'vitest'
import paper, {
  Color,
  CompoundPath,
  Effect,
  EffectInstance,
  Group,
  Path,
  Point,
  Project,
  Rectangle,
  Shape,
  SymbolDefinition
} from 'paper'
import { equals, test } from '../helpers.js'

describe('Effect', () => {
  function createSquare() {
    return Path.rectangle({
      point: [20, 20],
      size: [40, 40],
      fillColor: 'red'
    })
  }

  // Read the color of the view's pixel at x, y in view coordinates:
  function getViewPixel(x, y) {
    const { pixelRatio, element } = paper.view
    const { data } = element
      .getContext('2d')
      .getImageData(x * pixelRatio, y * pixelRatio, 1, 1)
    return new Color(data[0] / 255, data[1] / 255, data[2] / 255, data[3] / 255)
  }

  // Define an effect for the test, and remove it again after it:
  function defineEffect(props) {
    const effect = new Effect(props)
    onTestFinished(() => effect.remove())
    return effect
  }

  test('Item#effects can be set to its own changed list', () => {
    const path = createSquare()
    const getTypes = () => path.effects.map(effect => effect.type)
    path.effects = [{ type: 'offset' }, { type: 'outline' }]
    path.effects = path.effects.reverse()
    equals(getTypes(), ['outline', 'offset'], 'reversed')
    equals(
      path.effects.map(effect => effect.index),
      [0, 1],
      'indices'
    )
    const { effects } = path
    path.effects = effects
    equals(getTypes(), ['outline', 'offset'], 'unchanged')
    path.effects = null
    equals(getTypes(), [], 'removed')
  })

  test('Effects in symbols keep their output for each inherited style', () => {
    const colors = []
    defineEffect({
      type: 'recolor',
      onApply({ art }) {
        colors.push(art.fillColor.toCss(true))
        art.fillColor = art.fillColor.clone()
      }
    })
    const path = Path.rectangle({ point: [-5, -5], size: [10, 10] })
    path.effects = [{ type: 'recolor' }]
    const definition = new SymbolDefinition(path)
    const place = (x, fillColor) => {
      const item = definition.place([x, 20])
      item.fillColor = fillColor
      item.opacity = 0.5
      return item
    }
    const first = place(20, 'red')
    place(40, 'red')
    place(60, 'blue')
    // Returns the colors of the art that a draw applied the effect to:
    const draw = () => {
      colors.length = 0
      paper.view.update(true)
      return colors.slice()
    }
    equals(draw(), ['#ff0000', '#0000ff'], 'once for each color')
    equals(draw(), [], 'kept')
    first.fillColor = 'blue'
    equals(draw(), [], 'kept for the other placement')
    first.fillColor.green = 1
    equals(draw(), ['#00ffff'], 'after changing a color in place')
    path.scale(2)
    equals(draw(), ['#00ffff', '#ff0000', '#0000ff'], 'after a change')
  })

  test('Effects in symbols follow gradients that change in place', () => {
    defineEffect({
      type: 'flatten',
      onApply({ art }) {
        art.fillColor = art.fillColor.gradient.stops[0].color
      }
    })
    const path = Path.rectangle({ point: [-20, -20], size: [40, 40] })
    path.effects = [{ type: 'flatten' }]
    const symbol = new SymbolDefinition(path).place([50, 50])
    symbol.fillColor = {
      stops: ['red', 'red'],
      origin: [-20, 0],
      destination: [20, 0]
    }
    paper.view.update()
    equals(getViewPixel(50, 50), new Color(1, 0, 0, 1), 'before')
    for (const stop of symbol.fillColor.gradient.stops) {
      stop.color = 'blue'
    }
    paper.view.update()
    equals(getViewPixel(50, 50), new Color(0, 0, 1, 1), 'after')
  })

  test('Effects are registered by their types', () => {
    const offset = Effect.get('offset')
    equals([offset.type, Effect.get('outline').type], ['offset', 'outline'])
    equals(Effect.get('wobble'), null)
    const wobble = defineEffect({ type: 'wobble' })
    equals(Effect.get('wobble') === wobble, true)
    equals(Effect.getAll().includes(wobble), true)
    // Defining an effect again replaces it:
    const again = defineEffect({ type: 'wobble' })
    equals(Effect.get('wobble') === again, true)
    equals(wobble.remove(), false, 'not registered anymore')
    equals(again.remove(), true)
    equals(Effect.get('wobble'), null)
    Effect.add(again)
    equals(Effect.get('wobble') === again, true)
  })

  test('Effects have labels for hosts', () => {
    const wobble = defineEffect({ type: 'wobble', label: 'Wobble' })
    equals(wobble.label, 'Wobble')
    equals(defineEffect({ type: 'plain' }).label, 'plain', 'the default')
    equals(Effect.get('offset').label, 'Offset Path')
  })

  test('Effects keep the objects describing their parameters', () => {
    const amount = {
      label: 'Amount',
      type: 'number',
      range: [0, 100],
      value: 10
    }
    const onEditParameters = () => {}
    const wobble = defineEffect({
      type: 'wobble',
      parameters: { amount },
      onEditParameters
    })
    equals(wobble.parameters.amount === amount, true)
    equals(amount, {
      label: 'Amount',
      type: 'number',
      range: [0, 100],
      value: 10
    })
    equals(wobble.onEditParameters === onEditParameters, true)
  })

  test('Parameters are properties of the instances, with defaults', () => {
    defineEffect({
      type: 'wobble',
      parameters: {
        amount: { type: 'number', value: 10 },
        smooth: { type: 'checkbox', value: true }
      }
    })
    const path = createSquare()
    const instance = path.addEffect({
      type: 'wobble',
      parameters: { amount: 20 }
    })
    equals(instance instanceof EffectInstance, true)
    equals(instance.type, 'wobble')
    equals(instance.effect === Effect.get('wobble'), true)
    equals([instance.amount, instance.smooth], [20, true])
    equals(instance.parameters, { amount: 20, smooth: true })
    instance.amount = 30
    equals(instance.parameters.amount, 30)
    equals(path.effects[0].visible, true)
  })

  test('Effects apply with the instance as this', () => {
    let event = null
    let self = null
    defineEffect({
      type: 'shrink',
      parameters: { amount: { value: 0.5 } },
      onApply(applyEvent) {
        event = applyEvent
        self = this
        return applyEvent.art.scale(this.amount)
      }
    })
    const path = createSquare()
    const instance = path.addEffect({ type: 'shrink' })
    equals(path.getEffectOutput().bounds, new Rectangle(30, 30, 20, 20))
    equals(self === instance, true)
    equals(event.item === path, true)
    equals(
      event.art !== path && event.art.bounds,
      new Rectangle(30, 30, 20, 20)
    )
  })

  test('Redefining an effect applies it again', () => {
    defineEffect({
      type: 'shrink',
      onApply: event => event.art.scale(0.5)
    })
    const path = createSquare()
    const instance = path.addEffect({ type: 'shrink' })
    equals(path.previewBounds, new Rectangle(30, 30, 20, 20))
    const shrink = defineEffect({
      type: 'shrink',
      parameters: { amount: { value: 0.25 } },
      onApply(event) {
        return event.art.scale(this.amount)
      }
    })
    equals(path.previewBounds, new Rectangle(35, 35, 10, 10))
    equals(instance.effect === shrink, true)
    equals(instance.amount, 0.25, 'the new parameter')
    shrink.remove()
    equals(path.previewBounds, path.bounds, 'as it is')
    equals(instance.effect, null)
  })

  test('Effects can only declare parameters that aren’t taken', () => {
    let message = null
    try {
      defineEffect({ type: 'wobble', parameters: { visible: { value: 1 } } })
    } catch (err) {
      message = err.message
    }
    equals(message, `Invalid parameter name: 'visible'.`)
  })

  test('Item#addEffect(), #insertEffect() and #removeEffect()', () => {
    const path = createSquare()
    const offset = path.addEffect({
      type: 'offset',
      parameters: { distance: 5 }
    })
    equals([offset.item === path, offset.index], [true, 0])
    const outline = path.insertEffect(0, { type: 'outline' })
    equals(
      path.effects.map(instance => instance.type),
      ['outline', 'offset']
    )
    equals([outline.index, offset.index], [0, 1], 'renumbered')
    equals(path.removeEffect(0) === outline, true)
    equals([outline.item, outline.index], [null, null])
    equals(offset.index, 0)
    equals(offset.remove(), true)
    equals(path.effects, [])
    path.effects = [{ type: 'offset' }, { type: 'outline' }]
    equals(path.removeEffects().length, 2)
  })

  test('The output of effects is drawn in the item’s place', () => {
    const path = createSquare()
    const instance = path.addEffect({
      type: 'offset',
      parameters: { distance: 10 }
    })
    equals(path.getEffectOutput().bounds, new Rectangle(10, 10, 60, 60))
    paper.view.update(true)
    equals(getViewPixel(15, 40), new Color(1, 0, 0, 1), 'drawn offset')
    // Changes of the instance and of the item update the output:
    instance.distance = 5
    equals(path.getEffectOutput().bounds, new Rectangle(15, 15, 50, 50))
    path.position = path.position.add(10)
    equals(path.getEffectOutput().bounds, new Rectangle(25, 25, 50, 50))
    instance.visible = false
    equals(path.getEffectOutput(), null)
    paper.view.update(true)
    equals(getViewPixel(29, 50), new Color(0, 0, 0, 0), 'drawn as it is')
  })

  test('Clip masks clip with the output of their effects', () => {
    // Shapes keep the effect's scaling in their own matrix:
    defineEffect({
      type: 'shrink',
      onApply({ art }) {
        return art.scale(0.5)
      }
    })
    const mask = Shape.rectangle({ point: [20, 20], size: [40, 40] })
    mask.addEffect({ type: 'shrink' })
    new Group({
      children: [mask, Path.rectangle({ point: [0, 0], size: [80, 80] })],
      fillColor: 'red',
      clipped: true
    })
    paper.view.update(true)
    equals(getViewPixel(40, 40).alpha, 1, 'inside the output')
    equals(getViewPixel(25, 25).alpha, 0, 'outside the output')
  })

  test('Composited clipped groups keep the output of their clip masks', () => {
    defineEffect({
      type: 'grow',
      onApply({ art }) {
        return art.scale(2)
      }
    })
    const mask = Shape.rectangle({ point: [20, 20], size: [20, 20] })
    mask.addEffect({ type: 'grow' })
    new Group({
      children: [mask, Path.rectangle({ point: [0, 0], size: [80, 80] })],
      fillColor: 'red',
      clipped: true,
      opacity: 0.5
    })
    paper.view.update(true)
    equals(getViewPixel(15, 15).alpha, 0.5, null, { tolerance: 0.01 })
  })

  test('Composited and rasterized items keep what their effects draw', () => {
    const path = createSquare()
    path.addEffect({ type: 'offset', parameters: { distance: 10 } })
    // Drawn through a temporary canvas, by the group's opacity and by the
    // path's blend mode:
    const group = new Group([path])
    group.opacity = 0.5
    paper.view.update(true)
    equals(getViewPixel(15, 40).alpha, 0.5, null, { tolerance: 0.01 })
    group.opacity = 1
    path.blendMode = 'multiply'
    paper.view.update(true)
    equals(getViewPixel(15, 40), new Color(1, 0, 0, 1))
    equals(
      path.rasterize({ resolution: 72, insert: false }).bounds,
      path.previewBounds
    )
  })

  test('Items with matrices keep what their children’s effects draw', () => {
    const path = createSquare()
    path.addEffect({ type: 'offset', parameters: { distance: 10 } })
    // Drawn through a temporary canvas, by the group's opacity, within the
    // preview bounds measured through the group's matrix:
    const group = new Group({ children: [path], applyMatrix: false })
    group.translate(40, 0)
    group.opacity = 0.5
    equals(group.getPreviewBounds(group.matrix), group.previewBounds)
    paper.view.update(true)
    equals(getViewPixel(55, 40).alpha, 0.5, null, { tolerance: 0.01 })
  })

  test('Items with effects apply their opacity and blend mode once', () => {
    // A group is drawn through a temporary canvas, so the art that its
    // effects start from would apply its opacity a second time:
    const group = new Group({ children: [createSquare()], opacity: 0.5 })
    group.addEffect({ type: 'outline' })
    paper.view.update(true)
    equals(getViewPixel(40, 40).alpha, 0.5, null, { tolerance: 0.01 })
    equals(group.getEffectOutput().opacity, 1)
    group.opacity = 1
    group.blendMode = 'screen'
    equals(group.getEffectOutput().blendMode, 'normal')
  })

  test('Effects tell hosts whether to draw them during interactions', () => {
    equals(defineEffect({ type: 'wobble' }).interactive, false)
    equals(defineEffect({ type: 'tint', interactive: true }).interactive, true)
  })

  test('EffectInstance#equals() compares type, visibility and parameters', () => {
    const instance = new EffectInstance({
      type: 'offset',
      parameters: { distance: 10 }
    })
    // Changes of instances that aren't on an item go nowhere:
    instance.distance = 5
    equals(instance.distance, 5)
    const other = new EffectInstance({
      type: 'offset',
      parameters: { distance: 5 }
    })
    equals(instance.equals(other), true)
    equals(instance.equals(instance), true)
    other.visible = false
    equals(instance.equals(other), false, 'visibility')
    equals(
      instance.equals(new EffectInstance({ type: 'offset' })),
      false,
      'parameters'
    )
    equals(
      instance.equals(new EffectInstance({ type: 'outline' })),
      false,
      'type'
    )
    equals(instance.equals({ type: 'offset' }), false, 'no instance')
  })

  test('Item#previewBounds measures the effects, the others the item', () => {
    const path = createSquare()
    path.strokeColor = 'black'
    path.strokeWidth = 4
    path.addEffect({ type: 'offset', parameters: { distance: 10 } })
    equals(path.bounds, new Rectangle(20, 20, 40, 40))
    equals(path.strokeBounds, new Rectangle(18, 18, 44, 44))
    equals(path.previewBounds, new Rectangle(8, 8, 64, 64))
    // Groups measure their children with their effects:
    const group = new Group([path, Path.circle([100, 40], 10)])
    equals(group.previewBounds, new Rectangle(8, 8, 102, 64))
    equals(
      Path.circle([0, 0], 10).previewBounds,
      new Rectangle(-10, -10, 20, 20),
      'without effects'
    )
    // Hit testing stays with the item itself:
    equals(path.hitTest(new Point(12, 40)), null)
  })

  test(`Item#previewBounds of clipped groups is the clip item's`, () => {
    const path = createSquare()
    path.addEffect({ type: 'offset', parameters: { distance: 10 } })
    const group = new Group([Path.rectangle([0, 0], [20, 20]), path])
    group.clipped = true
    equals(group.previewBounds, new Rectangle(0, 0, 20, 20))
  })

  test('Effects of groups apply to the effects of their children', () => {
    const path = createSquare()
    path.addEffect({ type: 'offset', parameters: { distance: 10 } })
    const group = new Group([path])
    group.addEffect({ type: 'offset', parameters: { distance: 5 } })
    equals(group.previewBounds, new Rectangle(5, 5, 70, 70))
    // Changes of the children update the group's output:
    path.effects[0].distance = 0
    equals(group.previewBounds, new Rectangle(15, 15, 50, 50))
  })

  test('Outline effects outline strokes next to fills', () => {
    const path = createSquare()
    path.set({ strokeColor: 'black', strokeWidth: 10, strokeJoin: 'miter' })
    path.addEffect({ type: 'outline' })
    const output = path.getEffectOutput()
    equals(output instanceof Group, true)
    equals(output.children[0].strokeColor, null, 'the fill')
    equals(output.children[1].fillColor, new Color(0, 0, 0), 'the stroke')
    equals(path.previewBounds, path.strokeBounds)
    // Without a fill, only the stroke's outline, and without a stroke, the
    // path as it is:
    path.fillColor = null
    // A square ring, with a hole:
    equals(
      path.getEffectOutput() instanceof CompoundPath,
      true,
      'only the stroke'
    )
    equals(path.getEffectOutput().fillColor, new Color(0, 0, 0))
    path.set({ fillColor: 'red', strokeColor: null })
    equals(path.getEffectOutput().bounds, path.bounds, 'no stroke')
  })

  test('Instances of unknown effects keep their parameters and round-trip', () => {
    const path = createSquare()
    path.effects = [
      { type: 'zigzag', parameters: { size: 3, ridges: 4 }, visible: false }
    ]
    const [instance] = path.effects
    equals(
      [instance.type, instance.effect, instance.visible],
      ['zigzag', null, false]
    )
    equals(instance.parameters, { size: 3, ridges: 4 })
    equals(path.getEffectOutput(), null, 'not visible')
    instance.visible = true
    equals(path.getEffectOutput().bounds, path.bounds, 'as it is')
    const json = path.exportJson()
    equals(json.includes('"type":"zigzag"'), true)
    const copy = new Project().importJson(json)
    equals(copy.effects[0].parameters, { size: 3, ridges: 4 })
  })

  test('Parameters of any name round-trip, also type and visible', () => {
    const path = createSquare()
    const parameters = { type: 'fineDots', visible: 1 }
    path.effects = [{ type: 'pixelate.mezzotint', parameters }]
    equals(path.effects[0].type, 'pixelate.mezzotint')
    equals(path.effects[0].visible, true)
    equals(path.clone().effects[0].parameters, parameters, 'clone')
    const copy = new Project().importJson(path.exportJson())
    equals(copy.effects[0].parameters, parameters, 'JSON')
  })

  test('Changing parameters updates the effect', () => {
    const path = createSquare()
    const offset = path.addEffect({
      type: 'offset',
      parameters: { distance: 10 }
    })
    offset.parameters.distance = 20
    equals(offset.distance, 20)
    equals(path.previewBounds, new Rectangle(0, 0, 80, 80))
    // Effects of unknown types only have their parameters to change:
    const zigzag = path.addEffect({
      type: 'zigzag',
      parameters: { size: 3 }
    })
    path.project.trackChanges = true
    path.project.takeChanges()
    const output = path.getEffectOutput()
    zigzag.parameters.size = 5
    equals(path.project.takeChanges().length, 1, 'logged')
    equals(path.getEffectOutput() !== output, true, 'applied again')
    // Setting them all adds new ones, which are then updated too:
    zigzag.parameters = Object.assign({}, zigzag.parameters, { ridges: 4 })
    equals(zigzag.parameters, { size: 5, ridges: 4 })
    zigzag.parameters.ridges = 6
    equals(path.project.takeChanges().length, 1)
    let message = null
    try {
      zigzag.parameters.amount = 2
    } catch (err) {
      message = err.constructor.name
    }
    equals(message, 'TypeError', 'new ones only through the setter')
    equals(path.exportJson().includes('"ridges":6'), true)
  })

  test('Clones and JSON keep effects', () => {
    const path = createSquare()
    path.effects = [
      { type: 'offset', parameters: { distance: 4, join: 'round' } },
      { type: 'outline', visible: false }
    ]
    const clone = path.clone()
    equals(clone.effects.length, 2)
    equals(clone.effects[0] !== path.effects[0], true)
    equals(clone.effects[0].item === clone, true)
    equals(clone.effects[0].join, 'round')
    const json = path.exportJson()
    equals(
      json.includes('"effects":[{"type":"offset","parameters":{"distance":4'),
      true
    )
    const copy = new Project().importJson(json)
    equals(
      copy.effects.map(instance => [instance.type, instance.visible]),
      [
        ['offset', true],
        ['outline', false]
      ]
    )
    equals(copy.previewBounds, path.previewBounds)
  })

  test('SVG export writes the output of effects', () => {
    const path = createSquare()
    path.addEffect({ type: 'offset', parameters: { distance: 10 } })
    const svg = path.exportSvg({ asString: true })
    equals(svg.includes('d="M70,10v60h-60v-60z"'), true)
  })

  test('Hosts can replace the effects of Paper.js', () => {
    const native = Effect.get('offset')
    onTestFinished(() => Effect.add(native))
    new Effect({
      type: 'offset',
      parameters: { distance: { value: 0 } },
      onApply: event => event.art.scale(2)
    })
    const path = createSquare()
    path.addEffect({ type: 'offset', parameters: { distance: 1 } })
    equals(path.previewBounds, new Rectangle(0, 0, 80, 80))
  })

  test('Group effects update when zooming non-scaling stroke profiles', () => {
    const path = new Path({
      segments: [[0, 0], [200, 0]],
      strokeColor: 'black',
      strokeWidth: 10,
      strokeScaling: false,
      strokeProfile: [
        { offset: 0, width: 0.5, smooth: false },
        { offset: 200, width: 2, smooth: false }
      ]
    })
    const group = new Group([path])
    group.addEffect({ type: 'outline' })
    const { view } = paper
    view.viewSize = [1000, 100]
    view.center = [100, 0]
    view.zoom = 4
    const options = { tolerance: 0.1 }
    equals(group.previewBounds.height, 5, null, options)
    view.update(true)
    equals(getViewPixel(860, 56).alpha, 1, null, { tolerance: 0.01 })
    equals(getViewPixel(860, 65).alpha, 0)
    // Zooming again rebuilds the group's effect output:
    view.zoom = 1
    equals(group.previewBounds.height, 20, null, options)
    view.update(true)
    equals(getViewPixel(590, 56).alpha, 1, null, { tolerance: 0.01 })
  })

  test('Profiled paths with in-place effects outline the changed art', () => {
    const type = 'test-in-place-scale'
    const effect = new Effect({
      type,
      onApply(event) {
        event.art.scale(2, [0, 0])
      }
    })
    onTestFinished(() => Effect.remove(effect))
    const path = new Path({
      segments: [[0, 0], [200, 0]],
      strokeColor: 'black',
      strokeWidth: 10,
      strokeProfile: [
        { offset: 0, width: 0.5, smooth: false },
        { offset: 200, width: 2, smooth: false }
      ]
    })
    path.addEffect({ type })
    equals(
      path.getEffectOutput().bounds.width,
      path.strokeBounds.width * 2,
      null,
      { tolerance: 0.5 }
    )
    equals(
      path.previewBounds.width,
      path.strokeBounds.width * 2,
      null,
      { tolerance: 0.5 }
    )
  })

  test('Group outline effect keeps child matrix and filled paths', () => {
    paper.view.zoom = 4
    const profiled = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      strokeColor: 'black',
      strokeWidth: 8,
      strokeScaling: false,
      strokeProfile: [{ offset: 0, width: 1 }],
      applyMatrix: false
    }).translate([100, 0])
    const moved = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: 'blue',
      strokeColor: 'red',
      strokeWidth: 8,
      strokeScaling: false,
      applyMatrix: false
    }).translate([200, 0])
    const movedStroked = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      strokeColor: 'red',
      strokeWidth: 8,
      strokeScaling: false,
      applyMatrix: false
    }).translate([300, 0])
    const group = new Group({
      children: [profiled, moved, movedStroked],
      effects: [{ type: 'outline' }]
    })
    const output = group.getEffectOutput()
    equals(output.children.length, 3, 'keeps all children')
    equals(output.children[1].bounds, new Rectangle(199, -1, 42, 42), null, {
      tolerance: 0.1
    })
    equals(output.children[2].bounds, new Rectangle(299, -1, 42, 42), null, {
      tolerance: 0.1
    })
  })
})
