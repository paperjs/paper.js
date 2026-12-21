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
  Color,
  CompoundPath,
  Group,
  Layer,
  Matrix,
  PaperScope,
  Path,
  PatternDefinition,
  Point,
  PointText,
  Project,
  Raster,
  Rectangle,
  Shape,
  Size,
  SymbolItem
} from 'paper'
// The canvas pool is internal, so it's imported from its module:
import * as CanvasProvider from '../../src/canvas/canvasProvider.ts'
import { comparePixels, equals, test } from '../helpers.js'

describe('Item', () => {
  test('copyTo(project)', () => {
    const { project } = paper
    const path = new Path()
    const secondDoc = new Project()
    const copy = path.copyTo(secondDoc)
    equals(() => secondDoc.activeLayer.children.indexOf(copy) !== -1, true)
    equals(() => project.activeLayer.children.indexOf(copy) === -1, true)
    equals(() => copy !== path, true)
  })

  test('copyTo(layer)', () => {
    const { project } = paper
    const path = new Path()
    const layer = new Layer()
    const copy = path.copyTo(layer)
    equals(() => layer.children.indexOf(copy) !== -1, true)
    equals(() => project.layers[0].children.indexOf(copy) === -1, true)
  })

  test('clone()', () => {
    const { project } = paper
    const path = new Path()
    const copy = path.clone()
    equals(() => project.activeLayer.children.length, 2)
    equals(() => path !== copy, true)
  })

  test('equals() compares the effects', () => {
    const path = Path.circle({ center: [50, 50], radius: 20 })
    const copy = path.clone()
    path.effects = [{ type: 'outline' }]
    equals(path.equals(copy), false)
    copy.effects = [{ type: 'outline' }]
    equals(path.equals(copy), true)
    path.effects = []
    equals(path.equals(Path.circle({ center: [50, 50], radius: 20 })), true)
  })

  test('addChild(item)', () => {
    const { project } = paper
    const path = new Path()
    project.activeLayer.addChild(path)
    equals(() => project.activeLayer.children.length, 1)
  })

  test('item.name is null without a name, also once cleared', () => {
    const path = new Path({ name: 'circle' })
    equals(new Path().name, null)
    path.name = ''
    equals(path.name, null)
  })

  test('item.children is null for items without children', () => {
    equals(new Path().children, null)
    equals(new Group().children, [])
  })

  test('addChildren() on items without children', () => {
    const path = new Path()
    equals(path.addChildren([new Path()]), null)
    path.children = [new Path()]
    equals(path.children, null)
  })

  test('addChildren() inserts internal items, which have no ids', () => {
    const group = new Group()
    const paths = [
      new Path({ internal: true, insert: false }),
      new Path({ internal: true, insert: false })
    ]
    group.addChildren(paths)
    equals(group.children.length, 2)
  })

  test('setting item.parent', () => {
    const layer1 = paper.project.activeLayer
    const layer2 = new Layer()
    layer1.activate()
    const group = new Group()

    const path = new Path()
    equals(
      () => path.parent === layer1,
      true,
      'Path is a child of layer1 because it is active'
    )

    path.parent = layer2
    equals(
      () => path.parent === layer2,
      true,
      'The parent of path was set to layer2'
    )

    path.parent = group
    equals(
      () => path.parent === group,
      true,
      'The parent of path was set to group'
    )

    equals(
      () => layer2.children.indexOf(path) === -1,
      true,
      'The path is no longer a child of layer2'
    )

    const path2 = new Path({
      parent: group
    })
    equals(
      () => path2.parent === group,
      true,
      'setting the parent in the constructor'
    )
    equals(
      () => group.children.indexOf(path2) === 1,
      true,
      'the index of path2 is 1, because group already contains path from before'
    )
  })

  test('item.parent / item.isChild / item.isParent / item.layer', () => {
    const { project } = paper
    const secondDoc = new Project()
    const path = new Path()
    project.activeLayer.addChild(path)
    equals(() => project.activeLayer.children.indexOf(path) !== -1, true)
    equals(() => path.layer === project.activeLayer, true)
    secondDoc.activeLayer.addChild(path)
    equals(() => project.activeLayer.isChild(path), false)
    equals(() => path.layer === secondDoc.activeLayer, true)
    equals(() => path.isParent(project.activeLayer), false)
    equals(() => secondDoc.activeLayer.isChild(path), true)
    equals(() => path.isParent(secondDoc.activeLayer), true)
    equals(() => project.activeLayer.children.indexOf(path) === -1, true)
    equals(() => secondDoc.activeLayer.children.indexOf(path) === 0, true)
  })

  test('item.remove()', () => {
    const { project } = paper
    const path = new Path()
    equals(() => project.activeLayer.children.length, 1)
    path.remove()
    equals(() => project.activeLayer.children.length, 0)
    const group = new Group(path)
    equals(() => group.children.length, 1)
    path.remove()
    equals(() => group.children.length, 0)
  })

  test('Inserting an item into itself or its descendants (#2406)', () => {
    const layer = new Layer()
    // New items go into the active layer, which is now the new layer:
    const group = new Group()
    equals(() => group.parent === layer, true)
    equals(() => group.addChild(layer), null)
    equals(() => group.addChild(group), null)
    equals(() => layer.parent === null, true)
    equals(() => new Group({ children: [new Layer()] }).children.length, 0)
    const path = new Path()
    equals(() => group.addChildren([layer, path]).length, 1)
    equals(() => path.parent === group, true)
  })

  test('item.addChildren() / item.removeChildren()', () => {
    const { project } = paper,
      layer = project.activeLayer,
      path1 = new Path({ insert: false }),
      path2 = new Path({ insert: false, name: 'path2' })

    layer.addChildren([path1, path2])
    equals(() => path1.index, 0)
    equals(() => path2.index, 1)
    equals(() => path1.parent === layer, true)
    equals(() => path2.parent === layer, true)
    equals(() => layer.children.path2 === path2, true)
    layer.removeChildren()
    equals(() => path1.index, null)
    equals(() => path2.index, null)
    equals(() => path1.parent, null)
    equals(() => path2.parent, null)
    equals(() => layer.children.path2 === undefined, true)

    layer.children = [path1, path2]
    equals(() => path1.index, 0)
    equals(() => path2.index, 1)
    equals(() => path1.parent === layer, true)
    equals(() => path2.parent === layer, true)
    equals(() => layer.children.path2 === path2, true)
    layer.children = []
    equals(() => path1.index, null)
    equals(() => path2.index, null)
    equals(() => path1.parent, null)
    equals(() => path2.parent, null)
    equals(() => layer.children.path2 === undefined, true)
  })

  test('item.lastChild / item.firstChild', () => {
    const { project } = paper
    const path1 = new Path()
    const path2 = new Path()
    equals(() => project.activeLayer.firstChild === path1, true)
    equals(() => project.activeLayer.lastChild === path2, true)
  })

  test('item.nextSibling / item.previousSibling', () => {
    const path1 = new Path()
    const path2 = new Path()
    equals(() => path1.previousSibling == null, true)
    equals(() => path1.nextSibling === path2, true)
    equals(() => path2.previousSibling === path1, true)
    equals(() => path2.nextSibling == null, true)
  })

  test('item.replaceWith(other)', () => {
    const { project } = paper
    const path1 = new Path()
    const path2 = new Path()
    const path3 = new Path()
    equals(() => project.activeLayer.children.length, 3)
    equals(() => path1.replaceWith(path2), true)
    equals(() => project.activeLayer.children.length, 2)
    equals(() => path1.parent == null, true)
    equals(() => path2.previousSibling == null, true)
    equals(() => path2.nextSibling === path3, true)
  })

  test('item.replaceWith(...items)', () => {
    const { project } = paper
    const path1 = new Path()
    const path2 = new Path()
    const group = new Group([new Path(), new Path()])
    const path3 = new Path()
    const children = group.children.slice()
    equals(() => group.replaceWith(children[0], children[1], path1), true)
    equals(() => group.parent == null, true)
    equals(project.activeLayer.children, [
      path2,
      children[0],
      children[1],
      path1,
      path3
    ])
  })

  test('group.ungroup()', () => {
    const layer = paper.project.activeLayer
    const path1 = Path.rectangle([0, 0], [10, 10])
    const path2 = Path.rectangle([20, 0], [10, 10])
    // A nested group that keeps its own matrix:
    const path3 = Path.rectangle([0, 20], [10, 10])
    const nested = new Group({ children: [path3], applyMatrix: false })
    const group = new Group({
      children: [path1, path2, nested],
      applyMatrix: false,
      clipped: true
    })
    // Scale the group by 2 around (5, 5), the center of its bounds, which are
    // those of its clipping mask:
    group.scale(2)
    equals(group.ungroup(), [path1, path2, nested])
    equals(group.parent, null)
    equals(layer.children, [path1, path2, nested])
    // The children keep their place, and the mask is released:
    equals(path1.bounds, new Rectangle(-5, -5, 20, 20))
    equals(path2.bounds, new Rectangle(35, -5, 20, 20))
    equals(nested.bounds, new Rectangle(-5, 35, 20, 20))
    equals(nested.matrix, new Matrix(2, 0, 0, 2, -5, -5))
    equals(path3.segments[0].point, new Point(0, 20))
    equals(path1.clipMask, false)
    equals(group.applyMatrix, false)
    equals(layer.ungroup(), null)
  })

  test('item.replaceWith(item)', () => {
    const item = new Path()
    equals(() => item.replaceWith(item), false)
    equals(() => item.parent != null, true)
  })

  test('item.insertChild(0, child)', () => {
    const { project } = paper
    const path1 = new Path()
    const path2 = new Path()
    project.activeLayer.insertChild(0, path2)
    equals(() => path2.index < path1.index, true)
  })

  test('item.insertAbove(other)', () => {
    const path1 = new Path()
    const path2 = new Path()
    equals(() => path2.index > path1.index, true)
    equals(() => path1.insertAbove(path2) === path1, true)
    equals(() => path2.index < path1.index, true)
    equals(() => paper.project.activeLayer.lastChild === path1, true)
  })

  test('item.insertBelow(other)', () => {
    const path1 = new Path()
    const path2 = new Path()
    equals(() => path2.index > path1.index, true)
    equals(() => path2.insertBelow(path1) === path2, true)
    equals(() => path2.index < path1.index, true)
    equals(() => paper.project.activeLayer.lastChild === path1, true)
  })

  test('item.insertAbove(item)', () => {
    const path = new Path()
    equals(() => path.insertAbove(path) == null, true)
    equals(() => path.insertBelow(path) == null, true)
  })

  test('item.sendToBack()', () => {
    new Path()
    const path2 = new Path()
    path2.sendToBack()
    equals(() => path2.index === 0, true)
  })

  test('item.bringToFront()', () => {
    const path1 = new Path()
    new Path()
    path1.bringToFront()
    equals(() => path1.index === 1, true)
  })

  test('item.isDescendant(other) / item.isAncestor(other)', () => {
    const { project } = paper
    const path = new Path()
    equals(() => path.isDescendant(project.activeLayer), true)
    equals(() => project.activeLayer.isDescendant(path), false)
    equals(() => path.isAncestor(project.activeLayer), false)
    equals(() => project.activeLayer.isAncestor(path), true)

    // an item can't be its own descendant:
    equals(
      () => project.activeLayer.isDescendant(project.activeLayer),
      false
    )
    // an item can't be its own ancestor:
    equals(() => project.activeLayer.isAncestor(project.activeLayer), false)
  })

  test('item.addChildren(items)', () => {
    const path1 = new Path(),
      path2 = new Path(),
      path3 = new Path(),
      group = new Group([path1, path2, path3])

    function check(i1, i2, i3) {
      equals(() => group.children.length, 3)
      equals(() => path1.index, i1)
      equals(() => path2.index, i2)
      equals(() => path3.index, i3)
    }
    check(0, 1, 2)
    group.addChild(path1)
    check(2, 0, 1)
    group.addChild(path2)
    check(1, 2, 0)
    group.addChildren([path1, path2, path3])
    check(0, 1, 2)
  })

  test('item.isGroupedWith(other)', () => {
    const path = new Path()
    const path2 = new Path()
    const group = new Group([path])
    const secondGroup = new Group([path2])

    equals(() => path.isGroupedWith(path2), false)
    secondGroup.addChild(path)
    equals(() => path.isGroupedWith(path2), true)
    equals(() => path.isGroupedWith(group), false)
    equals(() => path.isDescendant(secondGroup), true)
    equals(() => secondGroup.isDescendant(path), false)
    equals(() => secondGroup.isDescendant(secondGroup), false)
    equals(() => path.isGroupedWith(secondGroup), false)
    paper.project.activeLayer.addChild(path)
    equals(() => path.isGroupedWith(path2), false)
    paper.project.activeLayer.addChild(path2)
    equals(() => path.isGroupedWith(path2), false)
  })

  test('reverseChildren()', () => {
    const { project } = paper
    const path = new Path()
    new Path()
    const path3 = new Path()
    equals(() => project.activeLayer.firstChild === path, true)
    project.activeLayer.reverseChildren()
    equals(() => project.activeLayer.firstChild === path, false)
    equals(() => project.activeLayer.firstChild === path3, true)
    equals(() => project.activeLayer.lastChild === path, true)
  })

  test('Check item#project when moving items across projects', () => {
    const doc1 = new Project()
    const path = new Path()
    const group = new Group()
    group.addChild(new Path())

    equals(() => path.project === doc1, true)
    const doc2 = new Project()
    doc2.activeLayer.addChild(path)
    equals(() => path.project === doc2, true)

    doc2.activeLayer.addChild(group)
    equals(() => group.children[0].project === doc2, true)
  })

  test('group.selected', () => {
    const path = new Path([0, 0])
    const path2 = new Path([0, 0])
    const group = new Group([path, path2])
    path.selected = true
    equals(() => group.selected, false)
    equals(paper.project.selectedItems, [path])

    path.selected = false
    equals(() => group.selected, false)

    group.selected = true
    equals(() => group.selected, true)
    equals(() => path.selected, false)
    equals(() => path2.selected, false)
    equals(paper.project.selectedItems, [group])

    group.selected = false
    equals(() => group.selected, false)
    equals(paper.project.selectedItems, [])

    // Setting selected = false leaves the selection of descendants and their
    // segments as it is:
    path.segments[0].selected = true
    group.selected = true
    equals(() => path.selected, true)
    equals(paper.project.selectedItems, [group, path])
    group.selected = false
    equals(() => path.selected, true)
    equals(() => path.segments[0].selected, true)
    equals(paper.project.selectedItems, [path])
    path.selected = false

    // The paths of compound paths are selected on their own, by their
    // segments:
    const compound = new CompoundPath([
      Path.rectangle([0, 0], [10, 10]),
      Path.rectangle([20, 0], [10, 10])
    ])
    compound.firstChild.segments[0].selected = true
    equals(() => compound.selected, false)
    equals(() => compound.firstChild.selected, true)
    equals(paper.project.selectedItems, [compound.firstChild])
    compound.selected = true
    compound.selected = false
    equals(() => compound.firstChild.segments[0].selected, true)
    paper.project.deselectAll()
    equals(() => compound.firstChild.selected, false)
    equals(() => compound.firstChild.segments[0].selected, false)
    equals(paper.project.selectedItems, [])
    compound.remove()

    group.fullySelected = true
    equals(() => group.selected, true)
    equals(() => path.selected, true)
    equals(() => path2.selected, true)
    equals(paper.project.selectedItems, [group, path, path2])

    group.fullySelected = false
    equals(() => group.selected, false)
    equals(() => path.selected, false)
    equals(() => path2.selected, false)
  })

  test('item.bounds.selected and item.strokeBounds.selected (#1030)', () => {
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      strokeColor: 'black',
      strokeWidth: 10
    })
    path.strokeBounds.selected = true
    equals(path.strokeBounds.selected, true, 'strokeBounds.selected')
    equals(path.bounds.selected, false, 'bounds.selected')
    equals(path.selected, false, 'selected')
    path.bounds.selected = true
    path.strokeBounds.selected = false
    equals(path.strokeBounds.selected, false, 'strokeBounds.selected')
    equals(path.bounds.selected, true, 'bounds.selected')
  })

  test('Check parent children object for named item', () => {
    const path1 = new Path({ name: 'test' })
    const layer = paper.project.activeLayer
    equals(() => layer.children.test === path1, true)

    const path2 = new Path({ name: 'test' })

    equals(() => layer.children.test === path1, true)

    path2.remove()

    equals(() => layer.children.test === path1, true)

    path1.remove()

    equals(() => !layer.children.test, true)
  })

  test('Named child access 1', () => {
    const path1 = new Path({ name: 'test' })
    const path2 = new Path({ name: 'test' })
    const layer = paper.project.activeLayer

    equals(() => layer.children.test === path1, true)

    path1.remove()

    equals(() => layer.children.test === path2, true)

    path2.remove()

    equals(() => layer.children.test === undefined, true)
  })

  test('Named child access 2', () => {
    const path1 = new Path({ name: 'test' })
    const path2 = new Path({ name: 'test' })
    const layer = paper.project.activeLayer

    const group = new Group()

    group.addChild(path2)

    equals(() => layer.children.test === path1, true)

    path1.remove()

    equals(() => layer.children.test === undefined, true)

    equals(() => group.children.test === path2, true)

    path2.remove()

    equals(() => group.children.test === undefined, true)

    group.addChild(path2)

    equals(() => group.children.test === path2, true)

    layer.addChild(path2)

    equals(() => group.children.test === undefined, true)

    equals(() => layer.children.test === path2, true)

    layer.addChild(path1)

    equals(() => layer.children.test === path2, true)

    path2.remove()

    equals(() => layer.children.test === path1, true)
  })

  test('Setting name of child back to null', () => {
    const path1 = new Path({ name: 'test' })
    const path2 = new Path({ name: 'test' })
    const layer = paper.project.activeLayer

    equals(() => layer.children.test === path1, true)

    path1.name = null

    equals(() => layer.children.test === path2, true)

    path2.name = null

    equals(() => layer.children.test === undefined, true)
  })

  test('Renaming item', () => {
    const path = new Path({ name: 'test' })
    path.name = 'test2'
    const layer = paper.project.activeLayer

    equals(() => layer.children.test === undefined, true)

    equals(() => layer.children.test2 === path, true)
  })

  test('Changing item#position.x', () => {
    const path = Path.circle(new Point(50, 50), 50)
    path.position.x += 5
    equals(
      path.position.toString(),
      '{ x: 55, y: 50 }',
      'path.position.x += 5'
    )
  })

  test('Naming a removed item', () => {
    const path = new Path()
    path.remove()
    path.name = 'test'
    equals(() => path.name, 'test')
  })

  test('Naming a layer', () => {
    const layer = new Layer()
    layer.name = 'test'
    equals(() => layer.name, 'test')
  })

  test('Cloning a linked size', () => {
    const path = new Path([40, 75], [140, 75])
    let error = null
    try {
      path.bounds.size.clone()
    } catch (e) {
      error = e
    }
    let description = 'Cloning a linked size should not throw an error'
    if (error) {
      description += ': ' + error
    }
    equals(error == null, true, description)
  })

  test('Item#className', () => {
    equals(new Group().className, 'Group')
    equals(new Path().className, 'Path')
    equals(new CompoundPath().className, 'CompoundPath')
    equals(new Raster().className, 'Raster')
    equals(new SymbolItem().className, 'SymbolItem')
    equals(new PointText().className, 'PointText')
  })

  test('Item#isInserted', () => {
    const item = new Path()
    equals(item.isInserted(), true)
    item.remove()
    equals(item.isInserted(), false)

    const group = new Group(item)
    equals(item.isInserted(), true)
    group.remove()
    equals(item.isInserted(), false)
  })

  test('Item#isEditable()', () => {
    const item = new Path()
    const group = new Group(item)
    equals(item.isEditable(), true)
    group.locked = true
    equals(item.isEditable(), false)
    group.locked = false
    group.visible = false
    equals(item.isEditable(), false)
  })

  test('Item#data', () => {
    let item = new Path()
    const description =
      'When accessed before any data was set, a plain object is created for us'
    equals(
      Object.getPrototypeOf(item.data) === Object.prototype,
      true,
      description
    )

    item = new Path()
    item.data.test = true
    equals(item.data.test, true, description)

    item = new Path()
    const point = new Point()
    item.data.point = point
    equals(item.data.point, point, 'We can set basic types on data')

    item = new Path()
    item.data = {
      testing: true
    }
    equals(
      item.data.testing,
      true,
      'we can set data using an object literal'
    )

    item = new Path({
      data: {
        testing: true
      }
    })
    equals(
      item.data.testing,
      true,
      'we can set data using an object literal constructor'
    )

    // TODO: add tests to see if importing and exporting of Item#data works
  })

  test('Item#blendMode in a transformed Group', () => {
    const layer = new Layer()
    Path.rectangle({
      size: [100, 100],
      fillColor: new Color(1, 0, 0)
    })

    const path2 = Path.circle({
      radius: 25,
      center: [50, 50],
      fillColor: new Color(0, 1, 0),
      blendMode: 'screen'
    })

    let raster = layer.rasterize({ resolution: 72, insert: false })
    equals(
      raster.getPixel(0, 0),
      new Color(1, 0, 0, 1),
      'Top left pixel should be red'
    )
    equals(
      raster.getPixel(50, 50),
      new Color(1, 1, 0, 1),
      'Middle center pixel should be yellow'
    )

    path2.position = [0, 0]

    const group = new Group(path2)
    group.position = [50, 50]

    raster = layer.rasterize({ resolution: 72, insert: false })
    equals(
      raster.getPixel(0, 0),
      new Color(1, 0, 0, 1),
      'Top left pixel should be red'
    )
    equals(
      raster.getPixel(50, 50),
      new Color(1, 1, 0, 1),
      'Middle center pixel should be yellow'
    )
  })

  test(`Item#blendMode = 'multiply'`, () => {
    // Multiply blends each channel as backdrop * source / 255, which canvas
    // draws natively, computed by hand below:
    const layer = new Layer()
    Path.rectangle({
      size: [100, 100],
      fillColor: '#ff8033' // 255, 128, 51
    })
    Path.rectangle({
      size: [100, 100],
      fillColor: '#3366ff', // 51, 102, 255
      blendMode: 'multiply'
    })
    const raster = layer.rasterize({ resolution: 72, insert: false })
    // 255 * 51 / 255, 128 * 102 / 255 (51.2), 51 * 255 / 255:
    equals(
      raster.getPixel(50, 50),
      new Color(51 / 255, 51 / 255, 51 / 255, 1),
      'pixel'
    )
  })

  test(`Item#blendMode = 'pin-light'`, () => {
    // Pin light replaces the backdrop with 2 * source where that is darker for
    // sources below 50%, and with 2 * source - 255 where that is lighter for
    // sources above, computed by hand for each channel below:
    const layer = new Layer()
    Path.rectangle({
      size: [100, 100],
      fillColor: '#645032' // 100, 80, 50
    })
    new Group({
      children: [
        Path.rectangle({
          size: [50, 100],
          fillColor: '#1e64e6' // 30, 100, 230
        }),
        Path.rectangle({
          point: [50, 0],
          size: [50, 100],
          fillColor: '#c8148c' // 200, 20, 140
        })
      ],
      blendMode: 'pin-light'
    })
    const raster = layer.rasterize({ resolution: 72, insert: false })

    function getColor(red, green, blue) {
      return new Color(red / 255, green / 255, blue / 255, 1)
    }

    // min(100, 60), min(80, 200), max(50, 205):
    equals(raster.getPixel(25, 50), getColor(60, 80, 205), 'left pixel')
    // max(100, 145), min(80, 40), max(50, 25):
    equals(raster.getPixel(75, 50), getColor(145, 40, 50), 'right pixel')
  })

  test('paper.support.nativeBlendModes (#2349)', () => {
    // Canvas supports the CSS blend modes, and Paper.js emulates its own:
    const nativeModes = paper.support.nativeBlendModes
    ;[
      'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge',
      'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion',
      'hue', 'saturation', 'color', 'luminosity'
    ].forEach(mode => {
      equals(nativeModes[mode], true, mode)
    })
    ;['add', 'subtract', 'average', 'pin-light', 'negation'].forEach(
      mode => {
        equals(nativeModes[mode], false, mode)
      }
    )
  })

  test('Item#opacity', () => {
    const layer = new Layer()
    Path.rectangle({
      size: [100, 100],
      fillColor: 'white'
    })

    const circle = Path.circle({
      radius: 25,
      center: [50, 50],
      fillColor: 'red'
    })

    const red = new Color(1, 0, 0, 1)
    const white = new Color(1, 1, 1, 1)

    equals(
      layer.rasterize({ resolution: 72, insert: false }).getPixel(50, 50),
      red,
      'Center pixel should be red'
    )
    circle.opacity = 0
    equals(
      layer.rasterize({ resolution: 72, insert: false }).getPixel(50, 50),
      white,
      'Center pixel should be white'
    )
    circle.opacity = -1
    equals(
      layer.rasterize({ resolution: 72, insert: false }).getPixel(50, 50),
      white,
      'Center pixel should be white'
    )
    circle.opacity = 1
    equals(
      layer.rasterize({ resolution: 72, insert: false }).getPixel(50, 50),
      red,
      'Center pixel should be red'
    )
    circle.opacity = 2
    equals(
      layer.rasterize({ resolution: 72, insert: false }).getPixel(50, 50),
      red,
      'Center pixel should be red'
    )
  })

  test('Item#opacity and Item#blendMode on items larger than the view (#1644)', () => {
    // Items that are composited through a temporary canvas used to allocate
    // it for their full bounds, which fails for sizes beyond the browsers'
    // canvas size limits. Test the colors that the view draws, with the
    // expected values calculated by hand for the 100x100 view:
    const huge = 100000

    function testPixels(pixels, name) {
      paper.view.update()
      const { pixelRatio } = paper.view,
        ctx = paper.view.element.getContext('2d')
      for (let i = 0; i < pixels.length; i++) {
        const point = pixels[i][0],
          expected = pixels[i][1],
          actual = Array.from(
            ctx.getImageData(
              point[0] * pixelRatio,
              point[1] * pixelRatio,
              1,
              1
            ).data
          )
        // Allow for rounding of half-transparent channels:
        equals(
          () =>
            actual.every(
              (value, j) => Math.abs(value - expected[j]) <= 1
            ),
          true,
          name +
          ' at ' +
          point +
          ': ' +
          actual +
          ', expected: ' +
          expected
        )
      }
    }

    const transparent = [0, 0, 0, 0],
      halfRed = [255, 0, 0, 128],
      halfBlue = [0, 0, 255, 128]

    // A group with opacity, with a huge child that covers the left of the view
    // up to x = 50, and a circle that lies within the view on its right:
    let group = new Group({
      children: [
        Path.rectangle({
          from: [-huge, -huge],
          to: [50, huge],
          fillColor: 'red'
        }),
        Path.circle({
          center: [75, 50],
          radius: 20,
          fillColor: 'blue'
        })
      ],
      opacity: 0.5
    })
    testPixels(
      [
        [[0, 0], halfRed],
        [[25, 50], halfRed],
        [[48, 99], halfRed],
        [[52, 10], transparent],
        [[75, 50], halfBlue],
        [[60, 50], halfBlue],
        [[75, 25], transparent],
        [[99, 99], transparent]
      ],
      'opacity'
    )

    // Groups entirely outside the view aren't drawn:
    group.position = group.position.add(2 * huge, 0)
    testPixels(
      [[[25, 50], transparent], [[75, 50], transparent]],
      'outside of the view'
    )
    group.remove()

    // Nested in an opacity group, a multiplying group with a huge blue
    // rectangle that covers the top right of the view, from 40, 50 on:
    // Red * blue = black, and blue over nothing stays blue.
    group = new Group({
      children: [
        Path.rectangle({
          from: [-huge, -huge],
          to: [60, huge],
          fillColor: 'red'
        }),
        new Group({
          children: [
            Path.rectangle({
              from: [40, -huge],
              to: [huge, 50],
              fillColor: 'blue'
            })
          ],
          blendMode: 'multiply'
        })
      ],
      opacity: 0.5
    })
    testPixels(
      [
        [[20, 25], halfRed],
        [[20, 75], halfRed],
        [[50, 25], [0, 0, 0, 128]],
        [[50, 75], halfRed],
        [[80, 25], halfBlue],
        [[80, 75], transparent]
      ],
      'nested opacity and blend mode'
    )
    group.remove()

    // An emulated blend mode with a huge green rectangle that covers the right
    // of the view from x = 50 on, over a red background: Red + green = yellow.
    const background = Path.rectangle({
      from: [0, 0],
      to: [100, 100],
      fillColor: 'red'
    })
    group = new Group({
      children: [
        Path.rectangle({
          from: [50, -huge],
          to: [huge, huge],
          fillColor: new Color(0, 1, 0)
        })
      ],
      blendMode: 'add'
    })
    testPixels(
      [
        [[25, 50], [255, 0, 0, 255]],
        [[75, 0], [255, 255, 0, 255]],
        [[75, 99], [255, 255, 0, 255]],
        [[99, 50], [255, 255, 0, 255]]
      ],
      'emulated blend mode'
    )
    background.remove()
    group.remove()

    // A clipped group with opacity, with a huge clip mask that covers the
    // left of the view up to x = 50, over a huge red rectangle:
    group = new Group({
      children: [
        Path.rectangle({
          from: [-huge, -huge],
          to: [50, huge]
        }),
        Path.rectangle({
          from: [-huge, -huge],
          to: [huge, huge],
          fillColor: 'red'
        })
      ],
      clipped: true,
      opacity: 0.5
    })
    testPixels(
      [
        [[25, 50], halfRed],
        [[48, 0], halfRed],
        [[52, 50], transparent]
      ],
      'clipped'
    )
    group.remove()

    // When zooming in, the view only shows a part of the group. The view
    // shows 25..75 now, so the edge of the red rectangle at 50 is at 50 in
    // the view, and the circle at 75 at its right edge:
    new Group({
      children: [
        Path.rectangle({
          from: [-huge, -huge],
          to: [50, huge],
          fillColor: 'red'
        }),
        Path.circle({
          center: [75, 50],
          radius: 20,
          fillColor: 'blue'
        })
      ],
      opacity: 0.5
    })
    paper.view.zoom = 2
    testPixels(
      [
        [[25, 50], halfRed],
        [[48, 50], halfRed],
        [[52, 50], transparent],
        [[99, 50], halfBlue]
      ],
      'zoomed view'
    )
    paper.view.zoom = 1
  })

  test('Item#opacity and Item#blendMode on reused temporary canvases', () => {
    // Temporary canvases are reused when they are large enough, so they need
    // to be cleared:
    function testPixels(pixels, name) {
      paper.view.update()
      const { pixelRatio } = paper.view,
        ctx = paper.view.element.getContext('2d')
      for (const [point, expected] of pixels) {
        const actual = Array.from(
          ctx.getImageData(
            point[0] * pixelRatio,
            point[1] * pixelRatio,
            1,
            1
          ).data
        )
        // Allow for rounding of half-transparent channels:
        equals(
          () => actual.every((value, i) => Math.abs(value - expected[i]) <= 1),
          true,
          `${name} at ${point}: ${actual}, expected: ${expected}`
        )
      }
    }

    // Draw a group with opacity that covers the whole view, to leave a large
    // temporary canvas with blue pixels behind:
    const group = new Group({
      children: [
        Path.rectangle({
          from: [0, 0],
          to: [100, 100],
          fillColor: 'blue'
        })
      ],
      opacity: 0.5
    })
    testPixels([[[50, 50], [0, 0, 255, 128]]], 'large group')
    group.remove()

    // A circle with a fill, a stroke and opacity over a red background, which
    // is composited through a temporary canvas:
    Path.rectangle({
      from: [0, 0],
      to: [100, 100],
      fillColor: 'red'
    })
    const circle = Path.circle({
      center: [50, 50],
      radius: 20,
      fillColor: 'lime',
      strokeColor: 'lime',
      opacity: 0.5
    })
    testPixels(
      [
        [[50, 50], [128, 128, 0, 255]],
        [[32, 32], [255, 0, 0, 255]],
        [[90, 90], [255, 0, 0, 255]]
      ],
      'opacity'
    )
    circle.remove()

    // An emulated blend mode over the red background: Red + green = yellow.
    new Group({
      children: [
        Path.circle({
          center: [50, 50],
          radius: 20,
          fillColor: 'lime'
        })
      ],
      blendMode: 'add'
    })
    testPixels(
      [
        [[50, 50], [255, 255, 0, 255]],
        [[32, 32], [255, 0, 0, 255]],
        [[90, 90], [255, 0, 0, 255]]
      ],
      'blendMode'
    )
  })

  test('Item#shadowOffset and Item#shadowBlur with opacity (#1628)', () => {
    // Items with both a fill and a stroke and an opacity are composited
    // through a temporary canvas, and cast their shadow when compositing it.
    function getPixel(point) {
      const { pixelRatio } = paper.view,
        ctx = paper.view.element.getContext('2d')
      return Array.from(
        ctx.getImageData(
          point[0] * pixelRatio,
          point[1] * pixelRatio,
          1,
          1
        ).data
      )
    }

    function testPixels(pixels, name) {
      paper.view.update()
      for (let i = 0; i < pixels.length; i++) {
        const point = pixels[i][0],
          expected = pixels[i][1],
          actual = getPixel(point)
        // Allow for rounding of half-transparent channels, which Node.js'
        // canvas does more coarsely for blurred shadows with an alpha:
        equals(
          () =>
            actual.every(
              (value, j) => Math.abs(value - expected[j]) <= 2
            ),
          true,
          name +
          ' at ' +
          point +
          ': ' +
          actual +
          ', expected: ' +
          expected
        )
      }
    }

    // A square with a hard shadow, offset to the bottom right of it, without
    // any overlap: The item covers 9..31, the shadow 49..71.
    let path = Path.rectangle({
      from: [10, 10],
      to: [30, 30],
      fillColor: 'red',
      strokeColor: 'red',
      strokeWidth: 2,
      shadowColor: 'black',
      shadowOffset: [40, 40],
      opacity: 0.5
    })
    testPixels(
      [
        [[20, 20], [255, 0, 0, 128]],
        [[52, 52], [0, 0, 0, 128]],
        [[60, 60], [0, 0, 0, 128]],
        [[68, 68], [0, 0, 0, 128]],
        [[75, 75], [0, 0, 0, 0]]
      ],
      'shadowOffset'
    )

    // The shadow is transformed with the item: Zoomed by 2 around the view's
    // center, the square from 30 to 40 covers 9..31 in the view again, and
    // its shadow 49..71.
    path.remove()
    path = Path.rectangle({
      from: [30, 30],
      to: [40, 40],
      fillColor: 'red',
      strokeColor: 'red',
      strokeWidth: 1,
      shadowColor: 'black',
      shadowOffset: [20, 20],
      opacity: 0.5
    })
    paper.view.zoom = 2
    testPixels(
      [
        [[20, 20], [255, 0, 0, 128]],
        [[52, 52], [0, 0, 0, 128]],
        [[60, 60], [0, 0, 0, 128]],
        [[68, 68], [0, 0, 0, 128]],
        [[75, 75], [0, 0, 0, 0]]
      ],
      'shadowOffset in a zoomed view'
    )
    paper.view.zoom = 1
    path.remove()

    // A blurred shadow without an offset: Compare it to the shadow that the
    // canvas draws directly without opacity, composited at half opacity.
    path = Path.rectangle({
      from: [40, 40],
      to: [60, 60],
      fillColor: 'red',
      strokeColor: 'red',
      strokeWidth: 2,
      shadowColor: 'black',
      shadowBlur: 10
    })
    paper.view.update()
    const points = [[50, 36], [50, 33], [50, 30], [64, 50], [64, 64]],
      pixels = points.map(point => {
        const pixel = getPixel(point)
        return [point, [0, 0, 0, Math.round(pixel[3] / 2)]]
      })
    equals(
      () => pixels.every(pixel => pixel[1][3] > 0),
      true,
      'The blurred shadow reaches all tested points'
    )
    path.opacity = 0.5
    testPixels(pixels, 'shadowBlur')
    path.remove()

    // Groups don't draw shadows themselves, and children with different
    // shadows don't stop them from drawing:
    const group = new Group({
      children: [
        Path.rectangle({
          from: [10, 10],
          to: [30, 30],
          fillColor: 'red',
          shadowColor: 'black',
          shadowOffset: [40, 40]
        }),
        Path.rectangle({
          from: [10, 40],
          to: [30, 50],
          fillColor: 'red',
          shadowColor: 'black',
          shadowOffset: [40, 0]
        })
      ],
      opacity: 0.5
    })
    testPixels(
      [
        [[20, 20], [255, 0, 0, 128]],
        [[20, 45], [255, 0, 0, 128]]
      ],
      'group with different shadows'
    )
    group.remove()
  })

  test('Groups with an opacity draw the shadows of their children', () => {
    // The group is drawn through a temporary canvas, which needs to cover
    // the shadow of its child, from 50 to 70:
    new Group({
      children: [
        Path.rectangle({
          from: [10, 10],
          to: [30, 30],
          fillColor: 'red',
          shadowColor: 'black',
          shadowOffset: [40, 40]
        })
      ],
      opacity: 0.5
    })
    paper.view.update()
    const { pixelRatio } = paper.view
    const { data } = paper.view.element
      .getContext('2d')
      .getImageData(60 * pixelRatio, 60 * pixelRatio, 1, 1)
    equals(data[3] / 255, 0.5, null, { tolerance: 0.01 })
  })

  test('Item#paintOrder (#1731)', () => {
    // The fill covers the inner half of the stroke painted before it:
    const props = {
      from: [10, 10],
      to: [30, 30],
      fillColor: 'red',
      strokeColor: 'blue',
      strokeWidth: 10,
      paintOrder: 'stroke'
    }
    ;[Path.rectangle(props), Shape.rectangle(props)].forEach(item => {
      const name = item.className,
        raster = item.rasterize({ resolution: 72, insert: false })
      equals(raster.getPixel(3, 3), new Color(0, 0, 1, 1), name + ' stroke')
      equals(raster.getPixel(7, 7), new Color(1, 0, 0, 1), name + ' fill')
      item.paintOrder = 'fill'
      equals(
        item.rasterize({ resolution: 72, insert: false }).getPixel(7, 7),
        new Color(0, 0, 1, 1),
        name + ' stroke over the fill'
      )
    })
  })

  test('Item#paintOrder with shadow (#1731)', () => {
    // The item casts the shadow of its fill and stroke together, as in the
    // default order, but with the fill painted over the stroke:
    function createPath(props) {
      return Path.rectangle(
        Object.assign(
          {
            from: [10, 10],
            to: [30, 30],
            fillColor: 'red'
          },
          props
        )
      )
    }
    const shadow = {
      strokeColor: 'blue',
      strokeWidth: 10,
      shadowColor: 'black',
      shadowBlur: 4,
      shadowOffset: [8, 8]
    }
    comparePixels(
      createPath(Object.assign({ paintOrder: 'stroke' }, shadow)),
      new Group(createPath(shadow), createPath())
    )
  })

  test('Item#rasterize() includes shadows', () => {
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      fillColor: 'red',
      shadowColor: 'black',
      shadowOffset: [20, 20]
    })
    const raster = path.rasterize({ resolution: 72, insert: false })
    equals(raster.bounds, new Rectangle(10, 10, 40, 40))
    equals(raster.getPixel(35, 35), new Color(0, 0, 0, 1), 'the shadow')
  })

  test('Item#rasterize() with opacity (#1644)', () => {
    // Rasterizing draws into the raster's own canvas, away from the view:
    const group = new Group({
      children: [
        Path.rectangle({
          from: [200, 200],
          to: [300, 300],
          fillColor: 'red'
        }),
        Path.rectangle({
          from: [250, 200],
          to: [300, 250],
          fillColor: 'blue'
        })
      ],
      opacity: 0.5
    })
    const raster = group.rasterize({ resolution: 72, insert: false })
    equals(raster.getPixel(25, 25), new Color(1, 0, 0, 128 / 255))
    equals(raster.getPixel(75, 25), new Color(0, 0, 1, 128 / 255))
    equals(raster.getPixel(75, 75), new Color(1, 0, 0, 128 / 255))
  })

  test('Item#applyMatrix', () => {
    equals(() => new Path({ applyMatrix: true }).applyMatrix, true)
    equals(() => new Path({ applyMatrix: false }).applyMatrix, false)
    equals(() => new Raster({ applyMatrix: false }).applyMatrix, false)
    equals(() => new Raster({ applyMatrix: true }).applyMatrix, false)

    const { applyMatrix } = paper.settings
    paper.settings.applyMatrix = true
    equals(() => new Path().applyMatrix, true)
    equals(() => new Raster().applyMatrix, false)
    paper.settings.applyMatrix = false
    equals(() => new Path().applyMatrix, false)
    equals(() => new Raster().applyMatrix, false)
    paper.settings.applyMatrix = applyMatrix

    const path = Path.rectangle({
      size: [100, 100],
      position: [0, 0]
    })

    path.applyMatrix = false

    equals(path.matrix, new Matrix(), 'path.matrix before scaling')
    equals(
      path.bounds,
      new Rectangle(-50, -50, 100, 100),
      'path.bounds before scaling'
    )
    equals(
      path.segments[3].point,
      new Point(-50, 50),
      'path.segments[3].point before scaling'
    )

    path.scale(1, 2)

    equals(
      path.matrix,
      new Matrix().scale(1, 2),
      'path.matrix after scaling'
    )
    equals(
      path.bounds,
      new Rectangle(-50, -100, 100, 200),
      'path.bounds after scaling'
    )
    equals(
      path.segments[3].point,
      new Point(-50, 50),
      'path.segments[3].point after scaling'
    )

    path.applyMatrix = true

    equals(
      path.matrix,
      new Matrix(),
      'path.matrix after setting path.applyMatrix = true;'
    )
    equals(
      path.bounds,
      new Rectangle(-50, -100, 100, 200),
      'path.bounds after setting path.applyMatrix = true;'
    )
    equals(
      path.segments[3].point,
      new Point(-50, 100),
      'path.segments[3].point after setting path.applyMatrix = true;'
    )
  })

  test('PaperScope#settings.insertItems', () => {
    const { insertItems } = paper.settings
    paper.settings.insertItems = true

    let path1, path2

    equals(() => {
      path1 = new Path()
      return path1.parent === paper.project.activeLayer
    }, true)
    paper.settings.insertItems = false

    equals(() => {
      path2 = new Path()
      return path2.parent === null
    }, true)

    equals(() => paper.project.activeLayer.children.length, 1)

    paper.project.activeLayer.addChild(path2)

    equals(() => paper.project.activeLayer.children.length, 2)

    paper.settings.insertItems = insertItems
  })

  test('Item#pivot', () => {
    const path1 = Path.rectangle({
      point: [50, 50],
      size: [100, 100],
      strokeColor: 'red',
      applyMatrix: false
    })

    const path2 = Path.rectangle({
      point: [50, 50],
      size: [100, 100],
      strokeColor: 'green',
      applyMatrix: true
    })

    // The pivot is in the parent's coordinates, and moves along with the
    // item, whether it applies its matrix or not:
    const pivot = new Point(100, 100)
    const difference = new Point(100, 100)
    for (const path of [path1, path2]) {
      path.pivot = pivot
      equals(path.pivot, pivot, 'applyMatrix: ' + path.applyMatrix + ', set')
      path.position = path.position.add(difference)
      equals(
        path.pivot,
        pivot.add(difference),
        'applyMatrix: ' + path.applyMatrix + ', moved'
      )
    }
  })

  test('Item#pivot of items that keep their matrix (#1272)', () => {
    const shape = Shape.rectangle({ point: [0, 0], size: [100, 50] })
    shape.position = shape.position.add(100, 100)
    // A point in the parent's coordinates, where the shape is now:
    shape.pivot = shape.bounds.topLeft
    equals(shape.pivot, new Point(100, 100), 'pivot')
    equals(shape.position, new Point(100, 100), 'position')
    shape.rotate(90)
    equals(shape.pivot, new Point(100, 100), 'pivot after rotating')
    equals(shape.bounds, new Rectangle(50, 100, 50, 100), 'bounds')
    // Copies and JSON keep it where it is:
    equals(shape.clone().pivot, shape.pivot, 'clone()')
    const imported = shape.project.importJson(shape.exportJson())
    equals(imported.pivot, shape.pivot, 'importJson()')
    imported.remove()
  })

  test('Path#toShape() of a path with a pivot', () => {
    const path = Path.rectangle({ point: [0, 0], size: [100, 50] })
    path.rotate(30)
    path.pivot = path.bounds.topLeft
    const shape = path.toShape(false)
    equals(shape.bounds, path.bounds, 'bounds')
    equals(shape.pivot, path.pivot, 'pivot')
  })

  test('Item#position with irregular shape, #pivot and rotation', () => {
    const path1 = new Path([[0, 0], [200, 100], [0, 100]])
    const path2 = path1.clone()
    path2.pivot = path2.position
    equals(
      path1.position,
      new Point(100, 50),
      'path1.position, before rotation'
    )
    path1.rotate(45)
    equals(
      path1.position,
      new Point(64.64466, 50),
      'path1.position, after rotation'
    )
    equals(
      path2.position,
      new Point(100, 50),
      'path2.position with pivot, before rotation'
    )
    path2.rotate(45)
    equals(
      path2.position,
      new Point(100, 50),
      'path2.position with pivot, after rotation'
    )
  })

  test('Item#scaling, #rotation', () => {
    const expected = new Rectangle(100, 50, 100, 200)

    const rect1 = Path.rectangle({
      from: [100, 100],
      to: [200, 200],
      applyMatrix: false
    })
    const rect2 = rect1.clone()

    rect1.scaling = [2, 1]
    rect1.rotation = 90
    equals(
      rect1.bounds,
      expected,
      'rect1.bounds, setting rect1.scaling before rect1.rotation'
    )

    rect2.rotation = 90
    rect2.scaling = [2, 1]
    equals(
      rect2.bounds,
      expected,
      'rect2.bounds, setting rect2.scaling before rect2.rotation'
    )

    const shape1 = Shape.rectangle({
      from: [100, 100],
      to: [200, 200]
    })
    const shape2 = shape1.clone()

    shape1.scaling = [2, 1]
    shape1.rotation = 90
    equals(
      shape1.bounds,
      expected,
      'shape1.bounds, setting shape1.scaling before shape1.rotation'
    )

    shape2.rotation = 90
    shape2.scaling = [2, 1]
    equals(
      shape2.bounds,
      expected,
      'shape2.bounds, setting shape2.scaling before shape2.rotation'
    )
  })

  test('Item#scaling = 0 (#1816)', () => {
    const circle = Path.circle({
      radius: 100,
      center: [100, 100],
      fillColor: 'red',
      applyMatrix: false
    })

    circle.translate(100, 100)
    circle.scaling = 0
    equals(
      circle.bounds,
      new Rectangle(200, 200, 0, 0),
      'circle.bounds, with scaling = 0'
    )

    circle.scaling = 1
    equals(
      circle.bounds,
      new Rectangle(100, 100, 200, 200),
      'circle.bounds, with scaling = 1'
    )

    circle.scaling = [0, 1]
    equals(
      circle.bounds,
      new Rectangle(200, 100, 0, 200),
      'circle.bounds, with scaling = [0, 1]'
    )

    circle.scaling = 1
    equals(
      circle.bounds,
      new Rectangle(100, 100, 200, 200),
      'circle.bounds, with scaling = 1'
    )

    const rect = Path.rectangle({
      center: [100, 100],
      size: [200, 100],
      fillColor: 'red',
      applyMatrix: false
    })

    rect.translate(100, 100)
    rect.rotate(45)

    rect.scaling = 0
    equals(
      rect.bounds,
      new Rectangle(200, 200, 0, 0),
      'rect.bounds, with scaling = 0'
    )
    equals(rect.rotation, 45)

    rect.scaling = 1
    equals(
      rect.bounds,
      new Rectangle(93.93398, 93.93398, 212.13203, 212.13203),
      'rect.bounds, with scaling = 1'
    )
    equals(rect.rotation, 45)
  })

  test('Item#position pivot point and caching (#1503)', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(20))
    item.pivot = new Point(0, 0)
    item.bounds
    item.translate(5, 5)
    equals(item.position, new Point(5, 5))
  })

  test('Children global matrices are cleared after parent transformation', () => {
    const item = Path.rectangle(new Point(0, 0), new Size(100))
    const group = new Group({ children: [item], applyMatrix: false })
    equals(item.localToGlobal(item.getPointAt(0)), new Point(0, 0))
    group.translate(100, 0)
    equals(item.localToGlobal(item.getPointAt(0)), new Point(100, 0))
  })

  test('Sibling global matrices are cleared after parent transformation (#1750)', () => {
    function createItem() {
      return Path.rectangle({
        point: [0, 0],
        size: [100, 100],
        applyMatrix: false
      })
    }

    // The example from the issue: The first sibling rebuilds the parent's
    // global matrix, which must not validate the stale one of the second:
    const item1 = createItem(),
      item2 = createItem(),
      group = new Group({ children: [item1, item2], applyMatrix: false })
    equals(item1.localToGlobal([0, 0]), new Point(0, 0), 'item1 before')
    equals(item2.localToGlobal([0, 0]), new Point(0, 0), 'item2 before')
    group.translate(100, 0)
    equals(item1.localToGlobal([0, 0]), new Point(100, 0), 'item1 after')
    equals(item2.localToGlobal([0, 0]), new Point(100, 0), 'item2 after')

    // The same with global matrices cached by drawing:
    paper.view.update()
    group.translate(0, 50)
    equals(
      item2.localToGlobal([0, 0]),
      new Point(100, 50),
      'item2 after drawing'
    )
    equals(
      item1.localToGlobal([0, 0]),
      new Point(100, 50),
      'item1 after drawing'
    )

    // Changing an item's own matrix:
    item1.translate(10, 0)
    equals(
      item1.localToGlobal([0, 0]),
      new Point(110, 50),
      'item1 after own translation'
    )
    equals(
      item2.localToGlobal([0, 0]),
      new Point(100, 50),
      'item2 after item1 translation'
    )

    // Deeper nesting, moving the grandparent and asking the children first:
    const outer = new Group({ children: [group], applyMatrix: false })
    equals(
      item2.globalMatrix,
      new Matrix(1, 0, 0, 1, 100, 50),
      'item2.globalMatrix nested'
    )
    outer.translate(0, 25)
    equals(
      item2.globalMatrix,
      new Matrix(1, 0, 0, 1, 100, 75),
      'item2.globalMatrix after outer translation'
    )
    equals(
      item1.globalMatrix,
      new Matrix(1, 0, 0, 1, 110, 75),
      'item1.globalMatrix after outer translation'
    )
    equals(
      group.globalMatrix,
      new Matrix(1, 0, 0, 1, 100, 75),
      'group.globalMatrix after outer translation'
    )

    // Moving an item to another parent, and removing it:
    const other = new Group({ applyMatrix: false })
    other.translate(0, 200)
    equals(
      other.globalMatrix,
      new Matrix(1, 0, 0, 1, 0, 200),
      'other.globalMatrix'
    )
    other.addChild(item2)
    equals(
      item2.globalMatrix,
      new Matrix(1, 0, 0, 1, 0, 200),
      'item2.globalMatrix in other group'
    )
    item2.remove()
    equals(item2.globalMatrix, new Matrix(), 'item2.globalMatrix removed')
  })

  test('Item#rasterize() with empty bounds', () => {
    Path.line([0, 0], [100, 0]).rasterize()
    paper.view.update() // This should not throw
    expect.assertions(0)
  })

  test('Item#fitBounds(rectangle[, fit])', () => {
    // A 10 x 20 item in a 50 x 50 rectangle: To be contained, its height
    // becomes 50, to cover the rectangle its width, and to fill it, both.
    const path = Path.rectangle([0, 0, 10, 20])
    path.fitBounds([0, 0, 50, 50], 'cover')
    equals(path.bounds, new Rectangle(0, -25, 50, 100), 'cover')
    path.fitBounds([0, 0, 50, 50])
    equals(
      path.bounds,
      new Rectangle(12.5, 0, 25, 50),
      'contain by default'
    )
    path.fitBounds([0, 0, 50, 50], 'contain')
    equals(path.bounds, new Rectangle(12.5, 0, 25, 50), 'contain')
    path.fitBounds([0, 0, 50, 50], 'fill')
    equals(path.bounds, new Rectangle(0, 0, 50, 50), 'fill')
  })

  test('Item#fitBounds() with empty rectangles and items', () => {
    ;['contain', 'cover', 'fill'].forEach(fit => {
      // An empty rectangle can't scale the item, so it's only centered in
      // it, keeping its size:
      const path = Path.rectangle([0, 0, 10, 20])
      path.fitBounds(new Rectangle(30, 40, 0, 0), fit)
      equals(
        path.bounds,
        new Rectangle(25, 30, 10, 20),
        'into an empty rectangle, ' + fit
      )
      // A line can only be scaled by its width:
      const line = Path.line([0, 0], [10, 0])
      line.fitBounds(new Rectangle(0, 0, 50, 50), fit)
      equals(
        line.bounds,
        new Rectangle(0, 25, 50, 0),
        'a horizontal line, ' + fit
      )
    })
  })

  test('Item#rasterize() bounds', () => {
    const circle = Path.circle({
      center: [50, 50],
      radius: 5,
      fillColor: 'red'
    })
    equals(
      () => circle.bounds,
      new Rectangle({ x: 45, y: 45, width: 10, height: 10 })
    )
    equals(
      () => circle.rasterize({ resolution: 72 }).bounds,
      new Rectangle({ x: 45, y: 45, width: 10, height: 10 })
    )
    equals(
      () => circle.rasterize({ resolution: 144 }).bounds,
      new Rectangle({ x: 45, y: 45, width: 10, height: 10 })
    )
    equals(
      () => circle.rasterize({ resolution: 200 }).bounds,
      new Rectangle({ x: 45.14, y: 45.14, width: 9.72, height: 9.72 })
    )
    equals(
      () => circle.rasterize({ resolution: 400 }).bounds,
      new Rectangle({ x: 45.05, y: 45.05, width: 9.9, height: 9.9 })
    )
    equals(
      () => circle.rasterize({ resolution: 600 }).bounds,
      new Rectangle({ x: 45.02, y: 45.02, width: 9.96, height: 9.96 })
    )
    equals(
      () => circle.rasterize({ resolution: 1000 }).bounds,
      new Rectangle({ x: 45.032, y: 45.032, width: 9.936, height: 9.936 })
    )
    equals(
      () => {
        const raster = circle.rasterize({ resolution: 1000 })
        // Reusing the raster for a 2nd rasterization should leave it in place.
        return circle.rasterize({ resolution: 1000, raster }).bounds
      },
      new Rectangle({ x: 45.032, y: 45.032, width: 9.936, height: 9.936 })
    )
  })

  test('Item#draw() with CompoundPath as clip item', () => {
    function createdClippedGroup(invertedOrder) {
      const compound = new CompoundPath({
        children: [
          Path.circle(new Point(50, 50), 50),
          Path.circle(new Point(100, 50), 50)
        ],
        fillRule: 'evenodd'
      })

      const rectangle = Shape.rectangle(
        new Point(0, 0),
        new Point(150, 50)
      )

      const group = new Group()
      group.children = invertedOrder
        ? [compound, rectangle]
        : [rectangle, compound]
      group.fillColor = 'black'
      group.clipped = true
      return group
    }

    comparePixels(createdClippedGroup(true), createdClippedGroup(false))
  })

  test('Item#draw() with opacity and a matrix in a clipped group (#1594)', () => {
    // Items with an opacity are drawn through a temporary canvas, which needs
    // the clip item of their parent too, without the item's own matrix. The
    // same in a clipped group with a matrix of its own:
    function createClippedGroup(item, matrix) {
      return new Group({
        applyMatrix: false,
        matrix,
        children: [
          Path.rectangle({
            point: [0, 0],
            size: [100, 100],
            clipMask: true
          }),
          item
        ]
      })
    }

    function createNested() {
      return new Group({
        applyMatrix: false,
        matrix: new Matrix(0.5, 0, 0, 0.5, 0, 0),
        children: [
          Path.rectangle({
            point: [0, 0],
            size: [400, 400],
            fillColor: 'red'
          })
        ],
        opacity: 0.5
      })
    }

    function createDirect() {
      return Path.rectangle({
        point: [0, 0],
        size: [200, 200],
        fillColor: 'red',
        opacity: 0.5
      })
    }

    const matrix = new Matrix(2, 0, 0, 2, 10, 20)
    comparePixels(
      createClippedGroup(createNested()),
      createClippedGroup(createDirect()),
      'item with a matrix'
    )
    comparePixels(
      createClippedGroup(createNested(), matrix),
      createClippedGroup(createDirect(), matrix),
      'item with a matrix in a group with a matrix'
    )
  })

  test('settings.insertItems for items created from other items (#1721)', () => {
    const { settings } = paper,
      path = Path.rectangle([0, 0], [100, 100]),
      circle = Path.circle([100, 100], 50),
      shape = Shape.rectangle([0, 0], [100, 100])

    function create(insert) {
      // Explicit insert arguments override the setting, so only pass them
      // when defined:
      const options = insert !== undefined ? { insert } : undefined
      return {
        'clone()': path.clone(options),
        'clone({ deep: false })': path.clone(
          Object.assign({ deep: false }, options)
        ),
        'unite()': path.unite(circle, options),
        'subtract({ trace: false })': path.subtract(
          circle,
          Object.assign({ trace: false }, options)
        ),
        'rasterize()': path.rasterize(
          Object.assign({ resolution: 72 }, options)
        ),
        'toShape()': path.toShape(insert),
        'toPath()': shape.toPath(insert)
      }
    }

    function check(items, inserted, message) {
      for (const [name, item] of Object.entries(items)) {
        equals(item.isInserted(), inserted, name + ' ' + message)
        item.remove()
      }
    }

    check(create(), true, 'with insertItems')
    settings.insertItems = false
    check(create(), false, 'without insertItems')
    check(create(true), true, 'with insert: true, without insertItems')
    settings.insertItems = true
    check(create(false), false, 'with insert: false')
  })

  test('item.transform() with options.strokes', () => {
    function createPath(props) {
      return Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        strokeColor: 'black',
        strokeWidth: 2,
        ...props
      })
    }

    function scale(item, hor, ver = hor) {
      return item.transform(new Matrix().scale(hor, ver), { strokes: true })
    }

    // Without the option, applying a matrix leaves strokes as they are:
    let path = createPath()
    path.scale(2)
    equals(path.strokeWidth, 2, 'default')

    equals(scale(createPath(), 2).strokeWidth, 4, 'uniform scale')
    // Non-uniform scaling uses the square root of the determinant:
    equals(scale(createPath(), 2, 8).strokeWidth, 8, 'non-uniform scale')
    path = createPath()
    path.transform(new Matrix().rotate(45), { strokes: true })
    equals(path.strokeWidth, 2, 'rotation')
    // The dashes scale along with the width:
    path = scale(createPath({ dashArray: [4, 2], dashOffset: 1 }), 2)
    equals(path.dashArray, [8, 4], 'dashArray')
    equals(path.dashOffset, 2, 'dashOffset')
    // Groups pass it on to their children:
    const group = new Group([createPath(), createPath({ strokeWidth: 1 })])
    scale(group, 3)
    equals(group.children[0].strokeWidth, 6, 'group child 1')
    equals(group.children[1].strokeWidth, 3, 'group child 2')
    // Compound paths scale their own stroke, which is the one they draw:
    const compound = new CompoundPath({
      children: [createPath(), createPath()],
      strokeColor: 'black',
      strokeWidth: 2
    })
    equals(scale(compound, 2).strokeWidth, 4, 'compound path')
    // Items that keep their matrix already scale the stroke when drawing:
    path = scale(createPath({ applyMatrix: false }), 2)
    equals(path.strokeWidth, 2, 'applyMatrix: false')
    equals(path.strokeBounds, new Rectangle(-2, -2, 24, 24))
    // And non-scaling strokes keep their width:
    path = scale(createPath({ strokeScaling: false }), 2)
    equals(path.strokeWidth, 2, 'strokeScaling: false')
  })

  test('item.applyMatrix = true keeps the strokes as they are drawn', () => {
    function createPath(props) {
      return Path.line({
        from: [0, 0],
        to: [10, 0],
        strokeColor: 'black',
        strokeWidth: 2,
        dashArray: [4, 2],
        dashOffset: 1,
        applyMatrix: false,
        ...props
      })
    }

    function check(path, message) {
      equals(path.strokeWidth, 4, `${message}: strokeWidth`)
      equals(path.dashArray, [8, 4], `${message}: dashArray`)
      equals(path.dashOffset, 2, `${message}: dashOffset`)
    }

    let path = createPath()
    path.scale(2, [0, 0])
    const bounds = path.strokeBounds
    path.applyMatrix = true
    check(path, 'path')
    equals(path.strokeBounds, bounds, 'path: strokeBounds')

    // A group that kept its matrix applies it to its children:
    let group = new Group({
      children: [createPath({ applyMatrix: true }), createPath()],
      applyMatrix: false
    })
    group.scale(2)
    group.applyMatrix = true
    check(group.firstChild, 'group.applyMatrix')
    // Children that keep their matrix draw their strokes through it:
    equals(group.lastChild.strokeWidth, 2, 'child with applyMatrix: false')
    equals(group.lastChild.strokeBounds.height, 4)
    // Matrix#apply() can apply the matrices of all of them:
    group = new Group({ children: [createPath()], applyMatrix: false })
    group.scale(2)
    group.matrix.apply()
    check(group.firstChild, 'group.matrix.apply()')

    // Non-scaling strokes were not drawn scaled, so they keep their width:
    path = createPath({ strokeScaling: false })
    path.scale(2)
    path.applyMatrix = true
    equals(path.strokeWidth, 2, 'strokeScaling: false')

    // The matrix of an item that applies it transforms it like transform():
    path = createPath({ applyMatrix: true })
    path.matrix.scale(2)
    equals(path.strokeWidth, 2, 'matrix.scale() with applyMatrix')
    path.matrix = new Matrix().scale(2)
    equals(path.strokeWidth, 2, 'setting matrix with applyMatrix')
  })

  test('PaperScope#settings.transform', () => {
    const matrix = new Matrix().scale(2)
    const settings = paper.settings.transform

    function createPath() {
      return Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        strokeColor: 'black',
        fillColor: {
          gradient: { stops: ['red', 'blue'] },
          origin: [0, 0],
          destination: [10, 0]
        }
      })
    }

    equals(settings, {}, 'no defaults at first')
    settings.strokes = true
    settings.gradients = false
    try {
      let path = createPath().transform(matrix)
      equals(path.strokeWidth, 2, 'strokes from the settings')
      equals(path.fillColor.destination, new Point(10, 0), 'gradients too')
      path = createPath().transform(matrix, { strokes: false })
      equals(path.strokeWidth, 1, 'the option wins')
      equals(path.fillColor.destination, new Point(10, 0), 'the rest stays')
      path = createPath().scale(2, [0, 0])
      equals(path.strokeWidth, 2, 'scale() follows the settings')
      path = createPath()
      path.position = [15, 5]
      equals(path.fillColor.origin, new Point(0, 0), 'and so does #position')
      // What the library transforms itself stays as it is:
      path = createPath()
      path.strokeBounds = new Rectangle(0, 0, 40, 40)
      equals(path.strokeWidth, 1, 'setting #strokeBounds keeps the stroke')
      equals(path.strokeBounds, new Rectangle(0, 0, 40, 40), 'and fits')
    } finally {
      delete settings.strokes
      delete settings.gradients
    }
    const path = createPath().transform(matrix)
    equals(path.strokeWidth, 1, 'back to the defaults')
    equals(path.fillColor.destination, new Point(20, 0), 'back to the defaults')
  })

  test('item.transform() with options.gradients and options.patterns', () => {
    const matrix = new Matrix().translate(5, 0)
    const definition = new PatternDefinition(
      Path.rectangle({ size: [2, 2], fillColor: 'red', insert: false })
    )

    function createPath(fillColor) {
      return Path.rectangle({ point: [0, 0], size: [10, 10], fillColor })
    }

    function createGradient() {
      return {
        gradient: { stops: ['red', 'blue'] },
        origin: [0, 0],
        destination: [10, 0]
      }
    }

    let path = createPath(createGradient()).transform(matrix)
    equals(path.fillColor.origin, new Point(5, 0), 'gradient, default')
    path = createPath(createGradient())
    path.transform(matrix, { gradients: false })
    equals(path.bounds.x, 5, 'the path moves')
    equals(path.fillColor.origin, new Point(0, 0), 'gradients: false')
    equals(path.fillColor.destination, new Point(10, 0), 'gradients: false')
    // The option leaves patterns alone, and reaches the children of groups:
    path = createPath({ pattern: definition })
    const group = new Group([path, createPath(createGradient())])
    group.transform(matrix, { gradients: false })
    equals(path.fillColor.matrix, matrix, 'pattern with gradients: false')
    equals(group.lastChild.fillColor.origin, new Point(0, 0), 'group child')

    path = createPath({ pattern: definition }).transform(matrix)
    equals(path.fillColor.matrix, matrix, 'pattern, default')
    path = createPath({ pattern: definition })
    path.transform(matrix, { patterns: false })
    equals(path.fillColor.matrix, new Matrix(), 'patterns: false')
    // A gradient that two paths share only transforms with the one moved:
    const shared = new Color(createGradient())
    path = createPath(shared)
    const other = createPath(shared)
    path.transform(matrix)
    equals(path.fillColor.origin, new Point(5, 0), 'shared gradient')
    equals(other.fillColor.origin, new Point(0, 0), 'shared gradient, other')
    // Items that keep their matrix leave their colors in place as well:
    path = createPath(createGradient())
    path.applyMatrix = false
    path.transform(matrix, { gradients: false })
    equals(path.fillColor.origin, new Point(0, 0), 'applyMatrix: false')
  })

  test('Canvases asked for with settings are new (CanvasProvider)', () => {
    // A released canvas already has its context, without the settings:
    const released = CanvasProvider.getCanvas({ width: 1, height: 1 })
    CanvasProvider.releaseCanvas(released)
    const canvas = CanvasProvider.getCanvas(
      { width: 1, height: 1 },
      { willReadFrequently: true }
    )
    equals(canvas !== released, true)
  })

  test('Released canvases free their pixels (CanvasProvider)', () => {
    // Keeping released canvases at their size kept their pixels allocated
    // for the life of the page:
    const canvases = []
    for (let i = 0; i < 12; i++) {
      canvases.push(CanvasProvider.getCanvas({ width: 500, height: 500 }))
    }
    canvases.forEach(canvas => {
      CanvasProvider.releaseCanvas(canvas)
    })
    equals(
      canvases.every(canvas => canvas.width === 0 && canvas.height === 0),
      true,
      'zero size'
    )
    equals(CanvasProvider.canvases.length <= 8, true, 'at most 8 kept')
    // Reused canvases get the requested size, with their pixels cleared:
    const canvas = CanvasProvider.getCanvas({ width: 20, height: 10 })
    equals(
      new Size(canvas.width, canvas.height),
      new Size(20, 10),
      'reused'
    )
    CanvasProvider.releaseCanvas(canvas)
  })

  test('Reused canvases keep their size (CanvasProvider)', () => {
    // Resizing a canvas reallocates its pixels, so small canvases are kept at
    // their size, and reused for smaller sizes with the minimum option, cleared
    // and with their context reset:
    let ctx = CanvasProvider.getContext({ width: 20, height: 10 })
    ctx.fillRect(0, 0, 20, 10)
    ctx.translate(5, 5)
    CanvasProvider.releaseCanvas(ctx)
    const { canvases } = CanvasProvider
    equals(canvases[canvases.length - 1], ctx.canvas, 'kept')
    ctx = CanvasProvider.getContext({ width: 10, height: 5 }, { minimum: true })
    equals(canvases.includes(ctx.canvas), false, 'reused')
    equals(
      new Size(ctx.canvas.width, ctx.canvas.height),
      new Size(20, 10),
      'size'
    )
    equals(
      () => ctx.getImageData(0, 0, 20, 10).data.every(value => value === 0),
      true
    )
    const { a, b, c, d, e, f } = ctx.getTransform()
    equals(new Matrix(a, b, c, d, e, f), new Matrix(), 'transform')
    CanvasProvider.releaseCanvas(ctx)
  })

  test('Item#rasterize() leaves no large canvases allocated (#2228)', () => {
    // NOTE: The temporary canvases are only observable through
    // CanvasProvider, so check that the canvases that it keeps after drawing
    // a large item with opacity at pixel ratio 2 retain at most 8 × 256 × 256
    // pixels:
    Path.rectangle({
      from: [0, 0],
      to: [1000, 1000],
      fillColor: 'red',
      opacity: 0.5
    })
    paper.project.activeLayer.rasterize({ resolution: 144, insert: false })
    const { canvases } = CanvasProvider,
      pixels = canvases.reduce(
        (sum, canvas) => sum + canvas.width * canvas.height,
        0
      )
    equals(canvases.length <= 8, true, 'at most 8 kept')
    equals(pixels <= 8 * 256 * 256, true, `retained pixels: ${pixels}`)
  })

  test('Creating an item without a project throws a clear error (#1889)', () => {
    const scope = paper
    let message
    new PaperScope().activate()
    try {
      new Path()
    } catch (e) {
      message = e.message
    }
    scope.activate()
    equals(
      message,
      'Unable to create an item without a project. Call ' +
      'paper.setup() or create a Project first.'
    )
  })

  test('Item#on() and #off() with objects, and #once()', () => {
    const path = new Path()
    const calls = []
    const handlers = {
      custom: () => calls.push('custom'),
      other: () => calls.push('other')
    }
    path.on(handlers)
    path.emit('custom')
    path.emit('other')
    path.off(handlers)
    path.emit('custom')
    path.once('custom', () => calls.push('once'))
    path.emit('custom')
    path.emit('custom')
    equals(calls, ['custom', 'other', 'once'])
  })

  test('item.name keeps the old name when it rejects a new one', () => {
    const path = new Path({ name: 'path' })
    expect(() => {
      path.name = '1'
    }).toThrow(`Unsupported name: '1', names can't consist of numbers only.`)
    equals(path.parent.children.path === path, true)
  })

  test('Names that are properties of objects and arrays', () => {
    const { project } = paper
    const layer = project.activeLayer
    const path1 = new Path({ name: 'constructor' })
    const path2 = new Path({ name: 'toString' })
    const path3 = new Path({ name: 'hasOwnProperty' })
    equals(project.getItem({ name: 'constructor' }) === path1, true)
    // Such names can't replace what the list of children has itself:
    equals(layer.children.constructor === Array, true)
    equals(typeof layer.children.toString, 'function')
    const copy = path1.clone()
    equals(copy.name, 'constructor 1')
    path2.name = null
    path3.remove()
    path1.remove()
    equals(layer.children.length, 2)
    const path = new Path([[0, 0], [10, 0]])
    path.firstSegment.name = 'valueOf'
    path.firstSegment.name = null
    equals(path.segments.length, 2)
    new Layer({ name: 'constructor' }).remove()
    // Removing the first of two items named after an array method preserves it:
    const s1 = new Path({ name: 'slice' })
    const s2 = new Path({ name: 'slice' })
    s1.remove()
    equals(typeof layer.children.slice, 'function')
    s2.remove()
  })

  test('Deprecated JSON, SVG and CSS names warn once', () => {
    const path = Path.circle({ center: [50, 50], radius: 20, fillColor: 'red' })
    // The warnings only reach the console:
    const { warn } = console
    const warnings = []
    console.warn = message => {
      warnings.push(message)
    }
    try {
      equals(path.exportJSON(), path.exportJson())
      equals(path.exportJSON(), path.exportJson())
      equals(
        path.exportSVG({ asString: true }),
        path.exportSvg({ asString: true })
      )
      equals(paper.project.exportJSON(), paper.project.exportJson())
      equals(path.fillColor.toCSS(true), '#ff0000')
    } finally {
      console.warn = warn
    }
    equals(warnings, [
      'Item#exportJSON() is deprecated, use Item#exportJson() instead.',
      'Item#exportSVG() is deprecated, use Item#exportSvg() instead.',
      'Project#exportJSON() is deprecated, use Project#exportJson() instead.',
      'Color#toCSS() is deprecated, use Color#toCss() instead.'
    ])
  })
})
