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
  CompoundPath,
  Group,
  Matrix,
  Path,
  PatternDefinition,
  Point,
  PointText,
  Rectangle,
  Shape,
  SymbolDefinition,
  SymbolItem,
  Color
} from 'paper'
import { comparePixels, equals, test } from '../helpers.js'

describe('Symbol & Placed Symbol', () => {
  test('SymbolItem#bounds', () => {
    const path = Path.circle([0, 0], 50)
    path.strokeColor = 'black'
    path.strokeWidth = 1
    path.strokeCap = 'round'
    path.strokeJoin = 'round'
    equals(
      path.strokeBounds,
      new Rectangle(-50.5, -50.5, 101, 101),
      'Path initial bounds'
    )
    const definition = new SymbolDefinition(path)
    const item = new SymbolItem(definition)

    equals(
      item.bounds,
      new Rectangle(-50.5, -50.5, 101, 101),
      'SymbolItem initial bounds'
    )

    item.scale(1, 0.5)
    equals(
      item.bounds,
      new Rectangle(-50.5, -25.25, 101, 50.5),
      'Bounds after scale'
    )

    item.rotate(40)
    equals(
      item.bounds,
      new Rectangle(-41.96283, -37.79252, 83.92567, 75.58503),
      'Bounds after rotation'
    )
  })

  test('bounds of group of SymbolItem instances', () => {
    const path = Path.circle(new Point(), 10)
    const definition = new SymbolDefinition(path)
    const instances = []
    for (let i = 0; i < 10; i++) {
      const instance = definition.place(new Point(i * 20, 20))
      instances.push(instance)
    }
    const group = new Group(instances)
    equals(group.bounds, new Rectangle(-10, 10, 200, 20), 'Group bounds')
  })

  test('bounds of a SymbolItem that contains a group of items', () => {
    const path = Path.circle(new Point(), 10)
    const path2 = path.clone()
    path2.position.x += 20
    equals(path.bounds, new Rectangle(-10, -10, 20, 20), 'path bounds')
    equals(path2.bounds, new Rectangle(10, -10, 20, 20), 'path2 bounds')
    const group = new Group(path, path2)
    equals(group.bounds, new Rectangle(-10, -10, 40, 20), 'Group bounds')
    // The group keeps its place, with its origin at the placed position:
    const definition = new SymbolDefinition(group)
    const instance = definition.place(new Point(50, 50))
    equals(
      instance.bounds,
      new Rectangle(40, 40, 40, 20),
      'Instance bounds'
    )
  })

  test('Changing the definition of a symbol should change the bounds of all instances of it.', () => {
    const path = Path.circle(new Point(), 10)
    const path2 = Path.circle(new Point(), 20)
    const definition = new SymbolDefinition(path)
    const instance = definition.place(new Point(0, 0))
    equals(
      instance.bounds,
      new Rectangle(-10, -10, 20, 20),
      'Initial bounds'
    )
    definition.item = path2
    equals(
      instance.bounds,
      new Rectangle(-20, -20, 40, 40),
      'Bounds after changing symbol definition'
    )
    definition.item.scale(0.5, 0.5)
    equals(
      instance.bounds,
      new Rectangle(-10, -10, 20, 20),
      'Bounds after modifying symbol definition'
    )
  })

  test('SymbolDefinition item selection', () => {
    const path = Path.circle([50, 50], 50)
    path.selected = true
    const definition = new SymbolDefinition(path)
    equals(() => definition.item.selected === false, true)
    equals(() => paper.project.selectedItems.length === 0, true)
  })

  test('SymbolDefinition item selection is not drawn', () => {
    // Count the pixels that the view draws. The items have no fill and stroke,
    // so only their selection draws pixels:
    function countPixels() {
      paper.view.update()
      const size = paper.view.viewSize.multiply(paper.view.pixelRatio)

      const { data } = paper.view.element
        .getContext('2d')
        .getImageData(0, 0, size.width, size.height)

      let count = 0
      for (let i = 3, l = data.length; i < l; i += 4) {
        if (data[i]) {
          count++
        }
      }
      return count
    }

    const group = new Group(Path.rectangle([0, 0], [20, 20]))
    group.firstChild.selected = true
    const definition = new SymbolDefinition(group),
      placed = definition.place([50, 50]),
      path = group.firstChild
    equals(path.selected, false, 'SymbolDefinition deselects descendants')
    equals(countPixels(), 0, 'nothing selected')
    path.selected = true
    equals(countPixels(), 0, 'path.selected = true')
    path.selected = false
    path.firstSegment.selected = true
    equals(countPixels(), 0, 'path.firstSegment.selected = true')
    path.firstSegment.selected = false
    group.selected = true
    equals(countPixels(), 0, 'group.selected = true')
    group.selected = false
    // The placed instance still draws its own selection:
    placed.selected = true
    const count = countPixels()
    equals(count > 0, true, 'placed.selected = true')
    group.selected = true
    equals(countPixels(), count, 'placed.selected = group.selected = true')
  })

  test('SymbolDefinition#place()', () => {
    const path = Path.circle([0, 0], 50)
    const symbol = new SymbolDefinition(path)
    const placed = symbol.place()
    equals(() => placed.parent === paper.project.activeLayer, true)

    equals(() => placed.definition === symbol, true)

    equals(() => placed.position.toString(), '{ x: 0, y: 0 }')
  })

  test('SymbolDefinition#place(position)', () => {
    const path = Path.circle([0, 0], 50)
    const symbol = new SymbolDefinition(path)
    const placed = symbol.place(new Point(100, 100))
    equals(() => placed.position.toString(), '{ x: 100, y: 100 }')
  })

  test('SymbolItem#bounds with #applyMatrix = false', () => {
    const path = Path.rectangle({
      center: [0, 0],
      size: [50, 50],
      strokeColor: 'red',
      applyMatrix: false,
      strokeWidth: 50
    })
    const symbol = new SymbolDefinition(path)
    const placed = symbol.place([200, 200])
    equals(() => placed.bounds, { x: 150, y: 150, width: 100, height: 100 })
  })

  test('SymbolItem#hitTestAll', () => {
    const symbol = new SymbolDefinition(
      Path.circle({
        center: [0, 0],
        radius: 10,
        fillColor: 'orange'
      })
    )
    const symbolItem = symbol.place([50, 50])

    const hitTestAll = symbolItem.hitTestAll([50, 50])
    equals(hitTestAll.length, 1)
    equals(hitTestAll[0].item.id, symbolItem.id)
  })

  test('paper.install() keeps the native Symbol', () => {
    const scope = { Symbol: 'native' }
    paper.install(scope)
    equals(scope.Symbol, 'native')
    equals(() => scope.SymbolDefinition === SymbolDefinition, true)
  })

  test('paper.install() keeps what the scope already has (#1832, #1652)', () => {
    const scope = { Event: 'native', MouseEvent: 'native', Path: 'own' }
    paper.install(scope)
    equals(scope.Event, 'native', 'Event')
    equals(scope.MouseEvent, 'native', 'MouseEvent')
    equals(scope.Path, 'own', 'Path')
    equals(
      () => scope.Group === Group && scope.project === paper.project,
      true,
      'the rest'
    )
  })

  test('SymbolItem#hitTest() with filters (#1774)', () => {
    function getItem(hit) {
      return hit && hit.item
    }

    const definition = new SymbolDefinition(
        new Group(
          Path.circle({
            center: [0, 0],
            radius: 10,
            fillColor: 'orange'
          })
        )
      ),
      placed = definition.place([50, 50]),
      group = new Group(placed),
      options = { fill: true, class: SymbolItem }
    equals(
      () => getItem(paper.project.hitTest([50, 50], options)) === placed,
      true
    )
    equals(
      () => (
        getItem(
          paper.project.hitTest([50, 50], {
            fill: true,
            type: 'symbol-item'
          })
        ) === placed
      ),
      true
    )
    equals(
      () => (
        getItem(
          paper.project.hitTest([50, 50], {
            fill: true,
            match(hit) {
              return hit.item === placed
            }
          })
        ) === placed
      ),
      true
    )
    equals(() => paper.project.hitTest([70, 50], options), null)
    // The group placing the symbol is hit, but not the group defining it:
    equals(
      () => (
        getItem(
          paper.project.hitTest([50, 50], {
            fill: true,
            class: Group
          })
        ) === group
      ),
      true
    )
    equals(
      () => paper.project.hitTest([50, 50], { fill: true, class: Path }),
      null
    )
    equals(() => {
      const hits = paper.project.hitTestAll([50, 50], options)
      return hits.length === 1 && hits[0].item === placed
    }, true)
    equals(() => {
      const hits = paper.project.hitTestAll([50, 50], { fill: true })
      return (
        hits.length === 2 &&
        hits[0].item === placed &&
        hits[1].item === group
      )
    }, true)
  })

  test('SymbolItem#hitTest() with filters on compound paths (#1774)', () => {
    function getItem(hit) {
      return hit && hit.item
    }

    const definition = new SymbolDefinition(
        new CompoundPath({
          children: [
            Path.circle({ center: [0, 0], radius: 20 }),
            Path.circle({ center: [0, 0], radius: 10 })
          ],
          fillColor: 'orange',
          fillRule: 'evenodd'
        })
      ),
      placed = definition.place([50, 50]),
      options = { fill: true, class: SymbolItem }
    equals(
      () => getItem(paper.project.hitTest([65, 50], options)) === placed,
      true
    )
    equals(() => paper.project.hitTest([50, 50], options), null)
    equals(
      () =>
        paper.project.hitTest([65, 50], {
          fill: true,
          class: CompoundPath
        }),
      null
    )
  })

  test('SymbolItem drawing keeps the global matrix of the definition (#1684)', () => {
    const path = Path.rectangle({
      center: [0, 0],
      size: [20, 20],
      strokeWidth: 10,
      strokeColor: 'red',
      strokeScaling: false
    })
    const definition = new SymbolDefinition(path)
    const placed = definition.place([100, 100])
    placed.scale(4, 2)
    paper.view.update()
    // The definition's item isn't inserted, so its global matrix is its own
    // identity matrix, and the stroke without scaling surrounds its 20 x 20
    // rectangle by 5 on each side:
    equals(path.globalMatrix, new Matrix(), 'path.globalMatrix')
    equals(
      path.strokeBounds,
      new Rectangle(-15, -15, 30, 30),
      'path.strokeBounds'
    )

    // The example from the issue: The definition's item is inserted into the
    // project again, where it gets drawn before the symbol item too:
    const group = new Group({ applyMatrix: false, children: [path] })
    group.translate(10, 20)
    group.insertBelow(placed)
    paper.view.update()
    equals(
      path.globalMatrix,
      new Matrix(1, 0, 0, 1, 10, 20),
      'path.globalMatrix when inserted'
    )
  })
  test('SymbolItem style for what the definition leaves unset (#1329)', () => {
    // A definition whose path sets a stroke width, but no fill or stroke:
    const path = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      strokeWidth: 4
    })
    const definition = new SymbolDefinition(path)
    const red = definition.place([20, 20])
    red.fillColor = 'red'
    red.strokeColor = 'blue'
    const plain = definition.place([60, 20])
    plain.strokeColor = null
    // Each takes what it sets, and the path keeps its own width:
    equals(
      red.rasterize({ resolution: 72, insert: false }).getPixel(10, 10),
      new Color(1, 0, 0, 1)
    )
    equals(red.strokeBounds, new Rectangle(18, 18, 24, 24), 'red.strokeBounds')
    equals(
      plain.strokeBounds,
      new Rectangle(60, 20, 20, 20),
      'plain.strokeBounds'
    )
    equals(path.fillColor, null, 'the definition is unchanged')
    // Only the symbol item with a fill hits it:
    equals(paper.project.hitTest([30, 30], { fill: true })?.item === red, true)
    equals(paper.project.hitTest([70, 30], { fill: true }), null)
    // Changing the definition changes both:
    path.scale(2, path.bounds.topLeft)
    equals(red.strokeBounds, new Rectangle(18, 18, 44, 44), 'red, changed')
    equals(plain.strokeBounds, new Rectangle(60, 20, 40, 40), 'plain, changed')
    path.scale(0.5, path.bounds.topLeft)
    // Embedding keeps what the copy took:
    const embedded = red.embed()
    equals(embedded.fillColor, new Color(1, 0, 0), 'embedded.fillColor')
    equals(embedded.strokeWidth, 4, 'embedded.strokeWidth')
  })

  test('JSON keeps explicit default styles in definitions', () => {
    const { project } = paper
    const style = {
      fillColor: null,
      strokeColor: null,
      strokeWidth: 1,
      dashArray: [],
      shadowColor: null
    }
    const createPath = props => Path.circle({ radius: 10, ...props })
    const createText = props =>
      new PointText({ point: [0, 0], content: 'abcdef', ...props })
    const createRuns = () => {
      const text = createText()
      text.getRange(0, 3).style = { fillColor: 'black', fontSize: 20 }
      return text
    }
    const items = {
      path: createPath(style),
      shape: Shape.circle({ radius: 10, ...style }),
      group: new Group([createPath(style), createPath()]),
      compoundPath: new CompoundPath({ children: [createPath()], ...style }),
      symbolItem: new SymbolDefinition(createPath()).place([0, 0]).set(style),
      text: createText({ fillColor: 'black', strokeColor: null }),
      runs: createRuns(),
      unset: createPath()
    }
    for (const [name, item] of Object.entries(items)) {
      const placed = new SymbolDefinition(item).place([50, 50])
      placed.style = {
        fillColor: 'blue',
        strokeColor: 'red',
        strokeWidth: 5,
        dashArray: [4, 4],
        shadowColor: 'green',
        shadowBlur: 5
      }
      const loaded = project.importJson(placed.exportJson())
      equals(loaded.bounds, placed.bounds, `${name}: bounds`)
      comparePixels(
        loaded.rasterize({ resolution: 72, insert: false }),
        placed.rasterize({ resolution: 72, insert: false }),
        name
      )
    }
  })

  test('JSON leaves out default styles outside of definitions', () => {
    const path = Path.circle({ radius: 10 })
    const json = path.exportJson()
    path.style = { fillColor: null, strokeColor: null, strokeWidth: 1 }
    equals(path.exportJson(), json)
  })

  // Checks that symbol items of the item, each with one of the styles, draw as
  // their embedded copies, whichever is drawn first:
  const checkPlacements = (createItem, styles) => {
    for (const order of [[0, 1], [1, 0]]) {
      const definition = new SymbolDefinition(createItem())
      const items = styles.map(style => {
        const item = definition.place([50, 50])
        item.set(style)
        return item
      })
      const drawn = []
      for (const i of [...order, ...order]) {
        drawn[i] = items[i].rasterize({ resolution: 72, insert: false })
      }
      for (const [i, item] of items.entries()) {
        comparePixels(
          drawn[i],
          item.embed().rasterize({ resolution: 72, insert: false }),
          `placement ${i}, drawn in the order ${order}`
        )
      }
    }
  }

  test('SymbolItem draws dashes aligned to corners in its style', () => {
    checkPlacements(
      () =>
        Path.rectangle({
          point: [0, 0],
          size: [80, 40],
          strokeColor: 'black',
          strokeWidth: 4,
          dashAlignment: 'corners'
        }),
      [{ dashArray: [4, 4] }, { dashArray: [20, 5] }]
    )
  })

  const createProfiled = props =>
    new Path({
      segments: [[0, 0], [80, 0]],
      strokeColor: 'black',
      strokeProfile: [
        { offset: 0, width: 0.5 },
        { offset: 80, width: 2 }
      ],
      ...props
    })

  test('SymbolItem draws stroke profiles in its style', () => {
    checkPlacements(
      () => createProfiled(),
      [{ strokeWidth: 4 }, { strokeWidth: 16 }]
    )
    checkPlacements(
      () => createProfiled({ strokeColor: undefined, strokeWidth: 8 }),
      [{ strokeColor: 'red' }, { strokeColor: 'blue' }]
    )
  })

  // A pentagram, of which the fill rule decides whether its center is filled:
  const createPentagram = props =>
    createProfiled({
      segments: [[0, -40], [24, 32], [-38, -12], [38, -12], [-24, 32]],
      closed: true,
      strokeWidth: 6,
      strokeAlignment: 'inside',
      ...props
    })

  test('SymbolItem aligns stroke profiles by its fill rule', () => {
    checkPlacements(
      () => createPentagram(),
      [{ fillRule: 'nonzero' }, { fillRule: 'evenodd' }]
    )
  })

  test('Changes of the fill rule align stroke profiles again', () => {
    const path = createPentagram({ fillRule: 'nonzero' })
    const rasterize = item => item.rasterize({ resolution: 72, insert: false })
    rasterize(path)
    path.fillRule = 'evenodd'
    comparePixels(
      rasterize(path),
      rasterize(createPentagram({ fillRule: 'evenodd' }))
    )
  })

  test('SymbolItem draws nested symbols with stroke profiles in its style', () => {
    const inner = new SymbolDefinition(createProfiled())
    const outer = new SymbolDefinition(new Group(inner.place()))
    const isHit = (strokeWidth, y) => {
      const item = outer.place([50, 50])
      item.strokeWidth = strokeWidth
      const hit = item.hitTest(item.position.add(20, y), {
        stroke: true,
        tolerance: 0
      })
      item.remove()
      return !!hit
    }
    equals([isHit(4, 15), isHit(40, 15), isHit(4, 15)], [false, true, false])
    // Changes of the content clear what is kept for all placements:
    inner.item.strokeProfile = null
    equals(isHit(40, 19), true)
  })

  test('SymbolItem hits stroke profiles in its style', () => {
    const definition = new SymbolDefinition(createProfiled())
    const thin = definition.place([50, 50])
    thin.strokeWidth = 4
    const thick = definition.place([50, 150])
    thick.strokeWidth = 40
    const isHit = (item, y) =>
      !!item.hitTest(item.position.add(20, y), { stroke: true, tolerance: 0 })
    equals([isHit(thin, 15), isHit(thick, 15)], [false, true])
    equals([isHit(thin, 15), isHit(thick, 15)], [false, true])
  })

  test('SymbolItem#strokeBounds with a stroke color of its own', () => {
    // Placed at the origin, where the path could keep its bounds for all:
    const definition = new SymbolDefinition(
      Path.rectangle({ point: [-10, -10], size: [20, 20], strokeWidth: 10 })
    )
    const plain = definition.place([0, 0])
    const filled = definition.place([0, 0])
    filled.fillColor = 'red'
    const stroked = definition.place([0, 0])
    stroked.strokeColor = 'blue'
    equals(plain.strokeBounds, new Rectangle(-10, -10, 20, 20), 'plain')
    equals(filled.strokeBounds, new Rectangle(-10, -10, 20, 20), 'filled')
    equals(stroked.strokeBounds, new Rectangle(-15, -15, 30, 30), 'stroked')
  })

  test('SymbolItem#embed()', () => {
    const layer = paper.project.activeLayer
    const path = Path.rectangle({
      center: [0, 0],
      size: [20, 10],
      fillColor: 'red'
    })
    const definition = new SymbolDefinition(path)
    const before = new Path()
    const placed = definition.place([100, 100])
    const after = new Path()
    placed.rotate(90)
    placed.scale(2)
    const { bounds } = placed
    const embedded = placed.embed()
    equals(() => embedded !== path, true)
    equals(() => embedded.className, 'Path')
    equals(layer.children, [before, embedded, after])
    equals(placed.parent, null)
    equals(embedded.bounds, bounds)
    equals(embedded.matrix, new Matrix())
    equals(embedded.fillColor, path.fillColor)
    // The definition remains unchanged:
    equals(path.bounds, new Rectangle(-10, -5, 20, 10))
    equals(() => definition.item === path, true)
  })

  test('SymbolItem#embed() with #applyMatrix = false', () => {
    const group = new Group({
      children: [Path.rectangle([0, 0], [20, 10])],
      applyMatrix: false
    })
    group.scale(2)
    const definition = new SymbolDefinition(group)
    const placed = definition.place([100, 100])
    placed.rotate(90)
    const { bounds } = placed
    const embedded = placed.embed()
    equals(embedded.bounds, bounds)
    // The matrix combines the symbol item's with the definition's:
    equals(embedded.matrix, group.matrix.prepended(placed.matrix))
    equals(embedded.firstChild.segments[3].point, new Point(0, 10))
  })

  test('SymbolItem#embed() keeps the attributes', () => {
    const path = Path.circle({
      center: [0, 0],
      radius: 10,
      opacity: 0.5
    })
    const definition = new SymbolDefinition(path)
    const placed = definition.place([50, 50])
    placed.opacity = 0.5
    placed.blendMode = 'multiply'
    placed.visible = false
    placed.locked = true
    placed.guide = true
    placed.name = 'circle'
    placed.data = { value: 1 }
    placed.selected = true
    const embedded = placed.embed()
    equals(embedded.opacity, 0.25)
    equals(embedded.blendMode, 'multiply')
    equals(embedded.visible, false)
    equals(embedded.locked, true)
    equals(embedded.guide, true)
    equals(embedded.name, 'circle')
    equals(() => paper.project.activeLayer.children.circle === embedded, true)
    equals(embedded.data, { value: 1 })
    equals(() => embedded.data !== placed.data, true)
    equals(embedded.selected, true)
    equals(paper.project.selectedItems, [embedded])
  })

  test('SymbolItem#embed() as a clipping mask', () => {
    const definition = new SymbolDefinition(Path.circle([0, 0], 10))
    const placed = definition.place([50, 50])
    const group = new Group({
      children: [placed, Path.rectangle([0, 0], [100, 100])],
      clipped: true
    })
    const embedded = placed.embed()
    equals(embedded.clipMask, true)
    equals(group.bounds, new Rectangle(40, 40, 20, 20))
  })

  test('SymbolItem#embed() without a parent', () => {
    const definition = new SymbolDefinition(Path.circle([0, 0], 10))
    const placed = new SymbolItem({ definition, insert: false })
    equals(placed.embed(), null)
  })

  test('symbolItem.previewBounds include the shadow that its definition casts', () => {
    // The definition's item casts its own shadow, so the one of the symbol
    // item isn't drawn:
    const definition = new SymbolDefinition(
      Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        fillColor: 'red',
        shadowColor: 'black',
        shadowOffset: [5, 0]
      })
    )
    const placed = new SymbolItem({
      definition,
      position: [50, 50],
      shadowColor: 'blue',
      shadowOffset: [0, 20]
    })
    equals(placed.previewBounds, new Rectangle(45, 45, 15, 10))
    // Without a shadow of its own, it casts the symbol item's:
    const other = new SymbolItem({
      definition: new SymbolDefinition(
        Path.rectangle({ point: [0, 0], size: [10, 10], fillColor: 'red' })
      ),
      position: [50, 50],
      shadowColor: 'blue',
      shadowOffset: [0, 20]
    })
    equals(other.previewBounds, new Rectangle(45, 45, 10, 30))
  })

  test('Symbols cannot be placed inside themselves', () => {
    const createDefinition = () =>
      new SymbolDefinition(new Group(Path.circle([0, 0], 10)))
    const first = createDefinition()
    const second = createDefinition()
    const message = 'Unable to use a definition inside itself.'
    const placed = first.place()
    expect(() => first.item.addChild(placed)).toThrow(message)
    equals(first.item.children.length, 1, 'the definition stays as it is')
    equals(placed.parent === paper.project.activeLayer, true)
    // In a group:
    const group = new Group(placed)
    expect(() => first.item.addChild(group)).toThrow(message)
    expect(() => placed.insertAbove(first.item.firstChild)).toThrow(message)
    // Through another symbol:
    const inner = second.place()
    first.item.addChild(inner)
    expect(() => second.item.addChild(placed)).toThrow(message)
    // By changing the definition of a symbol item, or the item of a definition:
    expect(() => {
      inner.definition = first
    }).toThrow(message)
    equals(inner.definition === second, true)
    const { item } = second
    expect(() => {
      second.item = group
    }).toThrow(message)
    equals(second.item === item, true)
    equals(group.parent === paper.project.activeLayer, true)
    equals(placed.bounds, new Rectangle(-10, -10, 20, 20))
  })

  test('Symbols can be placed more than once inside others', () => {
    const inner = new SymbolDefinition(Path.circle([0, 0], 10))
    const outer = new SymbolDefinition(new Group(inner.place()))
    outer.item.addChild(inner.place([20, 0]))
    outer.item.firstChild.bringToFront()
    outer.item.firstChild.definition = inner
    outer.item = new Group([inner.place(), inner.place([40, 0])])
    equals(outer.place().bounds, new Rectangle(-10, -10, 60, 20))
  })

  test('SymbolDefinition#equals() checks instance type', () => {
    const item = Path.circle({ center: [0, 0], radius: 10, fillColor: 'red' })
    const symbol = new SymbolDefinition(item)
    const pattern = new PatternDefinition(item)
    equals(symbol.equals(pattern), false)
  })
})
