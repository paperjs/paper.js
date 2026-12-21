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
import { svgStyles } from '../../src/svg/svgStyles.ts'
import { equals, isNodeContext, test } from '../helpers.js'

const { document, window } = paper

use(svgRenderer)

// Style attributes that SVG inherits down from <g> to its descendants.
// exportSvg() factors shared child styles onto <g> while SvgRenderer writes
// them directly on each leaf item for O(1) edits.
const inheritedAttrs = new Set(
  Object.values(svgStyles)
    .filter(entry => !entry.exportFilter)
    .flatMap(entry =>
      entry.type === 'color'
        ? [entry.attribute, `${entry.attribute}-opacity`]
        : [entry.attribute]
    )
)

// Normalizes an SVG element tree so a live SvgRenderer <svg> and a fresh
// project.exportSvg() can be compared structurally and semantically:
// - unwraps an identity root <g> wrapper
// - pushes inherited group styles down onto leaf elements
// - renumbers generated definition ids (color-N, clip-N, ...) in use order
function normalizeSvg(svgElement) {
  const clone = svgElement.cloneNode(true)
  clone.removeAttribute('style')
  // Unwrap an identity wrapper <g> (SvgRenderer keeps a permanent root <g>
  // so zoom/pan only sets one attribute):
  const children = [...clone.children]
  const nonDefs = children.filter(el => el.tagName.toLowerCase() !== 'defs')
  if (
    nonDefs.length === 1 &&
    nonDefs[0].tagName.toLowerCase() === 'g' &&
    nonDefs[0].attributes.length === 0
  ) {
    const wrapper = nonDefs[0]
    while (wrapper.firstChild) {
      clone.insertBefore(wrapper.firstChild, wrapper)
    }
    wrapper.remove()
  }

  // Push inherited <g> styles down to descendants so reduced and unreduced
  // trees have identical attributes on every element:
  const pushStyles = (el, inherited) => {
    const tag = el.tagName.toLowerCase()
    if (tag === 'defs') {
      return
    }
    if (tag === 'g') {
      const next = { ...inherited }
      for (const attr of [...el.attributes]) {
        if (inheritedAttrs.has(attr.name)) {
          next[attr.name] = attr.value
          el.removeAttribute(attr.name)
        }
      }
      for (const child of el.children) {
        pushStyles(child, next)
      }
    } else {
      for (const [name, value] of Object.entries(inherited)) {
        if (!el.hasAttribute(name)) {
          el.setAttribute(name, value)
        }
      }
      for (const child of el.children) {
        pushStyles(child, {})
      }
    }
  }
  for (const child of clone.children) {
    pushStyles(child, {})
  }

  // Normalize generated definition ids and references in order of appearance:
  const idMap = new Map()
  const counts = {}
  const defIdRe = /^(clip|color|pattern|filter|symbol|image)-\d+$/
  const mapId = id => {
    const match = defIdRe.exec(id)
    if (!match) {
      return id
    }
    if (!idMap.has(id)) {
      const type = match[1]
      counts[type] = (counts[type] ?? 0) + 1
      idMap.set(id, `${type}-${counts[type]}`)
    }
    return idMap.get(id)
  }

  const rewriteIds = el => {
    for (const attr of [...el.attributes]) {
      let val = attr.value
      if (attr.name === 'id') {
        val = mapId(val)
      } else if (val.startsWith('url(#') && val.endsWith(')')) {
        val = `url(#${mapId(val.slice(5, -1))})`
      } else if (
        (attr.name === 'href' || attr.name === 'xlink:href') &&
        val.startsWith('#')
      ) {
        val = `#${mapId(val.slice(1))}`
      }
      if (val !== attr.value) {
        el.setAttribute(attr.name, val)
      }
    }
    for (const child of el.children) {
      rewriteIds(child)
    }
  }
  // Visit content before <defs> so reference order matches export order:
  for (const child of clone.children) {
    if (child.tagName.toLowerCase() !== 'defs') {
      rewriteIds(child)
    }
  }
  const defs = [...clone.children].find(
    el => el.tagName.toLowerCase() === 'defs'
  )
  if (defs) {
    rewriteIds(defs)
    // Sort <defs> children by normalized id so update order doesn't matter:
    const sorted = [...defs.children].sort((a, b) =>
      (a.getAttribute('id') ?? '').localeCompare(b.getAttribute('id') ?? '')
    )
    for (const el of sorted) {
      defs.appendChild(el)
    }
  }

  // Canonicalize element structure with sorted attributes for comparison:
  const canonicalize = node => {
    if (node.nodeType === 3) {
      return node.textContent
    }
    const tag = node.tagName.toLowerCase()
    const attrs = [...node.attributes]
      .map(a => [a.name === 'xlink:href' ? 'href' : a.name, a.value])
      .filter(([name]) => name !== 'xmlns' && name !== 'xmlns:xlink')
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => ` ${k}="${v}"`)
      .join('')
    const kids = [...node.childNodes].map(canonicalize).join('')
    return kids ? `<${tag}${attrs}>${kids}</${tag}>` : `<${tag}${attrs}/>`
  }

  return canonicalize(clone)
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

  test('live <svg> matches project.exportSvg() across edits', () => {
    const { canvas, project, view } = createSvgProject(200, 150)
    const assertParity = label => {
      view.update()
      const live = normalizeSvg(canvas.nextElementSibling)
      const exported = normalizeSvg(project.exportSvg())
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
    const clipMask = Path.circle({ center: [100, 100], radius: 20 })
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
  }
})
