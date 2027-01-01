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
  ChangeFlag,
  Color,
  CompoundPath,
  Gradient,
  Group,
  HostItem,
  Layer,
  Matrix,
  Path,
  PathText,
  PatternDefinition,
  Point,
  PointText,
  Project,
  Raster,
  Rectangle,
  Size,
  SwatchDefinition,
  SymbolDefinition,
  SymbolItem,
  TextItem,
  Tool,
  exportJson,
  importJson,
  registerClasses
} from 'paper/hosted'
import { itemKeys } from '../../src/text/TextStory.ts'
import { equals, test, testFontFamily } from '../helpers.js'

describe('Hosted', () => {
  // The host document is played by another project, served through the host
  // interface by item id. The host logs its calls, so tests can check what
  // loading touched.
  function createHost(document) {
    const host = {
      document,
      calls: [],

      getNode(key) {
        return document.getItem({ id: key })
      },

      getColumns(items) {
        const typeNames = [],
          columns = {
            keys: new Float64Array(items.length),
            types: new Uint8Array(items.length),
            typeNames,
            flags: new Uint16Array(items.length),
            boxes: new Float64Array(items.length * 12),
            names: {},
            matrices: {}
          }
        items.forEach((item, i) => {
          const type = item.className
          let index = typeNames.indexOf(type)
          if (index === -1) {
            index = typeNames.push(type) - 1
          }
          columns.keys[i] = item.id
          columns.types[i] = index
          columns.flags[i] = (
            (item.selected ? 1 : 0) |
            (item.visible ? 2 : 0) |
            (item.locked ? 4 : 0) |
            (item.strokeScaling !== false ? 8 : 0) |
            (item.clipMask ? 64 : 0) |
            (item.guide ? 128 : 0) |
            (item.isEmpty(true) ? 256 : 0)
          )
          ;[
            {},
            { stroke: true },
            { stroke: true, handle: true }
          ].forEach((options, j) => {
            const rect = item.getBounds(
              Object.assign({ internal: true }, options)
            )
            columns.boxes.set(
              [rect.x, rect.y, rect.width, rect.height],
              i * 12 + j * 4
            )
          })
          if (item.name) {
            columns.names[i] = item.name
          }
          if (!item.matrix.isIdentity()) {
            columns.matrices[i] = item.matrix.values
          }
        })
        return columns
      },

      getChildren(key) {
        host.calls.push(['getChildren', key])
        return host.getColumns(
          key == null
            ? document.layers
            : host.getNode(key).children
        )
      },

      getContent(key) {
        host.calls.push(['getContent', key])
        const node = host.getNode(key)
        let json = node.exportJson({ asString: false })
        const type = '$' + node.className
        const isShared = '$definitions' in json
        if (isShared) {
          json = json.$root
        }
        const props = json[type]
        // Items refer to the definitions that the host shares by key:
        if (isShared) {
          for (const name of ['fillColor', 'strokeColor']) {
            if (node[name]?.type === 'pattern') {
              props[name][1] = host.getReference(node[name].pattern)
            }
            if (node[name]?.swatch) {
              props[name][1] = host.getReference(node[name].swatch)
            }
          }
          if (node instanceof SymbolItem) {
            props.definition = host.getReference(node.definition)
          }
        }
        // Selection comes through the flags, and the children of
        // containers through getChildren():
        delete props.selected
        if (!(node instanceof CompoundPath)) {
          delete props.children
        }
        // Rasters give their pixels through getImage():
        if (node instanceof Raster) {
          delete props.source
          delete props.crossOrigin
        }
        // Linked text gives its story through getStory():
        if (node instanceof TextItem && node.isLinked()) {
          props.linked = node.story.textItems.map(item => item.id)
          for (const name in props) {
            if (host.isStoryKey(node, name)) {
              delete props[name]
            }
          }
        }
        return json
      },

      getImage(key) {
        host.calls.push(['getImage', key])
        const node = host.getNode(key)
        return node.getSubCanvas(new Rectangle(node.size))
      },

      getStory(key) {
        host.calls.push(['getStory', key])
        const node = host.getNode(key),
          props = Object.values(node.exportJson({ asString: false }))[0],
          story = {}
        for (const name in props) {
          if (host.isStoryKey(node, name)) {
            story[name] = props[name]
          }
        }
        return JSON.stringify(story)
      },

      // The story of a text holds its content, runs, paragraphs, and all its
      // styles but those of the text item itself:
      isStoryKey(node, name) {
        return (
          /^(content|runs|paragraphs)$/.test(name) || (
            name in node.style._defaults &&
            !itemKeys.has(name)
          )
        )
      },

      // The definitions that the host shares between its items, by key:
      definitions: new Map(),

      getDefinition(key) {
        host.calls.push(['getDefinition', key])
        const definition = host.definitions.get(key),
          name = definition.name || undefined
        // The JSON form of the definition and its item:
        return JSON.parse(
          JSON.stringify(
            definition instanceof SwatchDefinition
              ? {
                  $SwatchDefinition: {
                    color: definition.color.components,
                    name,
                    global: definition.global,
                    spot: definition.spot
                  }
                }
              : definition instanceof PatternDefinition
                ? {
                    $PatternDefinition: [
                      definition.item,
                      {
                        size: definition.size,
                        spacing: definition.spacing,
                        shift: definition.shift,
                        name
                      }
                    ]
                  }
                : { $SymbolDefinition: [definition.item, { name }] }
          )
        )
      },

      getDefinitionKeys(type) {
        return [...host.definitions]
          .filter(([, definition]) => definition.className === type)
          .map(([key]) => key)
      },

      getReference(definition) {
        for (const [key, value] of host.definitions) {
          if (value === definition) return { $: key }
        }
      },

      getAncestorKeys(key) {
        host.calls.push(['getAncestorKeys', key])
        const keys = []
        let node = host.getNode(key)
        while ((node = node.parent || null)) {
          keys.unshift(node.id)
        }
        return keys
      },

      // Returns the calls made since the last call, and clears the log.
      takeCalls() {
        const { calls } = host
        host.calls = []
        return calls
      }
    }
    return host
  }

  function createDocument() {
    const document = new Project()
    const layer = new Layer({ name: 'art' })
    Path.circle({
      center: [50, 50],
      radius: 20,
      fillColor: 'red',
      name: 'circle'
    })
    const group = new Group({ name: 'group' })
    group.addChild(
      Path.rectangle({
        point: [200, 200],
        size: [40, 20],
        strokeColor: 'blue',
        strokeWidth: 4
      })
    )
    group.addChild(
      new CompoundPath({
        children: [
          Path.rectangle([300, 300], [50, 50]),
          Path.rectangle([310, 310], [30, 30])
        ],
        fillColor: 'green',
        selected: true
      })
    )
    new Layer({ name: 'empty' })
    layer.activate()
    return document
  }

  function createHostedProject() {
    const host = createHost(createDocument())
    const project = new Project()
    project.host = host
    return { project, host }
  }

  test('Loading the content of a layer loads none of its children', () => {
    const res = createHostedProject()
    const layer = res.project.layers[0]
    const { circle } = layer.children
    res.host.takeCalls()
    equals(layer.applyMatrix, res.host.document.layers[0].applyMatrix)
    equals(res.host.takeCalls(), [['getContent', layer.key]])
    layer.translate(10, 0)
    equals(circle.position, new Point(60, 50), 'moved along')
  })

  test('Setting the host loads only the layers', () => {
    const res = createHostedProject()
    equals(res.project.layers.length, 2)
    equals(res.project.layers[0].name, 'art')
    equals(res.project.activeLayer === res.project.layers[0], true)
    equals(res.project.layers[0].key, res.host.document.layers[0].id)
    equals(res.host.takeCalls(), [['getChildren', null]])
  })

  test('Setting the host turns off automatic view updates', () => {
    const host = createHost(createDocument())
    const project = new Project()
    // On Node.js, views don't update automatically to begin with:
    project.view.autoUpdate = true
    project.host = host
    equals(project.view.autoUpdate, false)
  })

  test('Containers load their children on first access', () => {
    const res = createHostedProject()
    res.host.takeCalls()
    const layer = res.project.layers[0]
    equals(layer.children.length, 2)
    equals(layer.children.circle.className, 'Path')
    equals(res.host.takeCalls(), [['getChildren', layer.key]])
    // A second access doesn't load them again:
    equals(layer.children.length, 2)
    equals(res.host.takeCalls(), [])
  })

  test('Items load their content on first access', () => {
    const res = createHostedProject()
    const original = res.host.document.getItem({ name: 'circle' })
    const { circle } = res.project.layers[0].children
    res.host.takeCalls()
    equals(circle.segments.length, 4)
    equals(res.host.takeCalls(), [['getContent', circle.key]])
    equals(circle.fillColor, original.fillColor)
    equals(circle.segments, original.segments)
    equals(res.host.takeCalls(), [])
  })

  test('A loaded project matches the host document', () => {
    const res = createHostedProject()
    equals(res.project.exportJson(), res.host.document.exportJson())
  })

  test('Bounds come from the host without loading', () => {
    const res = createHostedProject()
    const { document } = res.host
    const layer = res.project.layers[0]
    const { group } = layer.children
    const path = group.children[0]
    res.host.takeCalls()
    equals(path.bounds, document.getItem({ id: path.key }).bounds)
    equals(
      path.strokeBounds,
      document.getItem({ id: path.key }).strokeBounds
    )
    equals(group.bounds, document.getItem({ name: 'group' }).bounds)
    equals(layer.bounds, document.layers[0].bounds)
    equals(res.host.takeCalls(), [])
  })

  test('Bounds from the host give way to the changes of children', () => {
    const change = (name, edit) => {
      // Before and after the host's box was read:
      for (const isRead of [false, true]) {
        const res = createHostedProject()
        const { group } = res.project.layers[0].children
        const [path, other] = group.children
        if (isRead) {
          void group.bounds
        }
        edit(path)
        const bounds =
          path.visible && path.parent
            ? path.bounds.unite(other.bounds)
            : other.bounds
        equals(group.bounds, bounds, `${name}, read: ${isRead}`)
      }
    }
    change('transform', path => {
      path.applyMatrix = false
      path.translate([100, 0])
    })
    change('visible', path => {
      path.visible = false
    })
    change('removed', path => path.remove())
    change('geometry', path => path.translate([100, 0]))
    // Also in nested groups, whose boxes aren't measured:
    const res = createHostedProject()
    const layer = res.project.layers[0]
    const { group } = layer.children
    void layer.bounds
    group.children[0].translate([1000, 0])
    equals(layer.bounds.right, 1240, 'nested')
  })

  // A host that gives the boxes of its nodes only when asked:
  function createHostedProjectWithoutBoxes() {
    const host = createHost(createDocument()),
      { getColumns } = host
    host.getColumns = items => ({ ...getColumns(items), boxes: null })
    host.getBounds = key => {
      host.calls.push(['getBounds', key])
      return getColumns([host.getNode(key)]).boxes
    }
    const project = new Project()
    project.host = host
    return { project, host }
  }

  test('Bounds come from the host when asked, once', () => {
    const res = createHostedProjectWithoutBoxes()
    const { document } = res.host
    const layer = res.project.layers[0]
    const { group } = layer.children
    const path = group.children[0]
    res.host.takeCalls()
    equals(path.bounds, document.getItem({ id: path.key }).bounds)
    equals(
      path.strokeBounds,
      document.getItem({ id: path.key }).strokeBounds
    )
    equals(group.bounds, document.getItem({ name: 'group' }).bounds)
    equals(res.host.takeCalls(), [
      ['getBounds', path.key],
      ['getBounds', group.key]
    ])
    equals(path.bounds, document.getItem({ id: path.key }).bounds)
    equals(res.host.takeCalls(), [], 'kept')
  })

  test('Bounds are asked for again when the host sends a record again', () => {
    const res = createHostedProjectWithoutBoxes()
    const original = res.host.document.getItem({ name: 'circle' })
    const { circle } = res.project.layers[0].children
    equals(circle.bounds, original.bounds)
    original.position.x += 10
    res.host.takeCalls()
    res.project.invalidate(res.host.getColumns([original]))
    equals(circle.bounds, original.bounds)
    equals(res.host.takeCalls(), [['getBounds', circle.key]])
  })

  test('Hit tests load only the items that are hit', () => {
    const res = createHostedProject()
    const layer = res.project.layers[0]
    const { group, circle } = layer.children
    res.host.takeCalls()
    const result = res.project.hitTest([50, 50])
    equals(result && result.item === circle, true)
    // The group is rejected by its bounds, without loading its children:
    equals(res.host.takeCalls(), [['getContent', circle.key]])
    equals(group.hasOwnProperty('_children'), false)
  })

  test(`getItemByKey() loads only the ancestors' children`, () => {
    const res = createHostedProject()
    const original = res.host.document.getItem({ class: CompoundPath })
    res.host.takeCalls()
    const item = res.project.getItemByKey(original.id)
    equals(item.className, 'CompoundPath')
    equals(item.parent.name, 'group')
    const layerKey = res.project.layers[0].key
    equals(res.host.takeCalls(), [
      ['getAncestorKeys', original.id],
      ['getChildren', layerKey],
      ['getChildren', item.parent.key]
    ])
  })

  test('Selected shells are registered in the selection', () => {
    const res = createHostedProject()
    const item = res.project.getItemByKey(
      res.host.document.getItem({ class: CompoundPath }).id
    )
    res.host.takeCalls()
    equals(res.project.selectedItems.length, 1)
    equals(res.project.selectedItems[0] === item, true)
    equals(res.host.takeCalls(), [])
  })

  describe('Drawing', () => {
    // The host draws into a canvas of its own:
    function createContext() {
      return new Raster({ size: [400, 400], insert: false }).context
    }

    function getPixel(ctx, x, y) {
      const { data } = ctx.getImageData(x, y, 1, 1)
      return new Color(...[...data].map(value => value / 255))
    }

    const blue = new Color(0, 0, 1, 1)
    const empty = new Color(0, 0, 0, 0)

    test('draw() only calls the handlers, with the documented fields', () => {
      const res = createHostedProject()
      const { circle } = res.project.layers[0].children
      const events = []
      circle.onDraw = function (event) {
        events.push(event)
        event.context.fillStyle = 'blue'
        event.context.fillRect(0, 0, 10, 10)
      }
      const ctx = createContext()
      const matrix = new Matrix().translate(5, 0).scale(2)
      res.project.draw(ctx, matrix, 2)
      equals(events.length, 1, 'calls')
      const event = events[0]
      equals(event.item === circle, true, 'event.item')
      equals(event.context === ctx, true, 'event.context')
      equals(event.matrix, matrix, 'event.matrix')
      equals(event.pixelRatio, 2, 'event.pixelRatio')
      equals(event.view === res.project.view, true, 'event.view')
      equals(getPixel(ctx, 15, 10), blue, 'drawn by the handler')
      equals(getPixel(ctx, 105, 100), empty, `the host's items aren't`)
    })

    test('draw() lets the active tool draw last, in view coordinates', () => {
      const res = createHostedProject()
      const tool = new Tool()
      tool.activate()
      equals(res.project.hasDrawHandlers(), false, 'none')
      const events = []
      tool.onDraw = function (event) {
        events.push(event)
        event.context.fillStyle = 'blue'
        event.context.fillRect(0, 0, 10, 10)
      }
      equals(res.project.hasDrawHandlers(), true, 'of the active tool')
      const ctx = createContext()
      const matrix = new Matrix().translate(50, 50).scale(4)
      res.project.draw(ctx, matrix, 1)
      equals(events.length, 1, 'calls')
      equals(events[0].item, null, 'event.item')
      equals(events[0].matrix, matrix, 'event.matrix')
      equals(getPixel(ctx, 5, 5), blue, 'drawn by the handler, unscaled')
      equals(getPixel(ctx, 55, 55), empty, 'not in project coordinates')
      tool.remove()
      equals(res.project.hasDrawHandlers(), false, 'of a removed tool')
    })

    test('draw() only loads the items with handlers and their parents', () => {
      const res = createHostedProject()
      const layer = res.project.layers[0]
      const events = []
      const { circle } = layer.children
      circle.onDraw = event => events.push(event)
      res.host.takeCalls()
      res.project.draw(createContext(), new Matrix(), 1)
      equals(events.length, 1)
      // For their opacity and effects:
      equals(res.host.takeCalls(), [
        ['getContent', layer.key],
        ['getContent', circle.key]
      ])
      res.project.draw(createContext(), new Matrix(), 1)
      equals(res.host.takeCalls(), [], 'once')
      equals(layer.children.group.hasOwnProperty('_children'), false)
    })

    test('draw() loads all items once for the handlers of classes', () => {
      const res = createHostedProject()
      const items = []
      Path.onDraw = function () {
        items.push(this)
      }
      try {
        res.host.takeCalls()
        res.project.draw(createContext(), new Matrix(), 1)
        // The children of compound paths only add to their parent's path:
        equals(items.length, 2, 'the paths')
        const layer = res.project.layers[0]
        const calls = res.host.takeCalls()
        equals(
          calls.filter(([name]) => name === 'getChildren'),
          [
            ['getChildren', layer.key],
            ['getChildren', layer.children.group.key],
            ['getChildren', res.project.layers[1].key]
          ]
        )
        res.project.draw(createContext(), new Matrix(), 1)
        equals(res.host.takeCalls(), [], 'once')
      } finally {
        Path.onDraw = null
      }
    })

    test('draw() calls the selection handlers without the default selection', () => {
      const res = createHostedProject()
      const item = res.project.getItemByKey(
        res.host.document.getItem({ class: CompoundPath }).id
      )
      const events = []
      item.onDrawSelection = event => events.push(event)
      const ctx = createContext()
      const matrix = new Matrix().translate(5, 0)
      res.project.draw(ctx, matrix, 1)
      equals(events.length, 1, 'calls')
      equals(events[0].item === item, true, 'event.item')
      equals(events[0].matrix, matrix, 'event.matrix')
      // The bounds' corner, where the default selection draws a handle:
      equals(getPixel(ctx, 305, 300), empty, 'no default selection')
    })

    test('draw() calls the handlers in the content of symbols', () => {
      const res = createHostedProject()
      const { project } = res
      const layer = project.layers[0]
      const { circle } = layer.children
      const path = Path.rectangle({ point: [0, 0], size: [10, 10] })
      const definition = new SymbolDefinition(path)
      layer.addChild(definition.place([20, 0]))
      layer.addChild(definition.place([40, 0]))
      equals(project.hasDrawHandlers(), false, 'none')
      const events = []
      path.onDraw = event => events.push(event)
      equals(project.hasDrawHandlers(), true, 'of the content')
      project.draw(createContext(), new Matrix(), 1)
      equals(
        events.map(({ matrix }) => matrix.tx),
        [20, 40],
        'placements'
      )
      equals(Object.hasOwn(circle, '_opacity'), false, 'others not loaded')
    })

    test('draw() skips invisible items', () => {
      const res = createHostedProject()
      const { circle } = res.project.layers[0].children
      const events = []
      circle.onDraw = event => events.push(event)
      circle.visible = false
      res.project.draw(createContext(), new Matrix(), 1)
      equals(events.length, 0)
    })

    // Hosts without a renderer of their own leave drawing to the project:
    function createDrawnProject() {
      const host = createHost(createDocument())
      host.draw = true
      const project = new Project()
      project.host = host
      return { project, host }
    }

    function getPixels(ctx) {
      return [...ctx.getImageData(0, 0, 400, 400).data]
    }

    test('Projects of hosts with draw: true draw their items', () => {
      const res = createDrawnProject()
      const { circle } = res.project.layers[0].children
      const events = []
      circle.onDraw = event => events.push(event)
      const ctx = createContext()
      const expected = createContext()
      res.project.draw(ctx, new Matrix(), 1)
      res.host.document.draw(expected, new Matrix(), 1)
      equals(getPixel(ctx, 50, 50), new Color(1, 0, 0, 1), 'the circle')
      equals(getPixel(ctx, 200, 210), blue, `the rectangle's stroke`)
      equals(
        getPixels(ctx).join() === getPixels(expected).join(),
        true,
        'as the document draws them, with the selection'
      )
      equals(events.length, 1, 'handlers are called')
    })

    test('Hosts with draw: true keep automatic view updates', () => {
      const host = createHost(createDocument())
      host.draw = true
      const project = new Project()
      project.view.autoUpdate = true
      project.host = host
      equals(project.view.autoUpdate, true)
    })

    test('Views of drawn projects only draw the areas that scripts change', () => {
      const res = createDrawnProject()
      const { view } = res.project
      view.viewSize = [300, 300]
      const ctx = view.element.getContext('2d')
      const { width, height } = view.element
      const getViewPixels = () => ctx.getImageData(0, 0, width, height).data
      // A pixel drawn behind the back of the view, in a corner that the
      // items leave empty: partial updates leave it, full ones clear it.
      const mark = () => {
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.fillRect(0, height - 1, 1, 1)
        ctx.restore()
      }
      const isMarked = () => getViewPixels()[(height - 1) * width * 4 + 3] > 0
      const { circle } = res.project.layers[0].children
      view.update(true)
      // The first update after loading items draws them all:
      view.update()
      mark()
      circle.fillColor = 'blue'
      equals(view.update(), true, 'updated')
      equals(isMarked(), true, 'partially')
      const updated = getViewPixels()
      view.update(true)
      equals(isMarked(), false, 'forced updates draw all')
      mark()
      // The canvas may antialias the circle's curves differently from one
      // update to the next, by a level:
      const full = getViewPixels()
      equals(
        updated.every((value, i) => Math.abs(value - full[i]) <= 1),
        true,
        'the same'
      )
      // What the host changes tells no areas:
      const original = res.host.document.getItem({ name: 'circle' })
      original.position = [60, 60]
      const columns = res.host.getColumns([original])
      columns.flags[0] |= 16
      res.project.invalidate(columns)
      equals(view.update(), true, 'updated')
      equals(isMarked(), false, `the host's changes draw all`)
    })

    test('invalidate() asks the views of drawn projects to update', () => {
      for (const createProject of [createDrawnProject, createHostedProject]) {
        const res = createProject()
        const { view } = res.project
        const isDrawn = !!res.host.draw
        view.update(true)
        equals(view.update(), false, 'nothing to draw')
        const original = res.host.document.getItem({ name: 'circle' })
        original.position = [100, 100]
        const columns = res.host.getColumns([original])
        columns.flags[0] |= 16
        res.project.invalidate(columns)
        equals(view.update(), isDrawn, `draw: ${isDrawn}`)
      }
    })

    test('hasDrawHandlers() tells whether drawing calls any', () => {
      const res = createHostedProject()
      const { project } = res
      const { circle } = project.layers[0].children
      equals(project.hasDrawHandlers(), false, 'none')
      const handler = () => {}
      circle.onDraw = handler
      equals(project.hasDrawHandlers(), true, 'of an item')
      circle.remove()
      equals(project.hasDrawHandlers(), false, 'of a removed item')
      project.layers[0].addChild(circle)
      equals(project.hasDrawHandlers(), true, 'of an inserted item')
      circle.onDraw = null
      equals(project.hasDrawHandlers(), false, 'removed')
      const item = project.getItemByKey(
        res.host.document.getItem({ class: CompoundPath }).id
      )
      item.onDrawSelection = handler
      equals(project.hasDrawHandlers(), true, 'of a selected item')
      item.selected = false
      equals(project.hasDrawHandlers(), false, 'of an unselected item')
    })

    test('hasDrawHandlers() is true for the handlers of classes', () => {
      const res = createHostedProject()
      const { project } = res
      Path.onDraw = () => {}
      try {
        equals(project.hasDrawHandlers(), true, 'with them')
        // Items that are inserted meanwhile don't count them as their own:
        project.layers[0].addChild(Path.circle([0, 0], 10))
      } finally {
        Path.onDraw = null
      }
      equals(project.hasDrawHandlers(), false, 'without them')
    })
  })

  test('Paths load their pen profiles', () => {
    const res = createHostedProject()
    res.host.document.getItem({ name: 'circle' }).penProfile = [
      { offset: 0, scale: 2 }
    ]
    const { circle } = res.project.layers[0].children
    equals(circle.penProfile.length, 1)
    equals(circle.penProfile[0].scale, 2)
  })

  test('Items load their effects', () => {
    const res = createHostedProject()
    res.host.document.getItem({ name: 'circle' }).effects = [
      { type: 'offset', parameters: { distance: 5 } },
      {
        type: 'pixelate.mezzotint',
        parameters: { type: 'fineDots', visible: 1 }
      }
    ]
    const { circle } = res.project.layers[0].children
    equals(circle.effects.length, 2)
    equals(circle.effects[0].distance, 5)
    equals(circle.effects[1].parameters, { type: 'fineDots', visible: 1 })
    equals(
      circle.previewBounds,
      circle.strokeBounds.expand(10),
      'measured with them'
    )
  })

  test('Loading and invalidating are not logged as changes', () => {
    const res = createHostedProject()
    const { project } = res
    project.trackChanges = true
    const { circle } = project.layers[0].children
    circle.segments
    res.host.document.getItem({ name: 'circle' }).position.x += 10
    project.invalidate(
      res.host.getColumns([
        res.host.document.getItem({ name: 'circle' })
      ])
    )
    equals(project.takeChanges().length, 0)
    circle.position.x += 10
    const changes = project.takeChanges()
    equals(changes.length, 1)
    equals(changes[0].item === circle, true)
  })

  test('takeChanges() lists items whose data a script changed', () => {
    const { project } = createHostedProject()
    project.trackChanges = true
    const { circle } = project.layers[0].children
    // Reading the data is no change:
    const { data } = circle
    equals(project.takeChanges().length, 0)
    equals(project.hasChanges(), false)
    // Changing it in place is, once:
    data.profile = [1, 2]
    equals(project.hasChanges(), true)
    let changes = project.takeChanges()
    equals(changes.length, 1)
    equals(changes[0].item === circle, true)
    equals(changes[0].flags, ChangeFlag.METADATA)
    equals(project.hasChanges(), false)
    equals(project.takeChanges().length, 0)
    // Also through an object that the script kept, and by replacing it:
    data.profile.push(3)
    equals(project.takeChanges().length, 1)
    circle.data = { profile: [1] }
    changes = project.takeChanges()
    equals(changes.length, 1)
    equals(circle.exportJson({ asString: false }).$Path.data, { profile: [1] })
  })

  test('takeChanges() only checks the data of items that have any', () => {
    const { project, host } = createHostedProject()
    project.trackChanges = true
    const layer = project.layers[0]
    const create = () => {
      const path = Path.circle({ center: [20, 20], radius: 10, parent: layer })
      const node = path.clone({ insert: false })
      host.document.layers[0].addChild(node)
      return { path, node }
    }
    // A script creates two paths and keeps the data of one, then the host
    // gives them their keys:
    const plain = create()
    const kept = create()
    const { data } = kept.path
    plain.path.key = plain.node.id
    kept.path.key = kept.node.id
    // Exporting them is not reaching their data:
    plain.path.exportJson()
    project.takeChanges()
    const watched = project._hosting.dataItems
    equals(watched.has(kept.path), true, 'the one with data is checked')
    equals(watched.has(plain.path), false, 'the one without is not')
    data.profile = [1, 2]
    let changes = project.takeChanges()
    equals(changes.length, 1)
    equals(changes[0].item === kept.path, true, 'the kept data changed')
    // Until a script reaches its data:
    plain.path.data.profile = [3]
    changes = project.takeChanges()
    equals(changes.length, 1)
    equals(changes[0].item === plain.path, true, 'its data changed')
  })

  test(`Loaded items take the host's style, not the current style`, () => {
    const { project } = createHostedProject()
    project.currentStyle = { fillColor: 'white', strokeColor: 'black' }
    const layer = project.layers[0]
    // A script inserts a new path into the layer before its content loads:
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: 'red',
      parent: layer
    })
    equals(layer._shell, true, 'the layer is still a shell')
    // Loading the layer's own content leaves its children alone:
    equals(layer.opacity, 1)
    equals(layer._shell, false, 'the layer loaded')
    equals(path.fillColor, new Color('red'), 'after the layer loads')
    equals(path.strokeColor, new Color('black'))
    // And loaded items have what the host gave them:
    const { circle } = layer.children
    equals(circle.fillColor, new Color('red'), `loaded: the host's fill`)
    equals(circle.strokeColor, null, 'loaded: no stroke, as the host has it')
  })

  test(`invalidate() resets a pen profile that the host doesn't keep`, () => {
    const res = createHostedProject()
    const { project } = res
    const layer = project.layers[0]
    // One path that the host loaded, and one that a script created and the
    // host keyed:
    const { circle } = layer.children
    const created = Path.circle({ center: [20, 20], radius: 10, parent: layer })
    const createdNode = created.clone({ insert: false })
    res.host.document.layers[0].addChild(createdNode)
    created.key = createdNode.id
    const nodes = [res.host.document.getItem({ name: 'circle' }), createdNode]
    for (const path of [circle, created]) {
      path.penProfile = [
        { offset: 10, scale: 1 },
        { offset: 30, scale: 2 }
      ]
      equals(
        path.penProfile.map(stop => stop.offset),
        [10, 30]
      )
    }
    // The host changes them, and its JSON has no pen profiles:
    for (const node of nodes) {
      node.opacity = 0.5
    }
    const columns = res.host.getColumns(nodes)
    columns.flags[0] |= 16
    columns.flags[1] |= 16
    project.invalidate(columns)
    for (const path of [circle, created]) {
      equals(path.opacity, 0.5, 'reloaded')
      equals(path.penProfile, null, 'without the pen profile')
    }
  })

  test('invalidate() reloads changed content into the same item', () => {
    const res = createHostedProject()
    const original = res.host.document.getItem({ name: 'circle' })
    const { circle } = res.project.layers[0].children
    equals(circle.position, new Point(50, 50))
    original.position = [100, 100]
    const columns = res.host.getColumns([original])
    columns.flags[0] |= 16
    res.project.invalidate(columns)
    equals(res.project.layers[0].children.circle === circle, true)
    equals(circle.bounds, original.bounds)
    equals(circle.segments, original.segments)
  })

  test('invalidate() reloads changed children, keeping their items', () => {
    const res = createHostedProject()
    const { document } = res.host
    const layer = res.project.layers[0]
    const { circle } = layer.children
    document.layers[0].insertChild(
      0,
      Path.star({
        center: [150, 50],
        points: 5,
        radius1: 10,
        radius2: 20,
        name: 'star'
      })
    )
    const columns = res.host.getColumns([document.layers[0]])
    columns.flags[0] |= 32
    res.project.invalidate(columns)
    equals(layer.children.length, 3)
    equals(layer.children[0].name, 'star')
    equals(layer.children[1] === circle, true)
    equals(circle.index, 1)
    equals(layer.bounds, document.layers[0].bounds)
  })

  // Tells the project that the host changed the given nodes:
  function invalidateNodes(project, host, nodes, flags = 0) {
    const columns = host.getColumns(nodes)
    columns.flags = columns.flags.map(value => value | flags)
    project.invalidate(columns)
  }

  test('invalidate() clears what was computed from the old content', () => {
    const { project, host } = createHostedProject()
    host.document.layers[0].children.group.applyMatrix = false
    const { circle, group } = project.layers[0].children
    const [rectangle] = group.children
    const circleNode = host.getNode(circle.key)
    const groupNode = host.getNode(group.key)
    // Read the values, so the items keep them:
    circle.length
    circle.area
    equals(group.rotation, 0)
    equals(group.clipped, false)
    circleNode.scale(2)
    invalidateNodes(project, host, [circleNode], 16)
    equals(circle.length, circleNode.length)
    equals(circle.area, circleNode.area)
    groupNode.rotate(90)
    groupNode.firstChild.clipMask = true
    invalidateNodes(project, host, [groupNode, groupNode.firstChild])
    equals(group.rotation, 90)
    equals(rectangle.clipMask, true)
    equals(group.clipped, true)
  })

  test('Groups follow the items that a script added and the host keyed', () => {
    const { project, host } = createHostedProject()
    const { group } = project.layers[0].children
    const path = Path.rectangle({ point: [0, 0], size: [10, 10] })
    group.addChild(path)
    const node = host.getNode(group.key)
    path.key = node.addChild(path.clone({ insert: false })).id
    invalidateNodes(project, host, [node])
    equals(group.bounds.left, 0)
    path.translate(-500, 0)
    equals(group.bounds.left, -500)
  })

  test('hasChanges() leaves out the data of removed items', () => {
    const { project } = createHostedProject()
    project.trackChanges = true
    const { circle } = project.layers[0].children
    const { data } = circle
    circle.remove()
    project.takeChanges()
    data.count = 1
    equals(project.hasChanges(), false)
    equals(project.takeChanges(), [])
  })

  test('importContent() clears what was computed from the old content', () => {
    const { project } = createHostedProject()
    const { circle } = project.layers[0].children
    const json = project.exportContent(circle)
    const { bounds, length } = circle
    circle.scale(2)
    equals(circle.bounds.width, bounds.width * 2)
    circle.length
    project.importContent(circle, json)
    equals(circle.bounds, bounds)
    equals(circle.length, length)
    equals(project.layers[0].bounds.left, bounds.left)
  })

  test('invalidate() reloads the layers, keeping their items', () => {
    const res = createHostedProject()
    const { project } = res
    const { document } = res.host
    const [layer] = project.layers
    document.insertLayer(0, new Layer({ name: 'top', insert: false }))
    project.invalidate({
      keys: [],
      types: [],
      typeNames: [],
      flags: [],
      layers: true
    })
    equals(project.layers.length, 3)
    equals(project.layers[0].name, 'top')
    equals(project.layers[1] === layer, true)
    equals(layer.index, 1)
    equals(project.activeLayer === layer, true)
    // The first layer becomes active when the active one is gone:
    document.layers[1].remove()
    project.invalidate({
      keys: [],
      types: [],
      typeNames: [],
      flags: [],
      layers: true
    })
    equals(project.layers.length, 2)
    equals(layer.isInserted(), false)
    equals(project.activeLayer === project.layers[0], true)
    // Columns without keys, as from untyped hosts:
    project.invalidate({ keys: null, layers: true })
    equals(project.layers.length, 2)
  })

  test('invalidate() keeps a nested active layer active', () => {
    const document = createDocument()
    new Layer({ name: 'nested', parent: document.layers[1] })
    const project = new Project()
    project.host = createHost(document)
    const { nested } = project.layers[1].children
    nested.activate()
    project.invalidate({ keys: null, layers: true })
    equals(project.activeLayer === nested, true)
    // The first layer becomes active when the one around it is gone:
    document.layers[1].remove()
    project.invalidate({ keys: null, layers: true })
    equals(nested.isInserted(), false)
    equals(project.activeLayer === project.layers[0], true)
  })

  test('invalidate() leaves the focused group once it is gone', () => {
    const { project, host } = createHostedProject()
    const { document } = host
    const [layer] = project.layers
    const { group } = layer.children
    const reloadChildren = () => {
      const columns = host.getColumns([document.layers[0]])
      columns.flags[0] |= 32
      project.invalidate(columns)
    }
    project.focusedGroup = group
    reloadChildren()
    equals(project.focusedGroup === group, true)
    document.getItem({ name: 'group' }).remove()
    reloadChildren()
    equals(group.isInserted(), false)
    equals(project.focusedGroup, null)
    // The same when the host removes a layer:
    project.focusedGroup = layer
    document.layers[0].remove()
    project.invalidate({ keys: null, layers: true })
    equals(layer.isInserted(), false)
    equals(project.focusedGroup, null)
  })

  test('invalidate() keeps the remaining children inserted', () => {
    const res = createHostedProject()
    const { project } = res
    const { document } = res.host
    const layer = project.layers[0]
    const { circle } = layer.children
    project.trackChanges = true
    document.getItem({ name: 'group' }).remove()
    const columns = res.host.getColumns([document.layers[0]])
    columns.flags[0] |= 32
    project.invalidate(columns)
    // A script that holds on to the circle changes it, without accessing the
    // layer's children first:
    circle.position.x += 10
    equals(circle.isInserted(), true)
    const changes = project.takeChanges()
    equals(changes.length, 1)
    equals(changes[0].item === circle, true)
    equals(layer.children.length, 1)
  })

  test('invalidate() reloads items that a script created and keyed', () => {
    const res = createHostedProject()
    const { project } = res
    const layer = project.layers[0]
    // A script creates a circle, which the host writes back and keys:
    const circle = Path.circle({
      center: [20, 20],
      radius: 5,
      fillColor: 'blue',
      parent: layer
    })
    const node = circle.clone({ insert: false })
    res.host.document.layers[0].addChild(node)
    circle.key = node.id
    // The user moves it in the host, which invalidates its content:
    node.position.x += 10
    project.trackChanges = true
    const columns = res.host.getColumns([node])
    columns.flags[0] |= 16
    project.invalidate(columns)
    equals(project.getItemByKey(node.id) === circle, true)
    equals(circle.position, node.position)
    equals(circle.segments, node.segments)
    equals(project.takeChanges().length, 0)
  })

  test('A failing host leaves the item a shell, to retry', () => {
    const res = createHostedProject()
    const { circle } = res.project.layers[0].children
    const { getContent } = res.host
    res.host.getContent = () => {
      throw new Error('Unavailable')
    }
    let message
    try {
      circle.segments
    } catch (e) {
      message = e.message
    }
    equals(message, 'Unavailable')
    res.host.getContent = getContent
    equals(circle.segments.length, 4)
  })

  // A host document with a raster of red pixels:
  function createHostedRaster() {
    const document = new Project()
    const raster = new Raster({ size: [4, 2], position: [50, 50] })
    const ctx = raster.context
    ctx.fillStyle = 'red'
    ctx.fillRect(0, 0, 4, 2)
    const host = createHost(document)
    const project = new Project()
    project.host = host
    return { project, host, raster: project.layers[0].children[0] }
  }

  test('Rasters load their pixels from the host on first access', () => {
    const res = createHostedRaster()
    const { raster } = res
    res.host.takeCalls()
    equals(raster.size, new Size(4, 2))
    equals(raster.bounds, new Rectangle(48, 49, 4, 2))
    equals(res.host.takeCalls(), [['getContent', raster.key]])
    equals(raster.getPixel(0, 0), new Color(1, 0, 0, 1))
    equals(res.host.takeCalls(), [['getImage', raster.key]])
    equals(raster.getPixel(3, 1), new Color(1, 0, 0, 1))
    equals(res.host.takeCalls(), [])
  })

  test('Loading pixels is not logged as a change, drawing on them is', () => {
    const res = createHostedRaster()
    const { project, raster } = res
    project.trackChanges = true
    raster.getPixel(0, 0)
    equals(project.takeChanges().length, 0)
    raster.setPixel(0, 0, 'blue')
    const changes = project.takeChanges()
    equals(changes.length, 1)
    equals(changes[0].item === raster, true)
    equals((changes[0].flags & ChangeFlag.PIXELS) !== 0, true)
    equals(raster.getPixel(0, 0), new Color(0, 0, 1, 1))
  })

  test('Rasters export without their source until their pixels load', () => {
    const res = createHostedRaster()
    const { raster } = res
    res.host.takeCalls()
    const json = raster.exportJson({ asString: false })
    equals(json.$Raster.source, undefined)
    equals(json.$Raster.size, [4, 2])
    equals(res.host.takeCalls(), [['getContent', raster.key]])
    raster.getPixel(0, 0)
    equals(
      /^data:/.test(raster.exportJson({ asString: false }).$Raster.source),
      true
    )
  })

  test('Pixels that the host fails to give throw, and draw nothing', () => {
    const res = createHostedRaster()
    const { raster } = res
    const { getImage } = res.host
    res.host.getImage = () => {
      throw new Error('Unavailable')
    }
    let message
    try {
      raster.getPixel(0, 0)
    } catch (e) {
      message = e.message
    }
    equals(message, 'Unavailable')
    const image = res.project.layers[0].rasterize({ insert: false })
    equals(image.getPixel(1, 1).alpha, 0)
    res.host.getImage = getImage
    equals(raster.getPixel(0, 0), new Color(1, 0, 0, 1))
  })

  test('invalidate() reloads the pixels of rasters', () => {
    const res = createHostedRaster()
    const { raster } = res
    const original = res.host.document.getItem({ id: raster.key })
    equals(raster.getPixel(0, 0), new Color(1, 0, 0, 1))
    original.setPixel(0, 0, 'blue')
    const columns = res.host.getColumns([original])
    columns.flags[0] |= 16
    res.project.invalidate(columns)
    res.host.takeCalls()
    equals(raster.getPixel(0, 0), new Color(0, 0, 1, 1))
    equals(res.host.takeCalls(), [
      ['getContent', raster.key],
      ['getImage', raster.key]
    ])
  })

  test('Rasters that move to another host bring their pixels along', () => {
    const from = createHostedRaster(),
      to = createHostedProject()
    const { raster } = from
    to.project.layers[0].addChild(raster)
    equals(raster.key, null)
    equals(raster.getPixel(0, 0), new Color(1, 0, 0, 1))
    equals(
      /^data:/.test(raster.exportJson({ asString: false }).$Raster.source),
      true
    )
  })

  // A host document whose raster's image is linked to a file:
  function createLinkedRaster() {
    const res = createHostedRaster()
    const { host, raster } = res
    const { getContent } = host
    host.links = { [raster.key]: 'file:///images/red.png' }
    host.getContent = key => {
      const json = getContent(key)
      if (host.links[key]) {
        json.$Raster.linked = host.links[key]
      }
      return json
    }
    host.embed = key => {
      host.calls.push(['embed', key])
      delete host.links[key]
    }
    return res
  }

  // Returns the message of the error that the function throws:
  function getError(func) {
    try {
      func()
    } catch (e) {
      return e.message
    }
  }

  test('Linked rasters give their file, and keep it when transformed', () => {
    const { raster } = createLinkedRaster()
    equals(raster.linked, 'file:///images/red.png')
    raster.rotate(90)
    raster.scale(2)
    equals(raster.linked, 'file:///images/red.png')
    equals(raster.getPixel(0, 0), new Color(1, 0, 0, 1))
    equals(raster.getImageData().width, 4)
  })

  test('Changing the pixels of linked rasters throws until embed()', () => {
    const res = createLinkedRaster()
    const { raster } = res
    const message =
      'Unable to change an image linked to a file: call embed() first.'
    const changes = [
      () => raster.setPixel(0, 0, 'blue'),
      () => raster.context,
      () => raster.clear(),
      () => raster.drawImage(raster.canvas, [0, 0]),
      () => raster.setImageData(raster.getImageData()),
      () => (raster.size = [8, 4]),
      () => (raster.image = raster.canvas),
      () => (raster.source = 'data:,')
    ]
    for (const change of changes) {
      equals(getError(change), message)
    }
    equals(raster.getPixel(0, 0), new Color(1, 0, 0, 1))
    res.host.takeCalls()
    raster.embed()
    equals(res.host.takeCalls(), [['embed', raster.key]])
    equals(raster.linked, null)
    raster.setPixel(0, 0, 'blue')
    equals(raster.getPixel(0, 0), new Color(0, 0, 1, 1))
    raster.embed()
    equals(res.host.takeCalls(), [])
  })

  test('embed() is logged as a change of the raster', () => {
    const { project, raster } = createLinkedRaster()
    project.trackChanges = true
    raster.embed()
    const changes = project.takeChanges()
    equals(changes.length, 1)
    equals(changes[0].item === raster, true)
    equals((changes[0].flags & ChangeFlag.METADATA) !== 0, true)
    equals(raster.exportJson({ asString: false }).$Raster.linked, undefined)
  })

  test('invalidate() links and embeds rasters as the host does', () => {
    const res = createLinkedRaster()
    const { raster, host } = res
    const original = host.document.getItem({ id: raster.key })
    const reload = () => {
      const columns = host.getColumns([original])
      columns.flags[0] |= 16
      res.project.invalidate(columns)
    }
    host.embed(raster.key)
    reload()
    equals(raster.linked, null)
    host.links[raster.key] = 'file:///images/blue.png'
    reload()
    equals(raster.linked, 'file:///images/blue.png')
  })

  test('Linked rasters keep their link when copied or moved', () => {
    const from = createLinkedRaster(),
      to = createHostedProject()
    const { raster } = from
    const copy = raster.clone()
    equals(copy.linked, 'file:///images/red.png')
    equals(copy.getPixel(0, 0), new Color(1, 0, 0, 1))
    to.project.layers[0].addChild(raster)
    equals(raster.key, null)
    equals(raster.linked, 'file:///images/red.png')
    equals(raster.getPixel(0, 0), new Color(1, 0, 0, 1))
  })

  test('Linked rasters export their link, and their pixels once loaded', () => {
    const { raster } = createLinkedRaster()
    let json = raster.exportJson({ asString: false })
    equals(json.$Raster.linked, 'file:///images/red.png')
    equals(json.$Raster.source, undefined)
    raster.getPixel(0, 0)
    json = raster.exportJson({ asString: false })
    equals(json.$Raster.linked, 'file:///images/red.png')
    equals(/^data:/.test(json.$Raster.source), true)
    // Outside the host, the imported raster embeds by itself:
    const imported = new Project().importJson(json)
    equals(imported.linked, 'file:///images/red.png')
    equals(
      getError(() => imported.setPixel(0, 0, 'blue')),
      'Unable to change an image linked to a file: call embed() first.'
    )
    imported.embed()
    equals(imported.linked, null)
    imported.setPixel(0, 0, 'blue')
  })

  test('Rasters outside hosts are never linked', () => {
    const raster = new Raster({ size: [4, 2] })
    equals(raster.linked, null)
    raster.embed()
    raster.setPixel(0, 0, 'blue')
    equals(raster.getPixel(0, 0), new Color(0, 0, 1, 1))
  })

  test('Item#key registers new items once', () => {
    const res = createHostedProject()
    const path = Path.line({
      from: [0, 0],
      to: [10, 10],
      parent: res.project.layers[0]
    })
    equals(path.key, null)
    path.key = 1000
    equals(res.project.getItemByKey(1000) === path, true)
    let message
    try {
      path.key = 1001
    } catch (e) {
      message = e.message
    }
    equals(message, 'Unable to change the key of an item.')
  })

  test('Items that move to another host load and drop their keys', () => {
    const from = createHostedProject()
    const to = createHostedProject()
    const original = from.host.document.getItem({ name: 'group' })
    const { group } = from.project.layers[0].children
    const { key } = group
    // Load the children that the group joins before taking the calls:
    const layer = to.project.layers[0]
    layer.children
    from.host.takeCalls()
    to.host.takeCalls()
    from.project.trackChanges = true
    to.project.trackChanges = true
    layer.addChild(group)
    // Everything loads from the host it came from, before the move:
    equals(from.host.takeCalls().sort(), [
      ['getChildren', key],
      ['getContent', key],
      ['getContent', original.children[0].id],
      ['getContent', original.children[1].id]
    ])
    equals(to.host.takeCalls(), [])
    equals(
      [group, ...group.getItems({})].map(item => item.key),
      [null, null, null, null, null]
    )
    group.name = 'group'
    equals(group.exportJson(), original.exportJson())
    // The new project logs a new item, the old one no longer holds it:
    const changes = to.project.takeChanges()
    equals(
      () => changes.some(change => change.item === group),
      true
    )
    equals(() => from.project.getItemByKey(key) !== group, true)
    // The old project logs the parent that the group left:
    equals(
      from.project.takeChanges().map(change => change.item.key),
      [from.project.layers[0].key]
    )
  })

  test('Items that move to another host keep where they came from', () => {
    const from = createHostedProject()
    const to = createHostedProject()
    const { group } = from.project.layers[0].children
    const [child] = group.children
    const keys = [group.key, child.key]
    to.project.layers[0].addChild(group)
    equals(group._source, [from.host, keys[0]])
    equals(child._source, [from.host, keys[1]])
    // Until the new host gives them keys:
    group.key = 1000
    equals(group._source, null)
    // A project without a host has no one to tell, also before the new host
    // gave the item a key:
    const plain = new Project()
    const path = from.project.layers[0].firstChild
    plain.activeLayer.addChild(path)
    equals(path._source, null)
    plain.activeLayer.addChild(child)
    equals(child._source, null)
  })

  test('Changes mark the children reordered other than by inserts', () => {
    const res = createHostedProject()
    const { project } = res
    const layer = project.layers[0]
    const [first, second] = layer.children
    project.trackChanges = true
    const isReordered = () =>
      project
        .takeChanges()
        .some(change => change.item === layer && change.reordered === true)
    // New items and removed ones tell their own places:
    layer.addChild(Path.circle([0, 0], 10))
    second.remove()
    equals(isReordered(), false)
    // An item of the host that moves, or a reversal, doesn't:
    layer.insertChild(0, first)
    equals(isReordered(), true)
    layer.reverseChildren()
    equals(isReordered(), true)
    // Setting the layer's own list only does if its order changed:
    const { children } = layer
    layer.children = children
    equals(isReordered(), false)
    layer.children = children.reverse()
    equals(isReordered(), true)
    // Taken once:
    layer.addChild(new Path())
    equals(isReordered(), false)
  })

  test('Items that move to another host reorder the children they leave', () => {
    const from = createHostedProject()
    const to = createHostedProject()
    const layer = from.project.layers[0]
    const { group } = layer.children
    from.project.trackChanges = true
    to.project.layers[0].addChild(group)
    equals(
      from.project
        .takeChanges()
        .some(change => change.item === layer && change.reordered === true),
      true
    )
  })

  test('Items from another host tell their own places', () => {
    const from = createHostedProject()
    const to = createHostedProject()
    const layer = to.project.layers[0]
    to.project.trackChanges = true
    layer.addChild(from.project.layers[0].children.group)
    equals(
      to.project
        .takeChanges()
        .some(change => change.item === layer && change.reordered === true),
      false
    )
  })

  test('Containers reordered outside the document are not marked', () => {
    const res = createHostedProject()
    const { project } = res
    const layer = project.layers[0]
    const { group } = layer.children
    project.trackChanges = true
    group.remove()
    project.takeChanges()
    // Inserted again, the group tells its children whole:
    group.reverseChildren()
    layer.addChild(group)
    equals(
      project
        .takeChanges()
        .some(change => change.item === group && change.reordered === true),
      false
    )
  })

  test('Items that move within a host keep their keys', () => {
    const from = createHostedProject()
    const to = new Project()
    to.host = from.host
    const { group } = from.project.layers[0].children
    const { key } = group
    to.layers[0].addChild(group)
    equals(group.key, key)
  })

  test('HostItem', () => {
    class Blend extends HostItem {
      static {
        Object.assign(this.prototype, {
          _serializeFields: {
            ...HostItem.prototype._serializeFields,
            steps: 0
          },
          _hasChildren: true
        })
      }

      get steps() {
        return this._values.steps || 0
      }

      set steps(steps) {
        this._values.steps = steps
        this._changed(
          ChangeFlag.CONTENT |
          ChangeFlag.GEOMETRY
        )
      }
    }
    registerClasses({ TestBlend: Blend })
    const blend = new Blend({ steps: 5, insert: false })
    equals(blend.steps, 5)
    equals(
      blend.exportJson(),
      '{"$TestBlend":{"applyMatrix":false,"steps":5}}'
    )
    blend.addChild(Path.circle({ center: [0, 0], radius: 10 }))
    equals(blend.children.length, 1)
    // Without a host record, a HostItem has empty bounds, whatever its
    // children are:
    equals(blend.bounds, new Rectangle())
  })

  test('Loaded host items are only empty if the host says so', () => {
    class Leaf extends HostItem {}
    registerClasses({ TestLeaf: Leaf })
    const host = createHost(createDocument())
    const { circle } = host.document.layers[0].children
    const { getColumns, getContent } = host
    host.getColumns = items => {
      const columns = getColumns(items)
      const index = items.indexOf(circle)
      if (index !== -1) {
        columns.types[index] = columns.typeNames.push('TestLeaf') - 1
      }
      return columns
    }
    host.getContent = key =>
      key === circle.id ? ['TestLeaf', {}] : getContent(key)
    const project = new Project()
    project.host = host
    const leaf = project.layers[0].children.circle
    equals(leaf.isEmpty(), false)
    // Reading the opacity loads the content:
    equals(leaf.opacity, 1)
    equals(leaf.isEmpty(), false)
    equals(project.hitTest([50, 50], { fill: true }).item === leaf, true)
    equals(new HostItem().isEmpty(), true, 'without a host')
  })

  test('HostItem exports to SVG as nothing', () => {
    // SVG has no element for host items, so they're left out, also where
    // they're the only content:
    const item = new HostItem(),
      symbol = new SymbolItem(new SymbolDefinition(new HostItem()))
    equals(item.exportSvg(), null, 'on its own')
    equals(
      item.exportSvg({ bounds: 'view' }).childNodes.length,
      0,
      'with bounds'
    )
    equals(
      symbol.exportSvg().querySelector('symbol').childNodes.length,
      0,
      'in a symbol'
    )
  })

  // A host document with text, whose host lays it out as Paper.js does in the
  // document itself, as plain lines and pieces:
  function createHostedText() {
    const document = new Project(),
      point = new PointText({
        point: [20, 40],
        content: 'Hello world',
        fontFamily: testFontFamily,
        name: 'point'
      })
    new PathText({
      textPath: Path.line([0, 100], [200, 100]),
      content: 'Along a path',
      fontFamily: testFontFamily,
      startOffset: 10,
      name: 'path'
    })
    new AreaText({
      textPath: Path.rectangle([0, 200], [100, 100]),
      content: 'Text in an area breaks into lines that fit it.',
      fontFamily: testFontFamily,
      columns: 2,
      gutter: 4,
      name: 'area'
    })
    point.getRange(6, 11).fontSize = 20
    const host = createHost(document)
    host.layOut = (json, start, key) => {
      host.calls.push([
        'layOut',
        key,
        json === null ? 'unchanged' : 'json'
      ])
      if (json !== null) {
        equals(typeof json, 'string', 'the text as a JSON string')
        json = JSON.parse(json)
      }
      // Text the script didn't change is the host's own, which it lays out
      // where it is, also in its story:
      const current = paper.project
      document.activate()
      const text =
          json === null
            ? host.getNode(key)
            : new paper[Object.keys(json)[0].slice(1)]({
                insert: false
              }).importJson(json),
        lines = text._layOut()
      current.activate()
      return {
        end: text._visibleEnd,
        lines: lines.map(line =>
          Object.assign({}, line, {
            pieces: line.pieces.map(piece => {
              const plain = Object.assign({}, piece)
              delete plain.style
              delete plain.font
              delete plain.scale
              delete plain.content
              return plain
            })
          })
        )
      }
    }
    const project = new Project()
    project.host = host
    return { project, host, document }
  }

  function getLines(text) {
    return text.lines.map(line => [
      line.content,
      line.baseline.point.y,
      line.bounds.left
    ])
  }

  test('Text loads its story, path and settings on first access', () => {
    const res = createHostedText(),
      { children } = res.project.layers[0],
      original = res.document.layers[0].children
    res.host.takeCalls()
    const { point } = children
    equals(point.hasOwnProperty('_story'), false, 'a shell')
    equals(point.content, 'Hello world', 'its content')
    equals(res.host.takeCalls(), [['getContent', point.key]], 'loaded once')
    equals(
      point.runs.map(run => run.fontSize),
      [12, 20],
      'its runs'
    )
    equals(
      children.path.textPath.segments,
      original.path.textPath.segments,
      `a path text's path`
    )
    equals(children.path.startOffset, 10, 'and its settings')
    equals(children.area.columns, 2, `an area text's settings`)
  })

  test('The host lays out hosted text', () => {
    const res = createHostedText(),
      { children } = res.project.layers[0],
      original = res.document.layers[0].children
    ;['point', 'path', 'area'].forEach(name => {
      const text = children[name]
      text.content
      res.host.takeCalls()
      equals(
        getLines(text),
        getLines(original[name]),
        name + ': its lines'
      )
      equals(
        res.host.takeCalls(),
        [['layOut', text.key, 'unchanged']],
        name + ': from the host, without its JSON, as it has it'
      )
      equals(
        text.visibleRange.end,
        original[name].visibleRange.end,
        name + ': its visible range'
      )
      equals(text.bounds, original[name].bounds, name + ': its bounds')
    })
    // Lines are in the text's coordinates, hit tests in the project's:
    const { point } = children,
      center = point.localToGlobal(point.lines[0].bounds.center),
      hit = point.hitTest(center, { fill: true })
    equals(hit && hit.item === point, true, 'hit on its letters')
    equals(point.exportSvg().textContent, 'Hello world', 'exported to SVG')
  })

  test('Paint keeps hosted text as the host lays it out', () => {
    const res = createHostedText()
    const { area } = res.project.layers[0].children
    area.content
    getLines(area)
    area.fillColor = 'blue'
    res.host.takeCalls()
    getLines(area)
    equals(
      res.host.takeCalls().filter(call => call[0] === 'layOut'),
      [['layOut', area.key, 'unchanged']]
    )
  })

  test('Hosted text is laid out as the script holds it', () => {
    const res = createHostedText(),
      { area } = res.project.layers[0].children,
      original = res.document.layers[0].children.area
    area.content = 'Changed by the script'
    equals(
      area.lines.map(line => line.content.trim()).join(' '),
      'Changed by the script',
      'before the host has it'
    )
    equals(
      original.content.indexOf('Changed'),
      -1,
      'the host document as it was'
    )
  })

  test('Without layOut(), Paper.js lays out hosted text', () => {
    const res = createHostedText(),
      { area } = res.project.layers[0].children,
      original = res.document.layers[0].children.area
    res.host.layOut = null
    equals(getLines(area), getLines(original))
  })

  test('Hosted PathText handles an empty layout', () => {
    const res = createHostedText(),
      { path } = res.project.layers[0].children
    res.host.layOut = () => ({ end: 0, lines: [] })
    path.content = ''
    equals(path.bounds, new Rectangle())
  })

  test('invalidate() reloads the story of hosted text', () => {
    const res = createHostedText(),
      { point } = res.project.layers[0].children,
      original = res.document.layers[0].children.point
    equals(point.content, 'Hello world')
    original.content = 'Changed in the host'
    const columns = res.host.getColumns([original])
    columns.flags[0] |= 16
    res.project.invalidate(columns)
    equals(point.content, 'Changed in the host', 'its content')
    equals(getLines(point), getLines(original), 'its lines')
  })

  test(`invalidate() reloads a text's path into the path it has`, () => {
    const res = createHostedText(),
      { children } = res.project.layers[0],
      original = res.document.layers[0].children
    ;['path', 'area'].forEach(name => {
      const text = children[name],
        path = text.textPath
      original[name].textPath.translate(10, 20)
      original[name].fillColor = 'red'
      const columns = res.host.getColumns([original[name]])
      columns.flags[0] |= 16
      res.project.invalidate(columns)
      equals(
        text.textPath === path && path.parent === text,
        true,
        name + ': the same path, which a script may hold'
      )
      equals(
        path.segments,
        original[name].textPath.segments,
        name + `: with the host's geometry`
      )
      equals(
        text.fillColor,
        original[name].fillColor,
        name + `: and the host's content`
      )
      const { left } = text.bounds
      path.translate(5, 0)
      equals(
        text.bounds.left,
        left + 5,
        name + ': and the text moves with it'
      )
    })
  })

  test('New text takes the current text style, new paths the current style', () => {
    const { project } = createHostedText()
    project.currentStyle = { fillColor: 'white', strokeColor: 'black' }
    const before = new PointText({ point: [10, 10], content: 'Before' })
    equals(
      before.strokeColor,
      new Color('black'),
      'without a text style, text takes the current style'
    )
    project.currentTextStyle = { fillColor: 'red', strokeColor: null }
    const text = new PointText({ point: [10, 10], content: 'Hello' }),
      stroked = new PointText({
        point: [10, 30],
        content: 'Hi',
        strokeColor: 'blue'
      }),
      path = Path.circle({ center: [50, 50], radius: 10 })
    equals(text.fillColor, new Color('red'), `text: the text style's fill`)
    equals(text.strokeColor, null, 'and no stroke')
    equals(stroked.strokeColor, new Color('blue'), 'unless it sets one')
    equals(path.strokeColor, new Color('black'), 'paths take the current style')
    equals(path.fillColor, new Color('white'))
  })

  test('Imported text leaves out the current text style', () => {
    const { project } = createHostedText()
    project.currentTextStyle = { fontSize: 77 }
    const text = project.importJson('{"$PointText":{"content":"Hello"}}')
    equals(text.fontSize, 12, 'JSON has the default for what it leaves out')
    const group = project.importSvg(
      '<svg xmlns="http://www.w3.org/2000/svg">' +
      '<g font-size="20"><text>Hello</text></g></svg>'
    )
    equals(group.getItem({ class: PointText }).fontSize, 20, 'as SVG inherits')
    equals(new PointText().fontSize, 77, 'new text still takes it')
  })

  test(`Hosted text draws its host's layout`, () => {
    const res = createHostedText(),
      { point } = res.project.layers[0].children,
      raster = point.rasterize({ insert: false })
    equals(raster.width > 0, true, 'without errors')
  })

  test('Writes before loading stay', () => {
    const res = createHostedProject(),
      { circle } = res.project.layers[0].children
    circle.pivot = [0, 0]
    equals(circle.fillColor, new Color('red'), 'loaded')
    equals(circle.pivot, new Point(0, 0), 'with what was written')
    const res2 = createHostedText(),
      { area } = res2.project.layers[0].children
    area.columns = 3
    equals(area.content.length > 0, true, 'loaded')
    equals(area.columns, 3, `an area text's setting`)
  })

  test('Text that the script changed is laid out from its JSON', () => {
    const res = createHostedText(),
      { area } = res.project.layers[0].children,
      original = res.document.layers[0].children.area
    area.lines
    res.host.takeCalls()
    area.textPath.bounds.width = 60
    area.lines
    equals(
      res.host.takeCalls(),
      [['layOut', area.key, 'json']],
      'after a change of its path'
    )
    original.textPath.bounds.width = 60
    const columns = res.host.getColumns([original])
    columns.flags[0] |= 16
    res.project.invalidate(columns)
    area.lines
    equals(
      res.host.takeCalls().filter(call => call[0] === 'layOut'),
      [['layOut', area.key, 'unchanged']],
      'and without, once the host has it'
    )
    res.project.trackChanges = true
    area.textPath.bounds.width = 50
    res.project.takeChanges()
    area.lines
    equals(
      res.host.takeCalls().filter(call => call[0] === 'layOut'),
      [['layOut', area.key, 'unchanged']],
      'or once the host took them'
    )
    res.project.trackChanges = false
    const created = new PointText({
      content: 'New',
      fontFamily: testFontFamily
    })
    created.lines
    equals(
      res.host.takeCalls(),
      [['layOut', null, 'json']],
      `new text, which the host doesn't have`
    )
  })

  // Three area texts that the host links, the last one in a group:
  function createLinkedText() {
    const res = createHostedText(),
      layer = res.document.layers[0],
      current = paper.project
    res.document.activate()
    const frames = [0, 1, 2].map(
      i =>
        new AreaText({
          textPath: Path.rectangle([200 + i * 60, 0], [50, 40]),
          fontFamily: testFontFamily,
          parent: layer
        })
    )
    new Group({ children: [frames[2]], parent: layer })
    frames[0].content = (
      'A story that flows through three linked frames, ' +
      'each one starting where the one before it ends.'
    )
    frames[0].getRange(2, 7).fontSize = 16
    frames[0].link(frames[1])
    frames[1].link(frames[2])
    current.activate()
    res.frames = frames
    return res
  }

  test('Linked text loads into one story, from any of its items', () => {
    ;[0, 1, 2].forEach(index => {
      const res = createLinkedText(),
        { project } = res,
        items = res.frames.map(frame => project.getItemByKey(frame.id))
      items[index].content
      const { story } = items[index]
      equals(
        story.textItems.length === 3 &&
        story.textItems.every(
          (item, i) => item === items[i] && item.story === story
        ),
        true,
        index + ': one story, with the items in order'
      )
      const calls = res.host.takeCalls()
      equals(
        calls.filter(call => call[0] === 'getContent').length,
        3,
        index + ': each loaded once'
      )
      equals(
        calls.filter(call => call[0] === 'getStory'),
        [['getStory', items[index].key]],
        index + ': the story once'
      )
      items.forEach((item, i) => {
        equals(
          item.exportJson(),
          res.frames[i].exportJson(),
          index + ': ' + i + ' as the host has it'
        )
        equals(
          item.linked,
          undefined,
          index + ': ' + i + ' without the keys'
        )
      })
    })
  })

  test('The host lays out linked text from where each item starts', () => {
    const res = createLinkedText(),
      { project } = res,
      { layOut } = res.host,
      starts = []
    res.host.layOut = function (json, start) {
      starts.push(start)
      return layOut.apply(this, arguments)
    }
    res.frames.forEach((frame, i) => {
      const item = project.getItemByKey(frame.id)
      res.host.takeCalls()
      equals(getLines(item), getLines(frame), i + ': its lines')
      equals(
        res.host.takeCalls().filter(call => call[0] === 'layOut'),
        [['layOut', frame.id, 'unchanged']],
        i + ': from the host'
      )
      equals(
        item.visibleRange.start,
        frame.visibleRange.start,
        i + ': its visible range'
      )
    })
    equals(
      starts,
      res.frames.map(frame => frame.visibleRange.start),
      'each from its start'
    )
    equals(
      starts[2] > starts[1] && starts[1] > 0,
      true,
      'which flows through the items'
    )
  })

  test('invalidate() reloads an item of linked text into its story', () => {
    const res = createLinkedText(),
      { project } = res,
      items = res.frames.map(frame => project.getItemByKey(frame.id)),
      { story } = items[0],
      original = res.frames[1]
    items[1].content
    original.textPath.bounds.width = 40
    const columns = res.host.getColumns([original])
    columns.flags[0] |= 16
    project.invalidate(columns)
    equals(
      items[1].textPath.segments,
      original.textPath.segments,
      'its own content'
    )
    equals(
      items[1].story === story &&
      story.textItems.length === 3 &&
      story.textItems[1] === items[1],
      true,
      'in its story'
    )
    equals(story.content, original.content, 'which it shows once')
    equals(getLines(items[1]), getLines(original), 'its lines')
  })

  test('invalidate() of all items of linked text reloads its story', () => {
    const res = createLinkedText(),
      { project } = res,
      items = res.frames.map(frame => project.getItemByKey(frame.id))
    items[0].content
    res.frames[0].content = 'A story that changed in the host.'
    const columns = res.host.getColumns(res.frames)
    for (let i = 0; i < 3; i++) {
      columns.flags[i] |= 16
    }
    res.host.takeCalls()
    project.invalidate(columns)
    const { story } = items[1]
    equals(
      story.content,
      'A story that changed in the host.',
      'its content'
    )
    equals(
      res.host.takeCalls().filter(call => call[0] === 'getStory').length,
      1,
      'loaded once'
    )
    equals(
      story.textItems.length === 3 &&
      story.textItems.every(
        (item, i) => item === items[i] && item.story === story
      ),
      true,
      'into one story, with the items in order'
    )
  })

  // A document whose items share a pattern of red 5 × 5 squares in 10 × 10
  // tiles, and a symbol of a red 10 × 10 square:
  function createHostedDefinitions() {
    const document = new Project()
    new Layer({ name: 'art' })
    const pattern = new PatternDefinition(
      Path.rectangle({ point: [0, 0], size: [5, 5], fillColor: 'red' }),
      { size: [10, 10] }
    )
    const symbol = new SymbolDefinition(
      Path.rectangle({ point: [0, 0], size: [10, 10], fillColor: 'red' })
    )
    symbol.name = 'Star'
    Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern },
      name: 'first'
    })
    Path.rectangle({
      point: [50, 0],
      size: [40, 40],
      fillColor: { pattern },
      name: 'second'
    })
    symbol.place([100, 100]).name = 'star'
    symbol.place([150, 100]).name = 'other'
    const host = createHost(document)
    host.definitions.set('pattern/Dots', pattern)
    host.definitions.set('symbol/Star', symbol)
    const project = new Project()
    project.host = host
    return { project, host, pattern, symbol }
  }

  function getPixel(item, x, y) {
    return item.rasterize({ resolution: 72, insert: false }).getPixel(x, y)
  }

  const red = new Color(1, 0, 0, 1),
    blue = new Color(0, 0, 1, 1)

  test('importJson() resolves the definitions of the host', () => {
    const { project } = createHostedDefinitions()
    const { star } = project.layers[0].children
    const copy = importJson(star.exportJson())
    equals(copy.definition === star.definition, true)
  })

  test('Items share the pattern definitions of the host', () => {
    const res = createHostedDefinitions(),
      { first, second } = res.project.layers[0].children
    res.host.takeCalls()
    const { pattern } = first.fillColor
    equals(pattern instanceof PatternDefinition, true)
    equals(second.fillColor.pattern === pattern, true, 'one definition')
    equals(pattern.size, new Size(10, 10))
    equals(
      res.host.takeCalls().filter(call => call[0] === 'getDefinition'),
      [['getDefinition', 'pattern/Dots']],
      'loaded once'
    )
    equals(getPixel(first, 2, 2), red, 'drawn')
    equals(getPixel(second, 7, 7).alpha, 0, 'with gaps')
  })

  test('Symbol items share the symbol definitions of the host', () => {
    const res = createHostedDefinitions(),
      { star, other } = res.project.layers[0].children
    equals(res.host.getContent(star.key), {
      $SymbolItem: {
        applyMatrix: false,
        matrix: [1, 0, 0, 1, 100, 100],
        name: 'star',
        definition: { $: 'symbol/Star' }
      }
    })
    const { definition } = star
    equals(definition instanceof SymbolDefinition, true)
    equals(other.definition === definition, true, 'one definition')
    equals(star.matrix, res.host.getNode(star.key).matrix)
    equals(getPixel(star, 5, 5), red, 'drawn')
  })

  test('Shared definitions export as references to their keys', () => {
    const res = createHostedDefinitions(),
      { first, star } = res.project.layers[0].children
    equals(first.exportJson({ asString: false }).$Path.fillColor, [
      'pattern',
      { $: 'pattern/Dots' }
    ])
    equals(star.exportJson({ asString: false }), {
      $SymbolItem: {
        applyMatrix: false,
        matrix: [1, 0, 0, 1, 100, 100],
        name: 'star',
        definition: { $: 'symbol/Star' }
      }
    })
    // The host stores the symbol item as exported, and gives it back:
    const { definition } = star,
      json = star.exportJson()
    res.host.getContent = () => json
    res.host.takeCalls()
    const columns = res.host.getColumns([res.host.getNode(star.key)])
    columns.flags[0] |= 16
    res.project.invalidate(columns)
    equals(star.definition === definition, true, 'the same symbol')
    equals(star.matrix, new Matrix(1, 0, 0, 1, 100, 100))
    equals(
      res.host.takeCalls().filter(call => call[0] === 'getDefinition'),
      [],
      'without loading it again'
    )
    // Definitions that scripts create are written out whole:
    first.fillColor.pattern = first.fillColor.pattern.clone()
    equals('$definitions' in first.exportJson({ asString: false }), true)
  })

  test('importJson() imports references as the definitions of the host', () => {
    const res = createHostedDefinitions(),
      { project } = res,
      { first, star } = project.layers[0].children
    const { pattern } = first.fillColor,
      { definition } = star
    const path = project.importJson(first.exportJson())
    equals(path.fillColor.pattern === pattern, true, 'Project#importJson()')
    const symbol = project.layers[0].importJson(star.exportJson())
    equals(symbol.definition === definition, true, 'Item#importJson()')
    // Values too, as the current style that hosts give:
    const style = project.importJson({
      fillColor: ['pattern', { $: 'pattern/Dots' }]
    })
    project.currentStyle = style
    equals(project.currentStyle.fillColor.pattern === pattern, true, 'style')
  })

  test('invalidate() reloads definitions into the same objects', () => {
    const res = createHostedDefinitions(),
      { first, star } = res.project.layers[0].children
    const { pattern } = first.fillColor,
      { definition } = star
    equals(getPixel(first, 2, 2), red)
    equals(getPixel(star, 5, 5), red)
    res.pattern.item.fillColor = 'blue'
    res.pattern.spacing = 10
    res.pattern.shift = [0.5, 0]
    res.symbol.item.fillColor = 'blue'
    res.host.takeCalls()
    res.project.invalidate({
      keys: [],
      flags: [],
      definitions: ['pattern/Dots', 'symbol/Star', 'symbol/Unused']
    })
    equals(res.host.takeCalls(), [
      ['getDefinition', 'pattern/Dots'],
      ['getDefinition', 'symbol/Star']
    ])
    equals(first.fillColor.pattern === pattern, true, 'the same pattern')
    equals(star.definition === definition, true, 'the same symbol')
    equals(pattern.spacing, new Size(10, 10))
    equals(pattern.shift, new Point(0.5, 0))
    equals(getPixel(first, 2, 2), blue, 'drawn anew')
    equals(getPixel(first, 12, 2).alpha, 0, 'with the new spacing')
    equals(getPixel(star, 5, 5), blue, 'drawn anew')
  })

  test('Missing definitions come empty, and draw nothing', () => {
    const res = createHostedDefinitions(),
      { first, star } = res.project.layers[0].children
    // For keys that it has no definitions of, the host gives empty ones:
    res.host.getDefinition = key => ({
      [key.startsWith('pattern/')
        ? '$PatternDefinition'
        : '$SymbolDefinition']: [{ $Group: {} }]
    })
    equals(first.fillColor.pattern.item.isEmpty(), true, 'an empty pattern')
    equals(getPixel(first, 2, 2).alpha, 0, 'drawing nothing')
    equals(star.definition.item.isEmpty(), true, 'an empty symbol')
    equals(first.exportJson({ asString: false }).$Path.fillColor, [
      'pattern',
      { $: 'pattern/Dots' }
    ])
    equals(star.exportJson().includes('{"$":"symbol/Star"}'), true)
  })

  test('Lists like references stay data if the host has no definitions', () => {
    const { host, project } = createHostedDefinitions()
    const data = { tags: ['@home'] }
    delete host.getDefinition
    project.activate()
    equals(importJson(exportJson(data)), data)
  })

  test('Lists like references stay data if the host has definitions', () => {
    const { project } = createHostedDefinitions()
    const data = { tags: ['@home'] }
    project.activate()
    equals(importJson(exportJson(data)), data)
    const { star } = project.layers[0].children
    star.data = data
    const json = star.exportJson()
    star.data = {}
    star.importJson(json)
    equals(star.data, data)
    equals(star.definition.name, 'Star', 'the definition of the host')
  })

  test('Definitions that the host gives nothing for throw an error', () => {
    const res = createHostedDefinitions(),
      { star, other } = res.project.layers[0].children
    const { getDefinition } = res.host
    res.host.getDefinition = () => null
    const read = () => star.definition
    let message = null
    try {
      read()
    } catch (error) {
      ;({ message } = error)
    }
    equals(message, `Unknown host definition: 'symbol/Star'.`)
    // Nothing is kept for the key, so the host is asked again:
    res.host.getDefinition = getDefinition
    equals(other.definition instanceof SymbolDefinition, true)
  })

  test('invalidate() keeps the names in the items of definitions', () => {
    const res = createHostedDefinitions()
    const { definition } = res.project.layers[0].children.star
    res.symbol.item = new Group({
      name: 'Art',
      children: [
        Path.rectangle({ point: [0, 0], size: [10, 10], name: 'Mask' })
      ]
    })
    res.project.invalidate({ definitions: ['symbol/Star'] })
    equals(definition.item.name, 'Art')
    equals(definition.item.firstChild.name, 'Mask')
    equals(
      definition.item.children.Mask === definition.item.firstChild,
      true
    )
    res.symbol.item.fillColor = 'blue'
    res.project.invalidate({ definitions: ['symbol/Star'] })
    equals(definition.item.firstChild.name, 'Mask', 'reloaded again')
    equals(definition.item.firstChild.fillColor, new Color('blue'))
  })

  test('invalidate() empties definitions that the host no longer has', () => {
    const res = createHostedDefinitions(),
      { first, star } = res.project.layers[0].children
    const { pattern } = first.fillColor
    equals(getPixel(star, 5, 5), red)
    res.host.definitions.clear()
    res.host.getDefinition = () => null
    res.project.invalidate({ definitions: ['pattern/Dots', 'symbol/Star'] })
    equals(first.fillColor.pattern === pattern, true, 'the same pattern')
    equals(pattern.item.isEmpty(), true, 'emptied')
    equals(star.definition.item.isEmpty(), true, 'emptied')
    equals(getPixel(first, 2, 2).alpha, 0, 'drawing nothing')
  })
  // A document whose items refer to a red swatch, one of them with a tint:
  function createHostedSwatches() {
    const document = new Project()
    new Layer({ name: 'art' })
    const swatch = new SwatchDefinition({ color: 'red', name: 'Ink' })
    for (const [name, x, tint] of [
      ['first', 0],
      ['second', 50],
      ['tinted', 100, 0.5]
    ]) {
      Path.rectangle({
        point: [x, 0],
        size: [40, 40],
        fillColor: { swatch, tint },
        name
      })
    }
    const host = createHost(document)
    host.definitions.set('swatch/Ink', swatch)
    const project = new Project()
    project.host = host
    return { project, host, swatch }
  }

  test('Items share the swatches of the host', () => {
    const res = createHostedSwatches(),
      { first, second, tinted } = res.project.layers[0].children
    res.host.takeCalls()
    const { swatch } = first.fillColor
    equals(swatch instanceof SwatchDefinition, true)
    equals(swatch.key, 'swatch/Ink')
    equals(second.fillColor.swatch === swatch, true, 'one definition')
    equals(tinted.fillColor.swatch === swatch, true)
    equals(first.fillColor, new Color(1, 0, 0))
    equals(tinted.fillColor, new Color(1, 0.5, 0.5), 'with its tint')
    equals(
      res.host.takeCalls().filter(call => call[0] === 'getDefinition'),
      [['getDefinition', 'swatch/Ink']],
      'loaded once'
    )
    equals(res.project.definitions.swatches, [swatch])
    equals(first.exportJson({ asString: false }).$Path.fillColor, [
      'swatch',
      { $: 'swatch/Ink' }
    ])
    equals(tinted.exportJson({ asString: false }).$Path.fillColor, [
      'swatch',
      { $: 'swatch/Ink' },
      0.5
    ])
  })

  test(`takeChanges() lists the changes of the host's swatches`, () => {
    const res = createHostedSwatches(),
      { project } = res,
      { first } = project.layers[0].children
    const { swatch } = first.fillColor
    project.trackChanges = true
    swatch.color = 'blue'
    const changes = project.takeChanges()
    // Not those of the items that refer to it, which the host repaints:
    equals(changes.length, 1)
    equals(changes[0].definition === swatch, true)
    equals(!!(changes[0].flags & ChangeFlag.PAINT), true)
    equals(first.fillColor, new Color(0, 0, 1))
    equals(getPixel(first, 5, 5), blue, 'drawn anew')
  })

  test('invalidate() reloads swatches into the same objects', () => {
    const res = createHostedSwatches(),
      { first, tinted } = res.project.layers[0].children
    const { swatch } = first.fillColor
    res.swatch.color = 'blue'
    res.project.invalidate({ definitions: ['swatch/Ink'] })
    equals(first.fillColor.swatch === swatch, true, 'the same swatch')
    equals(first.fillColor, new Color(0, 0, 1))
    equals(tinted.fillColor, new Color(0.5, 0.5, 1))
  })

  test('Colors take the color of swatches that are not global', () => {
    const res = createHostedSwatches(),
      { first, second } = res.project.layers[0].children
    const { swatch } = first.fillColor
    // Turning global off makes the colors that refer to it their own:
    res.swatch.global = false
    res.project.invalidate({ definitions: ['swatch/Ink'] })
    equals(swatch.global, false)
    equals(first.fillColor.swatch, null)
    equals(first.fillColor, new Color(1, 0, 0), 'keeping its color')
    second.fillColor = { swatch }
    equals(second.fillColor.swatch, null)
    equals(second.fillColor, new Color(1, 0, 0))
  })

  test('takeChanges() lists the new swatches that items use first', () => {
    const res = createHostedSwatches(),
      { project } = res
    project.trackChanges = true
    const swatch = new SwatchDefinition({ color: 'green', name: 'Leaf' })
    swatch.spot = true
    // Swatches that no inserted item uses aren't the host's:
    new SwatchDefinition({ color: 'blue' })
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: { swatch },
      parent: project.layers[0]
    })
    const changes = project.takeChanges()
    equals(changes[0].definition === swatch, true, 'the new one first')
    equals(!!(changes[0].flags & ChangeFlag.STRUCTURE), true)
    equals(
      changes.slice(1).every(change => change.item),
      true
    )
    equals(
      changes.some(change => change.item === path),
      true
    )
    // New swatches are written out whole, with their flags:
    equals(path.exportJson({ asString: false }).$definitions, [
      {
        $SwatchDefinition: {
          color: [0, 0.50196, 0],
          name: 'Leaf',
          spot: true
        }
      }
    ])
  })

  test('Items that move to another host use copies of its swatches', () => {
    const from = createHostedSwatches(),
      to = createHostedProject(),
      { first, tinted } = from.project.layers[0].children,
      { swatch } = first.fillColor
    swatch.spot = true
    to.project.layers[0].addChildren([first, tinted])
    const copy = first.fillColor.swatch
    equals(copy !== swatch && copy.key === null, true, 'a copy')
    equals(tinted.fillColor.swatch === copy, true, 'one copy for both')
    equals(copy.name, 'Ink')
    equals(copy.spot, true, 'with its flags')
    equals(tinted.fillColor, new Color(1, 0.5, 0.5), 'and the tint')
    equals(swatch.key, 'swatch/Ink', 'the old project keeps its own')
  })

  test('Points of freeform gradients use copies of swatches there too', () => {
    const from = createHostedSwatches(),
      to = createHostedProject(),
      { first, tinted } = from.project.layers[0].children,
      { swatch } = first.fillColor
    first.fillColor = { points: [{ point: [0, 0], color: { swatch } }] }
    to.project.layers[0].addChildren([first, tinted])
    const copy = first.fillColor.points[0].color.swatch
    equals(copy !== swatch && copy.key === null, true, 'a copy')
    equals(tinted.fillColor.swatch === copy, true, 'one copy for both')
  })

  test('Gradients on another host use copies of the swatches', () => {
    const from = createHostedSwatches(),
      to = createHostedProject(),
      { first, second, tinted } = from.project.layers[0].children,
      { swatch } = first.fillColor,
      layer = to.project.layers[0]
    const gradient = new Gradient([{ swatch }, 'white'])
    const plain = new Gradient(['red', 'white'])
    const place = { origin: [0, 0], destination: [40, 0] }
    first.fillColor = { gradient, ...place }
    first.strokeColor = { gradient: plain }
    second.fillColor = { gradient }
    const copied = first.copyTo(layer).fillColor.gradient
    const [copy] = copied.stops
    equals(copied !== gradient, true, 'a gradient of its own')
    equals(copy.color.swatch !== swatch, true, 'with a copy of the swatch')
    equals(copy.color.swatch.key, null)
    equals(copy.color, new Color(1, 0, 0))
    equals(gradient.stops[0].color.swatch === swatch, true, 'which stays')
    equals(first.fillColor.gradient === gradient, true)
    // The items of one insertion share the copies, and keep the rest:
    layer.addChildren([first, second, tinted])
    const moved = first.fillColor
    equals(moved.gradient !== gradient, true)
    equals(second.fillColor.gradient === moved.gradient, true, 'shared')
    equals(
      tinted.fillColor.swatch === moved.gradient.stops[0].color.swatch,
      true,
      'also the swatch'
    )
    equals(moved.origin, new Point(0, 0))
    equals(moved.destination, new Point(40, 0))
    equals(first.strokeColor.gradient === plain, true, 'without swatches')
  })

  test('Gradient swatches on another host use copies of others', () => {
    const from = createHostedSwatches(),
      to = createHostedProject(),
      { first, second } = from.project.layers[0].children,
      { swatch } = first.fillColor
    const ramp = new SwatchDefinition({
      gradient: [{ swatch }, 'white'],
      name: 'Ramp'
    })
    ramp.key = 'swatch/Ramp'
    first.fillColor = { swatch: ramp }
    to.project.layers[0].addChildren([first, second])
    const { swatch: copy, gradient } = first.fillColor
    equals(copy !== ramp && copy.gradient === gradient, true, 'a copy')
    equals(
      gradient.stops[0].color.swatch === second.fillColor.swatch,
      true,
      'with the copy that the other item uses'
    )
    equals(ramp.gradient.stops[0].color.swatch === swatch, true)
  })

  test('Symbol items without a definition move to another host', () => {
    const from = createHostedProject()
    const to = createHostedProject()
    const item = new SymbolItem({ project: from.project, insert: false })
    const layer = to.project.layers[0]
    layer.addChild(item)
    equals(item.parent === layer, true)
  })

  test('takeChanges() lists the new definitions that items use first', () => {
    const res = createHostedDefinitions(),
      { project } = res
    project.trackChanges = true
    const inner = new PatternDefinition(
      Path.rectangle({ point: [0, 0], size: [5, 5], fillColor: 'blue' })
    )
    const symbol = new SymbolDefinition(
      Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        fillColor: { pattern: inner }
      })
    )
    // Definitions that no inserted item uses aren't the host's:
    new SymbolDefinition(Path.rectangle([0, 0], [10, 10]))
    const group = new Group({
      children: [symbol.place([0, 0])],
      parent: project.layers[0]
    })
    const changes = project.takeChanges()
    equals(changes[0].definition === inner, true, 'nested ones first')
    equals(changes[1].definition === symbol, true)
    equals(!!(changes[0].flags & ChangeFlag.STRUCTURE), true)
    equals(!!(changes[1].flags & ChangeFlag.STRUCTURE), true)
    equals(
      changes.slice(2).every(change => change.item),
      true,
      'followed by the items'
    )
    equals(
      changes.some(change => change.item === group),
      true
    )
  })

  test('takeChanges() lists new swatches of freeform and other gradients', () => {
    const { project } = createHostedDefinitions()
    project.trackChanges = true
    const [point, stop] = ['red', 'blue'].map(
      color => new SwatchDefinition({ color })
    )
    Path.circle({
      radius: 5,
      fillColor: { points: [{ point: [0, 0], color: { swatch: point } }] },
      strokeColor: { gradient: [{ swatch: stop }, 'white'] },
      parent: project.layers[0]
    })
    const [first, second] = project.takeChanges()
    equals(first.definition === point, true)
    equals(second.definition === stop, true)
  })

  test('Projects of hosts that list no definitions list those in use', () => {
    const project = new Project()
    project.host = { draw: true }
    project.trackChanges = true
    const inner = new SymbolDefinition(Path.circle({ radius: 5 }))
    const outer = new SymbolDefinition(new Group([new SymbolItem(inner)]))
    project.activeLayer.addChild(new SymbolItem(outer))
    const getIds = () => project.definitions.symbols.map(({ id }) => id)
    equals(getIds(), [inner.id, outer.id])
    project.takeChanges()
    equals(getIds(), [inner.id, outer.id], 'also once the changes are taken')
  })

  test('takeChanges() lists the new definitions that linked text uses', () => {
    const res = createLinkedText(),
      { project } = res,
      item = project.getItemByKey(res.frames[0].id)
    project.trackChanges = true
    const pattern = new PatternDefinition(
      Path.rectangle({ point: [0, 0], size: [5, 5], fillColor: 'blue' })
    )
    // The runs of linked text are those of its story, which its items share:
    item.getRange(2, 7).fillColor = { pattern }
    const changes = project.takeChanges()
    equals(changes[0].definition === pattern, true, 'the pattern first')
    equals(
      changes.some(change => change.item === item),
      true,
      'followed by the text'
    )
  })

  test(`takeChanges() lists the changes of the host's definitions`, () => {
    const res = createHostedDefinitions(),
      { project } = res,
      { first, star } = project.layers[0].children
    const { pattern } = first.fillColor,
      symbol = star.definition
    project.trackChanges = true
    pattern.spacing = 10
    const inner = new PatternDefinition(
      Path.rectangle({
        point: [0, 0],
        size: [5, 5],
        fillColor: 'blue',
        insert: false
      })
    )
    symbol.item.fillColor = { pattern: inner }
    const changes = project.takeChanges()
    // Not those of the items that use them, which the host repaints:
    equals(changes.length, 3)
    equals(changes[0].definition === inner, true, 'the new one first')
    equals(changes[1].definition === pattern, true)
    equals(!!(changes[1].flags & ChangeFlag.PAINT), true)
    equals(changes[2].definition === symbol, true)
    equals(!!(changes[2].flags & ChangeFlag.PAINT), true)
    equals(project.takeChanges().length, 0)
  })

  test('Keys register new definitions, which export as references', () => {
    const res = createHostedDefinitions(),
      { project } = res
    const symbol = new SymbolDefinition(
      Path.rectangle({ point: [0, 0], size: [10, 10], fillColor: 'blue' })
    )
    const item = symbol.place([0, 0])
    project.layers[0].addChild(item)
    equals('$definitions' in item.exportJson({ asString: false }), true)
    symbol.key = 'symbol/New'
    equals(item.exportJson({ asString: false }).$SymbolItem.definition, {
      $: 'symbol/New'
    })
    // Items that the host gives with its key share it, without loading it:
    const { star } = project.layers[0].children
    res.host.getContent = () => ({
      $SymbolItem: { definition: { $: 'symbol/New' } }
    })
    res.host.takeCalls()
    const columns = res.host.getColumns([res.host.getNode(star.key)])
    columns.flags[0] |= 16
    project.invalidate(columns)
    equals(star.definition === symbol, true)
    equals(
      res.host.takeCalls().filter(call => call[0] === 'getDefinition'),
      []
    )
    let message = null
    try {
      symbol.key = 'symbol/Other'
    } catch (err) {
      message = err.message
    }
    equals(message, 'Unable to change the key of a definition.')
    new Project()
    message = null
    try {
      new SymbolDefinition(new Path()).key = 'symbol/New'
    } catch (err) {
      message = err.message
    }
    equals(message, 'Unable to set a key in a project without a host.')
  })

  test('Definitions have the names of the host', () => {
    const res = createHostedDefinitions(),
      { star } = res.project.layers[0].children
    const { definition } = star
    equals(definition.name, 'Star')
    let message = null
    try {
      definition.name = 'Other'
    } catch (err) {
      message = err.message
    }
    equals(message, 'Unable to rename a definition of the host.')
    res.symbol.name = 'Renamed'
    res.project.invalidate({ definitions: ['symbol/Star'] })
    equals(definition.name, 'Renamed')
  })

  test(`project.definitions lists the host's definitions`, () => {
    const res = createHostedDefinitions(),
      { project } = res
    res.host.definitions.set(
      'symbol/Unused',
      new SymbolDefinition(Path.rectangle([0, 0], [10, 10]))
    )
    res.host.takeCalls()
    project.trackChanges = true
    const { symbols } = project.definitions
    equals(
      res.host.takeCalls().map(([, key]) => key),
      ['symbol/Star', 'symbol/Unused'],
      'without loading the patterns or items'
    )
    equals(symbols.length, 2)
    equals(
      symbols.map(definition => definition.key),
      [
        'symbol/Star',
        'symbol/Unused'
      ]
    )
    equals(project.definitions.patterns.length, 1)
    equals(project.definitions.patterns[0].key, 'pattern/Dots')
    // Without loading the items:
    equals(
      res.host.takeCalls().filter(call => call[0] !== 'getDefinition'),
      []
    )
    // New definitions follow, once items use them:
    const symbol = new SymbolDefinition(Path.rectangle([0, 0], [10, 10]))
    equals(project.definitions.symbols.length, 2)
    project.layers[0].addChild(symbol.place([0, 0]))
    equals(project.definitions.symbols.length, 3)
    equals(project.definitions.symbols[2] === symbol, true)
  })

  test('Items and definitions load into their project, not the active one', () => {
    const res = createHostedDefinitions(),
      other = createHostedProject().project,
      { star } = res.project.layers[0].children
    other.activate()
    other.trackChanges = true
    const { definition } = star
    equals(definition.project === res.project, true, 'the definition')
    equals(definition.item.project === res.project, true, 'its item')
    equals(res.project.definitions.patterns[0].project === res.project, true)
    equals(other.takeChanges(), [], 'nothing logged in the active one')
    equals(paper.project === other, true, 'which stays active')
  })

  test('Items that move to another host use copies of its definitions', () => {
    const from = createHostedDefinitions(),
      to = createHostedProject(),
      { first, second, star, other } = from.project.layers[0].children,
      { pattern } = first.fillColor,
      symbol = other.definition,
      layer = to.project.layers[0]
    from.project.trackChanges = true
    to.project.trackChanges = true
    layer.addChildren([first, second, star])
    // The old project logs only the parent that the items left:
    equals(
      from.project.takeChanges().map(change => change.item.key),
      [from.project.layers[0].key]
    )
    const copy = first.fillColor.pattern
    equals(copy !== pattern && copy.key === null, true, 'a copy')
    equals(second.fillColor.pattern === copy, true, 'one copy for both')
    equals(
      star.definition !== symbol && star.definition.key === null,
      true,
      'a copy of the symbol'
    )
    equals(star.definition.name, 'Star', 'with its name')
    equals(getPixel(first, 2, 2), red, 'drawn')
    // The old project keeps its own:
    equals(pattern.key, 'pattern/Dots')
    equals(other.definition === symbol && symbol.key === 'symbol/Star', true)
    // The new project logs the copies as new definitions:
    const changes = to.project.takeChanges()
    equals(
      changes[0].definition === copy &&
      changes[1].definition === star.definition,
      true
    )
    equals(!!(changes[0].flags & ChangeFlag.STRUCTURE), true)
  })

  test('Copied definitions use copies of the definitions they use', () => {
    const from = createHostedDefinitions(),
      to = createHostedProject(),
      { getDefinition } = from.host
    // The host's symbol fills its square with the host's pattern, by key:
    const square = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: { pattern: from.pattern },
      parent: from.host.document.layers[0]
    })
    const json = from.host.getContent(square.id)
    square.remove()
    from.host.getDefinition = key =>
      key === 'symbol/Star'
        ? { $SymbolDefinition: [json, { name: 'Star' }] }
        : getDefinition(key)
    const { first, star } = from.project.layers[0].children,
      { pattern } = first.fillColor
    equals(star.definition.item.fillColor.pattern === pattern, true)
    to.project.trackChanges = true
    to.project.layers[0].addChild(star)
    const copy = star.definition.item.fillColor.pattern
    equals(copy !== pattern && copy.key === null, true, 'a copy')
    equals(first.fillColor.pattern === pattern, true, 'the old one stays')
    const changes = to.project.takeChanges()
    equals(
      changes[0].definition === copy &&
      changes[1].definition === star.definition,
      true,
      'nested ones first'
    )
  })

  test('Copies made in another host use copies of its definitions', () => {
    const from = createHostedDefinitions(),
      to = createHostedProject(),
      { first, star } = from.project.layers[0].children,
      { pattern } = first.fillColor,
      layer = to.project.layers[0]
    // Copied into the active project, and copied in the old one and added:
    to.project.activate()
    const copy = first.copyTo(layer)
    from.project.activate()
    const clone = star.clone({ insert: false })
    layer.addChild(clone)
    equals(
      copy.fillColor.pattern !== pattern && copy.fillColor.pattern.key === null,
      true,
      'the copy'
    )
    equals(
      clone.definition !== star.definition && clone.definition.key === null,
      true,
      'the clone'
    )
    equals(first.fillColor.pattern === pattern, true, 'the original')
  })

  test('Definitions are copied in the project they are copied to', () => {
    const from = createHostedDefinitions(),
      to = createHostedProject(),
      { star } = from.project.layers[0].children
    star.definition
    from.project.activate()
    from.project.trackChanges = true
    to.project.layers[0].addChild(star)
    const copy = star.definition
    equals(
      copy.project === to.project && copy.item.project === to.project,
      true
    )
    equals(from.project.hasChanges(), true, 'the parent it left')
    equals(
      from.project.takeChanges().map(change => change.item.key),
      [from.project.layers[0].key]
    )
  })

  test('Items that move to another host measure their own bounds', () => {
    const from = createHostedProject(),
      to = createHostedProject(),
      { getChildren } = from.host
    let columns
    from.host.getChildren = key => (columns = getChildren(key))
    const { circle } = from.project.layers[0].children,
      { bounds } = from.host.document.getItem({ name: 'circle' })
    to.project.layers[0].addChild(circle)
    // The host may reuse its boxes for other records:
    columns.boxes.fill(0)
    equals(circle.bounds, bounds)
  })

  test('Items that move to another host take the patterns of their text', () => {
    const from = createHostedDefinitions(),
      to = createHostedProject(),
      { pattern } = from.project.layers[0].children.first.fillColor,
      text = new PointText({
        content: 'Patterned',
        fillColor: { pattern },
        parent: from.project.layers[0]
      })
    to.project.trackChanges = true
    to.project.layers[0].addChild(text)
    const copy = text.fillColor.pattern
    equals(copy !== pattern && copy.key === null, true, 'a copy')
    equals(
      to.project.takeChanges()[0].definition === copy,
      true,
      'listed as new'
    )
  })

  test('Host items can not enter the project of another host', () => {
    const from = createHostedProject(),
      to = createHostedProject()
    from.project.activate()
    const layer = from.project.layers[0],
      item = new HostItem({ parent: layer }),
      group = new Group({ children: [new HostItem()], parent: layer }),
      hostLayer = new Layer({ children: [new HostItem()] }),
      target = to.project.layers[0]
    for (const [name, add] of [
      ['moved', () => target.addChild(item)],
      ['in a group', () => target.addChild(group)],
      ['copied', () => item.copyTo(target)],
      ['as a layer', () => to.project.addLayer(hostLayer)]
    ]) {
      let message
      try {
        add()
      } catch (e) {
        message = e.message
      }
      equals(
        message,
        'Unable to add host items to the project of another host.',
        name
      )
    }
    equals(
      item.parent === layer &&
      group.parent === layer &&
      hostLayer.project === from.project,
      true,
      'kept'
    )
  })

  test('Each insertion brings its own copies of definitions', () => {
    const from = createHostedDefinitions(),
      to = createHostedProject(),
      { first, second } = from.project.layers[0].children,
      layer = to.project.layers[0]
    layer.addChild(first)
    layer.addChild(second)
    const copy = first.fillColor.pattern
    equals(
      second.fillColor.pattern !== copy &&
      second.fillColor.pattern.key === null,
      true
    )
  })

  test('Linked text that moves to another host brings its story along', () => {
    const res = createLinkedText(),
      to = createHostedProject(),
      { project } = res,
      items = res.frames.map(frame => project.getItemByKey(frame.id)),
      { content } = items[0].story
    project.trackChanges = true
    to.project.layers[0].addChild(items[1])
    equals(items[1].isLinked(), false, 'unlinked')
    equals(items[1].content, content, 'with a copy of the story')
    equals(
      items[0].story.textItems.length === 2 &&
      items[0].story.textItems[1] === items[2],
      true,
      'the story flows on through the items that stay'
    )
    equals(items[0].story.content, content, 'keeping its text')
    items[1].content = 'Changed'
    equals(items[0].story.content, content, 'apart from the copy')
    const changes = project.takeChanges()
    equals(
      changes.some(change => change.item === items[0]) &&
      !changes.some(change => change.item === items[1]),
      true,
      'logged in the old project, without the moved item'
    )
  })

  test('invalidate() keeps moved child parent when old parent reloads second', () => {
    const res = createHostedProject()
    const { project } = res
    const { document } = res.host
    const layer = project.layers[0]
    const groupNode = document.getItem({ name: 'group' })
    const circleNode = document.getItem({ name: 'circle' })
    const { group, circle } = layer.children
    // Load group's children so both layer and group hold _children:
    equals(group.children.length > 0, true)
    groupNode.addChild(circleNode)
    const columns = res.host.getColumns([groupNode, document.layers[0]])
    columns.flags[0] |= 32
    columns.flags[1] |= 32
    project.invalidate(columns)
    equals(circle.parent === group, true)
    equals(circle.index, group.children.length - 1)
  })

  test('scale() on a shell clears cached stroke bounds', () => {
    const doc = new Project()
    Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      strokeColor: 'black',
      strokeWidth: 4,
      parent: doc.layers[0]
    })
    const host = createHost(doc)
    const project = new Project()
    project.host = host
    const rect = project.layers[0].children[0]
    // Seed cached bounds before scaling without scaling strokes:
    equals(rect.strokeBounds, new Rectangle(8, 8, 24, 24))
    rect.scale(2)
    equals(rect.strokeBounds, new Rectangle(-2, -2, 44, 44))
  })

  test('Group#isolated and #buffered load content on a shell', () => {
    const doc = new Project()
    new Group({
      isolated: true,
      buffered: true,
      children: [Path.circle([0, 0], 5)],
      parent: doc.layers[0]
    })
    const host = createHost(doc)
    const project = new Project()
    project.host = host
    const group = project.layers[0].children[0]
    equals(group.isolated, true)
    equals(group.buffered, true)
  })

  describe('Without a host document', () => {
    function createProject() {
      const definitions = {}
      const host = {
        draw: true,
        getDefinition: key => definitions[key] ?? null,
        getDefinitionKeys: () => []
      }
      const project = new Project()
      project.host = host
      const layer = new Layer()
      project.trackChanges = true
      return { project, layer, definitions }
    }

    test('Hosts without shared definitions need no methods for them', () => {
      const project = new Project()
      project.host = { draw: true }
      new Layer()
      project.trackChanges = true
      const definition = new SymbolDefinition(Path.circle([0, 0], 10))
      definition.place([50, 50])
      equals(project.definitions.symbols.length, 1)
      equals(project.definitions.symbols[0] === definition, true)
    })

    test('The items of the project are the document', () => {
      const { project, layer } = createProject()
      equals(project.layers.length, 1)
      const path = Path.circle({ center: [50, 50], radius: 10 })
      equals(path.key, null)
      equals(path.parent === layer, true)
      const changes = project.takeChanges()
      equals(
        changes.some(change => change.item === path),
        true
      )
      project.importJson(project.exportJson())
      equals(project.layers.length, 2)
      equals(project.layers[1].firstChild.bounds, path.bounds)
    })

    test('exportContent() leaves out the children of groups and layers', () => {
      const { project, layer } = createProject()
      const group = new Group({
        children: [Path.line([0, 0], [10, 10])],
        name: 'group',
        opacity: 0.5
      })
      equals(project.exportContent(group, { asString: false }), {
        $Group: { name: 'group', applyMatrix: true, opacity: 0.5 }
      })
      equals(project.exportContent(layer), '{"$Layer":{"applyMatrix":true}}')
      const compound = new CompoundPath({
        children: [Path.circle([0, 0], 10), Path.circle([0, 0], 5)]
      })
      equals(project.exportContent(compound), compound.exportJson())
      // The items of definitions keep their children:
      const symbol = new SymbolDefinition(
        new Group([Path.line([0, 0], [10, 10])])
      )
      const placed = symbol.place([10, 10])
      equals(project.exportContent(placed), placed.exportJson())
    })

    test('importContent() restores an item and keeps its children', () => {
      const { project } = createProject()
      const group = new Group({
        children: [Path.line([0, 0], [10, 10]), Path.line([0, 0], [20, 20])],
        name: 'group'
      })
      group.firstChild.selected = true
      const { children } = group
      const json = project.exportContent(group)
      group.name = 'changed'
      group.opacity = 0.5
      group.blendMode = 'multiply'
      project.takeChanges()
      project.importContent(group, json)
      equals(group.name, 'group')
      equals(group.opacity, 1)
      equals(group.blendMode, 'normal')
      equals(group.children === children && children.length, 2)
      equals(
        children.map(child => child.selected),
        [true, false]
      )
      equals(project.exportContent(group), json)
      equals(project.takeChanges(), [], 'not a change of a script')
    })

    test('importContent() restores a path with a gradient', () => {
      const { project } = createProject()
      const path = Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        fillColor: new Color(new Gradient(['red', 'blue']), [0, 0], [10, 0])
      })
      const json = project.exportContent(path)
      path.strokeColor = 'red'
      path.segments[0].point = [5, 5]
      project.importContent(path, json)
      equals(path.strokeColor, null)
      equals(path.segments[0].point, new Point(0, 0))
      equals(path.fillColor.gradient.stops.length, 2)
    })

    test('importContent() only sets whether a group itself is selected', () => {
      const { project } = createProject()
      const group = new Group([
        Path.line([0, 0], [10, 10]),
        Path.line([0, 0], [20, 20])
      ])
      const json = project.exportContent(group)
      group.selected = true
      const selected = project.exportContent(group)
      group.lastChild.selected = true
      project.importContent(group, json)
      equals(
        group.children.map(child => child.selected),
        [false, true]
      )
      equals(group.selected, false)
      group.lastChild.selected = false
      project.importContent(group, selected)
      equals(
        group.children.map(child => child.selected),
        [false, false]
      )
      equals(group.selected, true, 'itself')
    })

    test('takeChanges() lists data that scripts changed in place', () => {
      const { project } = createProject()
      const path = new Path({ data: { count: 1 } })
      project.takeChanges()
      path.data.count++
      equals(project.hasChanges(), true)
      const changes = project.takeChanges()
      equals(changes.length, 1)
      equals(changes[0].item === path, true)
      equals(changes[0].flags, ChangeFlag.METADATA)
      equals(project.takeChanges(), [])
      // The host's own content isn't a change:
      project.importContent(path, '{"$Path":{"data":{"count":5}}}')
      equals(path.data.count, 5)
      equals(project.takeChanges(), [])
    })

    test('takeChanges() lists the new definitions of inserted items', () => {
      const { project, layer, definitions } = createProject()
      project.takeChanges()
      const symbol = new SymbolDefinition(Path.circle([0, 0], 5))
      const group = new Group([symbol.place([10, 10])])
      let changes = project.takeChanges()
      equals(changes[0].definition === symbol, true)
      equals(changes[0].flags & ChangeFlag.STRUCTURE, ChangeFlag.STRUCTURE)
      // The items that were there before don't list it again:
      layer.name = 'layer'
      group.opacity = 0.5
      changes = project.takeChanges()
      equals(
        changes.map(change => change.item),
        [layer, group]
      )
      // Once it has a key, the content refers to it:
      definitions['symbol/1'] = {
        $SymbolDefinition: [symbol.item.exportJson({ asString: false })]
      }
      symbol.key = 'symbol/1'
      const placed = group.firstChild
      const json = project.exportContent(placed, { asString: false })
      equals(json.$SymbolItem.definition, { $: 'symbol/1' })
      placed.definition = new SymbolDefinition(Path.circle([0, 0], 2))
      project.importContent(placed, json)
      equals(placed.definition === symbol, true)
    })
  })
})
