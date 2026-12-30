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
  ChangeFlag,
  Group,
  Layer,
  Path,
  PatternDefinition,
  PointText,
  Project,
  SwatchDefinition,
  SymbolDefinition,
  Size,
  SymbolItem,
  Tool
} from 'paper'
import { equals, test } from '../helpers.js'

describe('Project', () => {
  test('activate()', () => {
    const project = new Project()
    const secondDoc = new Project()
    project.activate()
    const path = new Path()
    equals(() => project.activeLayer.children[0] === path, true)
    equals(() => secondDoc.activeLayer.children.length === 0, true)
  })

  test('onActivate and onDeactivate', () => {
    const first = new Project()
    const second = new Project()
    const events = []
    first.onActivate = previous => events.push(['first', previous === second])
    first.onDeactivate = () => events.push('first deactivate')
    second.onActivate = previous => events.push(['second', previous === first])
    second.onDeactivate = () => events.push('second deactivate')
    first.activate()
    equals(events, ['second deactivate', ['first', true]])
    events.length = 0
    first.remove()
    equals(events, ['first deactivate'], 'removing the active project')
    events.length = 0
    second.remove()
    equals(events, [], 'removing an inactive project')
    // Removed projects keep their scope, but can't be activated again:
    equals(first.scope, paper)
    equals(first.activate(), false)
    equals(first.isActive(), false)
    equals(first.index, null)
  })

  test('new Project(element, { activate: false })', () => {
    const events = []
    const activate = function (previous) {
      events.push(`activate ${this.index} ${previous?.index ?? null}`)
    }
    const deactivate = function () {
      events.push(`deactivate ${this.index}`)
    }
    Project.on({ activate, deactivate })
    onTestFinished(() => Project.off({ activate, deactivate }))
    const first = paper.project
    const second = new Project(null, { activate: false })
    equals(events, [], 'no events')
    equals(paper.project === first, true, 'the active project stays')
    equals(
      () => second.activeLayer.project === second,
      true,
      'layers of the background project'
    )
    second.activate()
    first.activate()
    equals(events, [
      `deactivate ${first.index}`,
      `activate ${second.index} ${first.index}`,
      `deactivate ${second.index}`,
      `activate ${first.index} ${second.index}`
    ])
    // Without an active project, the new one still becomes it:
    first.remove()
    second.remove()
    events.length = 0
    const third = new Project(null, { activate: false })
    equals(events, [`activate ${third.index} null`], 'the only project')
    equals(paper.project === third, true)
  })

  test('emitChange() and onChange', () => {
    const project = new Project()
    const path = Path.rectangle([0, 0], [10, 10])
    const events = []
    project.onChange = event => events.push(event)
    equals(project.emitChange(), true, 'the insertion')
    equals(events, [{ selection: false, content: true }])
    equals(project.emitChange(), false, 'nothing changed since')
    equals(events.length, 1)
    path.selected = true
    path.selected = false
    path.segments[1].selected = true
    project.emitChange()
    equals(events[1], { selection: true, content: false }, 'selection only')
    path.fillColor = 'red'
    path.segments[1].selected = false
    project.emitChange()
    equals(events[2], { selection: true, content: true }, 'both')
    // Changes made by handlers are reported in the next event:
    project.onChange = () => {
      path.remove()
    }
    path.opacity = 0.5
    project.emitChange()
    equals(project.emitChange(), true, 'the removal, in the next one')
    equals(project.emitChange(), false)
  })

  test('onChange is emitted by view updates', () => {
    const project = new Project(new Size(100, 100))
    const { view } = project
    const path = Path.rectangle([0, 0], [10, 10])
    view.update()
    const events = []
    project.on('change', event => events.push(event))
    path.selected = true
    view.update()
    equals(events, [{ selection: true, content: false }])
    view.update(true)
    equals(events.length, 1, 'nothing changed since')
  })

  test('trackChanges logs selection changes with SELECTION only', () => {
    const project = new Project()
    const path = Path.rectangle([0, 0], [10, 10])
    project.trackChanges = true
    path.segments[0].selected = true
    const [change] = project.takeChanges()
    equals(change.item === path, true)
    equals(change.flags, ChangeFlag.SELECTION)
  })

  test('Project.onActivate and Project.onDeactivate', () => {
    const events = []
    const activate = function (previous) {
      events.push(['activate', this, previous])
    }
    const deactivate = function () {
      events.push(['deactivate', this])
    }
    Project.on('activate', activate)
    Project.onDeactivate = deactivate
    onTestFinished(() => {
      Project.off('activate', activate)
      Project.onDeactivate = null
    })
    const previous = paper.project
    const first = new Project()
    equals(
      () => (
        events.length === 2 &&
        events[0][0] === 'deactivate' &&
        events[0][1] === previous &&
        events[1][0] === 'activate' &&
        events[1][1] === first &&
        events[1][2] === previous
      ),
      true,
      'heard from a new project'
    )
    const second = new Project()
    second.onActivate = () => events.push(['own'])
    events.length = 0
    previous.activate()
    second.activate()
    equals(
      () => (
        events[2][0] === 'deactivate' &&
        events[2][1] === previous &&
        events[3][0] === 'own' &&
        events[4][0] === 'activate' &&
        events[4][1] === second
      ),
      true,
      'after the handlers of the project'
    )
    events.length = 0
    second.remove()
    equals(
      () => events.length === 1 && events[0][1] === second,
      true,
      'removing the active project'
    )
    Project.off('activate', activate)
    first.activate()
    events.length = 0
    previous.activate()
    equals(
      () => (
        events.length === 1 &&
        events[0][0] === 'deactivate' &&
        events[0][1] === first
      ),
      true,
      'none after off()'
    )
  })

  test('clear()', () => {
    const project = new Project()
    new Layer()
    new Layer()
    new Layer()
    equals(project.layers.length, 3)
    project.clear()
    equals(project.layers.length, 0)
  })

  test('Removed selected items are released from the selection (#1856)', () => {
    const project = new Project()
    const path = Path.circle({ center: [50, 50], radius: 20 })
    const child = Path.rectangle({ point: [0, 0], size: [10, 10] })
    const group = new Group([child])
    const layer = new Layer([Path.line([0, 0], [10, 10])])
    path.selected = true
    child.segments[0].selected = true
    layer.firstChild.fullySelected = true
    equals(project.selectedItems.length, 3)
    path.remove()
    group.remove()
    layer.remove()
    equals(project.selectedItems.length, 0)
    // There is no public API that exposes the removed items, so check the
    // internal selection registry that keeps them from being collected:
    equals(Object.keys(project._selectionItems).length, 0)
    equals(project._selectionCount, 0)
  })

  test('Reinserted selected items are added to the selection again', () => {
    const project = new Project()
    const path = Path.circle({ center: [50, 50], radius: 20 })
    const child = Path.rectangle({ point: [0, 0], size: [10, 10] })
    const group = new Group([child])
    path.selected = true
    child.selected = true
    path.remove()
    group.remove()
    project.activeLayer.addChildren([path, group])
    equals(
      () => (
        project.selectedItems.length === 2 &&
        project.selectedItems.indexOf(path) !== -1 &&
        project.selectedItems.indexOf(child) !== -1
      ),
      true
    )
    equals(project._selectionCount, 2)
  })

  test('Selected items are only added to the selection once inserted', () => {
    const project = new Project()
    const path = Path.circle({
      center: [50, 50],
      radius: 20,
      selected: true,
      insert: false
    })
    const group = new Group({ insert: false })
    group.addChild(path)
    equals(path.selected, true)
    equals(Object.keys(project._selectionItems).length, 0)
    project.activeLayer.addChild(group)
    equals(
      () => (
        project.selectedItems.length === 1 &&
        project.selectedItems[0] === path
      ),
      true
    )
    equals(project._selectionCount, 1)
  })

  test('trackChanges / takeChanges()', () => {
    const project = new Project()
    const path = Path.circle([50, 50], 20)
    const removed = Path.rectangle([0, 0], [10, 10])
    equals(project.takeChanges(), null)
    project.trackChanges = true
    path.fillColor = 'red'
    path.position.x += 10
    removed.remove()
    const inserted = new Path()
    const changes = project.takeChanges()
    function getFlags(item) {
      for (let i = 0; i < changes.length; i++) {
        if (changes[i].item === item) return changes[i].flags
      }
      return 0
    }
    equals(changes.length, 4) // Including the layer's children.
    equals(!!(getFlags(path) & ChangeFlag.PAINT), true)
    equals(!!(getFlags(path) & ChangeFlag.GEOMETRY), true)
    equals(!!(getFlags(removed) & ChangeFlag.STRUCTURE), true)
    equals(!!(getFlags(inserted) & ChangeFlag.STRUCTURE), true)
    equals(!!(getFlags(project.activeLayer) & ChangeFlag.CHILDREN), true)
    equals(project.takeChanges().length, 0)
    project.trackChanges = false
    path.rotate(10)
    equals(project.takeChanges(), null)
  })

  test('hasChanges()', () => {
    const project = new Project()
    const path = Path.circle([50, 50], 20)
    equals(project.hasChanges(), false)
    project.trackChanges = true
    equals(project.hasChanges(), false)
    path.fillColor = 'red'
    equals(project.hasChanges(), true)
    // Asking doesn't take the changes:
    equals(project.hasChanges(), true)
    equals(project.takeChanges().length, 1)
    equals(project.hasChanges(), false)
    path.rotate(10)
    project.trackChanges = false
    equals(project.hasChanges(), false)
  })

  test('trackChanges logs removed layers', () => {
    const project = new Project()
    const layer = new Layer()
    project.trackChanges = true
    layer.remove()
    const changes = project.takeChanges()
    equals(changes.length, 1)
    equals(changes[0].item, layer)
    equals(!!(changes[0].flags & ChangeFlag.STRUCTURE), true)
  })

  test('trackChanges leaves out items that moved to another project', () => {
    const project = new Project()
    const path = Path.circle([50, 50], 20)
    const other = new Project()
    project.trackChanges = true
    path.fillColor = 'red'
    other.activeLayer.addChild(path)
    const changes = project.takeChanges()
    equals(changes.length, 1)
    equals(changes[0].item === project.activeLayer, true, 'the parent it left')
  })

  test('trackChanges ignores items that are not inserted', () => {
    const project = new Project()
    const path1 = Path.rectangle([0, 0], [20, 20])
    const path2 = Path.rectangle([10, 10], [20, 20])
    const detached = new Path({ insert: false })
    project.trackChanges = true
    detached.add([10, 10])
    equals(project.takeChanges().length, 0)
    // Only the result is logged, not the temporary paths:
    const result = path1.unite(path2)
    const changes = project.takeChanges()
    equals(changes.length, 2)
    equals(changes[0].item === result || changes[1].item === result, true)
  })

  test('trackChanges reports exactly what changed', () => {
    const project = new Project()
    const path = Path.rectangle([0, 0], [10, 10])
    const group = new Group({ children: [new Path()], applyMatrix: false })
    project.trackChanges = true
    const getFlags = change => {
      project.takeChanges()
      change()
      const changes = project.takeChanges()
      return changes.length === 1 ? changes[0].flags : changes
    }
    const changes = {
      'fillColor': [() => (path.fillColor = 'red'), ChangeFlag.PAINT],
      'strokeColor': [
        () => (path.strokeColor = 'blue'),
        ChangeFlag.STROKE | ChangeFlag.PAINT
      ],
      'strokeWidth': [() => (path.strokeWidth = 2), ChangeFlag.STROKE],
      'baked rotate()': [() => path.rotate(10), ChangeFlag.GEOMETRY],
      'kept rotate()': [() => group.rotate(10), ChangeFlag.TRANSFORM],
      'opacity': [() => (path.opacity = 0.5), ChangeFlag.COMPOSITE],
      'visible': [() => (path.visible = false), ChangeFlag.COMPOSITE],
      'name': [() => (path.name = 'box'), ChangeFlag.METADATA],
      'locked': [() => (path.locked = true), ChangeFlag.METADATA],
      'selected': [() => (path.selected = true), ChangeFlag.SELECTION]
    }
    for (const [name, [change, flags]] of Object.entries(changes)) {
      equals(getFlags(change), flags, name)
    }
    const removed = getFlags(() => path.remove())
    equals(removed.length, 2, 'removal')
    equals(
      removed.find(({ item }) => item === path).flags,
      ChangeFlag.STRUCTURE
    )
    equals(removed.find(({ item }) => item !== path).flags, ChangeFlag.CHILDREN)
  })

  test('trackChanges logs only definitions, not the items using them', () => {
    const project = new Project()
    const symbol = new SymbolDefinition(Path.rectangle([0, 0], [10, 10]))
    const outer = new SymbolDefinition(new Group([symbol.place([0, 0])]))
    symbol.place([20, 20])
    outer.place([40, 40])
    const pattern = new PatternDefinition(Path.rectangle([0, 0], [5, 5]))
    Path.rectangle({ point: [60, 60], size: [10, 10], fillColor: { pattern } })
    const swatch = new SwatchDefinition({
      gradient: { stops: ['red', 'blue'] }
    })
    Path.rectangle({
      point: [80, 80],
      size: [10, 10],
      fillColor: { swatch, origin: [80, 80], destination: [90, 90] }
    })
    project.trackChanges = true
    const getLogged = () =>
      project
        .takeChanges()
        .map(({ item, definition }) => item ?? definition)
    // The items that use a definition keep their content, and only draw
    // again:
    const change = (name, edit, definition) => {
      project.view.update()
      edit()
      equals(project.view._needsUpdate, true, `${name}: drawn again`)
      equals(getLogged(), [definition], `${name}: logged`)
    }
    change('symbol paint', () => (symbol.item.fillColor = 'red'), symbol)
    change('symbol geometry', () => symbol.item.scale(2), symbol)
    change('pattern', () => (pattern.spacing = 10), pattern)
    change('swatch', () => (swatch.gradient.stops[0].color = 'green'), swatch)
  })

  test('Definitions draw their users only while they use them', () => {
    const project = new Project()
    const first = new SymbolDefinition(Path.rectangle([0, 0], [10, 10]))
    const second = new SymbolDefinition(Path.rectangle([0, 0], [20, 20]))
    const inner = first.place()
    new SymbolDefinition(inner).place()
    const nested = new SymbolDefinition(new Group([second.place()]))
    nested.item = Path.rectangle([0, 0], [5, 5])
    // Definitions hold symbol items without definitions too:
    new SymbolDefinition(new Group([new SymbolItem({ insert: false })]))
    const pattern = new PatternDefinition(Path.rectangle([0, 0], [5, 5]))
    const filled = Path.rectangle({
      point: [60, 60],
      size: [10, 10],
      fillColor: { pattern }
    })
    filled.fillColor.red = 1
    inner.definition = second
    const isDrawn = edit => {
      project.view.update()
      edit()
      return project.view._needsUpdate
    }
    equals(
      isDrawn(() => (pattern.spacing = 10)),
      false,
      'converted color'
    )
    // The items of symbols draw again on their own changes, so the
    // placements aren't observable otherwise:
    equals([...first._placements], [], 'the replaced definition')
    equals([...second._placements], [inner], 'the new definition')
  })

  test('trackChanges logs changes of definitions', () => {
    const project = new Project()
    const symbol = new SymbolDefinition(Path.rectangle([0, 0], [10, 10]))
    const pattern = new PatternDefinition(Path.rectangle([0, 0], [5, 5]))
    project.trackChanges = true
    symbol.item.fillColor = 'red'
    pattern.spacing = 10
    pattern.name = 'Dots'
    const changes = project.takeChanges()
    equals(changes.length, 2)
    equals(changes[0].definition === symbol, true)
    equals(!!(changes[0].flags & ChangeFlag.PAINT), true)
    equals(changes[1].definition === pattern, true)
    equals(!!(changes[1].flags & ChangeFlag.PAINT), true)
    equals(!!(changes[1].flags & ChangeFlag.METADATA), true)
  })

  test('project.definitions.patterns', () => {
    const project = new Project()
    const pattern = new PatternDefinition(Path.rectangle([0, 0], [5, 5]))
    const other = new PatternDefinition(Path.circle([0, 0], 5))
    Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern }
    })
    Path.rectangle({
      point: [50, 0],
      size: [40, 40],
      fillColor: { pattern },
      strokeColor: { pattern: other }
    })
    new Group(
      Path.rectangle({
        point: [100, 0],
        size: [40, 40],
        fillColor: { pattern: other }
      })
    )
    const definitions = project.definitions.patterns
    equals(definitions.length, 2)
    equals(definitions[0] === pattern, true)
    equals(definitions[1] === other, true)
  })

  test('Definitions list those that are used indirectly, inner ones first', () => {
    const project = new Project()
    const createItem = fillColor =>
      Path.rectangle({ size: [5, 5], fillColor, insert: false })
    const createSwatch = name => new SwatchDefinition({ name, color: 'red' })
    const inSymbol = createSwatch('symbol')
    const inPattern = createSwatch('pattern')
    const inText = createSwatch('text')
    const onPoint = createSwatch('point')
    const onStop = createSwatch('stop')
    const pattern = new PatternDefinition(createItem({ swatch: inPattern }))
    const inner = new SymbolDefinition(
      new Group([createItem({ pattern }), createItem({ swatch: inSymbol })])
    )
    const outer = new SymbolDefinition(new Group([new SymbolItem(inner)]))
    // Not used by the project's items:
    new SymbolDefinition(createItem({ swatch: createSwatch('unused') }))
    project.activeLayer.addChild(new SymbolItem(outer))
    const text = new PointText({ point: [0, 0], content: 'Some text' })
    text.getRange(0, 4).fillColor = { swatch: inText }
    Path.circle({
      radius: 5,
      fillColor: { points: [{ point: [0, 0], color: { swatch: onPoint } }] },
      strokeColor: { gradient: [{ swatch: onStop }, 'blue'] }
    })
    equals(
      project.definitions.symbols.map(({ id }) => id),
      [inner.id, outer.id]
    )
    equals(project.definitions.patterns.length, 1)
    equals(project.definitions.patterns[0] === pattern, true)
    equals(
      project.definitions.swatches.map(({ name }) => name),
      ['pattern', 'symbol', 'text', 'point', 'stop']
    )
  })

  test('project.scope, view.scope, item.scope and tool.scope (#1634)', () => {
    const path = new Path(),
      tool = new Tool()
    equals(
      () => (
        paper.project.scope === paper &&
        paper.view.scope === paper &&
        path.scope === paper &&
        tool.scope === paper
      ),
      true
    )
    tool.remove()
  })

  test('isEmpty()', () => {
    const project = new Project()
    equals(project.isEmpty(), true)
    Path.circle([50, 50], 20)
    equals(project.isEmpty(), false)
  })

  test('remove()', () => {
    const project = new Project()
    const { view } = project
    equals(project.index, paper.projects.indexOf(project))
    equals(project.remove(), true)
    equals(project.view, null)
    equals(view.project, null)
    equals(paper.projects.includes(project), false)
    equals(project.remove(), false)
  })

  test('project.definitions.symbols', () => {
    const project = new Project()
    const definition = new SymbolDefinition(Path.circle([0, 0], 10))
    const other = new SymbolDefinition(Path.rectangle([0, 0], [10, 10]))
    new SymbolItem(definition)
    new Group(new SymbolItem(other), new SymbolItem(definition))
    const definitions = project.definitions.symbols
    equals(definitions.length, 2)
    equals(definitions[0] === definition, true)
    equals(definitions[1] === other, true)
  })

  test('Deprecated lists of definitions warn once', () => {
    const project = new Project()
    const pattern = new PatternDefinition(Path.rectangle([0, 0], [5, 5]))
    const symbol = new SymbolDefinition(
      Path.circle({ center: [0, 0], radius: 10, fillColor: { pattern } })
    )
    new SymbolItem(symbol)
    // The warnings only reach the console:
    const { warn } = console
    const warnings = []
    console.warn = message => {
      warnings.push(message)
    }
    try {
      equals(project.symbolDefinitions[0] === symbol, true)
      equals(project.symbolDefinitions.length, 1)
      equals(project.patternDefinitions[0] === pattern, true)
      equals(project.patternDefinitions.length, 1)
    } finally {
      console.warn = warn
    }
    equals(warnings, [
      'Project#symbolDefinitions is deprecated, use Project#definitions.symbols instead.',
      'Project#patternDefinitions is deprecated, use Project#definitions.patterns instead.'
    ])
  })

  test('selectAll() / deselectAll()', () => {
    const project = new Project()
    const path = Path.circle([50, 50], 20)
    const group = new Group(Path.rectangle([0, 0], [10, 10]))
    new Layer(Path.circle([100, 100], 10))
    project.selectAll()
    equals(path.fullySelected, true)
    equals(group.firstChild.fullySelected, true)
    equals(project.layers[1].firstChild.fullySelected, true)
    project.deselectAll()
    equals(project.selectedItems.length, 0)
    equals(path.selected, false)
    equals(path.segments[0].selected, false)
  })

  test('trackChanges logs inserted layers', () => {
    const project = new Project()
    const layer = new Layer({ insert: false })
    equals(project.trackChanges, false)
    project.trackChanges = true
    equals(project.trackChanges, true)
    project.addLayer(layer)
    const changes = project.takeChanges()
    equals(changes.length, 1)
    equals(changes[0].item === layer, true)
    equals(!!(changes[0].flags & ChangeFlag.STRUCTURE), true)
  })

  test('Project#selectedItems lists the items in drawing order', () => {
    const project = new Project()
    const path1 = Path.circle({ center: [50, 50], radius: 20 })
    const path2 = Path.circle({ center: [80, 50], radius: 20 })
    const child = Path.rectangle({ point: [0, 0], size: [10, 10] })
    const group = new Group([child])
    path2.selected = true
    path1.selected = true
    group.selected = true
    child.selected = true
    path1.bringToFront()
    equals(project.selectedItems, [path2, group, child, path1])
  })

  test('Project#selectedItems orders nested groups across layers', () => {
    const project = new Project()
    const inner = Path.rectangle({ point: [0, 0], size: [10, 10] })
    const innerGroup = new Group([inner])
    const sibling = Path.rectangle({ point: [20, 0], size: [10, 10] })
    const outerGroup = new Group([innerGroup, sibling])
    const top = Path.circle({ center: [50, 50], radius: 10 })
    const layer2 = new Layer()
    const other = Path.circle({ center: [80, 50], radius: 10 })
    const moved = Path.circle({ center: [90, 50], radius: 10 })
    // Select in another order than the drawing order, and move items so the
    // order of creation differs from it too:
    for (const item of [moved, top, sibling, other, inner, outerGroup]) {
      item.selected = true
    }
    innerGroup.selected = true
    moved.insertBelow(other)
    sibling.sendToBack()
    layer2.sendToBack()
    equals(project.selectedItems, [
      moved,
      other,
      outerGroup,
      sibling,
      innerGroup,
      inner,
      top
    ])
  })
})
