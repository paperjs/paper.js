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
  Color,
  CompoundPath,
  Group,
  Layer,
  Matrix,
  Path,
  PathItem,
  PathText,
  Point,
  PointText,
  Raster,
  Rectangle,
  Shape,
  Size,
  SymbolDefinition
} from 'paper'
// The canvas pool and environment are internal, so import them directly:
import * as CanvasProvider from '../../src/canvas/canvasProvider.ts'
import { setEnvironment } from '../../src/env.ts'
import {
  compareSvg,
  createSvg,
  equals,
  isNodeContext,
  test
} from '../helpers.js'

const { window } = paper

describe('SvgExport', () => {
  test('Gradients of items scaled to nothing export', () => {
    const shape = Shape.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: {
        gradient: { stops: ['red', 'blue'] },
        origin: [0, 0],
        destination: [10, 0]
      }
    })
    shape.scale(0)
    equals(() => typeof paper.project.exportSvg({ asString: true }), 'string')
  })

  test('exportSvg() inside the processNode() of another export', () => {
    // An export from processNode() runs inside the other one, which keeps
    // its own state, such as the definitions of its gradients:
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      fillColor: {
        gradient: { stops: ['red', 'blue'] },
        origin: [10, 10],
        destination: [30, 30]
      }
    })
    const other = Path.circle({
      center: [50, 50],
      radius: 10,
      fillColor: 'green',
      insert: false
    })
    const svg = path.project.exportSvg({
      asString: true,
      processNode({ item, node }) {
        if (item === path) {
          other.exportSvg()
        }
        return node
      }
    })
    equals(/<linearGradient/.test(svg), true)
    equals(/fill="url\(#color-1\)"/.test(svg), true)
  })

  test('Export symbols that leave their style to each <use> (#1329)', () => {
    const path = Path.rectangle({ point: [0, 0], size: [10, 10] })
    const definition = new SymbolDefinition(path)
    definition.place([10, 10]).fillColor = 'blue'
    definition.place([30, 10]).fillColor = 'green'
    const svg = paper.project.exportSvg({ asString: true })
    // The content sets no fill, and each <use> its own:
    equals(/<symbol[^]*fill=[^]*<\/symbol>/.test(svg), false, 'symbol')
    equals(svg.match(/<use [^>]*fill="#[0-9a-f]+"/g).length, 2, 'use')
  })

  test('Export dashes aligned to corners as the pattern fitted to the path', () => {
    const line = new Path({
      segments: [[0, 0], [100, 0]],
      strokeColor: 'black',
      dashArray: [10, 10],
      dashAlignment: 'corners'
    })
    equals(
      line.exportSvg().getAttribute('stroke-dasharray'),
      '5,10,10,10,10,10,10,10,10,10,5,100'
    )
    // Shapes are measured as SVG draws them, from the top left of rectangles:
    const props = {
      point: [0, 0],
      size: [100, 50],
      strokeColor: 'black',
      dashArray: [12, 6],
      dashAlignment: 'corners'
    }
    const getDashes = item => {
      const node = item.exportSvg({ matchShapes: true })
      return [
        node.getAttribute('stroke-dasharray'),
        node.getAttribute('stroke-dashoffset')
      ]
    }
    equals(getDashes(Shape.rectangle(props)), getDashes(Path.rectangle(props)))
  })

  test('Export SVG line', () => {
    const attrs = {
      x1: 5,
      x2: 45,
      y1: 5,
      y2: 45
    }
    const path = Path.line([attrs.x1, attrs.y1], [attrs.x2, attrs.y2])
    equals(path.exportSvg({ matchShapes: true }), createSvg('line', attrs))
  })

  test('Export SVG rect', () => {
    const attrs = {
      x: 25,
      y: 25,
      width: 100,
      height: 100
    }
    const path = Path.rectangle(attrs)
    equals(path.exportSvg({ matchShapes: true }), createSvg('rect', attrs))
  })

  test('Export SVG round rect', () => {
    const attrs = {
      x: 25,
      y: 25,
      rx: 50,
      ry: 50,
      width: 100,
      height: 100
    }
    const path = Path.rectangle(
      new Rectangle(attrs),
      new Size(attrs.rx, attrs.ry)
    )
    equals(path.exportSvg({ matchShapes: true }), createSvg('rect', attrs))
  })

  test('Export SVG ellipse', () => {
    const attrs = {
      cx: 300,
      cy: 80,
      rx: 100,
      ry: 50
    }
    const path = Path.ellipse({
      center: new Point(attrs.cx, attrs.cy),
      radius: new Point(attrs.rx, attrs.ry)
    })
    equals(
      path.exportSvg({ matchShapes: true }),
      createSvg('ellipse', attrs)
    )
  })

  test('Export SVG circle', () => {
    const attrs = {
      cx: 100,
      cy: 80,
      r: 50
    }
    const path = Path.circle({
      center: new Point(attrs.cx, attrs.cy),
      radius: attrs.r
    })
    equals(
      path.exportSvg({ matchShapes: true }),
      createSvg('circle', attrs)
    )
  })

  function createPolyPath(str) {
    const points = str
      .split(' ')
      .map(point => point.split(',').map(parseFloat))
    const path = new Path()
    path.moveTo(points[0])
    for (let i = 1; i < points.length; i++) {
      path.lineTo(points[i])
    }
    return path
  }

  test('Export SVG polygon', () => {
    const points = '100,10 40,180 190,60 10,60 160,180'
    const path = createPolyPath(points)
    path.closePath()
    equals(
      path.exportSvg({ matchShapes: true }),
      createSvg('polygon', {
        points
      })
    )
  })

  test('Export SVG polyline', () => {
    const points = '5,5 45,45 5,45 45,5'
    const path = createPolyPath(points)
    equals(
      path.exportSvg({ matchShapes: true }),
      createSvg('polyline', {
        points
      })
    )
  })

  test('Export SVG path defaults to precision 5', () => {
    const path = new Path('M0.123456789,1.9l0.8,1.1')
    equals(path.exportSvg({}).getAttribute('d'), 'M0.12346,1.9l0.8,1.1')
  })

  test('Export SVG path at precision 0', () => {
    const path = new Path('M0.123456789,1.9l0.8,1.1')
    equals(path.exportSvg({ precision: 0 }).getAttribute('d'), 'M0,2l1,1')
  })

  test('Export SVG viewbox attribute with top left at origin', () => {
    Path.rectangle(new Point(10, 10), new Size(80))
    const rectangle = new Rectangle(new Point(0, 0), new Size(100))
    equals(
      paper.project
        .exportSvg({ bounds: rectangle })
        .getAttribute('viewBox'),
      '0,0,100,100'
    )
  })

  test('Item#exportSvg() with bounds', () => {
    const path = Path.rectangle({
      point: [10, 20],
      size: [30, 40],
      strokeColor: 'black',
      strokeWidth: 2
    })
    let node = path.exportSvg({ bounds: 'content' })
    equals(node.nodeName.toLowerCase(), 'svg')
    equals(node.getAttribute('viewBox'), '9,19,32,42')
    equals(node.getAttribute('width'), '32')
    equals(node.getAttribute('height'), '42')
    equals(node.firstChild.nodeName.toLowerCase(), 'path')
    node = path.exportSvg({ bounds: new Rectangle(0, 0, 100, 50) })
    equals(node.getAttribute('viewBox'), '0,0,100,50')
    // Without bounds or matrix, the item is exported on its own:
    equals(path.exportSvg().nodeName.toLowerCase(), 'path')
  })

  test('Item#exportSvg() with matrix', () => {
    const path = Path.rectangle([10, 20], [30, 40])
    const node = path.exportSvg({ matrix: new Matrix().scale(2, [0, 0]) })
    equals(node.nodeName.toLowerCase(), 'svg')
    equals(node.firstChild.getAttribute('transform'), 'scale(2,2)')
    equals(node.firstChild.firstChild.nodeName.toLowerCase(), 'path')
  })

  test('Item#exportSvg() with matrix and bounds set to false', () => {
    const path = Path.rectangle([10, 20], [30, 40])
    const node = path.exportSvg({
      bounds: false,
      matrix: new Matrix().scale(2, [0, 0])
    })
    equals(node.nodeName.toLowerCase(), 'svg')
    equals(node.hasAttribute('viewBox'), false)
    equals(node.firstChild.getAttribute('transform'), 'scale(2,2)')
  })

  test('Export SVG group with mixed children styles (#1732)', () => {
    const group = new Group([
      Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        fillColor: 'red',
        fillRule: 'evenodd'
      }),
      Path.rectangle({
        point: [20, 0],
        size: [10, 10],
        strokeColor: 'blue'
      })
    ])
    let node = group.exportSvg()
    const first = node.childNodes[0]
    const second = node.childNodes[1]
    // Mixed styles are left to the children:
    ;['fill', 'fill-rule', 'stroke'].forEach(name => {
      equals(() => node.getAttribute(name), null, 'group ' + name)
    })
    equals(first.getAttribute('fill'), '#ff0000')
    equals(first.getAttribute('fill-rule'), 'evenodd')
    equals(first.getAttribute('stroke'), 'none')
    equals(second.getAttribute('fill'), 'none')
    equals(second.getAttribute('fill-rule'), 'nonzero')
    equals(second.getAttribute('stroke'), '#0000ff')
    // Styles shared by all children are set on the group:
    group.fillColor = null
    node = group.exportSvg()
    equals(node.getAttribute('fill'), 'none')
    equals(node.childNodes[0].getAttribute('fill'), null)
  })

  test('Export SVG of nested groups with shared styles (#1353)', () => {
    const inner = new Group([
        Path.circle({ center: [10, 10], radius: 5 }),
        Path.circle({ center: [30, 10], radius: 5 })
      ]),
      outer = new Group([
        inner,
        Path.circle({ center: [50, 10], radius: 5 })
      ])
    outer.fillColor = 'red'
    inner.strokeColor = 'blue'
    let node = outer.exportSvg(),
      innerNode = node.childNodes[0]
    // Each style is only set on the outermost group that shares it:
    equals(node.getAttribute('fill'), '#ff0000')
    equals(node.getAttribute('stroke'), null)
    equals(innerNode.getAttribute('fill'), null)
    equals(innerNode.getAttribute('stroke'), '#0000ff')
    equals(innerNode.childNodes[0].getAttribute('fill'), null)
    equals(innerNode.childNodes[0].getAttribute('stroke'), null)
    equals(node.childNodes[1].getAttribute('fill'), null)
    equals(node.childNodes[1].getAttribute('stroke'), 'none')
    // Without reducing attributes, every item gets them:
    node = outer.exportSvg({ reduceAttributes: false })
    innerNode = node.childNodes[0]
    equals(innerNode.getAttribute('fill'), '#ff0000')
    equals(innerNode.childNodes[0].getAttribute('fill'), '#ff0000')
    equals(innerNode.childNodes[0].getAttribute('stroke'), '#0000ff')
    // Without group styles, only leaf items get style attributes:
    node = outer.exportSvg({ groupStyles: false })
    innerNode = node.childNodes[0]
    equals(node.getAttribute('fill'), null)
    equals(innerNode.getAttribute('fill'), null)
    equals(innerNode.childNodes[0].getAttribute('fill'), '#ff0000')
    equals(innerNode.childNodes[0].getAttribute('stroke'), '#0000ff')
  })

  test('Export SVG as valid XML (#1922)', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      name: 'a<b>c&d"e',
      data: { tag: '<tag>' },
      fillColor: {
        gradient: { stops: ['red', 'blue'] },
        origin: [0, 0],
        destination: [10, 0]
      }
    })
    const svg = paper.project.exportSvg({ asString: true })
    // Attribute values are escaped and tag names keep their case:
    equals(
      svg.indexOf('id="a&lt;b&gt;c&amp;d&quot;e"') !== -1,
      true,
      'escaped id'
    )
    equals(svg.indexOf('&lt;tag&gt;') !== -1, true, 'escaped data')
    equals(svg.indexOf('<linearGradient') !== -1, true, 'linearGradient')
    // The export can be parsed as XML again:
    const [layer] = paper.project.importSvg(svg),
      copy = layer.getItem({ name: path.name })
    equals(() => copy && copy.data.tag, '<tag>')
  })

  test('Export SVG with segment names and data (#2398)', () => {
    const path = new Path({
      segments: [[20, 80], [[50, 20], [-10, 0], [10, 0]], [80, 80]],
      closed: true
    })
    path.segments[1].name = 'top'
    path.segments[1].data.locked = true
    path.segments[2].data = { weight: 2 }
    equals(
      path.exportSvg().getAttribute('data-paper-segments'),
      '{"1":{"name":"top","data":{"locked":true}},"2":{"data":{"weight":2}}}'
    )
    const copy = paper.project.importSvg(path.exportSvg({ asString: true }))
    equals(copy.segments.length, 3, 'segments')
    equals(copy.segments.top, copy.segments[1], 'found by name')
    equals(copy.segments[1].data, { locked: true }, 'data')
    equals(copy.segments[2].data, { weight: 2 }, 'data without name')
    equals(copy.segments[0].name, null, 'unnamed')
    equals(copy.data, {}, 'not in item data')
  })

  test('Items with pen profiles and effects round-trip (#2505)', () => {
    const path = Path.star({
      center: [50, 50],
      points: 5,
      radius1: 20,
      radius2: 40,
      strokeColor: 'black',
      strokeWidth: 6,
      name: 'star'
    })
    path.penProfile = [
      { offset: 0, scale: 1 },
      { offset: 100, scale: 2 }
    ]
    const offset = Path.circle({
      center: [150, 50],
      radius: 20,
      fillColor: 'red',
      effects: [{ type: 'offset', parameters: { distance: 5 } }]
    })
    const group = new Group({
      children: [
        Path.rectangle([200, 30], [40, 40]).set({ fillColor: 'blue' })
      ],
      effects: [{ type: 'offset', parameters: { distance: 3, join: 'round' } }],
      opacity: 0.5
    })
    for (const item of [path, offset, group]) {
      const node = item.exportSvg()
      equals(node.hasAttribute('data-paper-item'), true, 'stored')
      equals(node.getAttribute('opacity'), item.opacity === 1 ? null : '0.5')
      // Other viewers see what the item draws:
      equals(node.getAttribute('d') !== item.pathData, true, 'drawn')
      const copy = paper.project.importSvg(item.exportSvg({ asString: true }))
      equals(copy.exportJson(), item.exportJson(), item.className)
    }
  })

  test('Items stored in SVG import as drawn after other edits (#2505)', () => {
    const path = Path.circle({
      center: [50, 50],
      radius: 20,
      fillColor: 'red',
      effects: [{ type: 'offset', parameters: { distance: 5 } }]
    })
    const node = path.exportSvg()
    node.setAttribute('d', 'M0,0h10v10h-10z')
    const copy = paper.project.importSvg(node)
    equals(copy.effects.length, 0, 'without effects')
    equals(copy.bounds, new Rectangle(0, 0, 10, 10), 'as drawn')
  })

  test('Items stored in SVG import as drawn without fetching images', () => {
    const path = Path.circle({
      center: [50, 50],
      radius: 20,
      fillColor: 'red',
      effects: [{ type: 'offset', parameters: { distance: 5 } }]
    })
    const node = path.exportSvg()
    equals(
      paper.project.importSvg(node, { fetchImages: false }).effects.length,
      1,
      'restored without rasters'
    )
    // Untrusted SVG can store a raster that links to a local file:
    const stored = JSON.parse(node.getAttribute('data-paper-item'))
    stored.item = new Raster({ source: 'file:///etc/image.png' }).exportJson({
      asString: false
    })
    node.setAttribute('data-paper-item', JSON.stringify(stored))
    const copy = paper.project.importSvg(node, { fetchImages: false })
    equals(copy.className, 'Path', 'as drawn')
    // Also where the source is an argument of the constructor:
    stored.item = { $Raster: ['file:///etc/image.png'] }
    node.setAttribute('data-paper-item', JSON.stringify(stored))
    equals(
      paper.project.importSvg(node, { fetchImages: false }).className,
      'Path'
    )
    // Prereleases of 1.0 stored items in another form:
    stored.item = ['Path', {}]
    node.setAttribute('data-paper-item', JSON.stringify(stored))
    equals(paper.project.importSvg(node).className, 'Path', 'as drawn')
    // Rasters with their image data need no fetching:
    stored.item = new Raster({
      source: 'data:image/gif;base64,R0lGODlhAQABAAAAACw='
    }).exportJson({ asString: false })
    node.setAttribute('data-paper-item', JSON.stringify(stored))
    equals(
      paper.project.importSvg(node, { fetchImages: false }).className,
      'Raster',
      'restored with image data'
    )
  })

  test('Export SVG without segment names and data (#2398)', () => {
    const path = Path.rectangle([0, 0], [10, 10])
    path.firstSegment.data // Accessing creates empty data.
    equals(
      path.exportSvg().hasAttribute('data-paper-segments'),
      false,
      'no attribute'
    )
    equals(path.exportSvg({ matchShapes: true }).nodeName, 'rect', 'shape')
    // Shapes have no segments, so named ones keep it a polygon:
    path.firstSegment.name = 'corner'
    const node = path.exportSvg({ matchShapes: true })
    equals(node.nodeName, 'polygon', 'polygon with named segments')
    equals(node.getAttribute('data-paper-segments'), '{"0":{"name":"corner"}}')
    const copy = paper.project.importSvg(
      path.exportSvg({ matchShapes: true, asString: true })
    )
    equals(copy.segments.corner, copy.firstSegment, 'found by name')
  })

  test('Export SVG compound path with segment names and data (#2398)', () => {
    const compound = new CompoundPath({
      children: [
        Path.rectangle([0, 0], [100, 100]),
        Path.rectangle([25, 25], [50, 50])
      ]
    })
    compound.children[0].segments[3].name = 'outer'
    compound.children[1].segments[0].name = 'inner'
    compound.children[1].segments[2].data.hole = true
    const node = compound.exportSvg()
    equals(node.nodeName, 'path', 'one element')
    // Keyed by the index across the segments of all children:
    equals(
      node.getAttribute('data-paper-segments'),
      '{"3":{"name":"outer"},"4":{"name":"inner"},"6":{"data":{"hole":true}}}'
    )
    const copy = paper.project.importSvg(
      compound.exportSvg({ asString: true })
    )
    const [outer, inner] = copy.children
    equals(outer.segments.outer, outer.segments[3], 'outer')
    equals(inner.segments.inner, inner.segments[0], 'inner')
    equals(inner.segments[2].data, { hole: true }, 'data')
  })

  test('Export SVG gradients in the coordinates of items that keep their matrix (#2410)', () => {
    const item = Path.rectangle({
      rectangle: new Rectangle(50, 50, 100, 100),
      fillColor: {
        gradient: { stops: ['white', 'blue'] },
        origin: [50, 100],
        destination: [150, 100]
      },
      applyMatrix: false
    })
    item.rotate(90)
    const svg = item.exportSvg()
    const gradient = svg.querySelector('linearGradient')
    equals(
      ['x1', 'y1', 'x2', 'y2'].map(key => +gradient.getAttribute(key)),
      [50, 100, 150, 100],
      'as the path is in them, before its transform'
    )
    const color = paper.project.importSvg(svg).fillColor
    equals(
      [color.origin, color.destination],
      [item.fillColor.origin, item.fillColor.destination],
      'and back in the coordinates of its parent'
    )
  })

  test('Export SVG with nested groups as clip masks', () => {
    // A transformed clip mask group with a nested group, and a group that is
    // clipped itself:
    const clip = new Group({
      children: [
        new Group([
          Path.rectangle({
            point: [0, 0],
            size: [50, 50],
            clipMask: true
          }),
          Path.circle({ center: [25, 25], radius: 20 })
        ]),
        new Group([
          Path.rectangle({ point: [60, 0], size: [10, 10] })
        ])
      ],
      applyMatrix: false
    })
    clip.translate(10, 20)
    clip.clipMask = true
    const group = new Group([
        clip,
        Path.rectangle({
          point: [0, 0],
          size: [200, 200],
          fillColor: 'red'
        })
      ]),
      svg = group.exportSvg(),
      clipPath = svg.getElementsByTagName('clipPath')[0],
      nodes = clipPath.childNodes
    equals(
      svg.lastChild.getAttribute('clip-path'),
      'url(#' + clipPath.getAttribute('id') + ')'
    )
    // <clipPath> only contains the shapes, with the transformations applied,
    // and without the nested clip item, as on the canvas:
    equals(
      () =>
        Array.from(
          nodes,
          node => (
            node.nodeName.toLowerCase() + ':' + node.getAttribute('transform')
          )
        ),
      ['path:null', 'path:null']
    )
    equals(
      PathItem.create(nodes[0].getAttribute('d')).bounds,
      new Rectangle(15, 25, 40, 40)
    )
    equals(
      PathItem.create(nodes[1].getAttribute('d')).bounds,
      new Rectangle(70, 20, 10, 10)
    )
    // The exported clip mask leaves the original items untouched:
    equals(clip.matrix, new Matrix(1, 0, 0, 1, 10, 20))
    equals(clip.firstChild.firstChild.clipMask, true)
  })

  test('Export SVG with idPrefix (#1709)', () => {
    const clip = Path.rectangle({
      point: [0, 0],
      size: [50, 50],
      clipMask: true
    })
    new Group([
      clip,
      Path.circle({
        center: [25, 25],
        radius: 30,
        fillColor: {
          gradient: { stops: ['red', 'blue'] },
          origin: [0, 0],
          destination: [50, 0]
        },
        name: 'circle'
      })
    ])
    const canvas = CanvasProvider.getCanvas({ width: 10, height: 10 }),
      raster = new Raster(canvas),
      symbol = new SymbolDefinition(Path.rectangle([0, 0], [10, 10]))
    symbol.place([100, 100])
    raster.position = [80, 80]

    function getIds(options) {
      const svg = paper.project.exportSvg(options),
        uses = svg.querySelectorAll('use')
      return {
        definitions: Array.from(
          svg.querySelector('defs').childNodes,
          node => node.getAttribute('id')
        ),
        clipPath: svg
          .querySelector('g[clip-path]')
          .getAttribute('clip-path'),
        fill: svg.querySelector('#circle').getAttribute('fill'),
        uses: Array.from(uses, node =>
          node.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
        )
      }
    }

    // Generated ids are named after their type and numbered per type:
    equals(getIds({ reuseImages: true }), {
      definitions: ['clip-1', 'color-1', 'image-1', 'symbol-1'],
      clipPath: 'url(#clip-1)',
      fill: 'url(#color-1)',
      uses: ['#image-1', '#symbol-1']
    })
    // idPrefix is prepended to them and to their references, but not to the
    // ids that come from item names:
    equals(getIds({ reuseImages: true, idPrefix: 'svg2-' }), {
      definitions: [
        'svg2-clip-1', 'svg2-color-1', 'svg2-image-1', 'svg2-symbol-1'
      ],
      clipPath: 'url(#svg2-clip-1)',
      fill: 'url(#svg2-color-1)',
      uses: ['#svg2-image-1', '#svg2-symbol-1']
    })
  })

  test('Export SVG multi-line text (#988)', () => {
    function getLines(text) {
      return Array.from(text.exportSvg().childNodes, node => [
        node.nodeName.toLowerCase(),
        node.getAttribute('x'),
        node.getAttribute('y'),
        node.textContent
      ])
    }

    // Each line is placed at the leading's distance below the previous one,
    // starting at the text's point. The default leading is fontSize * 1.2:
    const text = new PointText({
      point: [10, 20],
      content: 'One\n\nThree',
      fontSize: 10
    })
    equals(getLines(text), [
      ['tspan', '10', '20', 'One'],
      ['tspan', '10', '32', ''],
      ['tspan', '10', '44', 'Three']
    ])
    text.lineHeight = '15px'
    equals(getLines(text), [
      ['tspan', '10', '20', 'One'],
      ['tspan', '10', '35', ''],
      ['tspan', '10', '50', 'Three']
    ])
    // Rotating by 90° around the point moves it to [20, -10] in the rotated
    // coordinate system, in which the leading stays vertical:
    text.rotate(90, text.point)
    equals(getLines(text), [
      ['tspan', '20', '-10', 'One'],
      ['tspan', '20', '5', ''],
      ['tspan', '20', '20', 'Three']
    ])
    // Single lines don't need any <tspan>:
    const node = new PointText({
      point: [10, 20],
      content: 'One'
    }).exportSvg()
    equals(node.getAttribute('x'), '10')
    equals(node.getAttribute('y'), '20')
    equals(
      () => node.childNodes.length === 1 && node.firstChild.nodeType,
      3
    )
    equals(node.textContent, 'One')
  })

  test('Export and import SVG multi-line text (#988)', () => {
    const text = new PointText({
      point: [10, 20],
      content: 'One\n\nThree\n',
      fontSize: 10
    })
    const imported = paper.project.importSvg(
      text.exportSvg({ asString: true })
    )
    equals(imported.content, text.content)
    equals(imported.point, text.point)
    equals(imported.bounds, text.bounds)
  })

  test('Export SVG text with tracking', () => {
    const text = new PointText({
      point: [10, 20],
      content: 'One'
    })
    // Tracking is in thousandths of an em:
    equals(text.exportSvg().getAttribute('letter-spacing'), '0')
    text.letterTracking = 100
    equals(text.exportSvg().getAttribute('letter-spacing'), '0.1em')
  })

  test('Export SVG text with fontStyle', () => {
    const text = new PointText({
      point: [10, 20],
      content: 'One',
      fontWeight: 'bold',
      fontStyle: 'italic'
    })
    let node = text.exportSvg()
    equals(node.getAttribute('font-weight'), 'bold')
    equals(node.getAttribute('font-style'), 'italic')
    text.fontWeight = 'normal'
    text.fontStyle = 'oblique'
    node = text.exportSvg()
    equals(node.getAttribute('font-weight'), 'normal')
    equals(node.getAttribute('font-style'), 'oblique')
    text.fontWeight = 600
    text.fontStyle = 'normal'
    new PointText({
      point: [10, 40],
      content: 'Two',
      fontWeight: 'bold'
    })
    node = paper.project.exportSvg().querySelector('text')
    equals(node.getAttribute('font-weight'), '600')
    equals(
      node.getAttribute('font-style'),
      null,
      'default normal reduces under layer'
    )
    const group = new Group([text])
    group.fontStyle = 'italic'
    node = group.exportSvg()
    equals(node.getAttribute('font-style'), 'italic', 'group sets italic')
    equals(
      node.firstChild.getAttribute('font-style'),
      null,
      'child reduces matching font-style'
    )
    const mixed = new PointText({
      point: [10, 20],
      content: 'One Two'
    })
    mixed.getRange(4, 7).fontStyle = 'italic'
    node = mixed.exportSvg()
    equals(
      node.childNodes[1].getAttribute('font-style'),
      'italic',
      'styled span exports italic'
    )
  })

  test('Export SVG rasters with reuseImages (#1993)', assert => {
    const done = assert.async()

    function createImage(left, right) {
      // A 20 x 10 image with two differently colored halves:
      const canvas = CanvasProvider.getCanvas({ width: 20, height: 10 }),
        ctx = canvas.getContext('2d')
      ctx.fillStyle = left
      ctx.fillRect(0, 0, 10, 10)
      ctx.fillStyle = right
      ctx.fillRect(10, 0, 10, 10)
      return canvas.toDataURL()
    }

    function getHref(node) {
      return node.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
    }

    const url = createImage('red', 'blue')

    const rasters = [
      new Raster(url),
      new Raster(url),
      new Raster(createImage('green', 'yellow'))
    ]

    let loaded = 0

    function onLoad() {
      if (++loaded === rasters.length) {
        rasters[0].position = [15, 10]
        rasters[1].position = [60, 60]
        rasters[1].rotate(90)
        rasters[1].scale(2)
        rasters[2].position = [30, 80]

        // By default, each raster is exported as an image of its own:
        let svg = paper.project.exportSvg({ bounds: 'content' })
        equals(
          svg.querySelectorAll('defs').length,
          0,
          'default: <defs>'
        )
        equals(
          svg.querySelectorAll('image').length,
          3,
          'default: <image>'
        )

        // The two rasters with the same image share one definition:
        svg = paper.project.exportSvg({
          bounds: 'content',
          reuseImages: true
        })
        const images = svg.querySelectorAll('image'),
          definitions = svg.querySelectorAll('defs > image'),
          uses = svg.querySelectorAll('use')
        equals(images.length, 2, '<image>')
        equals(definitions.length, 2, '<image> in <defs>')
        equals(uses.length, 3, '<use>')
        equals(images[0].getAttribute('width'), '20', '<image> width')
        equals(images[0].getAttribute('height'), '10', '<image> height')
        equals(getHref(uses[0]), '#' + images[0].id, '1st <use> href')
        equals(getHref(uses[1]), '#' + images[0].id, '2nd <use> href')
        equals(getHref(uses[2]), '#' + images[1].id, '3rd <use> href')
        equals(() => images[0].id !== images[1].id, true)

        // It imports again with the rasters in the same places, relative
        // to the exported content's top left corner:
        const offset = paper.project.activeLayer.bounds.topLeft

        const string = paper.project.exportSvg({
          bounds: 'content',
          reuseImages: true,
          asString: true
        })

        const copies = paper.project
          .importSvg(string, { insert: false })[0]
          .getItems({ class: Raster })

        let copied = 0
        equals(copies.length, 3, 'imported rasters')
        copies.forEach(copy => {
          copy.on('load', () => {
            if (++copied === copies.length) {
              for (let i = 0; i < copies.length; i++) {
                const { bounds } = rasters[i]
                equals(
                  copies[i].bounds,
                  new Rectangle(
                    bounds.topLeft.subtract(offset),
                    bounds.size
                  ),
                  'imported raster ' + i + ' bounds'
                )
              }
              // The browser draws the exported SVG the same as
              // Paper.js:
              if (isNodeContext) {
                done()
              } else {
                compareSvg(
                  done,
                  string,
                  paper.project.activeLayer
                )
              }
            }
          })
        })
      }
    }

    for (let i = 0; i < rasters.length; i++) {
      rasters[i].on('load', onLoad)
    }
  })

  // happy-dom's XMLSerializer leaves out the declarations of attribute
  // namespaces, so the parsed attributes lose theirs:
  if (!isNodeContext) {
    test('Export SVG layers as Inkscape layers through a callback', () => {
      const ns = 'http://www.inkscape.org/namespaces/inkscape'
      paper.project.activeLayer.name = 'Shapes'
      Path.circle({ center: [50, 50], radius: 10, fillColor: 'red' })
      new Layer()
      const svg = paper.project.exportSvg({
        asString: true,
        processNode({ item, node }) {
          if (item instanceof Layer) {
            node.attributes['xmlns:inkscape'] = ns
            node.attributes['inkscape:groupmode'] = 'layer'
            if (item.name) {
              node.attributes['inkscape:label'] = item.name
            }
          }
        }
      })
      const root = new window.DOMParser().parseFromString(
        svg,
        'image/svg+xml'
      ).documentElement
      equals(root.nodeName, 'svg', 'valid SVG')
      const [shapes, other] = root.childNodes
      equals(shapes.getAttributeNS(ns, 'groupmode'), 'layer', 'layer')
      equals(shapes.getAttributeNS(ns, 'label'), 'Shapes', 'with its label')
      equals(other.getAttributeNS(ns, 'groupmode'), 'layer', 'second layer')
      equals(other.hasAttributeNS(ns, 'label'), false, 'without a label')
    })
  }

  if (!isNodeContext) {
    // happy-dom doesn't render SVG, so we can't test on Node.js.
    test('Export transformed shapes', assert => {
      let rect = Shape.rectangle({
        point: [200, 100],
        size: [200, 300],
        fillColor: 'red'
      })
      rect.rotate(40)

      const circle = Shape.circle({
        center: [200, 300],
        radius: 100,
        fillColor: 'green'
      })
      circle.scale(0.5, 1)
      circle.rotate(40)

      const ellipse = Shape.ellipse({
        point: [300, 300],
        size: [100, 200],
        fillColor: 'blue'
      })
      ellipse.rotate(-40)

      rect = Shape.rectangle({
        point: [250, 20],
        size: [200, 300],
        radius: [40, 20],
        fillColor: 'yellow'
      })
      rect.rotate(-20)
      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer)
    })

    test('Export not invertible item.matrix', assert => {
      Shape.rectangle({
        point: [100, 100],
        size: [100, 100],
        fillColor: 'red',
        matrix: [1, 1, 1, 1, 1, 1]
      })
      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer)
    })

    // Each with one item, as compareSvg() places the export by the bounds
    // without strokes:
    test('Export gradients of shapes, which keep their matrix (#2410)', assert => {
      const rect = Shape.rectangle({
        point: [100, 100],
        size: [200, 100],
        fillColor: {
          gradient: { stops: ['yellow', 'red', 'blue'] },
          origin: [100, 150],
          destination: [300, 150]
        }
      })
      rect.rotate(40)
      rect.scale(1.5)
      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer)
    })

    test('Export gradients of paths that keep their matrix (#2410)', assert => {
      const circle = Path.circle({
        center: [250, 350],
        radius: 80,
        fillColor: {
          gradient: { stops: ['white', 'green', 'black'], radial: true },
          origin: [250, 350],
          destination: [330, 350],
          highlight: [230, 330]
        },
        strokeColor: {
          gradient: { stops: ['yellow', 'red', 'blue'] },
          origin: [170, 350],
          destination: [330, 350]
        },
        strokeWidth: 20,
        applyMatrix: false
      })
      circle.rotate(-60)
      circle.scale(0.8)
      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer)
    })

    test('Export gradients', assert => {
      const bounds = new Rectangle(new Size(300, 600))
      const stops = [new Color(1, 1, 0, 0), 'red', 'black']

      const radius = bounds.width * 0.4
      let from = new Point(bounds.center.x)
      let to = from.add(radius, 0)

      Path.circle({
        center: from,
        radius,
        fillColor: {
          stops,
          radial: true,
          origin: from,
          destination: to
        },
        strokeColor: 'black'
      })

      ;((from = bounds.leftCenter), (to = bounds.bottomRight))

      const rect = Path.rectangle({
        from,
        to,
        fillColor: {
          stops,
          radial: false,
          origin: from,
          destination: to
        },
        strokeColor: 'black'
      })

      rect.rotate(45).scale(0.7)

      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer, null, {
        tolerance: 1e-2
      })
    })

    test('Export SVG with clipping defs', assert => {
      new Group({
        children: [
          Path.circle({
            center: [150, 150],
            radius: 50
          }),
          Path.rectangle({
            point: [100, 100],
            size: [100, 100],
            fillColor: 'green'
          })
        ],
        clipped: true
      })
      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer, null, {
        tolerance: 1e-2
      })
    })

    test('Export symbol with stroke', assert => {
      const item = Path.circle({
        center: [0, 0],
        radius: 50,
        strokeColor: 'blue',
        strokeWidth: 10
      })

      const symbol = new SymbolDefinition(item)
      symbol.place([50, 50])

      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer)
    })

    test('Export SVG with a group as clip mask (#1445, #1590)', assert => {
      const clip = new Group({
        children: [
          Path.rectangle(new Point(0, 0), new Size(100)),
          Path.rectangle(new Point(150, 0), new Size(100))
        ],
        applyMatrix: false
      })
      clip.rotate(30)
      new Group(
        clip,
        Path.circle({
          center: [125, 50],
          radius: 75,
          fillColor: 'blue'
        })
      ).clipped = true
      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer, null, {
        tolerance: 1e-2
      })
    })

    test('Export SVG with a clipped group as clip mask', assert => {
      // SVG with a viewBox imports as a group clipped to the viewBox:
      const clip = paper.project.importSvg(
        '<svg xmlns="http://www.w3.org/2000/svg"' +
        ' width="100" height="100" viewBox="0 0 100 100">' +
        '<circle cx="50" cy="50" r="40"/></svg>'
      )
      new Group(
        clip,
        Path.rectangle({
          point: [0, 0],
          size: [100, 100],
          fillColor: 'blue'
        })
      ).clipped = true
      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer, null, {
        tolerance: 1e-2
      })
    })

    test('Export SVG shadows (#1003)', assert => {
      // A background, so the exported bounds include the shadows:
      Path.rectangle({
        point: [0, 0],
        size: [200, 100],
        fillColor: 'white'
      })
      Path.rectangle({
        point: [20, 20],
        size: [40, 40],
        fillColor: 'red',
        strokeColor: 'blue',
        strokeWidth: 6,
        shadowColor: new Color(0, 0, 0, 0.6),
        shadowBlur: 8,
        shadowOffset: [10, 10]
      })
      const shape = Shape.circle({
        center: [130, 40],
        radius: 20,
        fillColor: 'green',
        shadowColor: 'black',
        shadowOffset: [0, 12]
      })
      shape.scale(1.5, 1)
      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer, null, {
        tolerance: 1e-2
      })
    })

    test('Export SVG multi-line text (#988)', assert => {
      const text = new PointText({
        point: [20, 40],
        content: 'Paper.js\n\nSVG text',
        fontFamily: 'sans-serif',
        fontSize: 20,
        lineHeight: '30px',
        fillColor: 'black'
      })
      text.rotate(30)
      const svg = paper.project.exportSvg({
        bounds: 'content',
        asString: true
      })
      compareSvg(assert.async(), svg, paper.project.activeLayer, null, {
        tolerance: 1e-2
      })
    })
  }

  test('Export and import SVG shadows (#1003)', () => {
    let path = Path.rectangle({
      point: [20, 20],
      size: [40, 40],
      fillColor: 'red',
      strokeColor: 'blue',
      strokeWidth: 4,
      shadowColor: new Color(0, 1, 0, 0.6),
      shadowBlur: 6,
      shadowOffset: [8, -4]
    })
    let node = paper.project.exportSvg()
    const filter = node.querySelector('filter')

    const primitives = Array.from(filter.childNodes, child => child.nodeName)

    function get(selector, name) {
      return filter.querySelector(selector).getAttribute(name)
    }
    equals(
      node.querySelector('path').getAttribute('filter'),
      'url(#' + filter.id + ')',
      'filter reference'
    )
    equals(
      primitives,
      [
        'feGaussianBlur', 'feOffset', 'feFlood', 'feComposite',
        'feComposite'
      ],
      'primitives'
    )
    // Canvas blurs with a standard deviation of half the shadow blur:
    equals(get('feGaussianBlur', 'stdDeviation'), '3', 'stdDeviation')
    equals(
      [get('feOffset', 'dx'), get('feOffset', 'dy')],
      ['8', '-4'],
      'offset'
    )
    equals(
      [get('feFlood', 'flood-color'), get('feFlood', 'flood-opacity')],
      ['#00ff00', '0.6'],
      'color'
    )
    // The region covers the stroke bounds from 18 to 62, moved by the offset,
    // and three standard deviations around them, from 9 to 79 and 5 to 71,
    // in percent of the bounds of the path from 20 to 60, as Illustrator
    // drops items with fractions:
    equals(
      ['x', 'y', 'width', 'height'].map(name => filter.getAttribute(name)),
      ['-27.5%', '-37.5%', '175%', '165%'],
      'region'
    )
    path.remove()

    let imported = paper.project.importSvg(node)[0].getItem({ class: Path })
    equals(imported.shadowColor, new Color(0, 1, 0, 0.6), 'imported color')
    equals(imported.shadowBlur, 6, 'imported blur')
    equals(imported.shadowOffset, new Point(8, -4), 'imported offset')
    paper.project.clear()

    // Without a blur, as SVG 1.1 renders a blur of 0 as nothing:
    path = Path.rectangle({
      point: [20, 20],
      size: [40, 40],
      fillColor: 'red',
      shadowColor: 'black',
      shadowOffset: [5, 5]
    })
    node = paper.project.exportSvg()
    equals(node.querySelector('feGaussianBlur'), null, 'no blur')
    equals(
      node.querySelector('feOffset').getAttribute('in'),
      'SourceAlpha',
      'offset of the alpha'
    )
    path.remove()
    imported = paper.project.importSvg(node)[0].getItem({ class: Path })
    equals(imported.shadowBlur, 0, 'imported without a blur')
    equals(imported.shadowOffset, new Point(5, 5), 'imported offset')
    paper.project.clear()

    // Horizontal lines have no height, which neither a relative region nor
    // Illustrator handles, so their shadow is left out:
    Path.line({
      from: [20, 20],
      to: [60, 20],
      strokeColor: 'black',
      strokeWidth: 2,
      shadowColor: 'black',
      shadowOffset: [0, 5]
    })
    node = paper.project.exportSvg()
    equals(
      [
        node.querySelector('filter'),
        node.querySelector('path').getAttribute('filter')
      ],
      [null, null],
      'no shadow on a line'
    )
    paper.project.activeLayer.removeChildren()

    // Strings break the lines around the definitions, as Illustrator ignores
    // filters otherwise:
    Path.rectangle({
      point: [20, 20],
      size: [40, 40],
      fillColor: 'red',
      shadowColor: 'black',
      shadowOffset: [5, 5]
    })
    equals(
      /<defs>\n<filter [^]*<\/filter>\n<\/defs>\n/.test(
        paper.project.exportSvg({ asString: true })
      ),
      true,
      'line breaks'
    )
    paper.project.activeLayer.removeChildren()

    // Groups don't draw shadows, only their children:
    new Group({
      children: [Path.circle({ center: [50, 50], radius: 10 })],
      fillColor: 'red',
      shadowColor: 'black',
      shadowOffset: [5, 5]
    })
    node = paper.project.exportSvg()
    equals(node.querySelectorAll('filter').length, 1, 'one filter')
    equals(
      node.querySelector('g g').getAttribute('filter'),
      null,
      'no filter on the group'
    )
    paper.project.activeLayer.removeChildren()

    // Other filters are left alone:
    imported = paper.project.importSvg(
      '<svg xmlns="http://www.w3.org/2000/svg">' +
      '<filter id="other"><feGaussianBlur stdDeviation="2"/></filter>' +
      '<rect width="10" height="10" filter="url(#other)"/></svg>'
    )
    equals(imported.lastChild.shadowColor, null, 'other filters')
    paper.project.activeLayer.removeChildren()
  })

  test('Import SVG shadows from CSS drop-shadow() (#1003)', () => {
    function importShadow(filter) {
      const item = paper.project.importSvg(
        '<svg xmlns="http://www.w3.org/2000/svg">' +
        '<rect width="10" height="10" style="filter: ' +
        filter +
        '"/></svg>'
      ).lastChild
      paper.project.activeLayer.removeChildren()
      return [item.shadowColor, item.shadowBlur, item.shadowOffset]
    }
    // Browsers put the color first, CSS allows it last too:
    equals(
      importShadow('drop-shadow(rgba(0, 0, 0, 0.5) 3px 4px 2px)'),
      [new Color(0, 0, 0, 0.5), 2, new Point(3, 4)],
      'color first'
    )
    equals(
      importShadow('drop-shadow(3px -4px 2px #ff0000)'),
      [new Color(1, 0, 0), 2, new Point(3, -4)],
      'color last'
    )
    equals(
      importShadow('drop-shadow(3px 4px)'),
      [new Color(0, 0, 0), 0, new Point(3, 4)],
      'without blur and color'
    )
    equals(importShadow('blur(2px)')[0], null, 'other filters')
  })

  test(`Export SVG opacity and blend modes, which aren't inherited`, () => {
    const path = Path.rectangle({
        point: [10, 10],
        size: [20, 20],
        fillColor: 'red',
        opacity: 0.5,
        blendMode: 'multiply'
      }),
      group = new Group({
        children: [
          path,
          Path.circle({ center: [50, 50], radius: 10 })
        ],
        opacity: 0.5,
        blendMode: 'multiply'
      }),
      node = paper.project.exportSvg(),
      paths = node.querySelectorAll('path'),
      nodes = [node.querySelector('g g'), paths[0], paths[1]]
    function getStyles(node) {
      return [node.getAttribute('opacity'), node.getAttribute('style')]
    }
    // The path keeps the same values as its group, as they multiply:
    equals(
      getStyles(nodes[0]),
      ['0.5', 'mix-blend-mode: multiply'],
      'group'
    )
    equals(getStyles(nodes[1]), ['0.5', 'mix-blend-mode: multiply'], 'path')
    // The defaults aren't written, also not where the group differs:
    equals(getStyles(nodes[2]), [null, null], 'defaults')
    equals(getStyles(node.querySelector('g')), [null, null], 'layer')
    group.remove()
  })

  test(`Export and import SVG blend modes that CSS doesn't have (#1296)`, () => {
    function roundTrip(blendMode) {
      const path = Path.rectangle({
        point: [10, 10],
        size: [20, 20],
        fillColor: 'red',
        blendMode
      })
      const node = path.exportSvg()
      path.remove()
      const imported = paper.project.importSvg(node)
      return { node, blendMode: imported.blendMode }
    }
    // CSS blend modes stay in the style, where other viewers render them:
    let res = roundTrip('multiply')
    equals(
      /mix-blend-mode: multiply/.test(res.node.getAttribute('style')),
      true,
      'multiply: style'
    )
    equals(res.blendMode, 'multiply', 'multiply: imported')
    // Paper.js's own modes go into an attribute that only Paper.js reads:
    ;['destination-out', 'add', 'negation'].forEach(blendMode => {
      res = roundTrip(blendMode)
      equals(
        res.node.getAttribute('data-paper-blend-mode'),
        blendMode,
        blendMode + ': attribute'
      )
      equals(
        /mix-blend-mode/.test(res.node.getAttribute('style') || ''),
        false,
        blendMode + ': not in the style'
      )
      equals(res.blendMode, blendMode, blendMode + ': imported')
    })
  })

  test('Export and import SVG paint-order (#1731)', () => {
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      fillColor: 'red',
      strokeColor: 'blue',
      paintOrder: 'stroke'
    })
    const node = path.exportSvg()
    path.remove()
    equals(node.getAttribute('paint-order'), 'stroke', 'exported')
    equals(paper.project.importSvg(node).paintOrder, 'stroke', 'imported')
    // Only the order of the fill and the stroke is imported, without markers:
    ;[
      ['stroke fill markers', 'stroke'],
      ['markers stroke', 'stroke'],
      ['fill', 'fill'],
      ['markers', 'fill'],
      ['normal', 'fill']
    ].forEach(([value, paintOrder]) => {
      const imported = paper.project.importSvg(
        createSvg('rect', { 'width': 10, 'height': 10, 'paint-order': value })
      )
      equals(imported.paintOrder, paintOrder, value)
    })
  })

  test('Export and import SVG of nested layers (#483)', () => {
    // Layers nest in groups, as the scene graph allows:
    const layer = new Layer({ name: 'outer' })
    new Group({ name: 'group' }).addChild(
      new Layer({
        name: 'inner',
        children: [Path.rectangle([10, 10], [20, 20])]
      })
    )
    const node = layer.exportSvg()
    layer.remove()
    const imported = paper.project.importSvg(node)
    equals(() => imported instanceof Layer, true)
    equals(() => imported.name, 'outer')
    equals(() => imported.parent === null, true)
    equals(() => paper.project.layers.includes(imported), true)
    const group = imported.firstChild
    equals(() => group.className, 'Group')
    equals(() => group.name, 'group')
    equals(() => group.firstChild.className, 'Layer')
    equals(() => group.firstChild.name, 'inner')
  })

  test('Export and import SVG of a project with layers', () => {
    const { project } = paper
    new Layer({ name: 'first' })
    Path.rectangle([10, 10], [20, 20])
    new Layer({ name: 'second' })
    Path.circle([50, 50], 10)
    const svg = project.exportSvg({ asString: true })
    project.clear()
    const layers = project.importSvg(svg)
    equals(() => layers.every(layer => layer instanceof Layer), true)
    equals(() => layers.map(layer => layer.name), ['first', 'second'])
    equals(() => project.layers.length, 2)
    equals(() => project.layers[0] === layers[0], true)
    equals(() => project.layers[1] === layers[1], true)
    // The clip of the root's viewBox isn't imported:
    equals(() => layers[0].children.length, 1)
    equals(() => layers[0].firstChild.bounds, new Rectangle(10, 10, 20, 20))
    equals(() => layers[1].firstChild.bounds, new Rectangle(40, 40, 20, 20))
  })

  test('Import SVG of a project with content beside its layers', () => {
    const { project } = paper
    const layers = project.importSvg(
      '<svg xmlns="http://www.w3.org/2000/svg">' +
      '<g data-paper-layer="" id="first"><rect width="10" height="10"/></g>' +
      '<circle cx="50" cy="50" r="10"/>' +
      '<g data-paper-layer="" id="second"><rect width="20" height="20"/></g>' +
      '<rect x="30" width="5" height="5"/>' +
      '</svg>'
    )
    // The content beside the layers comes first, in a layer of its own:
    equals(() => layers.every(layer => layer instanceof Layer), true)
    equals(() => layers.map(layer => layer.name), [null, 'first', 'second'])
    equals(() => layers[0].children.length, 2)
    equals(() => layers[0].children.every(item => item instanceof Shape), true)
    equals(() => project.layers.length, 3)
    equals(() => project.layers[0] === layers[0], true)
  })

  test('Import SVG of a project with layers and a viewBox', () => {
    const layers = paper.project.importSvg(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" ' +
      'viewBox="50 50 100 100">' +
      '<g data-paper-layer=""><rect x="50" y="50" width="10" height="10"/></g>' +
      '</svg>'
    )
    equals(() => layers.length, 1)
    equals(() => layers[0].bounds, new Rectangle(0, 0, 20, 20))
  })

  test('Export and import SVG of a project with layers in a transformed view', () => {
    const { project, view } = paper
    new Layer({ name: 'first' })
    Path.rectangle([10, 10], [20, 20])
    new Layer({ name: 'second' })
    Path.circle([50, 50], 10)
    view.zoom = 2
    view.center = [40, 40]
    // The export wraps the layers in a group with the view's transformation:
    const svg = project.exportSvg({ asString: true })
    const matrix = view.matrix.clone()
    view.zoom = 1
    project.clear()
    const layers = project.importSvg(svg)
    equals(() => layers.every(layer => layer instanceof Layer), true)
    equals(() => layers.map(layer => layer.name), ['first', 'second'])
    equals(() => project.layers.length, 2)
    // The layers take on the view's transformation, as the SVG draws them:
    equals(
      () => layers[0].bounds,
      matrix._transformBounds(new Rectangle(10, 10, 20, 20))
    )
  })

  test('Import SVG of a project with layers without inserting', () => {
    const { project } = paper
    const count = project.layers.length
    const layers = project.importSvg(
      '<svg xmlns="http://www.w3.org/2000/svg">' +
      '<g data-paper-layer="" id="first"><rect width="10" height="10"/></g>' +
      '</svg>',
      { insert: false }
    )
    equals(() => layers.map(layer => layer.name), ['first'])
    equals(() => layers[0].isInserted(), false)
    equals(() => project.layers.length, count)
  })

  test('Export SVG text with start, end and justify justifications', () => {
    const text = new PointText({
      point: [10, 20],
      content: 'One'
    })
    text.justification = 'justify'
    equals(text.exportSvg().getAttribute('text-anchor'), 'start', 'justify')
    text.justification = 'end'
    equals(text.exportSvg().getAttribute('text-anchor'), 'end', 'end')
    text.justification = 'start'
    equals(text.exportSvg().getAttribute('text-anchor'), 'start', 'start')
    const imported = paper.project.importSvg(
      '<svg xmlns="http://www.w3.org/2000/svg"><text text-anchor="end">' +
      'One</text></svg>'
    )
    equals(imported.lastChild.justification, 'right', 'imported as before')
  })

  test('Export SVG single-line text where its indents and last line place it', () => {
    const text = new PointText({
      point: [100, 50],
      content: 'One',
      indentStart: 20
    })
    equals(+text.exportSvg().getAttribute('x'), 120, 'indented')
    text.indentStart = 0
    text.justification = 'justify'
    text.justificationLast = 'center'
    equals(
      +text.exportSvg().getAttribute('x'),
      text.bounds.x,
      'centered last line'
    )
  })

  test('Export SVG right-to-left text anchored by its side', () => {
    const text = new PointText({
      point: [10, 20],
      content: 'One',
      direction: 'rtl'
    })
    equals(text.exportSvg().getAttribute('text-anchor'), 'end', 'start')
    text.justification = 'left'
    equals(text.exportSvg().getAttribute('text-anchor'), 'start', 'left')
    text.content = 'One\nTwo'
    text.justification = 'start'
    text.paragraphs[1].justification = 'end'
    equals(
      Array.from(text.exportSvg().childNodes, child =>
        child.getAttribute('text-anchor')
      ),
      ['end', 'start'],
      'lines with mixed justifications'
    )
  })

  test('Export SVG text with mixed styles', () => {
    function getSpans(node) {
      return Array.from(node.childNodes, child => [
        child.textContent,
        child.getAttribute('font-size'),
        child.getAttribute('text-anchor')
      ])
    }

    const text = new PointText({
      point: [10, 20],
      content: 'Hello world'
    })
    text.getRange(6, 11).fontSize = 20
    // Runs of mixed styles in their own <tspan>, the shared ones on <text>:
    let node = text.exportSvg()
    equals(node.getAttribute('font-size'), null, 'not on the text')
    equals(
      getSpans(node),
      [['Hello ', '12', null], ['world', '20', null]],
      'one line'
    )
    text.content = 'One\nTwo'
    text.paragraphs[1].justification = 'right'
    node = text.exportSvg()
    equals(
      getSpans(node),
      [['One', null, 'start'], ['Two', null, 'end']],
      'lines with mixed justifications'
    )
    equals(node.lastChild.getAttribute('x'), '10', 'anchored at the point')
  })

  test('Export and import SVG area text', () => {
    const text = new AreaText(new Rectangle(10, 20, 100, 200))
    text.content = 'Text in an area breaks into lines that fit it.'
    text.justification = 'right'
    const node = text.exportSvg(),
      { lines } = text
    equals(node.childNodes.length, lines.length, 'a <tspan> per line')
    equals(
      Array.from(node.childNodes, (child, i) => {
        const isClose = (value, expected) => Math.abs(+value - expected) < 0.001
        return (
          isClose(
            child.getAttribute('y'),
            lines[i].baseline.point.y
          ) &&
          child.getAttribute('text-anchor') === 'start' &&
          isClose(
            child.firstChild.getAttribute('x'),
            lines[i].bounds.left
          )
        )
      }).every(placed => placed),
      true,
      'each at its baseline, its pieces where they start'
    )
    const imported = paper.project.importSvg(
      text.exportSvg({ asString: true })
    )
    equals(
      imported.content,
      lines.map(line => line.content.trim()).join('\n'),
      'imported as point text, line by line'
    )
  })

  test('Export SVG text on a path', () => {
    const text = new PathText(Path.line([0, 0], [0, 200]))
    text.content = 'Down'
    const node = text.exportSvg(),
      letters = node.firstChild.childNodes
    equals(letters.length, 4, 'a <tspan> per letter')
    equals(letters[0].getAttribute('rotate'), '90', 'turned with the path')
    equals(letters[0].getAttribute('x'), '0', 'on it')
  })

  test(`Strokes that don't scale export as vector-effect`, () => {
    const items = [
      Path.line({ from: [0, 0], to: [10, 0] }),
      Shape.circle({ center: [0, 0], radius: 5 }),
      new Group()
    ]
    equals(
      items.map(item => {
        item.set({ strokeColor: 'black', strokeScaling: false })
        return item.exportSvg().getAttribute('vector-effect')
      }),
      ['non-scaling-stroke', 'non-scaling-stroke', null]
    )
  })

  test('Export SVG symbol keeps opacity, blendMode and text styles', () => {
    const group = new Group({
      children: [Path.circle({ center: [0, 0], radius: 10, fillColor: 'red' })],
      opacity: 0.5,
      blendMode: 'multiply'
    })
    const text = new PointText({
      point: [0, 20],
      content: 'Hi',
      fontFamily: 'Georgia',
      fontSize: 18,
      fillColor: 'blue'
    })
    const symbol = new SymbolDefinition(new Group([group, text]))
    symbol.place([50, 50])
    const svg = paper.project.exportSvg()
    const symGroup = svg.querySelector('symbol g g')
    equals(symGroup.getAttribute('opacity'), '0.5')
    equals(symGroup.getAttribute('style'), 'mix-blend-mode: multiply')
    const symText = svg.querySelector('symbol text')
    equals(symText.getAttribute('font-family'), 'Georgia')
    equals(symText.getAttribute('font-size'), '18')
    equals(symText.getAttribute('fill'), '#0000ff')
  })

  test('Export SVG of aligned strokes, clipped', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      fillColor: 'blue',
      strokeColor: 'red',
      strokeWidth: 4,
      strokeAlignment: 'inside'
    })
    // exportSvg() wraps the node in <svg> with the definitions of the clips:
    const getNode = () => path.exportSvg().lastChild
    let node = getNode()
    equals(node.getAttribute('stroke-width'), '8', 'inside: twice as wide')
    equals(node.hasAttribute('clip-path'), true, 'inside: clipped')
    // A clip to the outside would hide the fill too:
    path.strokeAlignment = 'outside'
    node = getNode()
    equals(node.nodeName, 'g', 'outside: grouped with the fill')
    const [fill, stroke] = node.children
    equals(fill.getAttribute('stroke'), 'none', 'outside: fill')
    equals(stroke.getAttribute('fill'), 'none', 'outside: stroke')
    equals(stroke.hasAttribute('clip-path'), true, 'outside: clipped')
    // paintOrder: 'stroke' places the stroke element before the fill element:
    path.paintOrder = 'stroke'
    const [strokeFirst, fillSecond] = getNode().children
    equals(
      strokeFirst.getAttribute('fill'),
      'none',
      'outside stroke-first: stroke'
    )
    equals(
      fillSecond.getAttribute('stroke'),
      'none',
      'outside stroke-first: fill'
    )
    path.paintOrder = 'fill'
    // Paper.js restores the items, shapes too:
    const circle = Shape.circle({
      center: [10, 10],
      radius: 10,
      fillColor: 'blue',
      strokeColor: 'red',
      strokeAlignment: 'inside'
    })
    for (const item of [path, circle]) {
      const svg = item.exportSvg({ asString: true, matchShapes: true })
      // In the <svg> element with the definitions:
      const copy = paper.project.importSvg(svg).firstChild
      equals(copy.exportJson(), item.exportJson(), item.className)
    }
  })

  test('Export SVG as string with and without a document', () => {
    Path.rectangle({
      point: [10, 10],
      size: [30, 20],
      fillColor: {
        gradient: { stops: ['red', 'blue'] },
        origin: [10, 10],
        destination: [40, 30]
      },
      strokeColor: 'black',
      strokeWidth: 2,
      strokeAlignment: 'outside',
      shadowColor: 'rgba(0, 0, 0, 0.5)',
      shadowBlur: 4,
      data: { text: '"<&>"' }
    })
    const symbol = new SymbolDefinition(
      Path.circle({ center: [0, 0], radius: 5, fillColor: 'green' })
    )
    symbol.place([60, 20])
    symbol.place([80, 20])
    new PointText({ point: [10, 50], content: 'A < B & "C"\nD > E' })
    const svg = paper.project.exportSvg({ asString: true })
    equals(svg.includes('</filter>\n'), true, 'line break after filters')
    equals(svg.includes('xlink:href="#symbol-1"'), true, 'xlink references')
    equals(svg.includes('>A &lt; B &amp; "C"<'), true, 'escaped content')
    // Workers have no document:
    setEnvironment(null)
    try {
      equals(paper.project.exportSvg({ asString: true }), svg)
    } finally {
      setEnvironment(window)
    }
  })

  test('Export SVG with processNode changing and replacing nodes', () => {
    const circle = Path.circle({ center: [20, 20], radius: 10 })
    const options = {
      processNode({ node }) {
        node.attributes['data-custom'] = 'kept'
        return { tag: 'g', attributes: { id: 'wrap' }, children: [node] }
      }
    }
    const node = circle.exportSvg(options)
    equals(node.getAttribute('id'), 'wrap')
    equals(node.firstChild.getAttribute('data-custom'), 'kept')
    equals(
      /^<g [^>]*id="wrap"[^>]*><path [^>]*data-custom="kept"/.test(
        circle.exportSvg({ ...options, asString: true })
      ),
      true
    )
  })
})
