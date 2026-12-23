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
  Group,
  Layer,
  Path,
  PointText,
  Project,
  Shape,
  SymbolDefinition,
  SymbolItem
} from 'paper'
import {
  CURVE_STRIDE,
  MARKER_STRIDE,
  MarkerShape,
  SelectionSync,
  getCurvePieces
} from '../../src/gpu/SelectionSync.ts'
import { equals, test } from '../helpers.js'

// Creates a project with a renderer that only passes on what it is told about
// changes, as the WebGPU renderer does, which needs a graphics card:
function createSelection() {
  const sync = new SelectionSync()
  const project = new Project(paper.document.createElement('canvas'), {
    renderer: {
      name: 'selection',
      isSupported: () => true,
      create: (view, element) => ({
        name: 'selection',
        element,
        context: null,
        ready: Promise.resolve(),
        resize() {},
        invalidate(item, flags) {
          sync.invalidate(item, flags)
        },
        update: () => true,
        remove() {}
      })
    }
  })
  onTestFinished(() => project.remove())
  return {
    project,
    sync,
    update: (hasDrawHandlers = false) => sync.sync(project, hasDrawHandlers)
  }
}

function getCurves({ selection }) {
  const { curves } = selection
  const uints = new Uint32Array(curves.buffer, curves.byteOffset, curves.length)
  return Array.from({ length: curves.length / CURVE_STRIDE }, (_, i) => {
    const start = i * CURVE_STRIDE
    return {
      points: [...curves.subarray(start, start + 8)],
      color: uints[start + 12],
      sizeClass: uints[start + 13]
    }
  })
}

function getMarkers({ selection }) {
  const { markers } = selection
  const uints = new Uint32Array(
    markers.buffer, markers.byteOffset, markers.length
  )
  return Array.from({ length: markers.length / MARKER_STRIDE }, (_, i) => {
    const start = i * MARKER_STRIDE
    return {
      position: [...markers.subarray(start, start + 2)],
      center: [...markers.subarray(start + 2, start + 4)],
      color: uints[start + 8],
      shape: uints[start + 9]
    }
  })
}

const { POINT, SELECTED_POINT, CORNER, HANDLE, POSITION, FIRST } = MarkerShape

