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
  Group,
  Item,
  Layer,
  Matrix,
  Path,
  Point,
  Raster,
  Rectangle,
  Shape,
  SymbolDefinition,
  registerClasses
} from 'paper'
import * as CanvasProvider from '../../src/canvas/canvasProvider.ts'
import { setShadow } from '../../src/item/draw.ts'
import { equals, test } from '../helpers.js'

describe('Item Drawing', () => {
  // Read the color of the view's pixel at x, y in view coordinates:
  function getViewPixel(x, y) {
    const { pixelRatio, element } = paper.view
    const { data } = element
      .getContext('2d')
      .getImageData(x * pixelRatio, y * pixelRatio, 1, 1)
    return new Color(data[0] / 255, data[1] / 255, data[2] / 255, data[3] / 255)
  }

  function fillBlue(ctx, x, y, width, height) {
    ctx.fillStyle = 'blue'
    ctx.fillRect(x, y, width, height)
  }

  const red = new Color(1, 0, 0, 1)
  const blue = new Color(0, 0, 1, 1)
  const empty = new Color(0, 0, 0, 0)

  describe('Item#onDraw', () => {
    test('is called in views with the documented fields', () => {
      const path = Path.rectangle({
        point: [0, 0],
        size: [20, 20],
        fillColor: 'red',
        applyMatrix: false
      })
      path.scale(2, [0, 0])
      path.translate(10, 10)
      paper.view.translate(5, 0)
      const events = []
      path.onDraw = function (event) {
        events.push(event)
        // Draw in the item's coordinates, from 0 to 10 in item space:
        fillBlue(event.context, 0, 0, 10, 10)
        return false
      }
      paper.view.update(true)
      equals(events.length, 1, 'calls')
      const event = events[0]
      equals(event.item === path, true, 'event.item')
      equals(
        event.context === paper.view.element.getContext('2d'),
        true,
        'event.context'
      )
      equals(
        event.matrix,
        new Matrix().translate(15, 10).scale(2),
        'event.matrix'
      )
      equals(event.pixelRatio, paper.view.pixelRatio, 'event.pixelRatio')
      equals(event.view === paper.view, true, 'event.view')
      equals(getViewPixel(20, 15), blue, 'drawn in the item coordinates')
      equals(getViewPixel(50, 45), empty, 'default drawing skipped')
    })

    test('is called in rasterize() with the documented fields', () => {
      const path = Path.rectangle({
        point: [0, 0],
        size: [20, 20],
        fillColor: 'red',
        applyMatrix: false
      })
      path.scale(2, [0, 0])
      path.translate(10, 10)
      const events = []
      path.onDraw = function (event) {
        events.push(event)
        fillBlue(event.context, 0, 0, 10, 10)
        return false
      }
      const raster = path.rasterize({ resolution: 144, insert: false })
      equals(events.length, 1, 'calls')
      const event = events[0]
      equals(event.item === path, true, 'event.item')
      equals(
        event.context === raster.context,
        true,
        'event.context'
      )
      // The raster starts at the top-left corner of the path's bounds:
      equals(
        event.matrix,
        new Matrix().scale(2),
        'event.matrix'
      )
      equals(event.pixelRatio, 2, 'event.pixelRatio')
      equals(event.view, null, 'event.view')
      // Item coordinates 0 to 10 are 0 to 20 in the project, and 0 to 40
      // in the raster's pixels at a pixel ratio of 2:
      equals(raster.getPixel(30, 30), blue, 'drawn in the item coordinates')
      equals(raster.getPixel(60, 60), empty, 'default drawing skipped')
    })

    test('draws beneath the default drawing in a transformed group', () => {
      const group = new Group({
        children: [
          Path.rectangle({
            point: [10, 10],
            size: [20, 20],
            fillColor: 'red'
          })
        ],
        applyMatrix: false
      })
      group.translate(20, 20)
      group.onDraw = function (event) {
        fillBlue(event.context, 0, 0, 50, 50)
      }
      paper.view.update(true)
      equals(getViewPixel(40, 40), red, 'the default drawing on top')
      equals(getViewPixel(25, 25), blue, 'the handler beneath')
      equals(getViewPixel(15, 15), empty, 'nothing outside the group space')
    })

    // Paths without stroke scaling draw in view coordinates, but the handler
    // still gets the item's:
    test('draws in the item coordinates without stroke scaling', () => {
      const path = Path.rectangle({
        point: [0, 0],
        size: [20, 20],
        strokeColor: 'red',
        strokeScaling: false,
        applyMatrix: false
      })
      path.scale(2, [0, 0])
      path.onDraw = function (event) {
        fillBlue(event.context, 0, 0, 10, 10)
        return false
      }
      paper.view.update(true)
      equals(getViewPixel(15, 15), blue, 'drawn in the item coordinates')
    })

    test(`isn't called for clip masks, which only clip`, () => {
      const mask = Path.rectangle({
        point: [0, 0],
        size: [50, 50],
        clipMask: true
      })
      const path = Path.rectangle({
        point: [10, 10],
        size: [60, 60],
        fillColor: 'red'
      })
      new Group([mask, path])
      const items = []
      mask.onDraw = path.onDraw = function () {
        items.push(this)
      }
      paper.view.update(true)
      equals(items.length === 1 && items[0] === path, true, 'drawn items')
    })

    test('event.preventDefault() skips the default drawing', () => {
      const path = Path.rectangle({
        point: [10, 10],
        size: [20, 20],
        fillColor: 'red'
      })
      path.onDraw = function (event) {
        event.preventDefault()
      }
      paper.view.update(true)
      equals(getViewPixel(20, 20), empty, 'default drawing skipped')
      path.onDraw = function () {}
      paper.view.update(true)
      equals(getViewPixel(20, 20), red, 'default drawing after a handler')
    })

    test('is called once per placement of a symbol', () => {
      const path = Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        fillColor: 'red'
      })
      const definition = new SymbolDefinition(path)
      definition.place([20, 20])
      definition.place([60, 20])
      const matrices = []
      path.onDraw = function (event) {
        matrices.push(event.matrix)
        fillBlue(event.context, -5, -5, 10, 10)
        return false
      }
      paper.view.update(true)
      equals(matrices.length, 2, 'calls')
      equals(matrices[0], new Matrix().translate(20, 20), 'first placement')
      equals(matrices[1], new Matrix().translate(60, 20), 'second placement')
      equals(getViewPixel(20, 20), blue, 'drawn at the first placement')
      equals(getViewPixel(60, 20), blue, 'drawn at the second placement')
    })

    test('is only called in buffered groups when they draw their buffer', () => {
      const path = Path.rectangle({
        point: [10, 10],
        size: [20, 20],
        fillColor: 'red'
      })
      new Group({ children: [path], buffered: true })
      let count = 0
      path.onDraw = function () {
        count++
      }
      paper.view.update()
      equals(count, 1, 'drawn into the buffer')
      Path.rectangle({
        point: [50, 50],
        size: [20, 20],
        fillColor: 'red'
      })
      paper.view.update()
      equals(count, 1, 'drawn from the buffer')
      path.fillColor = 'blue'
      paper.view.update()
      equals(count, 2, 'drawn into the buffer again')
      paper.view.update(true)
      equals(count, 3, 'drawn into the buffer by forced updates')
      // Also the buffers that forced updates don't draw:
      paper.project.activeLayer.visible = false
      paper.view.update(true)
      paper.project.activeLayer.visible = true
      paper.view.update()
      equals(count, 4, 'drawn into the buffer after hidden')
      paper.view._invalidate()
      paper.view.update()
      equals(count, 5, 'drawn into the buffer after redrawing all')
    })

    test('reversed children and text wraps draw again', () => {
      const group = new Group([
        Path.rectangle({ point: [10, 10], size: [20, 20], fillColor: 'red' }),
        Path.rectangle({ point: [20, 20], size: [20, 20], fillColor: 'blue' })
      ])
      const wrap = Path.circle({ center: [80, 80], radius: 10 })
      paper.view.update()
      group.reverseChildren()
      equals(paper.view._needsUpdate, true, 'reverseChildren()')
      paper.view.update()
      wrap.textWrap = { offset: 10 }
      equals(paper.view._needsUpdate, true, 'textWrap')
    })

    test(`doesn't draw into hit testing, bounds and SVG export`, () => {
      const path = Path.rectangle({
        point: [10, 10],
        size: [20, 20],
        fillColor: 'red'
      })
      const svg = path.exportSvg({ asString: true })
      path.onDraw = function (event) {
        fillBlue(event.context, 50, 50, 20, 20)
      }
      paper.view.update(true)
      equals(getViewPixel(60, 60), blue, 'drawn')
      equals(path.hitTest(new Point(60, 60)), null, 'hitTest()')
      equals(path.bounds, new Rectangle(10, 10, 20, 20), 'bounds')
      equals(path.exportSvg({ asString: true }), svg, 'exportSvg()')
    })
  })

  describe('Item#onDrawSelection', () => {
    test('is called for selected items with the documented fields', () => {
      const path = Path.rectangle({
        point: [10, 10],
        size: [20, 20],
        strokeColor: 'red',
        applyMatrix: false
      })
      path.translate(10, 0)
      paper.view.translate(0, 5)
      const events = []
      path.onDrawSelection = function (event) {
        events.push(event)
      }
      paper.view.update(true)
      equals(events.length, 0, 'not called while unselected')
      path.selected = true
      paper.view.update(true)
      equals(events.length, 1, 'called once selected')
      const event = events[0]
      equals(event.item === path, true, 'event.item')
      equals(
        event.context === paper.view.element.getContext('2d'),
        true,
        'event.context'
      )
      equals(
        event.matrix,
        new Matrix().translate(10, 5),
        'event.matrix'
      )
      equals(event.pixelRatio, paper.view.pixelRatio, 'event.pixelRatio')
      equals(event.size, paper.settings.handleSize, 'event.size')
      equals(event.color, new Color('#009dec'), 'event.color')
      equals(event.view === paper.view, true, 'event.view')
      path.selectedColor = 'red'
      paper.view.update(true)
      equals(
        events[1].color,
        new Color('red'),
        'event.color with selectedColor'
      )
    })

    test('draws over the content and false skips the default', () => {
      const path = Path.rectangle({
        point: [10, 10],
        size: [20, 20],
        strokeColor: 'black',
        selectedColor: 'red',
        selected: true
      })
      // A later sibling covering the path:
      Path.rectangle({
        point: [0, 0],
        size: [50, 50],
        fillColor: 'green'
      })
      path.onDrawSelection = function (event) {
        const point = event.matrix.transform(new Point(20, 20))
        fillBlue(event.context, point.x, point.y, 5, 5)
        return false
      }
      paper.view.update(true)
      equals(getViewPixel(22, 22), blue, 'drawn over the later sibling')
      // The selection's 1pt line at y = 10 covers half of the pixel row, over
      // the green sibling, which has no red:
      equals(getViewPixel(20, 10).red, 0, 'default selection drawing skipped')
      path.onDrawSelection = null
      paper.view.update(true)
      equals(getViewPixel(20, 10).red > 0, true, 'default selection drawing')
    })
  })

  describe('Selections', () => {
    test('draw all points, also of paths smaller than their squares', () => {
      const create = (x, size) =>
        Path.rectangle({ point: [x, 10], size: [size, size], selected: true })
      create(10, 6)
      create(30, 2)
      new Path({ segments: [[10, 40], [11, 40], [30, 40]], selected: true })
      new Path({ selected: true })
      paper.view.update(true)
      const selection = new Color(0, 157 / 255, 236 / 255, 1)
      // The squares of the points reach 2px beyond the corners of the paths:
      equals(getViewPixel(8.5, 8.5), selection, 'each point of a small path')
      equals(getViewPixel(28.5, 8.5), selection, 'each point of a tiny path')
      equals(getViewPixel(33.5, 13.5), selection, 'also at its other end')
      equals(getViewPixel(12.5, 38.5), selection, 'the second of close points')
      equals(getViewPixel(0.5, 0.5), empty, 'nothing for an empty path')
    })

    describe('with many points', () => {
      // Enough paths in the same place to look for covered squares:
      const addMany = options => {
        for (let i = 0; i < 300; i++) {
          Path.rectangle({
            point: [20, 20],
            size: [2, 2],
            selected: true,
            ...options
          })
        }
      }

      const countSquares = () => {
        const ctx = paper.view.element.getContext('2d')
        const { fillRect } = ctx
        let count = 0
        ctx.fillRect = function (...args) {
          count++
          return fillRect.apply(this, args)
        }
        paper.view.update(true)
        delete ctx.fillRect
        // Each is one of the color and a white one:
        return count / 2
      }

      const getPixels = () => {
        paper.view.update(true)
        const { element } = paper.view
        const { width, height } = element
        return [
          ...element.getContext('2d').getImageData(0, 0, width, height).data
        ]
      }

      test('leave out the squares that others cover', () => {
        addMany()
        const before = getPixels()
        equals(countSquares() < 10, true, 'number of squares')
        // Without most of the paths, all squares are drawn:
        paper.project.activeLayer.removeChildren(0, 299)
        equals(countSquares(), 4)
        equals(getPixels(), before, 'the same picture')
      })

      test('keep the squares under translucent ones', () => {
        addMany({ selectedColor: new Color(1, 0, 0, 0.5) })
        equals(countSquares(), 1200)
      })

      test('keep what draw handlers draw between them', () => {
        addMany()
        const path = Path.rectangle({
          point: [20, 20],
          size: [2, 2],
          selected: true
        })
        path.onDrawSelection = ({ context }) => {
          fillBlue(context, 0, 0, 100, 100)
          return false
        }
        paper.view.update(true)
        equals(getViewPixel(21, 21), blue, 'over the paths before it')
        Path.rectangle({ point: [60, 60], size: [2, 2], selected: true })
        paper.view.update(true)
        equals(getViewPixel(58.5, 58.5), new Color(0, 157 / 255, 236 / 255, 1))
      })
    })

    test('are left out with the items outside of the drawn areas', () => {
      const { project, view } = paper
      const create = x => Path.rectangle({ point: [x, 10], size: [10, 10] })
      create(10).selected = true
      create(40).selected = true
      new Group([create(70)]).selected = true
      new Group([create(25), create(85)]).selected = true
      // Draw the areas on a canvas without the clip of the view's updates,
      // which hides what is drawn outside of them:
      const ctx = CanvasProvider.getCanvas(view.viewSize).getContext('2d')
      const areas = [new Rectangle(0, 0, 28, 40)]
      project.draw(ctx, view.matrix, 1, view, {
        areas,
        isMoved: true,
        padding: 4
      })
      const isDrawn = x => ctx.getImageData(x, 15, 1, 1).data[3] > 0
      // The left sides of the selected outlines:
      equals(isDrawn(10), true, 'an item inside')
      equals(isDrawn(40), false, 'an item outside')
      equals(isDrawn(70), false, 'the child of a group outside')
      equals(isDrawn(25), true, 'a child inside')
      equals(isDrawn(85), false, 'a child outside of a group inside')
    })

    test('are left out with hidden items, but not transparent ones', () => {
      const create = (x, options) =>
        Path.rectangle({
          point: [x, 10],
          size: [10, 10],
          selected: true,
          ...options
        })
      create(10, { visible: false })
      create(30, { opacity: 0 })
      paper.view.update(true)
      const selection = new Color(0, 157 / 255, 236 / 255, 1)
      // The squares of their first points:
      equals(getViewPixel(8.5, 8.5), empty, 'a hidden item')
      equals(getViewPixel(28.5, 8.5), selection, 'a transparent item')
    })
  })

  describe('Class-level handlers', () => {
    // Classes are shared by all tests, so remove their handlers again:
    function withHandlers(callback) {
      try {
        callback()
      } finally {
        Item.off('draw')
        Path.off('draw')
        Path.off('drawselection')
        Path.onDraw = null
        Path.onDrawSelection = null
      }
    }

    test('Path.onDraw is called for all paths', () => {
      withHandlers(() => {
        const items = []
        Path.onDraw = function (event) {
          items.push(this === event.item && this)
        }
        equals(typeof Path.onDraw, 'function', 'Path.onDraw')
        const first = Path.rectangle([0, 0], [10, 10])
        const group = new Group(Path.circle([30, 30], 5))
        paper.view.update(true)
        equals(items.length, 2, 'only the paths')
        equals(items[0] === first, true, 'with this as the item')
        // Including the paths created later:
        const later = Path.rectangle([20, 0], [10, 10])
        items.length = 0
        paper.view.update(true)
        equals(items.length, 3)
        equals(items.indexOf(later) >= 0, true)
        equals(group.responds('draw'), false, 'not the group')
        Path.onDraw = null
        items.length = 0
        paper.view.update(true)
        equals(items.length, 0, 'removed')
      })
    })

    test('The item handlers come first, then the classes up to Item', () => {
      withHandlers(() => {
        const calls = []
        const path = Path.rectangle([0, 0], [10, 10])
        path.onDraw = () => calls.push('path')
        Path.on('draw', () => calls.push('Path'))
        // Also called for the layer, which is an item too:
        Item.on('draw', function () {
          if (this === path) {
            calls.push('Item')
          }
        })
        paper.view.update(true)
        equals(calls, ['path', 'Path', 'Item'])
      })
    })

    test('Returning false skips the default drawing', () => {
      withHandlers(() => {
        Path.rectangle({ point: [0, 0], size: [20, 20], fillColor: 'red' })
        Path.onDraw = () => false
        paper.view.update(true)
        equals(getViewPixel(10, 10), empty, 'skipped')
        Path.onDraw = null
        paper.view.update(true)
        equals(getViewPixel(10, 10), red, 'drawn again')
      })
    })

    test('Path.onDrawSelection is called for all selected paths', () => {
      withHandlers(() => {
        const items = []
        Path.onDrawSelection = function () {
          items.push(this)
        }
        const selected = Path.rectangle({
          point: [0, 0],
          size: [10, 10],
          selected: true
        })
        Path.rectangle([20, 0], [10, 10])
        paper.view.update(true)
        equals(items.length, 1)
        equals(items[0] === selected, true)
      })
    })

    test('Subclasses created later share the handlers once', () => {
      withHandlers(() => {
        const calls = []
        Item.on('draw', function () {
          if (this instanceof Later) {
            calls.push('Item')
          }
        })
        // A class created after the handler:
        class Later extends Path {}
        registerClasses({ LaterPath: Later })
        new Later([
          [0, 0],
          [10, 10]
        ]).strokeColor = 'black'
        paper.view.update(true)
        equals(calls, ['Item'])
      })
    })

    test('The handlers of items stay their own', () => {
      withHandlers(() => {
        const calls = []
        Path.onDraw = () => calls.push('Path')
        const first = Path.rectangle([0, 0], [10, 10])
        const second = Path.rectangle([20, 0], [10, 10])
        first.onDraw = () => calls.push('first')
        equals(second.onDraw, null, 'not the class handler')
        equals(second.responds('draw'), true)
        paper.view.update(true)
        equals(calls, ['first', 'Path', 'Path'])
        first.onDraw = null
        calls.length = 0
        paper.view.update(true)
        equals(calls, ['Path', 'Path'], 'the class handler stays')
      })
    })

    test('Only the drawing events can be handled for classes', () => {
      let message = null
      try {
        Path.on('mousedown', () => {})
      } catch (err) {
        message = err.message
      }
      equals(message, `Unsupported class-level event: 'mousedown'.`)
    })
  })

  test('Blend modes of our own that canvas lacks', () => {
    // Pixels in 0…255, so the values add up without rounding:
    const below = new Color(153 / 255, 102 / 255, 51 / 255)
    const above = new Color(51 / 255, 51 / 255, 51 / 255)
    const expected = {
      add: [204, 153, 102],
      subtract: [102, 51, 0],
      average: [102, 76.5, 51]
    }
    for (const [blendMode, rgb] of Object.entries(expected)) {
      const group = new Group([
        Path.rectangle({ point: [0, 0], size: [10, 10], fillColor: below }),
        Path.rectangle({
          point: [0, 0],
          size: [10, 10],
          fillColor: above,
          blendMode
        })
      ])
      const raster = group.rasterize({ resolution: 72, insert: false })
      const { red, green, blue } = raster.getPixel(5, 5)
      equals(
        [red, green, blue].map(value => value * 255),
        rgb,
        blendMode,
        {
          tolerance: 1
        }
      )
      group.remove()
    }
  })

  test('Selected positions are drawn in view coordinates', () => {
    const path = Path.rectangle({ point: [10, 10], size: [20, 20] })
    path.position.selected = true
    paper.view.scale(2, new Point(0, 0))
    paper.view.update(true)
    // The marker's cross reaches out from the position, at (40, 40) in the
    // view, along the horizontal line through it:
    equals(getViewPixel(36, 40).alpha > 0, true, 'drawn at the position')
    equals(getViewPixel(16, 20).alpha, 0, 'not in project coordinates')
  })

  test('Paths draw their geometry after it changes', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      fillColor: 'red'
    })
    // Paths keep their outline once they're drawn again without changing:
    paper.view.update(true)
    paper.view.update(true)
    equals(getViewPixel(10, 10), red, 'drawn')
    path.translate(40, 40)
    paper.view.update(true)
    equals(getViewPixel(10, 10), empty, 'not where it was')
    equals(getViewPixel(50, 50), red, 'where it moved')
  })

  test('Paths keep their shape with elliptical gradients', () => {
    // The gradient is drawn as a circle through the matrix that stretches it,
    // which the path's shape mustn't go through:
    Path.rectangle({
      point: [0, 0],
      size: [80, 20],
      fillColor: {
        stops: ['red', 'red'],
        radial: true,
        origin: [40, 10],
        destination: [80, 10],
        aspect: 0.25
      }
    })
    paper.view.update(true)
    paper.view.update(true)
    equals(getViewPixel(2, 2), red, 'filled in the corner')
    equals(getViewPixel(40, 25), empty, 'not beyond the path')
  })

  test('Rasters apply their opacity once with blend modes of our own', () => {
    const raster = new Raster({ size: [10, 10], position: [5, 5] })
    raster.context.fillStyle = 'white'
    raster.context.fillRect(0, 0, 10, 10)
    raster.opacity = 0.5
    raster.blendMode = 'add'
    paper.view.update(true)
    equals(getViewPixel(5, 5).alpha, 0.5, null, { tolerance: 0.01 })
  })

  // Items with an opacity, a fill and a stroke are drawn through a canvas of
  // the size of their bounds in the view:
  test(`Translucent strokes that don't scale keep their width in zoomed views`, () => {
    const { view } = paper
    view.viewSize = [100, 100]
    view.matrix = new Matrix(4, 0, 0, 4, 0, 0)
    // The stroke reaches from 56 to 64 in the view, to the right of the
    // center:
    const path = Path.circle({
      center: [10, 10],
      radius: 5,
      fillColor: 'red',
      strokeColor: 'black',
      strokeWidth: 8,
      strokeScaling: false
    })
    const getAlphas = () => {
      view.update(true)
      const { data } = view.element
        .getContext('2d')
        .getImageData(56 * view.pixelRatio, 40 * view.pixelRatio, 10, 1)
      return data.filter((value, index) => index % 4 === 3).map(Math.sign)
    }
    const expected = getAlphas()
    path.opacity = 0.5
    equals(getAlphas().join(), expected.join())
  })

  test('Shapes and compound paths draw their geometry after it changes', () => {
    const { view } = paper
    view.viewSize = [100, 100]
    const shape = Shape.rectangle({
      point: [10, 10],
      size: [20, 20],
      radius: 4,
      fillColor: 'red'
    })
    const compound = new CompoundPath({
      children: [
        Path.rectangle({ point: [50, 10], size: [30, 30] }),
        Path.rectangle({ point: [58, 18], size: [14, 14] })
      ],
      fillColor: 'blue',
      fillRule: 'evenodd'
    })
    // Draw twice so both build and reuse their cached Path2D outlines:
    view.update(true)
    view.update(true)
    equals(getViewPixel(20, 20), red)
    equals(getViewPixel(65, 25).alpha, 0)

    shape.size = [40, 20]
    compound.children[1].remove()
    view.update(true)
    equals(getViewPixel(35, 20), red)
    equals(getViewPixel(65, 25), new Color(0, 0, 1, 1))
  })

  test('Compound paths invalidate cached outlines when a child opacity becomes 0', () => {
    const { view } = paper
    view.viewSize = [100, 100]
    const compound = new CompoundPath({
      children: [
        Path.rectangle({ point: [20, 20], size: [60, 60] }),
        Path.rectangle({ point: [35, 35], size: [30, 30] })
      ],
      fillColor: 'red',
      fillRule: 'evenodd'
    })
    view.update(true)
    view.update(true)
    equals(getViewPixel(50, 50).alpha, 0)

    compound.children[1].opacity = 0
    view.update(true)
    equals(getViewPixel(50, 50), red)

    compound.children[1].opacity = 1
    view.update(true)
    equals(getViewPixel(50, 50).alpha, 0)
  })

  test('Drawing resets canvas defaults set from outside', () => {
    const { view } = paper
    view.viewSize = [100, 100]
    Path.line({
      from: [10, 50.5],
      to: [90, 50.5],
      strokeColor: 'red',
      strokeWidth: 1,
      strokeCap: 'butt',
      strokeJoin: 'miter'
    })
    const ctx = view.element.getContext('2d')
    ctx.lineWidth = 20
    ctx.globalAlpha = 0.25
    view.update(true)
    equals(getViewPixel(50, 50), red)
    equals(getViewPixel(50, 45).alpha, 0)
  })

  test('Direct path drawing resets and isolates state across siblings', () => {
    const { view } = paper
    view.viewSize = [100, 100]
    // First path sets dashed stroke, opacity and shadow; next paths skip save()
    // and must not inherit any of them or external canvas state:
    Path.line({
      from: [10, 20.5],
      to: [90, 20.5],
      strokeColor: 'blue',
      strokeWidth: 4,
      dashArray: [6, 6],
      opacity: 0.5,
      shadowColor: 'green',
      shadowBlur: 4
    })
    Path.line({
      from: [10, 50.5],
      to: [90, 50.5],
      strokeColor: 'red',
      strokeWidth: 1,
      strokeCap: 'butt',
      strokeJoin: 'miter'
    })
    // A leaf first in its group must reset outside lineJoin, and a group
    // draw handler modifying the context must not affect plain children:
    new Group([
      new Path({
        segments: [[20, 90], [50, 60], [80, 90]],
        strokeColor: 'red',
        strokeWidth: 10
      })
    ])
    const group = new Group([
      Path.line({
        from: [10, 75.5],
        to: [90, 75.5],
        fillColor: 'red',
        strokeColor: 'red',
        strokeWidth: 1
      })
    ])
    group.onDraw = event => {
      event.context.lineWidth = 20
      event.context.fillStyle = '#00ff00'
    }
    const ctx = view.element.getContext('2d')
    ctx.lineWidth = 20
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.globalAlpha = 0.25
    view.update(true)
    equals(getViewPixel(50, 50), red)
    equals(getViewPixel(50, 45).alpha, 0)
    equals(getViewPixel(9, 50).alpha, 0)
    equals(getViewPixel(50, 54), red)
    equals(getViewPixel(50, 75), red)
    equals(getViewPixel(50, 70).alpha, 0)
  })

  test('Direct path drawing leaves styles on context for draw handlers', () => {
    const { view } = paper
    view.viewSize = [100, 100]
    Path.rectangle({
      from: [0, 0],
      to: [10, 10],
      fillColor: 'blue'
    })
    new Group({
      onDraw: event => {
        event.context.fillRect(20, 20, 10, 10)
      }
    })
    view.update(true)
    equals(getViewPixel(25, 25), blue)
  })

  test('drawselection listeners receive a copy of the item matrix', () => {
    const { view } = paper
    view.viewSize = [100, 100]
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      fillColor: 'red',
      selected: true
    })
    path.onDrawSelection = event => {
      event.matrix.translate(50, 50)
    }
    view.update(true)
    equals(path.globalMatrix, new Matrix())
  })

  test('Paths with applyMatrix = false keep and invalidate geometry across transforms', () => {
    const { view } = paper
    view.viewSize = [100, 100]
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      fillColor: 'red',
      applyMatrix: false
    })
    view.update(true)
    view.update(true)
    path.position = [40, 20]
    view.update(true)
    equals(getViewPixel(20, 20).alpha, 0)
    equals(getViewPixel(40, 20), red)
    path.segments[1].point.x += 20
    view.update(true)
    equals(getViewPixel(55, 20), red)
  })

  // Projects with many items that need a canvas of their own draw them into
  // shared canvases first, from the second draw on. The first draw gives
  // each its own temporary canvas, so the two have to show the same, up to
  // the antialiasing of curves, which depends on where on a canvas they are
  // drawn.
  describe('Items drawn through shared canvases', () => {
    function getViewPixels() {
      const { element } = paper.view
      const { width, height } = element
      return element.getContext('2d').getImageData(0, 0, width, height).data
    }

    function isSame(pixels1, pixels2) {
      let difference = 0
      for (let i = 0; i < pixels1.length; i++) {
        difference = Math.max(difference, Math.abs(pixels1[i] - pixels2[i]))
      }
      return difference <= 8 || difference
    }

    // A translucent path with fill and stroke needs a canvas of its own. They
    // overlap, and stay inside of the view: where a canvas or a clip cuts a
    // curve, its antialiasing differs by a pixel.
    function createCircles(count, props) {
      const circles = []
      for (let i = 0; i < count; i++) {
        circles.push(
          Path.circle({
            center: [10 + (i % 8) * 7, 10 + Math.floor(i / 8) * 7],
            radius: 4,
            fillColor: i % 2 ? 'green' : 'red',
            strokeColor: 'black',
            strokeWidth: 2,
            opacity: 0.6,
            ...props
          })
        )
      }
      return circles
    }

    // Draws the project both ways, and returns the pixels of each:
    function drawBothWays() {
      const { view } = paper
      view.update(true)
      const separate = getViewPixels()
      // Temporary canvases return to CanvasProvider, shared ones don't:
      CanvasProvider.canvases.length = 0
      view.update(true)
      return { separate, shared: getViewPixels() }
    }

    test('show the same as through their own canvases', () => {
      createCircles(48)
      const { separate, shared } = drawBothWays()
      equals(CanvasProvider.canvases.length, 0, 'no temporary canvases')
      paper.view.update(true)
      equals(CanvasProvider.canvases.length, 0, 'nor in later updates')
      equals(isSame(separate, shared), true, 'the same pixels')
      equals(
        separate.some(value => value > 0),
        true,
        'drawn'
      )
    })

    // Partial updates draw few of them, which says nothing about the next
    // update of all of the view:
    test('after partial updates', () => {
      const circles = createCircles(48)
      const { view } = paper
      view.update(true)
      view.update(true)
      circles[0].fillColor = 'blue'
      view.update()
      CanvasProvider.canvases.length = 0
      view.update(true)
      equals(CanvasProvider.canvases.length, 0, 'no temporary canvases')
    })

    // A draw that shows none of them says nothing about the next one:
    test('after scrolling away from them and back', () => {
      createCircles(48)
      const { view } = paper
      view.update(true)
      view.update(true)
      view.translate(-500, 0)
      view.update(true)
      view.translate(500, 0)
      CanvasProvider.canvases.length = 0
      view.update()
      equals(CanvasProvider.canvases.length, 0, 'no temporary canvases')
    })

    // The strip that the shift uncovers is wider than a shared canvas, and
    // all of the items cover it:
    test('when shifting a view wider than a shared canvas below them', () => {
      const { view } = paper
      view.viewSize = [2500, 700]
      for (let i = 0; i < 40; i++) {
        Path.rectangle({
          point: [-100, -100],
          size: [3000 - i, 1000],
          fillColor: 'red',
          strokeColor: 'black',
          opacity: 0.02
        })
      }
      view.update(true)
      view.update(true)
      // The first shift releases the shared canvases that drawing all took:
      view.translate(0, 10)
      view.update()
      view.translate(0, 10)
      CanvasProvider.canvases.length = 0
      view.update()
      equals(CanvasProvider.canvases.length, 0, 'no temporary canvases')
      const partial = getViewPixels()
      view.update(true)
      equals(isSame(partial, getViewPixels()), true, 'the same pixels')
    })

    // Fewer than draw through shared canvases, each larger than one. Their
    // edges stay outside of the view: at this size, antialiasing differs
    // with the place of the canvas that they are drawn into.
    test('with few items larger than the view', () => {
      const { view, project } = paper
      view.viewSize = [2600, 500]
      Path.rectangle({ point: [200, 50], size: [900, 300], fillColor: 'blue' })
      for (let i = 0; i < 6; i++) {
        Path.circle({
          center: [300 + i * 400, 100 + i * 50],
          radius: 40,
          fillColor: 'green',
          strokeColor: 'black',
          opacity: 0.5
        })
      }
      for (let i = 0; i < 6; i++) {
        Path.circle({
          center: [1300 + i * 40, 250],
          radius: 3000 + i * 10,
          fillColor: 'red',
          strokeColor: 'black',
          opacity: 0.2
        })
      }
      view.update(true)
      const plain = getViewPixels()
      equals(project._needsPieces, true, 'needs pieces')
      view.update(true)
      equals(isSame(plain, getViewPixels()), true, 'the same pixels in pieces')
      // The canvases that the large items drew through are kept:
      view.update(true)
      for (let i = 0; i < 6; i++) {
        view.translate(i % 2 ? 0 : 7, 40)
        CanvasProvider.canvases.length = 0
        view.update()
      }
      equals(
        CanvasProvider.canvases.filter(canvas => canvas.width === 0).length,
        0,
        'no large temporary canvases'
      )
      const partial = getViewPixels()
      view.update(true)
      equals(isSame(partial, getViewPixels()), true, 'the same after shifting')
      // Until a view draws all without them:
      project.clear()
      view.update(true)
      view.update(true)
      equals(
        CanvasProvider.canvases.filter(canvas => canvas.width === 0).length > 0,
        true,
        'released'
      )
    })

    // Fewer than share canvases by their number, but larger than the canvases
    // that keep their pixels when released:
    test('with few large items', () => {
      const { view, project } = paper
      view.viewSize = [1200, 800]
      Path.rectangle({ point: [100, 50], size: [900, 300], fillColor: 'blue' })
      const circles = []
      for (let i = 0; i < 6; i++) {
        circles.push(
          Path.circle({
            center: [300 + i * 120, 300 + i * 40],
            radius: 200,
            fillColor: 'red',
            strokeColor: 'black',
            opacity: 0.2
          })
        )
      }
      view.update(true)
      const plain = getViewPixels()
      equals(circles[0]._drawnArea, undefined, 'drawn on their own at first')
      view.update(true)
      equals(
        circles.every(circle => !!circle._drawnArea),
        true,
        'drawn into shared canvases'
      )
      equals(isSame(plain, getViewPixels()), true, 'the same pixels')
      view.translate(7, 40)
      view.update()
      const partial = getViewPixels()
      view.update(true)
      equals(isSame(partial, getViewPixels()), true, 'the same after shifting')
      equals(project._isolations, 6, 'each counted once')
    })

    // Items that the shared canvases decline for their size count once:
    test('counting items larger than a shared canvas', () => {
      const { view, project } = paper
      view.viewSize = [1800, 900]
      for (let i = 0; i < 40; i++) {
        Path.circle({
          center: [900 + i * 4, 450],
          radius: 3000 + i * 10,
          fillColor: 'red',
          strokeColor: 'black',
          opacity: 0.2
        })
      }
      view.update(true)
      view.update(true)
      equals(project._isolations, 40)
    })

    // Only the draws of a project count its items, each for itself:
    test('counting while items are rasterized', () => {
      const { view, project } = paper
      const circles = createCircles(8, { opacity: 0.5 })
      view.update(true)
      equals(project._isolations, 8)
      for (let i = 0; i < 8; i++) {
        circles[i].rasterize({ insert: false })
      }
      view.update(true)
      equals(project._isolations, 8, 'after rasterizing')
    })

    // Views spread draws across frames, see CanvasView#update(), with other
    // draws of the project in between:
    test('in steps', () => {
      const { view, project } = paper
      const circles = createCircles(48)
      new Group({
        children: [
          Path.rectangle({ point: [8, 8], size: [30, 30] }),
          ...circles.slice(0, 8)
        ],
        clipped: true
      })
      new Layer({ children: circles.slice(40), opacity: 0.5 })
      circles[20].selected = true
      view.update(true)
      view.update(true)
      const full = getViewPixels()
      const { width, height } = view.element
      const getPixels = ctx => ctx.getImageData(0, 0, width, height).data
      const draw = (count, between) => {
        const ctx = CanvasProvider.getCanvas(view.viewSize).getContext('2d')
        const update = { areas: [view.bounds], isMoved: true, padding: 0 }
        const steps = project._drawSteps(ctx, view.matrix, 1, view, update, 4)
        let taken = 0
        while (taken !== count && !steps.next().done) {
          if (++taken % 5 === 0) {
            between?.()
          }
        }
        steps.return()
        return { taken, pixels: getPixels(ctx) }
      }
      const whole = draw()
      equals(whole.taken > 10, true, 'in several steps')
      equals(whole.pixels.join() === full.join(), true, 'the same pixels')
      let isSameBetween = true
      const mixed = draw(undefined, () => {
        view.update(true)
        isSameBetween &&= getViewPixels().join() === full.join()
      })
      equals(isSameBetween, true, 'the view draws the same in between')
      // Items that lost their place in a shared canvas to the other draw are
      // drawn through one of their own:
      equals(isSame(full, mixed.pixels), true, 'the same pixels with them')
      draw(8)
      view.update(true)
      equals(
        getViewPixels().join() === full.join(),
        true,
        'the same after a draw that was dropped'
      )
    })

    test('nested in groups with opacities, blend modes, clips and shadows', () => {
      const circles = createCircles(48)
      const translucent = new Group({
        children: circles.slice(0, 16),
        opacity: 0.5
      })
      new Group({
        children: [translucent, ...circles.slice(16, 24)],
        opacity: 0.8,
        blendMode: 'multiply'
      })
      new Group({
        children: [
          Path.rectangle({ point: [8, 30], size: [40, 8] }),
          ...circles.slice(24, 32)
        ],
        clipped: true,
        opacity: 0.7
      })
      // One of our own blend modes, which reads the pixels of its canvas:
      new Group({ children: circles.slice(32, 36), blendMode: 'average' })
      circles[40].shadowColor = 'blue'
      circles[40].shadowBlur = 4
      circles[41].strokeScaling = false
      circles[42].blendMode = 'screen'
      Path.rectangle({
        point: [0, 0],
        size: [70, 60],
        fillColor: 'yellow'
      }).sendToBack()
      paper.view.zoom = 1.25
      paper.view.center = [35, 30]
      const { separate, shared } = drawBothWays()
      equals(isSame(separate, shared), true, 'the same pixels')
    })

    test('with more items than a shared canvas holds', () => {
      // Each covers the view, and the shared canvases have its size:
      createCircles(40, { center: [50, 50], radius: 200 })
      const { separate, shared } = drawBothWays()
      equals(CanvasProvider.canvases.length, 0, 'no temporary canvases')
      equals(isSame(separate, shared), true, 'the same pixels')
    })

    test('in partial updates', () => {
      const circles = createCircles(48)
      const { view } = paper
      view.update(true)
      view.update(true)
      circles[10].position = [50, 30]
      circles[20].opacity = 0.3
      view.update()
      const partial = getViewPixels()
      view.update(true)
      equals(isSame(partial, getViewPixels()), true, 'the same pixels')
    })

    test('call draw handlers once per update', () => {
      const circles = createCircles(48)
      let calls = 0
      circles[5].onDraw = () => {
        calls++
      }
      const { view } = paper
      view.update(true)
      view.update(true)
      equals(calls, 2)
    })
  })

  test('Opacity of items that draw the output of effects', () => {
    const layer = new Layer()
    const path = Path.rectangle({
      point: [10, 10],
      size: [80, 80],
      strokeColor: 'red',
      strokeWidth: 20,
      opacity: 0.5
    })
    path.strokeProfile = [{ offset: 0, width: 1 }]
    const raster = layer.rasterize({ resolution: 72, insert: false })
    equals(raster.getPixel(10, 10), new Color(1, 0, 0, 0.5), null, {
      tolerance: 2 / 255
    })
  })

  test('Opacity of children with effects in groups with effects', () => {
    const layer = new Layer()
    const child = Path.rectangle({
      point: [10, 10],
      size: [80, 80],
      fillColor: 'red',
      strokeColor: 'red',
      strokeWidth: 4,
      opacity: 0.25,
      insert: false
    })
    child.strokeProfile = [{ offset: 0, width: 1 }]
    new Group({
      children: [child],
      effects: [{ type: 'blur', radius: 0 }]
    })
    const raster = layer.rasterize({ resolution: 72, insert: false })
    equals(raster.getPixel(50, 50), new Color(1, 0, 0, 0.25), null, {
      tolerance: 2 / 255
    })
  })

  test('Colors set as numbers', () => {
    const layer = new Layer()
    Path.rectangle({
      point: [0, 0],
      size: [50, 50],
      fillColor: 0.5,
      strokeColor: 0,
      strokeWidth: 10
    })
    const raster = layer.rasterize({ resolution: 72, insert: false })
    equals(raster.getPixel(25, 25), new Color(0.5, 0.5, 0.5, 1), 'fill', {
      tolerance: 2 / 255
    })
    equals(raster.getPixel(2, 25), new Color(0, 0, 0, 1), 'stroke', {
      tolerance: 2 / 255
    })
  })

  test('setShadow() transforms blur and offset with scaled and rotated view matrices', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: 'red',
      shadowColor: 'rgba(0,0,0,0.5)',
      shadowBlur: 5,
      shadowOffset: [4, -2]
    })
    const ctx = {
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0
    }
    const viewMatrix = new Matrix().rotate(90).scale(2, -3).translate(10, 20)
    setShadow(path, ctx, { pixelRatio: 2 }, viewMatrix)
    equals(ctx.shadowColor, 'rgba(0,0,0,0.5)')
    equals(ctx.shadowBlur, 20, 'blur magnitude')
    equals(ctx.shadowOffsetX, -12, 'transformed offset x')
    equals(ctx.shadowOffsetY, 16, 'transformed offset y')
  })
})
