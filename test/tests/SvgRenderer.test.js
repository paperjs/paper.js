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

import { describe, onTestFinished, vi } from 'vitest'
import paper, {
  Color,
  CompoundPath,
  Effect,
  Group,
  Layer,
  Path,
  PatternDefinition,
  PointText,
  Project,
  Shape,
  SwatchDefinition,
  SymbolDefinition,
  use
} from 'paper'
import { svgRenderer } from '../../src/renderers/svg.ts'
import { equals, isNodeContext, test } from '../helpers.js'

const { document, window } = paper

use(svgRenderer)

// Formats an SVG DOM tree with sorted attributes and sorted <defs> entries
// (live <defs> keep creation order to avoid DOM churn on reparents), ignoring
// the overlay positioning `style` on <svg> and unwrapping an empty root <g>:
function formatSvg(element) {
  if (element.nodeType === 3) {
    return element.textContent
  }
  const tag = element.tagName.toLowerCase()
  const attributes = [...element.attributes]
    .filter(attribute => !(tag === 'svg' && attribute.name === 'style'))
    .sort((first, second) => first.name.localeCompare(second.name))
    .map(attribute => ` ${attribute.name}="${attribute.value}"`)
    .join('')
  let children = [...element.childNodes]
  if (tag === 'defs') {
    children.sort((first, second) =>
      (first.getAttribute('id') ?? '').localeCompare(
        second.getAttribute('id') ?? ''
      )
    )
  } else if (tag === 'svg') {
    const root = children.find(
      child => child.tagName?.toLowerCase() === 'g' && !child.attributes.length
    )
    if (root) {
      children = children.flatMap(child =>
        child === root ? [...root.childNodes] : [child]
      )
    }
  }
  const content = children.map(formatSvg).join('')
  return content
    ? `<${tag}${attributes}>${content}</${tag}>`
    : `<${tag}${attributes}/>`
}

function createSvgProject(width = 200, height = 150) {
  const container = document.createElement('div')
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  container.appendChild(canvas)
  document.body.appendChild(container)
  const project = new Project(canvas, { renderer: 'svg' })
  onTestFinished(() => {
    project.remove()
    container.remove()
  })
  return { container, canvas, project, view: project.view }
}

