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
  AreaText,
  CompoundPath,
  Group,
  Layer,
  Path,
  Project,
  Raster,
  Size
} from 'paper'
import { equals, test } from '../helpers.js'

describe('Containers', () => {
  const owners = {
    Group: () => ({
      owner: new Group(),
      createItem: () => new Path({ insert: false })
    }),
    CompoundPath: () => ({
      owner: new CompoundPath(),
      createItem: () => new Path({ insert: false })
    })
  }

  for (const [name, createOwner] of Object.entries(owners)) {
    test(`${name}: adding, inserting and removing children`, () => {
      const { owner, createItem } = createOwner()
      const [a, b, c, d] = [1, 2, 3, 4].map(createItem)
      const isOrder = (...items) => (
        owner.children.length === items.length &&
        items.every((item, i) => owner.children[i] === item && item.index === i)
      )
      equals(owner.addChild(b) === b, true, 'addChild()')
      equals(owner.insertChild(0, a) === a, true, 'insertChild()')
      equals(owner.addChildren([c, null, d, c]).length, 2, 'addChildren()')
      equals(isOrder(a, b, c, d), true, 'inserted')
      owner.insertChildren(0, [d, b])
      equals(isOrder(d, b, a, c), true, 'moved')
      owner.reverseChildren()
      equals(isOrder(c, a, b, d), true, 'reversed')
      const removed = owner.removeChildren(1, 3)
      equals(removed[0] === a && removed[1] === b, true, 'removed')
      equals(isOrder(c, d), true, 'remaining')
      equals(owner.removeChildren(1, null)[0] === d, true, 'to the end')
      equals(a.index === null && !a.isInserted(), true, 'removed state')
      owner.children = [a, b]
      equals(isOrder(a, b), true, 'children')
      const { children } = owner
      owner.children = children
      equals(isOrder(a, b), true, 'its own children')
      owner.children = children.reverse()
      equals(isOrder(b, a), true, 'its own children, reversed')
      equals(owner.clear().length, 2, 'clear()')
      equals(isOrder(), true, 'cleared')
      equals(owner.addChildren([]), null, 'nothing to add')
    })
  }

  test('Items that can not have children stay without them', () => {
    const items = [
      new Path(),
      new Raster(new Size(1, 1)),
      new AreaText({ content: 'a' })
    ]
    for (const item of items) {
      const path = new Path()
      const { parent } = path
      equals(item.addChild(path), null)
      equals(path.addTo(item), null)
      equals(path.parent === parent, true, 'stays where it was')
      equals(item.children, null)
    }
  })

  test('new Path({ parent }) with a parent that takes no children', () => {
    const path = new Path({ parent: new Path() })
    equals(path.parent, null)
    equals(path.project === paper.project, true)
  })

  test('Compound paths only take paths', () => {
    const compoundPath = new CompoundPath()
    const group = new Group([new Path([[0, 0], [10, 10]])])
    equals(compoundPath.addChild(group), null)
    equals(group.isInserted(), true)
    equals(compoundPath.length, 0)
    compoundPath.addChildren([group, new Path([[0, 0], [10, 0]])])
    equals(compoundPath.length, 10)
  })

  test('Items other than layers go into the active layer', () => {
    const { project } = paper
    const layer = new Layer()
    const path = new Path({ insert: false })
    equals(path.addTo(project) === path, true)
    equals(path.parent === layer, true)
    equals(project.addLayer(path), null)
    equals(path.parent === layer, true, 'stays where it was')
    const group = new Group([layer])
    layer.addTo(project)
    equals(layer.parent, null)
    equals(project.layers.includes(layer) && group.isEmpty(), true)
  })

  test('Items inserted beside top-level layers go into the active one', () => {
    const { project } = paper
    const layer = project.activeLayer
    const active = new Layer()
    const path = new Path({ parent: layer })
    equals(path.insertAbove(layer) === path, true)
    equals(path.parent === active && path.index === 0, true)
    layer.addChild(path)
    equals(path.insertBelow(active) === path, true)
    equals(path.parent === active && path.index === 0, true)
  })

  test('#replaceWith() on top-level layers', () => {
    const { project } = paper
    const layer = project.activeLayer
    const active = new Layer()
    const path = new Path({ insert: false })
    // The active layer takes the path itself, so it stays:
    equals(active.replaceWith(path), false)
    equals(path.parent === active && active.isInserted(), true)
    equals(layer.replaceWith(path), true)
    equals(path.parent === active && !layer.isInserted(), true)
    const other = new Layer({ insert: false })
    equals(active.replaceWith(other), true)
    equals(project.layers.length === 1 && project.layers[0] === other, true)
  })

  test('Top-level layers: index and reduce()', () => {
    const { project } = paper
    const first = project.activeLayer
    const second = new Layer()
    second.index = 0
    equals(project.layers[0] === second, true)
    equals(project.layers[1] === first, true)
    new Path({ parent: first })
    equals(first.reduce() === first, true)
    equals(first.children.length, 1)
    const nested = new Layer({ parent: second })
    equals(second.reduce() === nested, true)
    equals(project.layers[0] === nested && project.layers.length === 2, true)
  })

  test('Active layer: the next one when it is removed', () => {
    const { project } = paper
    const outer = project.activeLayer
    const before = new Layer({ parent: outer })
    new Path({ parent: outer })
    const active = new Layer({ parent: outer })
    new Path({ parent: outer })
    const after = new Layer({ parent: outer })
    const isActive = layer => project.activeLayer === layer
    active.activate()
    active.remove()
    equals(isActive(after), true, 'the next')
    after.remove()
    equals(isActive(before), true, 'the previous')
    before.remove()
    equals(isActive(outer), true, 'the one around it')

    const last = new Layer()
    const nested = new Layer({ parent: new Group([new Path()]) })
    nested.activate()
    last.removeChildren()
    equals(isActive(last), true, 'removeChildren()')
    new Layer({ parent: last }).activate()
    last.remove()
    equals(isActive(outer), true, 'with its parent')
    equals(new Path().isInserted(), true)
    project.clear()
    equals(project.layers.length, 0)
    equals(new Path().isInserted(), true)
  })

  test('Active layer: moving it keeps it active', () => {
    const { project } = paper
    const outer = project.activeLayer
    const nested = new Layer({ parent: outer })
    const path = new Path({ parent: outer })
    const isActive = () => project.activeLayer === nested
    nested.activate()
    nested.bringToFront()
    equals(isActive(), true, 'bringToFront()')
    nested.sendToBack()
    equals(isActive(), true, 'sendToBack()')
    const group = new Group([path])
    group.addTo(outer)
    group.addChild(nested)
    equals(isActive(), true, 'into a group')
    group.addTo(new Layer({ parent: outer }))
    equals(isActive(), true, 'with its parent')
    project.addLayer(nested)
    equals(isActive(), true, 'to the top level')
    equals(new Path().parent === nested, true)
  })

  test('Added layers are reported as changes', () => {
    const { project } = paper
    const events = []
    project.emitChange()
    project.on('change', event => events.push(event.content))
    project.addLayer(new Layer({ insert: false }))
    project.emitChange()
    new Layer()
    project.emitChange()
    equals(events, [true, true])
  })

  test('Item#importJson() with the JSON of a project or layer', () => {
    const { project } = paper
    const { activeLayer } = project
    new Path({ name: 'path' })
    new Layer({ name: 'second' })
    activeLayer.activate()
    const json = project.exportJson()
    const layers = project.layers.length
    const group = new Group()
    group.importJson(json)
    equals(group.children.length, 2)
    equals(group.firstChild.firstChild.name, 'path')
    equals(group.lastChild.name, 'second')
    group.importJson(activeLayer.exportJson())
    equals(group.children.length, 3)
    equals(project.layers.length, layers)
    equals(project.activeLayer === activeLayer, true)
  })

  test('Project#importJson() with nested layers', () => {
    const { project } = paper
    const outer = project.activeLayer
    new Layer({ parent: outer, name: 'nested' })
    const json = project.exportJson()
    for (const layers of [1, 2]) {
      project.importJson(json)
      equals(project.layers.length, layers + 1)
      equals(project.activeLayer === project.layers.at(-1), true)
      equals(project.activeLayer.firstChild.name, 'nested')
    }
    const empty = new Project(new Size(100, 100))
    empty.importJson(json)
    equals(empty.layers.length, 1)
    equals(empty.activeLayer === empty.layers[0], true)
    equals(empty.activeLayer.firstChild.name, 'nested')
  })
})