describe('SelectionSync', () => {
  test('packs the curves and points of selected paths', () => {
    const { sync, update } = createSelection()
    const circle = Path.circle({
      center: [50, 50],
      radius: 20,
      selected: true
    })
    Path.line({ from: [0, 0], to: [10, 20], selected: true })
    Path.circle([80, 80], 10)
    equals(update(), true)
    const curves = getCurves(sync)
    equals(curves.length, 5)
    equals(curves[0].points, [0, 0, 0, 0, 10, 20, 10, 20], 'lines first')
    equals(
      curves.map(({ sizeClass }) => sizeClass > 0),
      [
        false,
        true,
        true,
        true,
        true
      ]
    )
    const markers = getMarkers(sync)
    equals(
      markers.map(({ shape }) => shape),
      [
        POINT | FIRST,
        POINT,
        POINT,
        POINT,
        POINT | FIRST,
        POINT
      ]
    )
    const { x, y } = circle.firstSegment.point
    equals(markers[0].position, [x, y])
    equals(markers[0].center, [50, 50])
  })

  test('packs handles, bounds and positions', () => {
    const { sync, update } = createSelection()
    const path = Path.circle([50, 50], 20)
    path.segments[1].handleIn.selected = true
    path.segments[2].point.selected = true
    update()
    equals(
      getMarkers(sync).map(({ shape }) => shape),
      [
        POINT | FIRST,
        HANDLE,
        POINT,
        SELECTED_POINT,
        POINT
      ]
    )
    path.selected = false
    path.bounds.selected = true
    path.position.selected = true
    update()
    equals(
      getMarkers(sync).map(({ shape }) => shape),
      [
        POSITION,
        CORNER,
        CORNER,
        CORNER,
        CORNER
      ]
    )
    equals(getCurves(sync).length, 4)
  })

  test('packs items without outlines and those in symbols by their bounds', () => {
    const { sync, update } = createSelection()
    Shape.circle({ center: [20, 20], radius: 10, selected: true })
    const definition = new SymbolDefinition(Path.circle([0, 0], 10))
    new SymbolItem(definition, [60, 60]).selected = true
    update()
    const markers = getMarkers(sync)
    equals(markers.length, 8)
    equals(
      markers.every(({ shape }) => shape === CORNER),
      true
    )
    definition.item.scale(2)
    equals(update(), true, 'changing the definition')
    equals(getMarkers(sync)[4].position, [40, 40])
  })

  test('packs the colors of items, groups and layers', () => {
    const { project, sync, update } = createSelection()
    const getColors = () => getMarkers(sync).map(({ color }) => color)
    const [first, second] = [[10, 10], [50, 50]].map(
      center => new Path([center])
    )
    const group = new Group({ children: [first, second], selected: true })
    update()
    equals(getColors(), [0xffec9d00, 0xffec9d00], 'default')
    project.activeLayer.selectedColor = 'red'
    update()
    equals(getColors(), [0xff0000ff, 0xff0000ff], 'layer')
    group.selectedColor = 'lime'
    second.selectedColor = new Color(0, 0, 1, 0.5)
    update()
    equals(getColors(), [0xff00ff00, 0x80800000], 'group and item')
  })

  test('only packs what changes the selection', () => {
    const { project, sync, update } = createSelection()
    const child = Path.circle([20, 20], 10)
    const group = new Group({
      children: [child, new CompoundPath(Path.circle([50, 50], 10))],
      selected: true
    })
    const parent = new Group({ children: [group], applyMatrix: false })
    const other = Path.circle([80, 80], 10)
    equals(update(), true)
    equals(update(), false)

    for (const [name, change] of Object.entries({
      'zoom': () => (project.view.zoom = 2),
      'center': () => (project.view.center = [10, 20]),
      'an item that is not selected': () => other.translate(5, 5),
      'inserting an item that is not selected': () => Path.circle([5, 5], 5)
    })) {
      const { selection } = sync
      change()
      equals(update(), false, name)
      equals(sync.selection === selection, true, name)
    }

    for (const [name, change] of Object.entries({
      'a child': () => child.translate(5, 5),
      'the segment of a compound child': () => {
        group.lastChild.firstChild.firstSegment.point.x += 1
      },
      'a parent': () => parent.rotate(10),
      'visibility': () => (parent.visible = false),
      'visibility again': () => (parent.visible = true),
      'removing a child': () => child.remove(),
      'selecting an item': () => (other.selected = true),
      'deselecting an item': () => (other.selected = false),
      'handle size': () => (project._scope.settings.handleSize = 6),
      'segment size': () => (project._scope.settings.segmentSize = 2),
      'removing the selection': () => parent.remove(),
      'inserting the selection': () => project.activeLayer.addChild(parent)
    })) {
      change()
      equals(update(), true, name)
      equals(update(), false, `${name}, once`)
    }
    project._scope.settings.handleSize = 4
    project._scope.settings.segmentSize = null
  })

  test('leaves selections to the overlay that it cannot draw', () => {
    const { sync, update } = createSelection()
    const path = Path.circle({ center: [50, 50], radius: 20, selected: true })
    update()
    const { selection } = sync
    equals(update(true), true, 'with draw handlers')
    equals(sync.selection, null)
    equals(update(), true, 'without draw handlers')
    equals(sync.selection === selection, true)
    path.onDrawSelection = () => {}
    equals(update(), true, 'with a selection handler')
    equals(sync.selection, null)
    path.onDrawSelection = null
    equals(update(), true, 'without a selection handler')
    path.selectedColor = {
      gradient: { stops: ['red', 'blue'] },
      origin: [30, 50],
      destination: [70, 50]
    }
    equals(update(), true, 'with a gradient')
    equals(sync.selection, null)
    path.selectedColor = 'red'
    update()
    equals(getCurves(sync).length, 4)
  })

  test('changes give the same result as packing it all', () => {
    const { project, sync, update } = createSelection()
    // A linear congruential generator, for the same changes in each run:
    let seed = 1
    const random = count => {
      seed = (seed * 48271) % 0x7fffffff
      return seed % count
    }
    const getPoint = () => [random(100), random(100)]
    const create = [
      () => Path.circle(getPoint(), 1 + random(20)),
      () => Path.rectangle(getPoint(), [10, 20]),
      () => new PointText({ point: getPoint(), content: 'A' }),
      () =>
        new CompoundPath([Path.circle(getPoint(), 9), Path.circle([5, 5], 3)]),
      () =>
        new Group({
          children: [Path.circle(getPoint(), 5)],
          applyMatrix: !!random(2)
        }),
      () => new Layer()
    ]
    const changes = [
      item => (item.selected = !item.selected),
      item => (item.bounds.selected = !item.bounds.selected),
      item => (item.position.selected = true),
      item => item.translate(random(5), 3),
      item => item.rotate(random(90)),
      item => (item.visible = !item.visible),
      item => (item.selectedColor = ['red', 'blue', null][random(3)]),
      item => item.remove(),
      item => item.segments?.[0] && (item.segments[0].selected = true),
      item => item.segments?.[0] && (item.segments[0].point = getPoint()),
      item => {
        const groups = project.getItems({ class: Group })
        const group = groups[random(groups.length)]
        if (group && !(item instanceof Layer) && !group.isDescendant(item)) {
          group.addChild(item)
        }
      }
    ]
    for (let i = 0; i < 600; i++) {
      const items = project.getItems({})
      if (random(3) && items.length > 5) {
        changes[random(changes.length)](items[random(items.length)])
      } else if (items.length < 30) {
        create[random(create.length)]()
      }
      update()
      const fresh = new SelectionSync()
      fresh.sync(project, false)
      equals(
        [getCurves(sync), getMarkers(sync)],
        [getCurves(fresh), getMarkers(fresh)],
        `after change ${i}`
      )
    }
  })

  test('getCurvePieces() draws curves within a tenth of a pixel', () => {
    const { sync, update } = createSelection()
    const { curves } = Path.circle({
      center: [0, 0],
      radius: 30,
      selected: true
    })
    update()
    const { sizeClass } = getCurves(sync)[0]
    for (const scale of [0.1, 1, 10, 100]) {
      const count = getCurvePieces(sizeClass, scale)
      let distance = 0
      for (let i = 0; i < count; i++) {
        const [from, middle, to] = [i, i + 0.5, i + 1].map(value =>
          curves[0].getPointAtTime(value / count)
        )
        const line = to.subtract(from)
        distance = Math.max(
          distance,
          Math.abs(line.cross(middle.subtract(from))) / line.length
        )
      }
      equals(distance * scale <= 0.1, true, `at ${scale}`)
    }
    equals(getCurvePieces(0, 100), 1, 'lines')
  })
})