describe('SvgRenderer', () => {
  test('mounts a sibling <svg> over the canvas and removes it on project.remove()', () => {
    const { container, canvas, project, view } = createSvgProject(240, 120)
    equals(view.renderer, 'svg')
    equals(view.context, null)
    equals(view.element, canvas)
    view.update()
    const svg = canvas.nextElementSibling
    equals(
      svg?.tagName.toLowerCase(),
      'svg',
      'sibling <svg> placed after canvas'
    )
    equals(svg.style.pointerEvents, 'none')
    equals(svg.getAttribute('width'), '240')
    equals(svg.getAttribute('height'), '120')
    equals(svg.getAttribute('viewBox'), '0,0,240,120')
    project.remove()
    equals(container.querySelector('svg'), null, '<svg> removed with project')
  })

  test('dims all around the focused group', () => {
    const effect = new Effect({
      type: 'test-dimming',
      onApply: ({ art }) => art.scale(2)
    })
    onTestFinished(() => effect.remove())
    const { canvas, project, view } = createSvgProject()
    const createPath = (name, parent) =>
      Path.rectangle({ point: [10, 10], size: [40, 30], name, parent })
    const around = new Group({ name: 'around' })
    createPath('below', around)
    const group = new Group({ name: 'group', parent: around })
    const inside = createPath('inside', group)
    createPath('above', around)
    createPath('top')
    const check = (names, label) => {
      view.update()
      const svg = canvas.nextElementSibling.cloneNode(true)
      const dimmed = [...svg.querySelectorAll('g[opacity="0.5"]')]
      equals(
        dimmed
          .map(element => [...element.children].map(child => child.id).join())
          .filter(ids => ids)
          .join(' '),
        names,
        `dimmed ${label}`
      )
      // Apart from the elements that dim, the DOM stays the same:
      dimmed.forEach(element => element.replaceWith(...element.children))
      equals(
        formatSvg(svg),
        formatSvg(project.exportSvg({ groupStyles: false })),
        `all else ${label}`
      )
    }
    check('', 'without one')
    project.focusedGroup = group
    check('below above top', 'with one')
    createPath('new', around)
    createPath('back', around).sendToBack()
    inside.fillColor = 'red'
    check('back,below above,new top', 'after adding items')
    group.bringToFront()
    check('back,below,above,new top', 'after moving it')
    around.children.above.remove()
    around.children.below.fillColor = 'blue'
    check('back,below,new top', 'after removing and changing items')
    around.effects = [{ type: 'test-dimming' }]
    check('top', 'inside of effects')
    around.effects = []
    check('back,below,new top', 'without the effects')
    const { activeLayer } = project
    const outer = new Group({ parent: activeLayer, children: [around] })
    createPath('last', outer)
    outer.bringToFront()
    check('top back,below,new last', 'after moving a parent')
    project.focusedGroup = around
    check('top last', 'with the parent')
    const { settings } = paper
    onTestFinished(() => {
      settings.unfocusedOpacity = 0.5
    })
    settings.unfocusedOpacity = 0.2
    view.update(true)
    equals(
      canvas.nextElementSibling.querySelectorAll('g[opacity="0.2"]').length,
      6,
      'the elements with another opacity'
    )
    settings.unfocusedOpacity = 0.5
    view.update(true)
    project.focusedGroup = null
    check('', 'without one again')
    project.focusedGroup = group
    group.remove()
    check('', 'after removing it')
  })

  test('items inside of effects have no elements of their own', () => {
    const effect = new Effect({
      type: 'test-inside',
      onApply: ({ art }) => art.scale(2)
    })
    onTestFinished(() => effect.remove())
    const { canvas, project, view } = createSvgProject()
    const check = label => {
      view.update()
      equals(
        formatSvg(canvas.nextElementSibling),
        formatSvg(project.exportSvg({ groupStyles: false })),
        label
      )
    }
    const createPath = parent =>
      Path.rectangle({ point: [10, 10], size: [40, 30], parent })
    const around = new Group()
    const group = new Group({ parent: around })
    createPath(group)
    const path = createPath()
    view.update()
    around.effects = [{ type: 'test-inside' }]
    // As when setting the focused group, this also updates all else:
    view._invalidate()
    check('with the effect')
    around.addChild(path)
    check('after moving an item into it')
    createPath(group)
    check('after adding an item')
    around.effects = []
    check('without the effect')
    around.effects = [{ type: 'test-inside' }]
    const other = createPath()
    check('with the effect again')
    around.effects = []
    around.addChild(other)
    check('after moving an item while removing the effect')
  })

  test('Gradients that fit their item follow it', () => {
    const { canvas, project, view } = createSvgProject()
    const path = Path.rectangle({
      point: [10, 10],
      size: [40, 30],
      fillColor: { gradient: ['red', 'blue'] }
    })
    const check = label => {
      view.update()
      equals(
        formatSvg(canvas.nextElementSibling),
        formatSvg(project.exportSvg({ groupStyles: false })),
        label
      )
      const gradient = canvas.nextElementSibling.querySelector('linearGradient')
      equals(+gradient.getAttribute('x2'), path.bounds.right, label)
    }
    check('at first')
    path.segments[2].point.x += 50
    path.segments[3].point.x += 20
    check('a segment')
    path.translate(10, 0)
    check('moved')
  })

  test('Freeform gradients follow their item and points', () => {
    const { canvas, project, view } = createSvgProject()
    const path = Path.rectangle({
      point: [10, 10],
      size: [40, 30],
      fillColor: {
        points: [
          { point: [15, 15], color: 'red' },
          { point: [45, 35], color: 'blue' }
        ]
      }
    })
    const check = label => {
      view.update()
      const svg = canvas.nextElementSibling
      equals(
        formatSvg(svg),
        formatSvg(project.exportSvg({ groupStyles: false })),
        label
      )
      equals(svg.querySelectorAll('pattern').length, 1, label)
      return svg.querySelector('pattern image').getAttribute('href')
    }
    const href = check('at first')
    path.translate(10, 0)
    equals(check('moved') === href, true, 'moving keeps the image')
    path.fillColor.points[0].color.green = 1
    equals(check('recolored') === href, false, 'new image')
  })

  test('Compound paths follow their paths', () => {
    const { canvas, project, view } = createSvgProject()
    const compoundPath = new CompoundPath({
      children: [Path.line([10, 20], [60, 20]), Path.line([10, 60], [60, 60])],
      strokeColor: 'black',
      strokeWidth: 4
    })
    const check = label => {
      view.update()
      equals(
        formatSvg(canvas.nextElementSibling),
        formatSvg(project.exportSvg({ groupStyles: false })),
        label
      )
    }
    check('at first')
    compoundPath.lastChild.translate(0, 20)
    check('moved')
    compoundPath.firstChild.penProfile = [{ offset: 0, scale: 2 }]
    check('with a pen profile')
    compoundPath.lastChild.translate(0, 20)
    check('moved with a pen profile')
  })

  test('live <svg> matches project.exportSvg() across edits', () => {
    const { canvas, project, view } = createSvgProject(200, 150)
    const assertParity = label => {
      view.update()
      const live = formatSvg(canvas.nextElementSibling)
      const exported = formatSvg(project.exportSvg({ groupStyles: false }))
      equals(live, exported, label)
    }

    // 1. Initial scene: paths, shape, gradient swatch, pattern, symbol, clip,
    //    text, aligned stroke, and shadow:
    const swatch = new SwatchDefinition('red')
    const patTile = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: 'orange',
      insert: false
    })
    const pattern = new PatternDefinition(patTile, { size: [10, 10] })
    const symDef = new SymbolDefinition(
      Path.circle({
        center: [0, 0],
        radius: 8,
        fillColor: 'green',
        insert: false
      })
    )

    const rect = Path.rectangle({
      point: [10, 10],
      size: [40, 30],
      fillColor: swatch,
      strokeColor: 'black',
      strokeWidth: 2,
      applyMatrix: false
    })
    const gradRect = Path.rectangle({
      point: [55, 10],
      size: [20, 20],
      fillColor: {
        gradient: { stops: ['red', 'blue'] },
        origin: [55, 10],
        destination: [75, 10]
      }
    })
    const circle = Shape.circle({
      center: [80, 40],
      radius: 15,
      fillColor: { pattern },
      shadowColor: 'rgba(0, 0, 0, 0.4)',
      shadowBlur: 4,
      shadowOffset: [2, 2]
    })
    const sym1 = symDef.place([130, 40])
    const sym2 = symDef.place([160, 40])
    const aligned = Path.rectangle({
      point: [10, 80],
      size: [30, 20],
      fillColor: 'purple',
      strokeColor: 'yellow',
      strokeWidth: 4,
      strokeAlignment: 'outside'
    })
    const clipMask = Path.circle({
      center: [100, 100],
      radius: 20,
      fillColor: 'orange',
      strokeColor: 'black'
    })
    const clippedPath = Path.rectangle({
      point: [80, 80],
      size: [40, 40],
      fillColor: 'teal'
    })
    const clippedGroup = new Group({
      children: [clipMask, clippedPath],
      clipped: true
    })
    const text = new PointText({
      point: [20, 130],
      content: 'Hello',
      fillColor: 'navy'
    })
    assertParity('initial scene')

    // 2. Transform and recolor:
    rect.translate([15, 5])
    rect.rotate(20)
    clippedPath.fillColor = 'crimson'
    assertParity('after transform and recolor')

    // 3. Reorder and reparent into a new layer/group:
    rect.bringToFront()
    const layer2 = new Layer()
    const group = new Group({ opacity: 0.7 })
    layer2.addChild(group)
    group.addChild(circle)
    assertParity('after reorder and reparent')

    // 4. Edit clip mask, then unclip, then re-clip:
    clipMask.translate([5, -5])
    assertParity('after moving clip mask')
    clipMask.clipMask = false
    assertParity('after unclipping')
    clipMask.clipMask = true
    assertParity('after re-clipping')

    // 5. Definition changes (swatch, gradient, symbol, pattern):
    swatch.color = 'gold'
    gradRect.fillColor.gradient.stops[0].color = 'yellow'
    symDef.item.fillColor = 'magenta'
    pattern.item.fillColor = 'cyan'
    assertParity('after definition edits')

    // 6. Text edits (single line -> multi-line -> mixed styles):
    text.content = 'Line 1\nLine 2'
    assertParity('after multi-line text edit')
    text.story.getRange(0, 4).fillColor = 'red'
    assertParity('after mixed text style edit')

    // 7. View zoom and pan:
    view.zoom = 1.5
    view.center = [90, 70]
    assertParity('after view zoom and pan')

    // 8. Removals (including aligned stroke, symbols, clipped group):
    aligned.remove()
    sym1.remove()
    clippedGroup.remove()
    assertParity('after removals')
    sym2.remove()
    assertParity('after removing last symbol placement')
  })

  test('incremental updates minimize DOM mutations', () => {
    const { canvas, project, view } = createSvgProject(200, 150)
    const p1 = Path.rectangle({
      point: [10, 10],
      size: [30, 30],
      fillColor: 'red',
      applyMatrix: false
    })
    const p2 = Path.circle({
      center: [80, 50],
      radius: 15,
      fillColor: 'blue',
      applyMatrix: false
    })
    view.update()

    const svg = canvas.nextElementSibling
    const rootG = svg.querySelector('g')
    const el1 = svg.querySelectorAll('path')[0]

    const observe = fn => {
      const records = []
      const observer = new window.MutationObserver(list => {
        records.push(...list)
      })
      observer.observe(svg, {
        attributes: true,
        childList: true,
        subtree: true
      })
      fn()
      records.push(...observer.takeRecords())
      observer.disconnect()
      return records
    }

    // 1. Transform-only change sets exactly 1 attribute ('transform'):
    const moveMutations = observe(() => {
      p1.translate([12, 8])
      view.update()
    })
    equals(moveMutations.length, 1, 'transform triggers one mutation')
    equals(moveMutations[0].type, 'attributes')
    equals(moveMutations[0].target, el1)
    equals(moveMutations[0].attributeName, 'transform')

    // 2. Recolor sets exactly 1 attribute ('fill'):
    const colorMutations = observe(() => {
      p1.fillColor = 'green'
      view.update()
    })
    equals(colorMutations.length, 1, 'recolor triggers one mutation')
    equals(colorMutations[0].type, 'attributes')
    equals(colorMutations[0].target, el1)
    equals(colorMutations[0].attributeName, 'fill')

    // 3. View zoom/pan sets only the root <g>'s transform attribute:
    const zoomMutations = observe(() => {
      view.zoom = 2
      view.center = [60, 40]
      view.update()
    })
    equals(zoomMutations.length, 1, 'zoom/pan triggers one mutation')
    equals(zoomMutations[0].type, 'attributes')
    equals(zoomMutations[0].target, rootG)
    equals(zoomMutations[0].attributeName, 'transform')

    // 4. Selection change makes zero SVG DOM mutations and puts overlay above:
    const selMutations = observe(() => {
      p1.selected = true
      view.update()
    })
    equals(selMutations.length, 0, 'selection makes no SVG mutations')
    const overlay = svg.nextElementSibling
    equals(
      overlay?.tagName.toLowerCase(),
      'canvas',
      '2D overlay sits after <svg>'
    )

    // 5. Reordering moves the same DOM element without attribute writes:
    const reorderMutations = observe(() => {
      p1.bringToFront()
      view.update()
    })
    equals(
      reorderMutations.every(m => m.type === 'childList'),
      true,
      'reorder makes no attribute mutations'
    )
    equals(
      svg.querySelectorAll('path')[1],
      el1,
      'reordered item keeps its exact DOM element'
    )
    equals(!!(p2 && project), true)
  })

  test('removes definitions from <defs> when their last user stops referencing them', () => {
    const { canvas, view } = createSvgProject(200, 150)
    const grad = new Color({
      gradient: { stops: ['red', 'blue'] },
      origin: [0, 0],
      destination: [40, 0]
    })
    const p1 = Path.rectangle({
      point: [10, 10],
      size: [30, 30],
      fillColor: grad
    })
    const symDef = new SymbolDefinition(
      Path.circle({
        center: [0, 0],
        radius: 6,
        fillColor: 'orange',
        insert: false
      })
    )
    const s1 = symDef.place([80, 30])
    const s2 = symDef.place([110, 30])
    view.update()

    const svg = canvas.nextElementSibling
    const defs = () => svg.querySelector('defs')
    equals(
      defs()?.querySelectorAll('linearGradient').length,
      1,
      'one gradient def'
    )
    equals(defs()?.querySelectorAll('symbol').length, 1, 'one shared symbol')
    const gradId = defs().querySelector('linearGradient').getAttribute('id')
    const symId = defs().querySelector('symbol').getAttribute('id')

    // Editing the gradient or symbol keeps the same id while updating content:
    p1.fillColor.gradient.stops[0].color = 'yellow'
    symDef.item.fillColor = 'purple'
    view.update()
    equals(
      defs().querySelector('linearGradient').getAttribute('id'),
      gradId,
      'gradient id stays stable on edit'
    )
    equals(
      defs().querySelector('symbol').getAttribute('id'),
      symId,
      'symbol id stays stable on edit'
    )

    // Removing one placement keeps the shared symbol in <defs>:
    s1.remove()
    view.update()
    equals(
      defs()?.querySelectorAll('symbol').length,
      1,
      'symbol kept for second placement'
    )

    // Removing the second placement drops <symbol>, keeping <linearGradient>:
    s2.remove()
    view.update()
    equals(
      defs()?.querySelectorAll('symbol').length,
      0,
      'symbol removed once last placement is gone'
    )
    equals(
      defs()?.querySelectorAll('linearGradient').length,
      1,
      'gradient still present'
    )

    // Switching the path to a solid fill drops the gradient and empty <defs>:
    p1.fillColor = 'green'
    view.update()
    equals(defs(), null, '<defs> removed once last definition user is gone')
  })

  test('supports onDraw preventDefault() and warns once on non-CSS blend modes', () => {
    const { canvas, view } = createSvgProject(200, 150)
    const origWarn = console.warn
    const warnings = []
    console.warn = (...args) => warnings.push(args.join(' '))
    onTestFinished(() => {
      console.warn = origWarn
    })

    const rect = Path.rectangle({
      point: [10, 10],
      size: [40, 40],
      fillColor: 'red',
      blendMode: 'add'
    })
    Path.circle({
      center: [80, 40],
      radius: 15,
      fillColor: 'blue',
      blendMode: 'subtract'
    })
    let shouldPrevent = true
    let drawCalls = 0
    rect.onDraw = event => {
      drawCalls++
      if (shouldPrevent) {
        event.preventDefault()
      }
    }

    view.update()
    const svg = canvas.nextElementSibling
    const rectEl = svg.querySelectorAll('path')[0]
    equals(warnings.length, 1, 'warns once for non-CSS blend modes')
    equals(drawCalls, 1, 'onDraw handler ran on overlay')
    equals(rectEl.style.display, 'none', 'preventDefault hides SVG element')
    equals(
      svg.nextElementSibling?.tagName.toLowerCase(),
      'canvas',
      'overlay sits above <svg>'
    )

    // Updates without changes don't call the handlers, and keep it hidden:
    view.update()
    equals(drawCalls, 1, 'not called without changes')
    equals(rectEl.style.display, 'none', 'still hidden')

    // Next frame without preventDefault restores visibility:
    shouldPrevent = false
    rect.fillColor = 'orange'
    view.update()
    equals(drawCalls, 2)
    equals(
      rectEl.style.display,
      '',
      'SVG element shown again when not prevented'
    )
  })

  test('calls onDraw handlers as the canvas renderer does', () => {
    const createPath = (calls, props) => {
      const path = Path.rectangle({
        point: [0, 0],
        size: [20, 20],
        fillColor: 'red',
        ...props
      })
      path.onDraw = function ({ context, matrix }) {
        calls.push([matrix.tx, this.fillColor?.toCss()])
        context.fillStyle = 'blue'
        context.fillRect(0, 0, 20, 20)
      }
      return path
    }
    const effect = new Effect({ type: 'test-draw-handlers', onApply() {} })
    onTestFinished(() => effect.remove())
    // The scenes, with their calls and the opacity they draw at:
    const scenes = {
      'an item': [createPath, 1, 1],
      'an item with opacity 0': [
        calls => createPath(calls, { opacity: 0 }),
        0,
        0
      ],
      'an item with opacity 0.5': [
        calls => createPath(calls, { opacity: 0.5 }),
        1,
        0.5
      ],
      'a group with opacity 0': [
        calls => new Group({ children: [createPath(calls)], opacity: 0 }),
        0,
        0
      ],
      'groups with opacity 0.5': [
        calls => {
          const group = new Group({ children: [createPath(calls)] })
          group.opacity = 0.5
          group.firstChild.opacity = 0.5
        },
        1,
        0.25
      ],
      'a group whose handler replaces it': [
        calls => {
          const group = new Group({ children: [createPath(calls)] })
          group.onDraw = () => false
        },
        0,
        0
      ],
      'a group with effects': [
        calls => {
          const group = new Group({ children: [createPath(calls)] })
          group.effects = [{ type: 'test-draw-handlers' }]
        },
        0,
        0
      ],
      'an item that cannot be inverted': [
        calls => {
          const group = new Group({ applyMatrix: false })
          group.addChild(createPath(calls))
          group.matrix = [0, 0, 0, 1, 0, 0]
        },
        0,
        0
      ],
      'a clip item': [
        calls =>
          new Group({
            children: [createPath(calls, { clipMask: true }), new Path()]
          }),
        0,
        0
      ],
      'the content of a symbol, placed twice': [
        calls => {
          const path = createPath(calls)
          path.fillColor = undefined
          const definition = new SymbolDefinition(path)
          definition.place([0, 0]).fillColor = 'green'
          definition.place([50, 0]).fillColor = 'yellow'
        },
        2,
        1
      ]
    }
    for (const [name, [create, count, opacity]] of Object.entries(scenes)) {
      const { canvas, view } = createSvgProject()
      const calls = []
      create(calls)
      view.update()
      equals(calls.length, count, `calls for ${name}`)
      const overlay = canvas.nextElementSibling.nextElementSibling
      const { data } = overlay
        .getContext('2d')
        .getImageData(5 * view.pixelRatio, 5 * view.pixelRatio, 1, 1)
      equals(
        Math.abs(data[3] / 255 - opacity) < 0.01, true, `opacity for ${name}`
      )
      // The canvas renderer calls them in the same way:
      const project = new Project(document.createElement('canvas'))
      const expected = []
      create(expected)
      project.view.update()
      equals(calls, expected, `calls as on canvas for ${name}`)
      project.remove()
    }
  })

  if (!isNodeContext) {
    test('renders SVG elements and positions the overlay above <svg> in the browser', () => {
      const { canvas, view } = createSvgProject(120, 120)
      const rect = Path.rectangle({
        point: [20, 20],
        size: [60, 60],
        fillColor: 'red',
        selected: true
      })
      view.update()
      const svg = canvas.nextElementSibling
      const overlay = svg.nextElementSibling
      equals(svg.tagName.toLowerCase(), 'svg')
      equals(overlay.tagName.toLowerCase(), 'canvas')
      const pathEl = svg.querySelector('path')
      equals(!!pathEl, true)
      const box = pathEl.getBBox()
      equals(box.width, 60)
      equals(box.height, 60)
      equals(!!rect, true)
    })

    test('draws the selection into the overlay in the browser', () => {
      const { canvas, view } = createSvgProject(120, 120)
      Path.rectangle({
        point: [20, 20],
        size: [60, 60],
        fillColor: 'red',
        selected: true
      })
      view.update()
      const overlay = canvas.nextElementSibling.nextElementSibling
      const { data } = overlay
        .getContext('2d')
        .getImageData(0, 0, overlay.width, overlay.height)
      const isDrawn = data.some((value, i) => i % 4 === 3 && value > 0)
      equals(isDrawn, true)
    })

    test('leaves out the selection of paths outside of the view', () => {
      const { canvas, view } = createSvgProject(120, 120)
      const path = Path.rectangle({
        point: [200, 20],
        size: [60, 60],
        selected: true
      })
      new Group([
        Path.rectangle({ point: [200, 90], size: [10, 10] })
      ]).selected = true
      const strokes = vi.spyOn(CanvasRenderingContext2D.prototype, 'stroke')
      onTestFinished(() => strokes.mockRestore())
      const update = () => {
        strokes.mockClear()
        view.update()
        return strokes.mock.calls.length
      }
      equals(update(), 0, 'both outside')

      // The handle of the first point reaches into the view, and draws its
      // line after the outline:
      const { firstSegment } = path
      firstSegment.handleOut = [-150, 0]
      firstSegment.handleOut.selected = true
      equals(update(), 2, 'with a handle in the view')
      const { x, y } = firstSegment.point.add(firstSegment.handleOut)
      const { data } = canvas.nextElementSibling.nextElementSibling
        .getContext('2d')
        .getImageData(x * view.pixelRatio, y * view.pixelRatio, 1, 1)
      equals(data[3], 255, 'the handle')

      firstSegment.handleOut.selected = false
      firstSegment.handleOut = [0, 0]
      equals(update(), 0, 'without the handle')
      view.center = [200, 60]
      equals(update(), 2, 'both in the view')
      view.center = [60, 60]
      view.rotate(180, [130, 60])
      equals(update(), 2, 'both in the rotated view')
    })
  }
})
