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
  Gradient,
  Group,
  Line,
  Path,
  PatternDefinition,
  Point,
  PointText,
  Project,
  Rectangle,
  Shape,
  Size,
  SymbolDefinition,
  exportJson,
  importJson,
  registerClasses
} from 'paper'
import { equals, test } from '../helpers.js'

describe('JSON', () => {
  function testExportImportJson(project) {
    // Use higher precision than in comparissons, for bounds
    const json = project.exportJson({ precision: 8 })
    const project2 = new Project()
    project2.importJson(json)
    equals(project, project2, null, { dontShareProject: true })
  }

  test('exportJson() and importJson() of plain values', () => {
    const value = {
      point: new Point(1, 2),
      color: new Color('red'),
      list: [new Size(3, 4)],
      count: 5
    }
    const json = exportJson(value)
    // The same as what JSON.stringify() gives:
    equals(json, JSON.stringify(value))
    const imported = importJson(json)
    equals(imported.point, value.point)
    equals(imported.color, value.color)
    equals(imported.list[0], value.list[0])
    equals(imported.count, 5)
  })

  test('importJson() of arrays that start with names of Object.prototype', () => {
    const json = '{"a":["valueOf"],"b":["constructor",1]}'
    equals(importJson(json), { a: ['valueOf'], b: ['constructor', 1] })
  })

  test('exportJson() and importJson() of lines', () => {
    const line = new Line({ point: [1, 2], vector: [3, 4], infinite: true })
    const imported = importJson(exportJson(line))
    equals(imported instanceof Line, true)
    equals(imported.toString(), line.toString())
  })

  test('exportJson() and importJson() of arrays starting with null', () => {
    const values = [null, new Point(1, 2)]
    equals(importJson(exportJson(values)), values)
  })

  test('importJson() into an item resets what JSON with definitions leaves out', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: new Color(new Gradient(['red', 'blue']), [0, 0], [10, 0])
    })
    const json = path.exportJson()
    equals(JSON.parse(json).$definitions.length, 1)
    path.strokeColor = 'red'
    path.opacity = 0.5
    path.importJson(json)
    equals(path.strokeColor, null)
    equals(path.opacity, 1)
  })

  test('importJson() of an item creates it without inserting it', () => {
    const layer = paper.project.activeLayer
    const path = Path.circle({ center: [50, 50], radius: 10 })
    const json = exportJson(path)
    const count = layer.children.length
    const imported = importJson(json)
    equals(imported.className, 'Path')
    equals(imported.parent, null)
    equals(layer.children.length, count)
    equals(imported.bounds, path.bounds)
  })

  test('exportJson() of groups with selected children', () => {
    const group = new Group([
      Path.line([0, 0], [10, 10]),
      Path.line([0, 0], [20, 20])
    ])
    group.firstChild.selected = true
    equals(group.selected, false)
    equals('selected' in JSON.parse(group.exportJson()).$Group, false)
    const imported = importJson(group.exportJson())
    equals(imported.selected, false)
    equals(
      imported.children.map(child => child.selected),
      [true, false]
    )
    equals(imported.exportJson(), group.exportJson())
    // Selecting the group selects only the group itself:
    group.firstChild.selected = false
    group.selected = true
    equals(JSON.parse(group.exportJson()).$Group.selected, true)
    const importedSelected = importJson(group.exportJson())
    equals(importedSelected.selected, true)
    equals(
      importedSelected.children.map(child => child.selected),
      [false, false]
    )
  })

  test('exportJson() of paths with selected segments', () => {
    const path = Path.line([0, 0], [10, 10])
    path.segments[1].selected = true
    equals('selected' in JSON.parse(path.exportJson()).$Path, false)
    const imported = importJson(path.exportJson())
    equals(imported.selected, true)
    equals(imported.segments[1].selected, true)
    // Deselecting the segment deselects the imported path, as the original:
    imported.segments[1].selected = false
    equals(imported.selected, false)
  })

  test('JSON.stringify() of items and values', () => {
    const path = Path.circle({ center: [50, 50], radius: 10 })
    equals(JSON.stringify(path), path.exportJson())
    equals(JSON.stringify(new Point(1, 2)), '{"$Point":[1,2]}')
  })

  test('Circles', () => {
    let topLeft = new Point(200, 200)
    let size = new Size(150, 100)
    let rectangle = new Rectangle(topLeft, size)
    let path = Path.ellipse(rectangle)
    path.fillColor = 'black'

    topLeft = new Point(5, 400)
    size = new Size(100, 50)
    rectangle = new Rectangle(topLeft, size)
    path = Path.ellipse(rectangle)
    path.fillColor = 'yellow'

    path = Path.circle(new Point(50, 50), 25)
    path.fillColor = 'red'

    testExportImportJson(paper.project)
  })

  test('CompoundPath', () => {
    paper.project.currentStyle.fillColor = 'black'
    const path1 = Path.rectangle([200, 200], [100, 100])
    const path2 = Path.rectangle([50, 50], [200, 200])
    const path3 = Path.rectangle([0, 0], [400, 400])
    new CompoundPath(path1, path2, path3)

    testExportImportJson(paper.project)
  })

  test('importJson() ignores Project#currentStyle', () => {
    const { project } = paper
    const create = () => {
      const path = Path.rectangle([0, 0], [10, 10])
      path.style = { fillColor: null, strokeColor: null, strokeWidth: 1 }
      return path
    }
    const currentStyle = {
      fillColor: 'white',
      strokeColor: 'black',
      strokeWidth: 5
    }
    const checkStyle = item => {
      equals(item.fillColor, null)
      equals(item.strokeColor, null)
      equals(item.strokeWidth, 1)
    }
    create()
    const json = project.exportJson()
    const pathJson = project.activeLayer.firstChild.exportJson()
    project.clear()
    project.currentStyle = currentStyle
    project.importJson(json)
    checkStyle(project.activeLayer.firstChild)
    checkStyle(importJson(pathJson))
    // Importing into an item resets what the JSON leaves out:
    checkStyle(new Path().importJson(pathJson))
    // The current style stays, also after an error:
    expect(() => project.importJson('[{"$Path":')).toThrow()
    equals(new Path().strokeWidth, 5)
  })

  test('Empty Path', () => {
    new Path()
    testExportImportJson(paper.project)
  })

  test('Gradients', () => {
    const path = Path.circle([100, 100], 40)
    const gradient = new Gradient(['yellow', 'red', 'black'], true)
    const from = path.position
    const to = path.bounds.rightCenter
    const gradientColor = new Color(gradient, from, to)
    path.fillColor = gradientColor
    path.strokeColor = 'black'
    testExportImportJson(paper.project)
  })

  test('Gradient colors with alpha', () => {
    const path = Path.circle([100, 100], 40)
    const gradient = new Gradient(['yellow', 'red'], true)
    path.fillColor = new Color(gradient, path.position, path.bounds.rightCenter)
    path.fillColor.alpha = 0.5
    testExportImportJson(paper.project)
  })

  test('Group transform', () => {
    const circle1 = Path.circle([100, 100], 50)
    circle1.fillColor = 'red'
    const circle2 = Path.circle([200, 100], 50)
    circle2.fillColor = 'blue'
    const group = new Group(circle1, circle2)
    group.translate([100, 100])
    group.scale(0.5)
    group.rotate(10)
    testExportImportJson(paper.project)
  })

  test('Rectangle testing', () => {
    const point1 = new Point(10, 10)
    const size1 = new Size(50, 50)
    const rectangle1 = new Rectangle(point1, size1)
    const path1 = Path.rectangle(rectangle1)
    path1.strokeColor = 'black'
    path1.fillColor = 'red'
    path1.name = 'square1'
    path1.strokeCap = 'square'
    path1.opacity = 0.1
    path1.dashArray = [5, 2]
    path1.dashOffset = 0

    const point2 = new Point(75, 75)
    const point22 = new Point(100, 100)
    const path2 = Path.rectangle(point2, point22)
    path2.strokeColor = 'red'
    path2.strokeWidth = 4
    path2.fillColor = 'blue'
    path2.name = 'square2'
    path2.strokeCap = 'butt'

    const point3 = new Point(150, 150)
    const size3 = new Size(50, 50)
    const rectangle3 = new Rectangle(point3, size3)
    const path3 = Path.rectangle(rectangle3)
    path3.strokeColor = 'blue'

    const point4 = new Point(200, 200)
    const size4 = new Size(100, 100)
    const rectangle4 = new Rectangle(point4, size4)
    const cornerSize4 = new Size(30, 30)
    const path4 = Path.rectangle(rectangle4, cornerSize4)
    path4.strokeColor = 'yellow'
    path4.fillColor = 'purple'
    testExportImportJson(paper.project)
  })

  test('Symbols', () => {
    const ellipse = Path.ellipse({
      from: [0, 0],
      to: [200, 100],
      fillColor: 'red'
    })
    const definition = new SymbolDefinition(ellipse)
    const p1 = definition.place([100, 100])
    p1.rotate(45)
    const p2 = definition.place([300, 200])
    p2.rotate(-30)

    testExportImportJson(paper.project)
  })

  test('Symbol items write their definition as definition', () => {
    const definition = new SymbolDefinition(
      Path.rectangle({ point: [-5, -5], size: [10, 10], fillColor: 'red' })
    )
    const json = definition.place([100, 100]).exportJson({ asString: false }),
      props = json.$root.$SymbolItem
    equals('definition' in props && !('symbol' in props), true)
    const item = new Project().importJson(json)
    equals(item.className, 'SymbolItem')
    equals(item.definition.item.bounds, new Rectangle(-5, -5, 10, 10))
    equals(item.position, new Point(100, 100))
  })

  test('Symbol and pattern definitions write their names', () => {
    const symbol = new SymbolDefinition(
      Path.rectangle({ point: [-5, -5], size: [10, 10], fillColor: 'red' })
    )
    symbol.name = 'Star'
    const pattern = new PatternDefinition(
      Path.rectangle({ point: [0, 0], size: [5, 5], fillColor: 'red' }),
      { name: 'Dots' }
    )
    const placed = new Project().importJson(
      symbol.place([100, 100]).exportJson()
    )
    equals(placed.definition.name, 'Star')
    equals(placed.definition.item.bounds, new Rectangle(-5, -5, 10, 10))
    const filled = new Project().importJson(
      Path.rectangle({
        point: [0, 0],
        size: [40, 40],
        fillColor: { pattern }
      }).exportJson()
    )
    equals(filled.fillColor.pattern.name, 'Dots')
    equals(filled.fillColor.pattern.spacing, null)
  })

  test('Symbol definitions keep their items in place', () => {
    const definition = new SymbolDefinition(
      Path.rectangle({ point: [0, 0], size: [10, 10] })
    )
    // Without a name, the definition writes only its item:
    const { $definitions } = exportJson(definition, { asString: false })
    equals($definitions[0].$SymbolDefinition.length, 1)
    const item = new Project().importJson(
      definition.place([100, 100]).exportJson()
    )
    equals(item.definition.item.bounds, new Rectangle(0, 0, 10, 10))
  })

  test('PointText testing', () => {
    let text = new PointText(new Point(50, 100))
    text.fillColor = 'black'
    text.content = 'This is a test'

    text = new PointText(new Point(100, 150))
    text.fillColor = 'red'
    text.strokeWidth = '4'
    text.content = 'This is also a test'

    text.rotate(45)
    text.shear(0.85, 0.15)
    text.scale(0.85, 2)
    testExportImportJson(paper.project)
  })

  test('transform test 1', () => {
    const circlePath = Path.circle(new Point(280, 100), 25)
    circlePath.strokeColor = 'black'
    circlePath.fillColor = 'white'

    const clones = 30
    const angle = 360 / clones

    for (let i = 0; i < clones; i++) {
      const clonedPath = circlePath.clone()
      clonedPath.rotate(angle * i, circlePath.bounds.topLeft)
    }
    testExportImportJson(paper.project)
  })

  test('transform test 2', () => {
    const path = Path.rectangle(new Point(50, 50), new Size(100, 50))
    path.style = {
      fillColor: 'white',
      strokeColor: 'black'
    }
    const copy = path.clone()
    copy.strokeColor = 'red'
    copy.rotate(-45)
    copy.scale(0.5)
    testExportImportJson(paper.project)
  })

  test('Item#name', () => {
    new Path({
      name: 'dave'
    })
    testExportImportJson(paper.project)
  })

  test('Item#data', () => {
    const path = new Path()
    path.data = {
      string: '----',
      number: 1234,
      array: ['a ray', 'some rays'],
      bool: true,
      nil: null,
      point: new Point(12, 34),
      size: new Size(12, 34),
      rectangle: new Rectangle([12, 34], [56, 78]),
      deep: {
        deeper: {
          deepest: true
        }
      }
    }
    testExportImportJson(paper.project)
  })

  test('Plain data that looks like types or references', () => {
    const data = {
      reference: ['#1'],
      key: ['@home'],
      type: ['Path', {}],
      point: { $Point: [1, 2] },
      unknown: { $unknown: 1, other: 2 },
      index: { $: 0 },
      definitions: { $definitions: [1], $root: { $: 0 } },
      escaped: { $$: 1, $$Path: {} },
      nested: [['#1'], { deep: [{ $Group: {} }] }]
    }
    // The gradient adds definitions, which these don't refer to:
    const path = new Path({
      fillColor: {
        gradient: { stops: ['red', 'blue'] },
        origin: 0,
        destination: 9
      },
      segments: [{ point: [0, 0], data }],
      data
    })
    const imported = importJson(path.exportJson())
    equals(imported.data, data)
    equals(imported.segments[0].data, data)
    equals(imported.fillColor.gradient.stops.length, 2)
    // Also as values of their own, e.g. the preferences of scripts:
    equals(importJson(exportJson(data)), data)
    for (const value of Object.values(data)) {
      equals(importJson(exportJson(value)), value)
    }
  })

  test('exportJson() marks types, and keys like them in plain data', () => {
    const data = {
      colors: ['#ff0000'],
      point: new Point(1, 2),
      items: [new Path({ closed: true, insert: false })],
      $price: 5,
      empty: []
    }
    equals(JSON.parse(exportJson(data)), {
      colors: ['#ff0000'],
      point: { $Point: [1, 2] },
      items: [{ $Path: { applyMatrix: true, closed: true } }],
      $$price: 5,
      empty: []
    })
  })

  test('exportJson() of gradients and definitions outside of items', () => {
    const gradient = new Gradient(['red', 'blue'], true)
    const symbol = new SymbolDefinition(
      Path.circle({ center: [0, 0], radius: 5, fillColor: { gradient } })
    )
    const json = exportJson({ symbol, gradient, again: gradient })
    // Definitions come after those that they use:
    const { $definitions, $root } = JSON.parse(json)
    equals(
      $definitions.map(definition => Object.keys(definition)),
      [
        ['$Gradient'],
        ['$SymbolDefinition']
      ]
    )
    equals($root, { symbol: { $: 1 }, gradient: { $: 0 }, again: { $: 0 } })
    const imported = importJson(json)
    equals(imported.gradient.equals(gradient), true)
    equals(imported.again === imported.gradient, true, 'shared')
    equals(imported.symbol.item.fillColor.gradient === imported.gradient, true)
    equals(importJson(exportJson(gradient)).equals(gradient), true, 'alone')
  })

  test('importJson() of JSON with definitions inside of others', () => {
    // The references count within the definitions around them:
    const gradients = [['red', 'blue'], ['lime', 'black']].map(
      stops => new Gradient(stops)
    )
    const [first, second] = gradients.map(gradient =>
      exportJson(gradient, { asString: false })
    )
    const imported = importJson({
      $definitions: first.$definitions,
      $root: [{ $: 0 }, second, { $: 0 }]
    })
    equals(imported[0].equals(gradients[0]), true)
    equals(imported[1].equals(gradients[1]), true)
    equals(imported[2] === imported[0], true)
    // As JSON.stringify() nests them:
    const [, parsed] = importJson(JSON.stringify([1, gradients[1]]))
    equals(parsed.equals(gradients[1]), true)
  })

  test('importJson() of unknown types and definitions throws', () => {
    for (const [json, message] of [
      [{ $Unknown: {} }, `Unknown type in JSON: '$Unknown'.`],
      [{ a: 1, $Path: {} }, `Unknown type in JSON: '$Path'.`],
      [{ $Path: {}, a: 1 }, `Unknown type in JSON: '$Path'.`],
      [{ $: 0 }, `Unknown definition in JSON: '0'.`],
      [{ $: 'symbol/Star' }, `Unknown definition in JSON: 'symbol/Star'.`],
      [
        { $definitions: [{ $: 0 }], $root: [] },
        `Unknown definition in JSON: '0'.`
      ]
    ]) {
      expect(() => importJson(json)).toThrow(message)
    }
  })

  test('importJson() of items throws for JSON of older versions', () => {
    const { project } = paper
    const path = new Path({ strokeWidth: 5 })
    const message = 'convertJson()'
    expect(() => path.importJson('["Path",{}]')).toThrow(message)
    equals(path.strokeWidth, 5, 'unchanged')
    expect(() => project.importJson('[["Layer",{}]]')).toThrow(message)
    expect(() =>
      project.importJson('[["dictionary",{"#1":["Gradient"]}],[["Layer",{}]]]')
    ).toThrow(message)
    equals(project.layers.length, 1)
  })

  test('registerClasses() throws for names with a meaning in JSON', () => {
    for (const name of ['', '$Point', 'definitions', 'root']) {
      expect(() => registerClasses({ [name]: class {} })).toThrow(
        `Invalid class name: '${name}'.`
      )
    }
  })

  test('Color', () => {
    new Path({
      fillColor: new Color(1, 1, 0, 0.5)
    })
    testExportImportJson(paper.project)
  })

  test('Color#exportJson()', () => {
    const topLeft = [100, 100]
    const bottomRight = [200, 200]

    const path = Path.rectangle({
      topLeft,
      bottomRight,
      // Fill the path with a gradient of three color stops
      // that runs between the two points we defined earlier:
      fillColor: {
        gradient: {
          stops: [
            ['yellow', 0],
            ['red', 0.5],
            ['blue', 1]
          ]
        },
        origin: topLeft,
        destination: bottomRight
      }
    })

    equals(
      exportJson(path.fillColor),
      '{"$definitions":[{"$Gradient":[[[[1,1,0],0],[[1,0,0],0.5],[[0,0,1],1]],false]}],' +
      '"$root":{"$Color":["gradient",{"$":0},[100,100],[200,200]]}}'
    )
  })

  test('Path#importJson()', () => {
    const path = new Path()
    const layer = paper.project.activeLayer
    equals(() => path.parent === layer, true)
    path.importJson(
      '{"$Path":{"segments":[[[50,100],[0,27.61424],[0,-27.61424]],[[100,50],[-27.61424,0],[27.61424,0]],[[150,100],[0,-27.61424],[0,27.61424]],[[100,150],[27.61424,0],[-27.61424,0]]],"closed":true,"fillColor":[1,0,0]}}'
    )
    equals(() => path.bounds, { x: 50, y: 50, width: 100, height: 100 })
    equals(() => path.fillColor, { red: 1, green: 0, blue: 0 })
    equals(() => layer.firstChild === path, true)
    equals(() => path.parent === layer, true)
  })

  test('Shape#importJson() with type after radius (#1820)', () => {
    const circle = Shape.circle({
      center: [50, 50],
      radius: 25,
      fillColor: 'red'
    })
    let imported = new Shape().importJson(
      '{"$Shape":{"applyMatrix":false,"matrix":[1,0,0,1,50,50],' +
      '"radius":25,"size":[50,50],"type":"circle","fillColor":[1,0,0]}}'
    )
    equals(imported, circle)
    equals(imported.radius, 25, 'imported.radius')
    equals(
      imported.bounds,
      new Rectangle(25, 25, 50, 50),
      'imported.bounds'
    )

    const ellipse = Shape.ellipse({
      center: [50, 50],
      radius: [40, 20]
    })
    imported = new Shape().importJson(
      '{"$Shape":{"applyMatrix":false,"matrix":[1,0,0,1,50,50],' +
      '"radius":[40,20],"size":[80,40],"type":"ellipse"}}'
    )
    equals(imported, ellipse)
  })

  test('Item#importJson() does not override Item#insert()', () => {
    const path = new Path()
    equals(typeof path.insert, 'function')
    path.importJson(path.exportJson())
    equals(typeof path.insert, 'function')
  })

  test('Item#importJson() resets the fields that the JSON leaves out (#1425, #1324)', () => {
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      fillColor: 'red',
      strokeWidth: 4,
      name: 'changed',
      visible: false,
      selected: true
    })
    path.rotate(30)
    path.onMouseDown = () => {}
    const { parent } = path,
      { index } = path
    const res = path.importJson(
      '{"$Path":{"segments":[[0,0],[10,0],[10,10]],"closed":true}}'
    )
    // The same as importing a new item:
    equals(res === path, true, 'same item')
    equals(path.segments.length, 3)
    equals(path.visible, true, 'visible')
    equals(path.selected, false, 'selected')
    equals(!path.name, true, 'name')
    equals(path.fillColor, null, 'fillColor')
    equals(path.strokeWidth, 1, 'strokeWidth')
    equals(path.matrix.isIdentity(), true, 'matrix')
    // But it keeps its place in the scene graph and its handlers:
    equals(path.parent === parent && path.index === index, true, 'place')
    equals(path.responds('mousedown'), true, 'handlers')
    // Groups lose the children that the JSON doesn't have:
    const group = new Group([Path.circle([50, 50], 10)])
    group.importJson('{"$Group":{}}')
    equals(group.children.length, 0, 'group children')
  })

  test('exportJson() leaves its options untouched', () => {
    const options = { precision: 2 }
    new Path([0, 0], [10, 10]).exportJson(options)
    equals(Object.keys(options), ['precision'])
  })
})
