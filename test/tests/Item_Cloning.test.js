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
import paper, {
  Color,
  CompoundPath,
  Gradient,
  Group,
  Path,
  PatternDefinition,
  Point,
  PointText,
  Shape,
  Size,
  SymbolDefinition,
  SymbolItem
} from 'paper'
import { equals, test } from '../helpers.js'

describe('Item Cloning', () => {
  function cloneAndCompare(item) {
    const copy = item.clone()
    equals(() => item.parent === copy.parent, true)
    equals(
      () => (
        // Cloned items appear above the original.
        item.nextSibling === copy
      ),
      true
    )
    if (item.name) {
      equals(() => copy.parent.children[copy.name] === copy, true)
    }
    equals(copy, item, 'item.clone()', { cloned: true })
    // Remove the cloned item to restore the document:
    copy.remove()
  }

  test('Path#clone()', () => {
    const path = new Path([10, 20], [30, 40])
    path.closed = true
    path.name = 'test'
    path.style = {
      strokeCap: 'round',
      strokeJoin: 'round',
      dashOffset: 10,
      dashArray: [10, 2, 10],
      fillColor: new Color(0, 0, 1),
      strokeColor: new Color(0, 0, 1),
      miterLimit: 5
    }
    path.clockwise = false
    path.opacity = 0.5
    path.locked = true
    path.visible = false
    path.blendMode = 'multiply'
    path.clipMask = true
    path.selected = true
    cloneAndCompare(path)
  })

  test('Path#clone() with gradient Color', () => {
    const colors = ['red', 'green', 'black']
    const gradient = new Gradient(colors, true)
    const color = new Color(gradient, [0, 0], [20, 20], [10, 10])
    const path = new Path([10, 20], [30, 40])
    path.fillColor = color
    cloneAndCompare(path)
  })

  test('CompoundPath#clone()', () => {
    const path1 = Path.rectangle([200, 200], [100, 100])
    const path2 = Path.rectangle([50, 50], [200, 200])
    const compound = new CompoundPath(path1, path2)
    cloneAndCompare(compound)
  })

  test('Layer#clone()', () => {
    Path.rectangle([200, 200], [100, 100])
    cloneAndCompare(paper.project.activeLayer)
  })

  test('Layer#clone() - check activeLayer', () => {
    const { project } = paper,
      { activeLayer } = project
    activeLayer.clone()
    // The active layer should not change when cloning layers.
    equals(() => activeLayer === project.activeLayer, true)
  })

  test('Group#clone()', () => {
    const path = Path.circle([150, 150], 60)
    path.style = {
      strokeCap: 'round',
      strokeJoin: 'round',
      dashOffset: 10,
      dashArray: [10, 2, 10],
      fillColor: new Color(0, 0, 1),
      strokeColor: new Color(0, 0, 1),
      miterLimit: 5
    }
    const secondPath = Path.circle([175, 175], 85)
    const group = new Group([path, secondPath])
    cloneAndCompare(group)
  })

  test('Group#clone() keeps the names of its children', () => {
    const group = new Group({ name: 'Group' })
    const inner = new Group({ name: 'Inner', parent: group })
    const createLeaf = parent =>
      Path.circle({ center: [0, 0], radius: 10, name: 'Leaf', parent })
    createLeaf(group)
    createLeaf(group)
    createLeaf(inner)
    const getNames = ({ children }) => children.map(({ name }) => name)
    const copy = group.clone()
    equals(copy.name, 'Group 1')
    for (const item of [group, copy, copy.clone(), group.clone(false)]) {
      equals(getNames(item), ['Inner', 'Leaf', 'Leaf'])
      equals(getNames(item.children.Inner), ['Leaf'])
      equals(item.children.Leaf === item.children[1], true)
    }
    const definition = new SymbolDefinition(group).clone().clone()
    equals(getNames(definition.item), ['Inner', 'Leaf', 'Leaf'])
  })

  test('PointText#clone()', () => {
    const pointText = new PointText(new Point(50, 50))
    pointText.content = 'test'
    pointText.position = pointText.position.add(100)
    pointText.style = {
      fontFamily: 'serif',
      fontSize: 20
    }
    pointText.justification = 'center'
    pointText.letterTracking = 100
    cloneAndCompare(pointText)
  })

  test('SymbolItem#clone()', () => {
    const path = Path.circle([150, 150], 60)
    const definition = new SymbolDefinition(path)
    const item = new SymbolItem(definition)
    item.position = [100, 100]
    item.rotate(90)
    cloneAndCompare(item)
  })

  test('Symbol#clone()', () => {
    const path = Path.circle([150, 150], 60)
    path.style = {
      strokeCap: 'round',
      strokeJoin: 'round',
      dashOffset: 10,
      dashArray: [10, 2, 10],
      fillColor: new Color(0, 0, 1),
      strokeColor: new Color(0, 0, 1),
      miterLimit: 5
    }
    path.selected = true
    const definition = new SymbolDefinition(path)
    definition.name = 'Circle'
    const copy = definition.clone()
    equals(definition.item, copy.item, 'definition.item')
    equals(copy.name, 'Circle', 'definition.name')
    equals(() => definition.project === copy.project, true)
  })

  test('Symbol#clone() keeps an item that is not centered in place', () => {
    const definition = new SymbolDefinition(
      Path.circle([150, 150], 60),
      true
    )
    equals(definition.clone().item.position, new Point(150, 150))
  })

  test('PatternDefinition#clone()', () => {
    const definition = new PatternDefinition(Path.circle([5, 5], 5), {
      size: [20, 20],
      spacing: [5, 5],
      pitch: [0.75, 1],
      shift: [0, 0.5],
      bottomInFront: true,
      name: 'Dots'
    })
    const copy = definition.clone()
    equals(definition.item, copy.item, 'definition.item')
    equals(copy.size, new Size(20, 20), 'definition.size')
    equals(copy.spacing, definition.spacing, 'definition.spacing')
    equals(copy.pitch, new Size(0.75, 1), 'definition.pitch')
    equals(copy.shift, new Point(0, 0.5), 'definition.shift')
    equals(copy.bottomInFront, true, 'definition.bottomInFront')
    equals(copy.equals(definition), true, 'equals()')
    copy.shift = [0, 0]
    equals(copy.equals(definition), false, 'equals() with another shift')
    equals(copy.name, 'Dots', 'definition.name')
  })

  test('Raster#clone()', () => {
    const path = Path.circle([150, 150], 60)
    path.style = {
      fillColor: new Color(0, 0, 1),
      strokeColor: new Color(0, 0, 1)
    }
    const raster = path.rasterize({ resolution: 72 })
    raster.opacity = 0.5
    raster.locked = true
    raster.visible = false
    raster.blendMode = 'multiply'
    raster.rotate(20).translate(100, 100)
    cloneAndCompare(raster)
  })

  test('Group with clipmask', () => {
    const path = Path.circle([100, 100], 30),
      path2 = Path.circle([100, 100], 20),
      group = new Group([path, path2])
    group.clipped = true
    cloneAndCompare(group)
  })

  test('Item#clone() without the current style of the project', () => {
    const createPath = () =>
      Path.rectangle({ point: [0, 0], size: [10, 10], fillColor: 'blue' })
    const path = createPath()
    const group = new Group([createPath()])
    const compound = new CompoundPath([createPath()])
    compound.fillColor = 'blue'
    const item = new SymbolDefinition(createPath()).place([5, 5])
    const shape = Shape.rectangle({ point: [0, 0], size: [10, 10] })
    paper.project.currentStyle = {
      fillColor: 'yellow',
      strokeColor: 'red',
      strokeWidth: 5
    }
    const getStyle = ({ fillColor, strokeColor, strokeWidth }) => [
      fillColor?.toCss(true),
      strokeColor,
      strokeWidth
    ]
    const expected = ['#0000ff', null, 1]
    equals(getStyle(path.clone()), expected, 'path')
    equals(getStyle(group.clone().firstChild), expected, 'child of a group')
    equals(getStyle(compound.clone()), expected, 'compound path')
    equals(getStyle(item.embed()), expected, 'embedded symbol')
    equals(getStyle(path.unite(path)), expected, 'boolean result')
    equals(getStyle(shape.toPath()), [undefined, null, 1], 'path of a shape')
  })

  test('Item#clone() Hierarchy', () => {
    const path1 = Path.circle([150, 150], 60)
    const path2 = Path.circle([150, 150], 60)
    const clone = path1.clone()
    equals(() => path2.isAbove(path1), true)
    equals(() => clone.isAbove(path1), true)
    equals(() => clone.isBelow(path2), true)
  })

  test('Item#clone() and #applyMatrix (#1225)', () => {
    const group = new Group({
      applyMatrix: false,
      children: [
        Shape.rectangle({
          size: [100, 100],
          point: [100, 100],
          strokeColor: 'red'
        })
      ]
    })

    group.translate(300, 300)

    equals(() => group.clone().matrix.translation, new Point(300, 300))
  })

  test('Clones of items keep the class of their data', () => {
    const path = new Path({ data: [1, 2, 3] })
    equals(() => Array.isArray(path.clone().data), true)
    equals(path.clone().data, [1, 2, 3])
    const item = new SymbolItem(new SymbolDefinition(Path.circle([0, 0], 5)))
    item.data = ['a']
    equals(() => Array.isArray(item.clone().data), true)
  })
})
