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
  Matrix,
  Path,
  Point,
  PointText,
  Rectangle,
  Segment,
  Shape,
  SymbolDefinition,
  SymbolItem
} from 'paper'
import { equals, test } from '../helpers.js'

describe('Item Bounds', () => {
  test('item.bounds caching', () => {
    const circle = Path.circle(new Point(100, 100), 50)
    const rectangle = Path.rectangle(
      new Point(75, 75),
      new Point(175, 175)
    )
    const group = new Group([circle, rectangle])
    equals(group.bounds, new Rectangle(50, 50, 125, 125), 'group.bounds')
    rectangle.remove()
    equals(() => group.children.length, 1)
    equals(
      group.bounds,
      new Rectangle(50, 50, 100, 100),
      'group.bounds without rectangle'
    )
    group.addChild(rectangle)
    equals(() => group.children.length, 2)
    equals(
      group.bounds,
      new Rectangle(50, 50, 125, 125),
      'group.bounds with rectangle'
    )
    circle.remove()
    equals(() => group.children.length, 1)
    equals(
      group.bounds,
      new Rectangle(75, 75, 100, 100),
      'group.bounds without circle'
    )
    group.addChild(circle)
    equals(() => group.children.length, 2)
    equals(
      group.bounds,
      new Rectangle(50, 50, 125, 125),
      'group.bounds with circle'
    )
  })

  test('group.bounds when group contains empty group', () => {
    const group = new Group()
    const rectangle = Path.rectangle(
      new Point(75, 75),
      new Point(175, 175)
    )
    group.addChild(rectangle)
    equals(
      group.bounds,
      new Rectangle(75, 75, 100, 100),
      'group.bounds without empty group'
    )
    group.addChild(new Group())
    equals(
      group.bounds,
      new Rectangle(75, 75, 100, 100),
      'group.bounds with empty group'
    )
  })

  test('group.bounds and position after children were modified', () => {
    const group = new Group()
    const rectangle = Path.rectangle(
      new Point(100, 100),
      new Point(200, 200)
    )
    group.addChild(rectangle)
    equals(
      group.bounds,
      new Rectangle(100, 100, 100, 100),
      'group.bounds before change'
    )
    equals(
      group.position,
      new Point(150, 150),
      'group.position before change'
    )
    rectangle.firstSegment.point = [0, 0]
    equals(
      group.bounds,
      new Rectangle(0, 0, 200, 200),
      'group.bounds after change'
    )
    equals(
      group.position,
      new Point(100, 100),
      'group.position after change'
    )
  })

  test('group.bounds when containing empty path first', () => {
    const group = new Group()
    const path = new Path()
    group.addChild(path)
    equals(
      group.bounds,
      new Rectangle(0, 0, 0, 0),
      'group.bounds with empty path'
    )
    path.moveTo([75, 75])
    path.lineTo([175, 175])
    equals(
      group.bounds,
      new Rectangle(75, 75, 100, 100),
      'group.bounds after adding segments to path'
    )
  })

  test('handleBounds of empty paths', () => {
    const path = new Path()
    equals(
      path.handleBounds,
      new Rectangle(0, 0, 0, 0),
      'path.handleBounds'
    )
    const compoundPath = new CompoundPath({ children: [new Path()] })
    equals(
      compoundPath.handleBounds,
      new Rectangle(0, 0, 0, 0),
      'compoundPath.handleBounds'
    )
    // Empty children don't contribute to the handle bounds of their group:
    const group = new Group([
      new Path(),
      Path.rectangle(new Point(75, 75), new Point(175, 175))
    ])
    equals(
      group.handleBounds,
      new Rectangle(75, 75, 100, 100),
      'group.handleBounds'
    )
  })

  test('path.bounds when contained in a transformed group', () => {
    const path = new Path([10, 10], [60, 60])
    const group = new Group([path])
    equals(
      path.bounds,
      new Rectangle(10, 10, 50, 50),
      'path.bounds before group translation'
    )
    group.translate(100, 100)
    equals(
      path.bounds,
      new Rectangle(110, 110, 50, 50),
      'path.bounds after group translation'
    )
  })

  test('path.strokeBounds when its stroke color changes', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      strokeWidth: 10
    })
    equals(path.strokeBounds, new Rectangle(0, 0, 10, 10), 'without color')
    path.strokeColor = 'black'
    equals(path.strokeBounds, new Rectangle(-5, -5, 20, 20), 'with color')
    path.strokeColor = null
    equals(path.strokeBounds, new Rectangle(0, 0, 10, 10), 'removed')
  })

  test('shape.strokeBounds when scaled without strokeScaling', () => {
    const shape = Shape.rectangle({
      point: [5, 5],
      size: [20, 20],
      strokeScaling: false,
      strokeColor: 'black',
      strokeWidth: 10
    })
    equals(
      shape.strokeBounds,
      new Rectangle(0, 0, 30, 30),
      'shape.strokeBounds before scaling'
    )
    shape.scale(2, 2, [5, 5])
    equals(
      shape.strokeBounds,
      new Rectangle(0, 0, 50, 50),
      'shape.strokeBounds after scaling'
    )
    shape.strokeScaling = true
    equals(
      shape.strokeBounds,
      new Rectangle(-5, -5, 60, 60),
      'shape.strokeBounds after enabling strokeScaling'
    )
  })

  test('text.bounds', () => {
    const text = new PointText({
      fontFamily: 'Arial, Helvetica',
      fontSize: 14,
      fillColor: 'black',
      point: [50, 100],
      content: 'Hello World!'
    })
    equals(
      text.bounds,
      new Rectangle(50, 87.4, 76.25, 16.8),
      'text.bounds',
      { tolerance: 1.0 }
    )
  })

  test('path.bounds', () => {
    const path = new Path([
      new Segment(
        new Point(121, 334),
        new Point(-19, 38),
        new Point(30.7666015625, -61.53369140625)
      ),
      new Segment(
        new Point(248, 320),
        new Point(-42, -74),
        new Point(42, 74)
      ),
      new Segment(
        new Point(205, 420.94482421875),
        new Point(66.7890625, -12.72802734375),
        new Point(-79, 15.05517578125)
      )
    ])
    // Test both closed and open paths, as the bounds for them differ
    path.closed = false
    equals(
      path.bounds,
      new Rectangle(121, 275.068, 149.49305, 145.87682),
      'open path.bounds'
    )
    equals(
      path.position,
      new Point(195.74653, 348.00641),
      'open path.position'
    )

    // Test both closed and open paths, as the bounds for them differ
    path.closed = true
    equals(
      path.bounds,
      new Rectangle(114.82725, 275.068, 155.6658, 148.12773),
      'closed path.bounds'
    )
    equals(
      path.position,
      new Point(192.66015, 349.13186),
      'closed path.position'
    )

    // Scale the path by 0.5 and check bounds
    path.scale(0.5)
    equals(
      path.bounds,
      new Rectangle(153.7437, 312.09993, 77.8329, 74.06386),
      'scaled path.bounds'
    )

    // Move the path to another position and check bounds
    path.position = [100, 100]
    equals(
      path.bounds,
      new Rectangle(61.08355, 62.96807, 77.8329, 74.06386),
      'moved path.bounds'
    )

    // Set new bounds and check segment list as result of resizing / positioning
    path.bounds = { x: 100, y: 100, width: 200, height: 200 }
    equals(
      path.segments.toString(),
      '{ point: { x: 107.93077, y: 179.56917 }, handleIn: { x: -24.41127, y: 51.30707 }, handleOut: { x: 39.52904, y: -83.08194 } },{ point: { x: 271.10084, y: 160.66656 }, handleIn: { x: -53.96176, y: -99.91377 }, handleOut: { x: 53.96176, y: 99.91377 } },{ point: { x: 215.85428, y: 296.96086 }, handleIn: { x: 85.81084, y: -17.18521 }, handleOut: { x: -101.49949, y: 20.32729 } }',
      'resized path.segments'
    )

    // Now rotate by 40 degrees and test bounds and segments again.
    path.rotate(40)
    equals(
      path.bounds,
      new Rectangle(92.38102, 106.78972, 191.48071, 203.66876),
      'rotated path.bounds'
    )

    equals(
      path.segments.toString(),
      '{ point: { x: 142.60356, y: 125.16811 }, handleIn: { x: -51.67967, y: 23.61224 }, handleOut: { x: 83.68504, y: -38.23568 } },{ point: { x: 279.74945, y: 215.57158 }, handleIn: { x: 22.88623, y: -111.22434 }, handleOut: { x: -22.88623, y: 111.22434 } },{ point: { x: 149.81984, y: 284.46726 }, handleIn: { x: 76.78135, y: 41.99351 }, handleOut: { x: -90.81925, y: -49.67101 } }',
      'roated path.segments'
    )
  })

  test('path.strokeBounds on path without stroke', () => {
    const path = new Path([
      new Segment(
        new Point(121, 334),
        new Point(-19, 38),
        new Point(30.7666015625, -61.53369140625)
      ),
      new Segment(
        new Point(248, 320),
        new Point(-42, -74),
        new Point(42, 74)
      ),
      new Segment(
        new Point(205, 420.94482421875),
        new Point(66.7890625, -12.72802734375),
        new Point(-79, 15.05517578125)
      )
    ])
    equals(
      path.strokeBounds,
      new Rectangle(121, 275.068, 149.49305, 145.87682)
    )
  })

  test('path.strokeBounds on path with single segment and stroke color', () => {
    const path = new Path([
      new Segment(
        new Point(121, 334),
        new Point(-19, 38),
        new Point(30.7666015625, -61.53369140625)
      )
    ])
    path.strokeColor = 'black'
    equals(path.strokeBounds, new Rectangle(121, 334, 0, 0))
  })

  test('path.strokeBounds on closed path with single segment and stroke color', () => {
    const path = new Path([
      new Segment(
        new Point(121, 334),
        new Point(19, 38),
        new Point(30.7666015625, -61.53369140625)
      )
    ])
    path.strokeColor = 'black'
    path.closed = true
    equals(
      path.strokeBounds,
      new Rectangle(120.44098, 312.88324, 19.97544, 30.53977)
    )
  })

  test('path.strokeBounds with corners and miter limit', () => {
    const path = new Path({
      pathData: 'M47,385c120,-100 120,-100 400,-40c-280,140 -280,140 -400,40z',
      strokeWidth: 5,
      strokeJoin: 'miter',
      strokeColor: 'black'
    })
    equals(
      path.strokeBounds,
      new Rectangle(43.09488, 301.5525, 411.3977, 156.57543)
    )
  })

  test('path.bounds & path.strokeBounds with stroke styles', () => {
    function makePath() {
      const path = new Path()
      path.moveTo(200, 50)
      path.lineTo(230, 100)
      path.lineTo(250, 50)
      path.lineTo(280, 110)
      path.arcTo([250, 20], false)
      path.rotate(-5)
      path.strokeWidth = 30
      path.miterLimit = 3
      return path
    }

    let path = makePath()
    path.strokeColor = 'black'
    path.strokeCap = 'butt'
    path.strokeJoin = 'round'
    equals(
      path.bounds,
      new Rectangle(199.01325, 16.78419, 113.50622, 90.96766),
      'butt/round path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(186.87242, 1.78419, 140.64705, 120.96766),
      'butt/round path.strokeBounds'
    )

    path = makePath().translate(150, 0)
    path.strokeColor = 'black'
    path.strokeCap = 'butt'
    path.strokeJoin = 'bevel'
    equals(
      path.bounds,
      new Rectangle(349.01325, 16.78419, 113.50622, 90.96766),
      'butt/bevel path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(336.87242, 1.78419, 140.64705, 119.73034),
      'butt/bevel path.strokeBounds'
    )

    path = makePath().translate(300, 0)
    path.strokeColor = 'black'
    path.strokeCap = 'butt'
    path.strokeJoin = 'miter'
    equals(
      path.bounds,
      new Rectangle(499.01325, 16.78419, 113.50622, 90.96766),
      'butt/miter path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(486.87242, 1.78419, 140.64705, 133.64882),
      'butt/miter path.strokeBounds'
    )

    path = makePath().translate(0, 150)
    path.strokeColor = 'black'
    path.strokeCap = 'square'
    path.strokeJoin = 'round'
    equals(
      path.bounds,
      new Rectangle(199.01325, 166.78419, 113.50622, 90.96766),
      'square/round path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(178.06332, 151.78419, 149.45615, 120.96766),
      'square/strokeBounds path.bounds'
    )

    path = makePath().translate(150, 150)
    path.strokeColor = 'black'
    path.strokeCap = 'square'
    path.strokeJoin = 'bevel'
    equals(
      path.bounds,
      new Rectangle(349.01325, 166.78419, 113.50622, 90.96766),
      'square/bevel path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(328.06332, 151.78419, 149.45615, 119.73034),
      'square/bevel path.strokeBounds'
    )

    path = makePath().translate(300, 150)
    path.strokeColor = 'black'
    path.strokeCap = 'square'
    path.strokeJoin = 'miter'
    equals(
      path.bounds,
      new Rectangle(499.01325, 166.78419, 113.50622, 90.96766),
      'square/miter path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(478.06332, 151.78419, 149.45615, 133.64882),
      'square/miter path.strokeBounds'
    )

    path = makePath().translate(0, 300)
    path.strokeColor = 'black'
    path.strokeCap = 'round'
    path.strokeJoin = 'round'
    equals(
      path.bounds,
      new Rectangle(199.01325, 316.78419, 113.50622, 90.96766),
      'round/round path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(184.01325, 301.78419, 143.50622, 120.96766),
      'round/round path.strokeBounds'
    )

    path = makePath().translate(150, 300)
    path.strokeColor = 'black'
    path.strokeCap = 'round'
    path.strokeJoin = 'bevel'
    equals(
      path.bounds,
      new Rectangle(349.01325, 316.78419, 113.50622, 90.96766),
      'round/bevel path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(334.01325, 301.78419, 143.50622, 119.73034),
      'round/bevel path.strokeBounds'
    )

    path = makePath().translate(300, 300)
    path.strokeColor = 'black'
    path.strokeCap = 'round'
    path.strokeJoin = 'miter'
    equals(
      path.bounds,
      new Rectangle(499.01325, 316.78419, 113.50622, 90.96766),
      'round/miter path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(484.01325, 301.78419, 143.50622, 133.64882),
      'round/miter path.strokeBounds'
    )
  })

  test('path.strokeBounds with rectangles', () => {
    const path = paper.Path.rectangle({
      point: [100, 100],
      size: [100, 100],
      strokeWidth: 50,
      strokeColor: 'black'
    })
    equals(
      path.strokeBounds,
      new Rectangle(75, 75, 150, 150),
      'path.strokeBounds'
    )
  })

  test('path.strokeBounds without strokeScaling and zoomed view', () => {
    const path = Path.circle({
      center: [0, 0],
      radius: 100,
      strokeColor: 'black',
      strokeWidth: 15,
      strokeScaling: false
    })

    paper.view.zoom = 2

    equals(
      path.strokeBounds,
      new Rectangle(-103.75, -103.75, 207.5, 207.5),
      'path.strokeBounds with zoomed view'
    )

    paper.view.zoom = 1

    equals(
      path.strokeBounds,
      new Rectangle(-107.5, -107.5, 215, 215),
      'path.strokeBounds without zoomed view'
    )
  })

  test('group.strokeBounds without strokeScaling and zoomed view', () => {
    // Groups keep their stroke bounds, except those that depend on the view:
    const group = new Group([
      Path.circle({
        center: [0, 0],
        radius: 100,
        strokeColor: 'black',
        strokeWidth: 15,
        strokeScaling: false
      }),
      Path.circle({
        center: [0, 0],
        radius: 50,
        strokeColor: 'black',
        strokeWidth: 15
      })
    ])
    equals(
      group.strokeBounds,
      new Rectangle(-107.5, -107.5, 215, 215),
      'group.strokeBounds without zoomed view'
    )
    paper.view.zoom = 2
    equals(
      group.strokeBounds,
      new Rectangle(-103.75, -103.75, 207.5, 207.5),
      'group.strokeBounds with zoomed view'
    )
    paper.view.zoom = 1
    // Hidden, the path leaves the group's bounds to the other, which scale:
    group.firstChild.visible = false
    equals(
      group.strokeBounds,
      new Rectangle(-57.5, -57.5, 115, 115),
      'group.strokeBounds with the path hidden'
    )
    group.firstChild.visible = true
    paper.view.zoom = 2
    equals(
      group.strokeBounds,
      new Rectangle(-103.75, -103.75, 207.5, 207.5),
      'group.strokeBounds with the path shown again'
    )
    paper.view.zoom = 1
  })

  test('Items keep their bounds when their siblings change', () => {
    // Count the calculations of the bounds through a subclass:
    let count = 0
    class CountedPath extends Path {
      _getBounds(matrix, options) {
        count++
        return super._getBounds(matrix, options)
      }
    }
    const path = new CountedPath({
      segments: [[0, 0], [100, 50]],
      strokeColor: 'black'
    })
    const sibling = Path.circle({ center: [200, 200], radius: 50 })
    const group = new Group([path, sibling])
    const bounds = new Rectangle(0, 0, 100, 50)
    equals(path.bounds, bounds, 'path.bounds')
    equals(count, 1, 'calculated once')
    sibling.translate(10, 10)
    sibling.strokeWidth = 10
    equals(path.bounds, bounds, 'path.bounds after the sibling changed')
    equals(count, 1, 'not calculated again')
    // The bounds of the group follow the sibling, with those of the path
    // still kept:
    equals(group.bounds, new Rectangle(0, 0, 260, 260), 'group.bounds')
    equals(count, 1, 'not calculated again for the group')
    path.translate(10, 10)
    path.segments[0].point = [0, 0]
    equals(path.bounds, new Rectangle(0, 0, 110, 60), 'path.bounds changed')
    equals(count, 2, 'calculated again after its own change')
    equals(group.bounds, new Rectangle(0, 0, 260, 260), 'group.bounds after')
  })

  test('shape.strokeBounds without strokeScaling and zoomed view', () => {
    const path = Shape.circle({
      center: [0, 0],
      radius: 100,
      strokeColor: 'black',
      strokeWidth: 15,
      strokeScaling: false
    })

    paper.view.zoom = 2

    equals(
      path.strokeBounds,
      new Rectangle(-103.75, -103.75, 207.5, 207.5),
      'path.strokeBounds with zoomed view'
    )

    paper.view.zoom = 1

    equals(
      path.strokeBounds,
      new Rectangle(-107.5, -107.5, 215, 215),
      'path.strokeBounds without zoomed view'
    )
  })

  test('path.bounds', () => {
    const path = new Path([
      new Segment(
        new Point(121, 334),
        new Point(-19, 38),
        new Point(30.7666015625, -61.53369140625)
      ),
      new Segment(
        new Point(248, 320),
        new Point(-42, -74),
        new Point(42, 74)
      ),
      new Segment(
        new Point(205, 420.94482421875),
        new Point(66.7890625, -12.72802734375),
        new Point(-79, 15.05517578125)
      )
    ])
    // Test both closed and open paths, as the bounds for them differ
    path.closed = false
    equals(
      path.bounds,
      new Rectangle(121, 275.068, 149.49305, 145.87682),
      'open path.bounds'
    )
    equals(
      path.position,
      new Point(195.74653, 348.00641),
      'open path.position'
    )

    // Test both closed and open paths, as the bounds for them differ
    path.closed = true
    equals(
      path.bounds,
      new Rectangle(114.82725, 275.068, 155.6658, 148.12773),
      'closed path.bounds'
    )
    equals(
      path.position,
      new Point(192.66015, 349.13186),
      'closed path.position'
    )

    // Scale the path by 0.5 and check bounds
    path.scale(0.5)
    equals(
      path.bounds,
      new Rectangle(153.7437, 312.09993, 77.8329, 74.06386),
      'scaled path.bounds'
    )

    // Move the path to another position and check bounds
    path.position = [100, 100]
    equals(
      path.bounds,
      new Rectangle(61.08355, 62.96807, 77.8329, 74.06386),
      'moved path.bounds'
    )

    // Set new bounds and check segment list as result of resizing / positioning
    path.bounds = { x: 100, y: 100, width: 200, height: 200 }
    equals(
      path.segments.toString(),
      '{ point: { x: 107.93077, y: 179.56917 }, handleIn: { x: -24.41127, y: 51.30707 }, handleOut: { x: 39.52904, y: -83.08194 } },{ point: { x: 271.10084, y: 160.66656 }, handleIn: { x: -53.96176, y: -99.91377 }, handleOut: { x: 53.96176, y: 99.91377 } },{ point: { x: 215.85428, y: 296.96086 }, handleIn: { x: 85.81084, y: -17.18521 }, handleOut: { x: -101.49949, y: 20.32729 } }',
      'resized path.segments'
    )

    // Now rotate by 40 degrees and test bounds and segments again.
    path.rotate(40)
    equals(
      path.bounds,
      new Rectangle(92.38102, 106.78972, 191.48071, 203.66876),
      'rotated path.bounds'
    )

    equals(
      path.segments.toString(),
      '{ point: { x: 142.60356, y: 125.16811 }, handleIn: { x: -51.67967, y: 23.61224 }, handleOut: { x: 83.68504, y: -38.23568 } },{ point: { x: 279.74945, y: 215.57158 }, handleIn: { x: 22.88623, y: -111.22434 }, handleOut: { x: -22.88623, y: 111.22434 } },{ point: { x: 149.81984, y: 284.46726 }, handleIn: { x: 76.78135, y: 41.99351 }, handleOut: { x: -90.81925, y: -49.67101 } }',
      'roated path.segments'
    )
  })

  test('path.strokeBounds on path without stroke', () => {
    const path = new Path([
      new Segment(
        new Point(121, 334),
        new Point(-19, 38),
        new Point(30.7666015625, -61.53369140625)
      ),
      new Segment(
        new Point(248, 320),
        new Point(-42, -74),
        new Point(42, 74)
      ),
      new Segment(
        new Point(205, 420.94482421875),
        new Point(66.7890625, -12.72802734375),
        new Point(-79, 15.05517578125)
      )
    ])
    equals(
      path.strokeBounds,
      new Rectangle(121, 275.068, 149.49305, 145.87682)
    )
  })

  test('path.strokeBounds on path with single segment and stroke color', () => {
    const path = new Path([
      new Segment(
        new Point(121, 334),
        new Point(-19, 38),
        new Point(30.7666015625, -61.53369140625)
      )
    ])
    path.strokeColor = 'black'
    equals(path.strokeBounds, new Rectangle(121, 334, 0, 0))
  })

  test('path.strokeBounds on closed path with single segment and stroke color', () => {
    const path = new Path([
      new Segment(
        new Point(121, 334),
        new Point(19, 38),
        new Point(30.7666015625, -61.53369140625)
      )
    ])
    path.strokeColor = 'black'
    path.closed = true
    equals(
      path.strokeBounds,
      new Rectangle(120.44098, 312.88324, 19.97544, 30.53977)
    )
  })

  test('path.strokeBounds with corners and miter limit', () => {
    const path = new Path({
      pathData: 'M47,385c120,-100 120,-100 400,-40c-280,140 -280,140 -400,40z',
      strokeWidth: 5,
      strokeJoin: 'miter',
      strokeColor: 'black'
    })
    equals(
      path.strokeBounds,
      new Rectangle(43.09488, 301.5525, 411.3977, 156.57543)
    )
  })

  test('path.bounds & path.strokeBounds with stroke styles', () => {
    function makePath() {
      const path = new Path()
      path.moveTo(200, 50)
      path.lineTo(230, 100)
      path.lineTo(250, 50)
      path.lineTo(280, 110)
      path.arcTo([250, 20], false)
      path.rotate(-5)
      path.strokeWidth = 30
      path.miterLimit = 3
      return path
    }

    let path = makePath()
    path.fullySelected = true
    path.strokeColor = 'black'
    path.strokeCap = 'butt'
    path.strokeJoin = 'round'
    equals(
      path.bounds,
      new Rectangle(199.01325, 16.78419, 113.50622, 90.96766),
      'butt/round path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(186.87242, 1.78419, 140.64705, 120.96766),
      'butt/round path.strokeBounds'
    )

    path = makePath().translate(150, 0)
    path.strokeColor = 'black'
    path.strokeCap = 'butt'
    path.strokeJoin = 'bevel'
    equals(
      path.bounds,
      new Rectangle(349.01325, 16.78419, 113.50622, 90.96766),
      'butt/bevel path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(336.87242, 1.78419, 140.64705, 119.73034),
      'butt/bevel path.strokeBounds'
    )

    path = makePath().translate(300, 0)
    path.strokeColor = 'black'
    path.strokeCap = 'butt'
    path.strokeJoin = 'miter'
    equals(
      path.bounds,
      new Rectangle(499.01325, 16.78419, 113.50622, 90.96766),
      'butt/miter path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(486.87242, 1.78419, 140.64705, 133.64882),
      'butt/miter path.strokeBounds'
    )

    path = makePath().translate(0, 150)
    path.strokeColor = 'black'
    path.strokeCap = 'square'
    path.strokeJoin = 'round'
    equals(
      path.bounds,
      new Rectangle(199.01325, 166.78419, 113.50622, 90.96766),
      'square/round path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(178.06332, 151.78419, 149.45615, 120.96766),
      'square/strokeBounds path.bounds'
    )

    path = makePath().translate(150, 150)
    path.strokeColor = 'black'
    path.strokeCap = 'square'
    path.strokeJoin = 'bevel'
    equals(
      path.bounds,
      new Rectangle(349.01325, 166.78419, 113.50622, 90.96766),
      'square/bevel path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(328.06332, 151.78419, 149.45615, 119.73034),
      'square/bevel path.strokeBounds'
    )

    path = makePath().translate(300, 150)
    path.strokeColor = 'black'
    path.strokeCap = 'square'
    path.strokeJoin = 'miter'
    equals(
      path.bounds,
      new Rectangle(499.01325, 166.78419, 113.50622, 90.96766),
      'square/miter path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(478.06332, 151.78419, 149.45615, 133.64882),
      'square/miter path.strokeBounds'
    )

    path = makePath().translate(0, 300)
    path.strokeColor = 'black'
    path.strokeCap = 'round'
    path.strokeJoin = 'round'
    equals(
      path.bounds,
      new Rectangle(199.01325, 316.78419, 113.50622, 90.96766),
      'round/round path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(184.01325, 301.78419, 143.50622, 120.96766),
      'round/round path.strokeBounds'
    )

    path = makePath().translate(150, 300)
    path.strokeColor = 'black'
    path.strokeCap = 'round'
    path.strokeJoin = 'bevel'
    equals(
      path.bounds,
      new Rectangle(349.01325, 316.78419, 113.50622, 90.96766),
      'round/bevel path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(334.01325, 301.78419, 143.50622, 119.73034),
      'round/bevel path.strokeBounds'
    )

    path = makePath().translate(300, 300)
    path.strokeColor = 'black'
    path.strokeCap = 'round'
    path.strokeJoin = 'miter'
    equals(
      path.bounds,
      new Rectangle(499.01325, 316.78419, 113.50622, 90.96766),
      'round/miter path.bounds'
    )
    equals(
      path.strokeBounds,
      new Rectangle(484.01325, 301.78419, 143.50622, 133.64882),
      'round/miter path.strokeBounds'
    )
  })

  test('path.strokeBounds with rectangles', () => {
    const path = paper.Path.rectangle({
      point: [100, 100],
      size: [100, 100],
      strokeWidth: 50,
      strokeColor: 'black'
    })
    equals(
      path.strokeBounds,
      new Rectangle(75, 75, 150, 150),
      'path.strokeBounds'
    )
  })

  test('path.strokeBounds without strokeScaling and zoomed view', () => {
    const path = Path.circle({
      center: [0, 0],
      radius: 100,
      strokeColor: 'black',
      strokeWidth: 20,
      strokeScaling: false,
      applyMatrix: false
    })

    paper.view.zoom = 2

    equals(
      path.strokeBounds,
      new Rectangle(-105, -105, 210, 210),
      'path.strokeBounds with zoomed view'
    )

    paper.view.zoom = 1

    equals(
      path.strokeBounds,
      new Rectangle(-110, -110, 220, 220),
      'path.strokeBounds without zoomed view'
    )

    path.scale(0.5, 1)

    paper.view.zoom = 2

    // Internal stroke bounds need to apply stroke deformation with
    // strokeScaling:
    equals(
      path.getBounds({ internal: true, stroke: true }),
      new Rectangle(-110, -105, 220, 210),
      'path.getBounds({ internal: true, stroke: true })' +
      ' with path.applyMatrix = false, path.scale(0.5, 1);'
    )

    path.applyMatrix = true

    equals(
      path.getBounds({ internal: true, stroke: true }),
      new Rectangle(-55, -105, 110, 210),
      'path.getBounds({ internal: true, stroke: true })' +
      ' with path.applyMatrix = true, path.scale(0.5, 1);'
    )
  })

  test('shape.strokeBounds without strokeScaling and zoomed view', () => {
    const shape = Shape.circle({
      center: [0, 0],
      radius: 100,
      strokeColor: 'black',
      strokeWidth: 20,
      strokeScaling: false
    })

    paper.view.zoom = 2

    equals(
      shape.strokeBounds,
      new Rectangle(-105, -105, 210, 210),
      'shape.strokeBounds with zoomed view'
    )

    paper.view.zoom = 1

    equals(
      shape.strokeBounds,
      new Rectangle(-110, -110, 220, 220),
      'shape.strokeBounds without zoomed view'
    )

    shape.scale(0.5, 1)

    paper.view.zoom = 2

    // Internal stroke bounds need to apply stroke deformation with
    // strokeScaling:
    equals(
      shape.getBounds({ internal: true, stroke: true }),
      new Rectangle(-110, -105, 220, 210),
      'shape.getBounds({ internal: true, stroke: true })' +
      ' with shape.scale(0.5, 1);'
    )
  })

  test('path.internalBounds', () => {
    // To test for a strange strokeBounds regression caused by commit
    // 1ac8e46d55643f663e439d2cb5d05a40fc68d011

    const path = Path.circle({
      center: [0, 0],
      radius: 100
    })

    equals(
      path.internalBounds,
      new Rectangle(-100, -100, 200, 200),
      'path.internalBounds'
    )

    path.rotate(45)

    equals(
      path.internalBounds,
      new Rectangle(-100, -100, 200, 200),
      'path.internalBounds'
    )
  })

  test('compoundPath.strokeBounds', () => {
    // #1021:
    const data = {
      pathData: 'M150 0 L75 200 L225 200 Z',
      fillColor: 'blue',
      strokeColor: 'red',
      strokeWidth: 20
    }
    const path = new Path(data)
    const compoundPath = new CompoundPath(data)
    const bounds = new Rectangle(75, 0, 150, 200)
    const strokeBounds = new Rectangle(
      60.57,
      -28.48001,
      178.86001,
      238.48001
    )
    equals(() => compoundPath.bounds, bounds)
    equals(() => compoundPath.strokeBounds, strokeBounds)
    equals(() => path.bounds, bounds)
    equals(() => path.strokeBounds, strokeBounds)
  })

  test('path.strokeBounds with applyMatrix disabled', () => {
    const path = Path.rectangle({
      applyMatrix: true,
      point: [10, 10],
      size: [20, 20],
      strokeScaling: true,
      strokeColor: 'red',
      strokeWidth: 10
    })
    equals(
      path.strokeBounds,
      new Rectangle(5, 5, 30, 30),
      'path.strokeBounds, applyMatrix enabled'
    )
    path.applyMatrix = false
    equals(
      path.strokeBounds,
      new Rectangle(5, 5, 30, 30),
      'path.strokeBounds, applyMatrix disabled'
    )
    path.scale([4, 2], [0, 0])
    let expected = new Rectangle(20, 10, 120, 60)
    equals(
      path.strokeBounds,
      expected,
      'path.strokeBounds after scaling, applyMatrix disabled'
    )
    function testHitResult() {
      // Hit-testing needs to handle applyMatrix disabled with stroke scaling,
      // even when hit-testing on "distorted" stroke joins:
      let hitResult = path.hitTest(expected.topLeft)
      equals(() => hitResult && hitResult.type === 'stroke', true)
      equals(() => hitResult && hitResult.item === path, true)
      // Test a little bit outside the bounds, and the stroke hit-test on the
      // join should return null:
      hitResult = path.hitTest(expected.topLeft.subtract(1e-3))
      equals(() => hitResult == null, true)
    }
    testHitResult()
    // Applying the matrix scales the stroke by the mean of the two factors,
    // as one width can't be wider on two sides:
    path.applyMatrix = true
    equals(path.strokeWidth, 20 * Math.SQRT2)
    const half = 10 * Math.SQRT2
    expected = new Rectangle(40 - half, 20 - half, 80 + 2 * half, 40 + 2 * half)
    equals(
      path.strokeBounds,
      expected,
      'path.strokeBounds after scaling, applyMatrix enabled'
    )
    testHitResult()
  })

  test('path.strokeBounds with applyMatrix enabled', () => {
    const path = Path.rectangle({
      applyMatrix: false,
      point: [10, 10],
      size: [20, 20],
      strokeScaling: true,
      strokeColor: 'red',
      strokeWidth: 10
    })
    path.scale([4, 2], [0, 0])
    equals(
      path.strokeBounds,
      new Rectangle(20, 10, 120, 60),
      'path.strokeBounds after scaling, applyMatrix disabled'
    )
    // Applying the matrix scales the stroke by the mean of the two factors:
    path.applyMatrix = true
    const half = 10 * Math.SQRT2
    equals(
      path.strokeBounds,
      new Rectangle(40 - half, 20 - half, 80 + 2 * half, 40 + 2 * half),
      'path.strokeBounds after scaling, applyMatrix enabled'
    )
  })

  test('symbolItem.bounds with strokeScaling disabled', () => {
    const path = Path.rectangle({
      center: [0, 0],
      size: [20, 20],
      strokeWidth: 10,
      strokeColor: 'red',
      strokeScaling: false
    })
    const symbol = new SymbolDefinition(path)
    const placed = symbol.place([100, 100])
    equals(placed.bounds, new Rectangle(85, 85, 30, 30), 'placed.bounds')
    placed.scale(4, 2)
    equals(
      placed.bounds,
      new Rectangle(55, 75, 90, 50),
      'placed.bounds after scaling'
    )
    path.strokeScaling = true
    equals(
      placed.bounds,
      new Rectangle(40, 70, 120, 60),
      'placed.bounds after scaling, strokeScaling enabled'
    )
  })

  test('item.visible and item.parents.bounds (#1248)', () => {
    const item = Path.rectangle({
      point: [0, 0],
      size: [50, 100],
      visible: false
    })
    equals(item.bounds, new Rectangle(0, 0, 50, 100), 'item.bounds')
    equals(
      item.parent.bounds,
      new Rectangle(0, 0, 0, 0),
      'item.parent.bounds with item.visible = false'
    )
    item.visible = true
    equals(
      item.parent.bounds,
      item.bounds,
      'item.parent.bounds with item.visible = true'
    )
  })

  test('group.internalBounds with child and child.applyMatrix = false (#1250)', () => {
    const item1 = Shape.rectangle({
      point: [100, 100],
      size: [200, 200]
    })
    const item2 = Path.rectangle({
      point: [0, 0],
      size: [100, 100]
    })
    const group = new Group([item1, item2])
    equals(item1.bounds, new Rectangle(100, 100, 200, 200), 'item.bounds')
    equals(
      group.internalBounds,
      new Rectangle(0, 0, 300, 300),
      'group.internalBounds before scaling item1'
    )
    item1.scale(0.5)
    equals(
      group.internalBounds,
      new Rectangle(0, 0, 250, 250),
      'group.internalBounds after scaling item1'
    )
  })

  test('item._globalMatrix on item after empty symbol (#1561)', () => {
    const symbol = new SymbolItem(new Path())
    symbol.opacity = 0.5
    symbol.skew(10)
    const item = Path.circle(new Point(0, 0), 10)
    paper.view.update()
    equals(item._globalMatrix, new Matrix())
  })

  test('path.strokeBounds of open, circular arc (#1817)', () => {
    const circle = new Path({
      pathData: 'M8,16c0,-4.4 3.6,-8 8,-8c4.4,0 8,3.6 8,8',
      strokeWidth: 8,
      strokeColor: 'red'
    })
    equals(
      circle.strokeBounds,
      new Rectangle(4, 4, 24, 12),
      'circle.strokeBounds'
    )
  })

  test('path.strokeBounds applies stroke padding properly (#1824)', () => {
    const ellipse = Path.ellipse({
      point: [100, 100],
      size: [50, 80],
      strokeWidth: 32,
      strokeColor: 'red'
    })

    ellipse.rotate(50)
    equals(
      ellipse.strokeBounds,
      new Rectangle(74.39306, 91.93799, 101.21388, 96.12403),
      'ellipse.strokeBounds'
    )
  })

  test('shape.bounds of rotated ellipses and circles (#1826)', () => {
    // Half the bounds of an ellipse with radii [100, 50] rotated by 30°:
    // [sqrt((cos(30°) * 100)² + (sin(30°) * 50)²),
    //  sqrt((sin(30°) * 100)² + (cos(30°) * 50)²)] = [sqrt(8125), sqrt(4375)]
    const ellipse = Shape.ellipse({
        center: [200, 200],
        radius: [100, 50],
        strokeColor: 'black',
        strokeWidth: 10
      }),
      width = Math.sqrt(8125),
      height = Math.sqrt(4375)
    ellipse.rotate(30)
    equals(
      ellipse.bounds,
      new Rectangle(200 - width, 200 - height, 2 * width, 2 * height),
      'ellipse.bounds'
    )
    // The stroke of an ellipse adds half its width all around:
    equals(
      ellipse.strokeBounds,
      new Rectangle(
        195 - width,
        195 - height,
        2 * width + 10,
        2 * height + 10
      ),
      'ellipse.strokeBounds'
    )

    // A rotated circle keeps its bounds:
    const circle = Shape.circle({
      center: [200, 200],
      radius: 50,
      strokeColor: 'black',
      strokeWidth: 10
    })
    circle.rotate(45)
    equals(
      circle.bounds,
      new Rectangle(150, 150, 100, 100),
      'circle.bounds'
    )
    equals(
      circle.strokeBounds,
      new Rectangle(145, 145, 110, 110),
      'circle.strokeBounds'
    )

    // Scaled and rotated, the same as the equivalent path, within the
    // precision of its Bézier approximation of the ellipse:
    function createCircle(ctor) {
      return ctor
        .circle({
          center: [200, 200],
          radius: 50,
          applyMatrix: false,
          strokeColor: 'black',
          strokeWidth: 10
        })
        .scale(2, 1)
        .rotate(20)
    }
    const shape = createCircle(Shape),
      path = createCircle(Path)
    equals(shape.bounds, path.bounds, 'shape.bounds', { tolerance: 0.1 })
    equals(shape.strokeBounds, path.strokeBounds, 'shape.strokeBounds', {
      tolerance: 0.1
    })
    // And skewed:
    equals(
      shape.skew(10, 0).bounds,
      path.skew(10, 0).bounds,
      'shape.bounds',
      { tolerance: 0.1 }
    )
  })

  test('item.bounds on lines with applyMatrix disabled (#1794)', () => {
    // The fraction makes the width of the moved bounds differ from the
    // original in the last digit, and thus scale the line:
    const horizontal = new Path({
      segments: [[10.3, 20], [41.1, 20]],
      applyMatrix: false
    })
    horizontal.bounds.center = [50, 50]
    equals(() => horizontal.matrix.isInvertible(), true)
    equals(
      horizontal.localToGlobal(horizontal.firstSegment.point),
      new Point(34.6, 50)
    )
    equals(
      horizontal.localToGlobal(horizontal.lastSegment.point),
      new Point(65.4, 50)
    )
    // A zero height can't be scaled, the line only moves to the new center:
    horizontal.bounds.height = 10
    equals(() => horizontal.matrix.isInvertible(), true)
    equals(horizontal.bounds, new Rectangle(34.6, 55, 30.8, 0))

    // Scaling the length of a vertical line keeps its zero width:
    const vertical = new Path({
      segments: [[20, 10], [20, 40]],
      applyMatrix: false
    })
    vertical.bounds = new Rectangle(50, 30, 0, 40)
    equals(() => vertical.matrix.isInvertible(), true)
    equals(
      vertical.localToGlobal(vertical.firstSegment.point),
      new Point(50, 30)
    )
    equals(
      vertical.localToGlobal(vertical.lastSegment.point),
      new Point(50, 70)
    )
  })

  test('group.bounds with child and group matrices that cancel out (#1457)', () => {
    const path = Path.rectangle({
      point: [100, 0],
      size: [50, 50],
      applyMatrix: false
    })
    path.translate(-100, 0)
    const group = new Group({ children: [path], applyMatrix: false })
    group.translate(100, 0)
    equals(group.bounds, new Rectangle(100, 0, 50, 50), 'group.bounds')
    equals(path.bounds, new Rectangle(0, 0, 50, 50), 'path.bounds')
    equals(
      group.internalBounds,
      new Rectangle(0, 0, 50, 50),
      'group.internalBounds'
    )
    equals(
      group.bounds,
      new Rectangle(100, 0, 50, 50),
      'group.bounds after getting path.bounds'
    )
    // Matrices that don't cancel out:
    group.translate(50, 0)
    equals(
      group.bounds,
      new Rectangle(150, 0, 50, 50),
      'group.bounds after translating group'
    )
    equals(
      path.bounds,
      new Rectangle(0, 0, 50, 50),
      'path.bounds after translating group'
    )
    // Matrices that cancel out again, getting path.bounds first:
    path.translate(-50, 0)
    equals(
      path.bounds,
      new Rectangle(-50, 0, 50, 50),
      'path.bounds after translating path'
    )
    equals(
      group.bounds,
      new Rectangle(100, 0, 50, 50),
      'group.bounds after translating path'
    )
    // A group with an identity matrix:
    group.translate(-150, 0)
    equals(
      group.bounds,
      new Rectangle(-50, 0, 50, 50),
      'group.bounds with identity matrix'
    )
  })

  test('symbolItem.bounds with item and symbol matrices that cancel out (#1457)', () => {
    const path = Path.rectangle({
      point: [100, 0],
      size: [50, 50],
      applyMatrix: false
    })
    path.translate(-100, 0)
    const symbol = new SymbolItem(new SymbolDefinition(path))
    symbol.translate(100, 0)
    equals(symbol.bounds, new Rectangle(100, 0, 50, 50), 'symbol.bounds')
    equals(path.bounds, new Rectangle(0, 0, 50, 50), 'path.bounds')
  })

  test('path.strokeBounds with applyMatrix disabled and shearing (#2065)', () => {
    // Under the shearing x' = x + y, the stroke circle with radius 10 reaches
    // 10 * sqrt(2) horizontally and 10 vertically, and the corners of the
    // stroke outlines move by their y coordinate horizontally:
    const matrix = new Matrix(1, 0, 1, 1, 0, 0),
      offset = 10 * Math.SQRT2

    function createPath(factory, options) {
      const path = factory(
        Object.assign(
          {
            applyMatrix: false,
            strokeColor: 'red',
            strokeWidth: 20
          },
          options
        )
      )
      path.transform(matrix)
      return path
    }

    function createLine(cap) {
      return createPath(Path.line, {
        from: [0, 0],
        to: [100, 0],
        strokeCap: cap
      })
    }

    function createRectangle(join) {
      return createPath(Path.rectangle, {
        point: [0, 0],
        size: [100, 100],
        strokeJoin: join
      })
    }

    equals(
      createLine('round').strokeBounds,
      new Rectangle(-offset, -10, 100 + 2 * offset, 20),
      'round cap'
    )
    // Corners at (-10, -10), (110, -10), (110, 10), (-10, 10):
    equals(
      createLine('square').strokeBounds,
      new Rectangle(-20, -10, 140, 20),
      'square cap'
    )
    // Corners at (0, -10), (100, -10), (100, 10), (0, 10):
    equals(
      createLine('butt').strokeBounds,
      new Rectangle(-10, -10, 120, 20),
      'butt cap'
    )
    equals(
      createRectangle('round').strokeBounds,
      new Rectangle(-offset, -10, 200 + 2 * offset, 120),
      'round join'
    )
    // Corners at (-10, -10), (110, -10), (110, 110), (-10, 110):
    equals(
      createRectangle('miter').strokeBounds,
      new Rectangle(-20, -10, 240, 120),
      'miter join'
    )
    // Corners at (-10, 0), (0, -10), ..., (110, 100), (100, 110):
    equals(
      createRectangle('bevel').strokeBounds,
      new Rectangle(-10, -10, 220, 120),
      'bevel join'
    )

    // The example from the issue: The stroke outline of a rectangle with miter
    // joins is the rectangle expanded by the stroke radius:
    const path = Path.rectangle({
      point: [200, 200],
      size: [100, 75],
      applyMatrix: false,
      strokeColor: 'red',
      strokeWidth: 20,
      strokeJoin: 'miter'
    })
    path.rotate(60)
    path.scale(4, 1)
    path.rotate(30)
    const outline = Path.rectangle(
      new Rectangle(200, 200, 100, 75)
        .expand(20)
    )
    outline.transform(path.matrix)
    equals(path.strokeBounds, outline.bounds, 'miter join, issue example')
  })

  test('path.strokeBounds with applyMatrix disabled, rotation and mirroring', () => {
    // Rotation and mirroring keep the stroke width, so applying the matrix to
    // the segments gives the same stroke bounds:
    ;['round', 'miter', 'bevel'].forEach(join => {
      function createPath(applyMatrix, mirror) {
        const path = new Path({
          segments: [[0, 0], [100, 0], [50, 30]],
          applyMatrix,
          strokeColor: 'red',
          strokeWidth: 20,
          strokeJoin: join,
          strokeCap: 'square'
        })
        if (mirror) {
          path.scale(-1, 1)
        }
        path.rotate(30)
        return path
      }
      equals(
        createPath(false).strokeBounds,
        createPath(true).strokeBounds,
        join + ' join'
      )
      equals(
        createPath(false, true).strokeBounds,
        createPath(true, true).strokeBounds,
        join + ' join, mirrored'
      )
    })
  })

  test('group.bounds of nested groups after changing a path', () => {
    const path = Path.rectangle([0, 0], [10, 10]),
      inner = new Group([path]),
      middle = new Group([inner]),
      outer = new Group([middle])
    // Get the middle group's bounds first, so the outer group finds them
    // cached:
    equals(middle.bounds, new Rectangle(0, 0, 10, 10), 'middle.bounds')
    equals(outer.bounds, new Rectangle(0, 0, 10, 10), 'outer.bounds')
    path.scale(2)
    equals(
      outer.bounds,
      new Rectangle(-5, -5, 20, 20),
      'outer.bounds after scaling path'
    )
    equals(
      middle.bounds,
      new Rectangle(-5, -5, 20, 20),
      'middle.bounds after scaling path'
    )
    equals(
      inner.bounds,
      new Rectangle(-5, -5, 20, 20),
      'inner.bounds after scaling path'
    )
    // The first segment is the bottom-left corner:
    path.firstSegment.point = [-15, 15]
    equals(
      outer.bounds,
      new Rectangle(-15, -5, 30, 20),
      'outer.bounds after moving a segment'
    )
  })

  test('group.bounds after changing the symbol definition (#940)', () => {
    // The definition's item: Rectangle(-5, -5, 10, 10)
    const definition = new SymbolDefinition(
        Path.rectangle({
          point: [-5, -5],
          size: [10, 10],
          fillColor: 'red',
          strokeColor: 'black',
          strokeWidth: 2
        })
      ),
      placed1 = definition.place([50, 50]),
      placed2 = definition.place([100, 50]),
      inner = new Group([placed2]),
      group = new Group([placed1, inner]),
      layer = group.parent
    equals(group.bounds, new Rectangle(45, 45, 60, 10), 'group.bounds')
    equals(
      group.strokeBounds,
      new Rectangle(44, 44, 62, 12),
      'group.strokeBounds'
    )
    equals(
      group.handleBounds,
      new Rectangle(45, 45, 60, 10),
      'group.handleBounds'
    )
    equals(layer.bounds, new Rectangle(45, 45, 60, 10), 'layer.bounds')
    equals(() => group.hitTest([58, 50], { fill: true }), null)

    // Scaling the definition's item: Rectangle(-10, -10, 20, 20)
    definition.item.scale(2)
    equals(
      group.bounds,
      new Rectangle(40, 40, 70, 20),
      'group.bounds after scaling the definition'
    )
    equals(
      group.strokeBounds,
      new Rectangle(39, 39, 72, 22),
      'group.strokeBounds after scaling the definition'
    )
    equals(
      group.handleBounds,
      new Rectangle(40, 40, 70, 20),
      'group.handleBounds after scaling the definition'
    )
    equals(
      inner.bounds,
      new Rectangle(90, 40, 20, 20),
      'inner.bounds after scaling the definition'
    )
    equals(
      layer.bounds,
      new Rectangle(40, 40, 70, 20),
      'layer.bounds after scaling the definition'
    )
    equals(() => {
      const hit = group.hitTest([58, 50], { fill: true })
      return hit && hit.item === placed1
    }, true)

    // Moving the bottom-right corner: Rectangle(-10, -10, 30, 30)
    definition.item.lastSegment.point = [20, 20]
    equals(
      group.bounds,
      new Rectangle(40, 40, 80, 30),
      'group.bounds after moving a segment of the definition'
    )
    equals(
      layer.bounds,
      new Rectangle(40, 40, 80, 30),
      'layer.bounds after moving a segment of the definition'
    )

    // Replacing the definition's item: Rectangle(-20, -20, 40, 40)
    definition.item = Path.circle({ center: [0, 0], radius: 20 })
    equals(
      group.bounds,
      new Rectangle(30, 30, 90, 40),
      'group.bounds after replacing the definition'
    )
    equals(
      inner.bounds,
      new Rectangle(80, 30, 40, 40),
      'inner.bounds after replacing the definition'
    )
    equals(
      layer.bounds,
      new Rectangle(30, 30, 90, 40),
      'layer.bounds after replacing the definition'
    )
  })

  test('Item.getBounds(items[, options]) (#2252)', () => {
    // Items in different, transformed groups, in project coordinates:
    const path1 = Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        strokeColor: 'black',
        strokeWidth: 2
      }),
      path2 = path1.clone(),
      hidden = Path.rectangle({ point: [500, 500], size: [10, 10] }),
      group1 = new Group({ children: [path1], applyMatrix: false }),
      group2 = new Group({
        children: [path2, hidden],
        applyMatrix: false
      })
    group1.scale(2, [0, 0])
    group2.translate(100, 0)
    hidden.visible = false
    const items = [path1, path2, hidden]
    equals(Item.getBounds(items), new Rectangle(0, 0, 110, 20))
    equals(
      Item.getBounds(items, { stroke: true }),
      new Rectangle(-2, -2, 113, 24),
      'stroke'
    )
    equals(Item.getBounds([]), new Rectangle(), 'no items')
    // The result is a copy, not the item's cached bounds:
    Item.getBounds([path2]).x = 1000
    equals(Item.getBounds([path2]), new Rectangle(100, 0, 10, 10), 'copied')
  })

  test('path.strokeBounds after scaling, when cached before', () => {
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      strokeColor: 'red',
      strokeWidth: 10
    })
    const group = new Group([path])
    equals(
      path.strokeBounds,
      new Rectangle(5, 5, 30, 30),
      'path.strokeBounds'
    )
    equals(
      group.strokeBounds,
      new Rectangle(5, 5, 30, 30),
      'group.strokeBounds'
    )
    // The applied scaling doesn't scale the stroke:
    group.scale([4, 2], [0, 0])
    equals(
      path.strokeBounds,
      new Rectangle(35, 15, 90, 50),
      'path.strokeBounds after scaling'
    )
    equals(
      group.strokeBounds,
      new Rectangle(35, 15, 90, 50),
      'group.strokeBounds after scaling'
    )
    path.bounds = new Rectangle(0, 0, 100, 50)
    equals(
      path.strokeBounds,
      new Rectangle(-5, -5, 110, 60),
      'path.strokeBounds after setting path.bounds'
    )
  })

  test('shape.strokeBounds after scaling, when cached before', () => {
    const shape = Shape.rectangle({
      point: [10, 10],
      size: [20, 20],
      strokeColor: 'red',
      strokeWidth: 10
    })
    equals(
      shape.strokeBounds,
      new Rectangle(5, 5, 30, 30),
      'shape.strokeBounds'
    )
    // The shape's matrix scales the stroke along:
    shape.scale([4, 2], [0, 0])
    equals(
      shape.strokeBounds,
      new Rectangle(20, 10, 120, 60),
      'shape.strokeBounds after scaling'
    )
  })

  test('item.strokeBounds after changing the stroke of items without a parent (#2343)', () => {
    const shape = Shape.rectangle({
      point: [0, 0],
      size: [10, 10],
      strokeColor: 'black',
      strokeWidth: 2,
      insert: false
    })
    equals(
      shape.strokeBounds,
      new Rectangle(-1, -1, 12, 12),
      'shape.strokeBounds'
    )
    shape.strokeWidth = 10
    equals(
      shape.strokeBounds,
      new Rectangle(-5, -5, 20, 20),
      'shape.strokeBounds after changing strokeWidth'
    )

    // Text strokes add half their width all around:
    const text = new PointText({
      content: 'Text',
      strokeColor: 'black',
      strokeWidth: 2,
      insert: false
    })
    const { bounds } = text
    equals(text.strokeBounds, bounds.expand(2), 'text.strokeBounds')
    text.strokeWidth = 10
    equals(
      text.strokeBounds,
      bounds.expand(10),
      'text.strokeBounds after changing strokeWidth'
    )

    const definition = Shape.rectangle({
      center: [0, 0],
      size: [10, 10],
      strokeColor: 'black',
      strokeWidth: 2
    })
    const symbolItem = new SymbolItem(new SymbolDefinition(definition), {
      insert: false
    })
    equals(
      symbolItem.strokeBounds,
      new Rectangle(-6, -6, 12, 12),
      'symbolItem.strokeBounds'
    )
    definition.strokeWidth = 10
    equals(
      symbolItem.strokeBounds,
      new Rectangle(-10, -10, 20, 20),
      'symbolItem.strokeBounds after changing the definition'
    )

    const group = new Group({
      children: [
        Shape.rectangle({
          point: [0, 0],
          size: [10, 10],
          strokeColor: 'black',
          strokeWidth: 2
        })
      ],
      insert: false
    })
    equals(
      group.strokeBounds,
      new Rectangle(-1, -1, 12, 12),
      'group.strokeBounds'
    )
    group.firstChild.strokeWidth = 10
    equals(
      group.strokeBounds,
      new Rectangle(-5, -5, 20, 20),
      'group.strokeBounds after changing the child'
    )
    group.strokeWidth = 4
    equals(
      group.strokeBounds,
      new Rectangle(-2, -2, 14, 14),
      'group.strokeBounds after changing the group'
    )

    // A 45° corner at the origin: its miter reaches 1 / sin(22.5°) along the
    // bisector, to x = -1 - √2, its bevel only to the diagonal's offset:
    const path = new Path({
      segments: [[10, 10], [0, 0], [10, 0]],
      strokeColor: 'black',
      strokeWidth: 2,
      insert: false
    })
    equals(path.strokeBounds.left, -1 - Math.SQRT2, 'path miter')
    path.miterLimit = 2
    equals(
      path.strokeBounds.left,
      -Math.SQRT1_2,
      'path after changing miterLimit'
    )
    path.miterLimit = 10
    path.strokeJoin = 'bevel'
    equals(
      path.strokeBounds.left,
      -Math.SQRT1_2,
      'path after changing strokeJoin'
    )
    path.strokeWidth = 4
    equals(
      path.strokeBounds.left,
      -Math.SQRT2,
      'path after changing strokeWidth'
    )
  })

  test('path.strokeBounds of non-scaling strokes under non-uniform matrices', () => {
    // A non-scaling stroke is drawn around the transformed geometry, so its
    // miters, bevels and square caps follow the transformed angles, as with
    // the same transformation applied to the geometry itself:
    function create(attributes, applyMatrix) {
      return new Path(
        Object.assign(
          {
            strokeColor: 'black',
            strokeWidth: 10,
            strokeScaling: false,
            applyMatrix
          },
          attributes
        )
      )
    }

    const star = Path.star({
        center: [50, 50],
        points: 5,
        radius1: 20,
        radius2: 40
      }).segments,
      line = [[10, 10], [60, 40]]
    ;[
      ['miters', { segments: star, closed: true }],
      ['bevels', { segments: star, closed: true, strokeJoin: 'bevel' }],
      ['square caps', { segments: line, strokeCap: 'square' }]
    ].forEach(entry => {
      const kept = create(entry[1], false),
        baked = create(entry[1], true)
      kept.scale(2.5, 0.6)
      baked.scale(2.5, 0.6)
      equals(kept.strokeBounds, baked.strokeBounds, entry[0])
    })
  })

  test('item.strokeBounds = rect (#1030)', () => {
    // The stroke reaches 5 beyond the bounds on each side, also at the
    // mitered corners:
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      strokeColor: 'black',
      strokeWidth: 10
    })
    path.strokeBounds = new Rectangle(0, 0, 100, 50)
    equals(path.bounds, new Rectangle(5, 5, 90, 40), 'path.bounds')
    equals(
      path.strokeBounds,
      new Rectangle(0, 0, 100, 50),
      'path.strokeBounds'
    )
    // The rectangle returned by strokeBounds is linked to the item:
    path.strokeBounds.width = 50
    equals(
      path.bounds,
      new Rectangle(5, 5, 40, 40),
      'path.bounds after setting strokeBounds.width'
    )
    // Without a stroke, the same as setting bounds:
    const unstroked = Path.rectangle({
      point: [10, 10],
      size: [20, 20]
    })
    unstroked.strokeBounds = new Rectangle(0, 0, 100, 50)
    equals(
      unstroked.bounds,
      new Rectangle(0, 0, 100, 50),
      'unstroked.bounds'
    )
    // The shape's matrix scales its stroke along, by 4 and 2 here:
    const shape = Shape.rectangle({
      point: [10, 10],
      size: [20, 20],
      strokeColor: 'black',
      strokeWidth: 10
    })
    shape.strokeBounds = new Rectangle(0, 0, 120, 60)
    equals(shape.bounds, new Rectangle(20, 10, 80, 40), 'shape.bounds')
    equals(
      shape.strokeBounds,
      new Rectangle(0, 0, 120, 60),
      'shape.strokeBounds'
    )
  })

  test('item.strokeBounds = rect with strokes that change with scaling (#1030)', () => {
    // Under non-uniform scaling, miters, bevels and square caps change with
    // the angles, and items that keep their matrix scale their strokes along:
    function star(attributes) {
      return Path.star(
        Object.assign(
          {
            center: [50, 50],
            points: 5,
            radius1: 20,
            radius2: 40
          },
          attributes
        )
      )
    }

    function rectangle() {
      return Path.rectangle([10, 10], [50, 50])
    }

    const items = {
      'star with miters': star(),
      'star with bevels': star({ strokeJoin: 'bevel' }),
      'star with round joins': star({ strokeJoin: 'round' }),
      'star with a miter limit of 1': star({ miterLimit: 1 }),
      'line with square caps': new Path({
        segments: [[10, 10], [60, 40]],
        strokeCap: 'square'
      }),
      'curve with round caps': new Path({
        segments: [[10, 10], [[60, 40], [-20, 0], [20, 0]], [90, 10]],
        strokeCap: 'round'
      }),
      'rotated rectangle': rectangle().rotate(30),
      'sheared rectangle': rectangle().shear(0.5, 0),
      'path with strokeScaling false': Path.rectangle({
        point: [10, 10],
        size: [50, 50],
        strokeScaling: false
      }),
      'rotated shape': Shape.rectangle({
        point: [10, 10],
        size: [50, 50]
      }).rotate(30),
      'sheared circle shape': Shape.circle({
        center: [50, 50],
        radius: 30
      }).shear(0.5, 0.2),
      'shape with strokeScaling false': Shape.rectangle({
        point: [10, 10],
        size: [50, 50],
        strokeScaling: false
      }),
      'compound path': new CompoundPath([
        Path.circle([30, 30], 20),
        Path.rectangle([40, 40], [30, 30])
      ]),
      'group of paths': new Group([
        Path.rectangle([10, 10], [30, 30]),
        star()
      ]),
      'rotated group that keeps its matrix': new Group({
        children: [Path.rectangle([10, 10], [30, 30]), star()],
        applyMatrix: false
      }).rotate(20),
      'group with a shape': new Group([
        Path.rectangle([10, 10], [30, 30]),
        Shape.circle({ center: [80, 40], radius: 20 })
      ])
    }
    for (const [name, item] of Object.entries(items)) {
      item.strokeColor = 'black'
      item.strokeWidth = 10
      ;[
        new Rectangle(0, 0, 200, 100),
        new Rectangle(-20, 30, 50, 300),
        new Rectangle(0, 0, 1000, 20)
      ].forEach(rect => {
        item.strokeBounds = rect
        equals(item.strokeBounds, rect, name + ', ' + rect)
      })
    }
  })

  test('item.strokeBounds = rect at its limits (#1030)', () => {
    function rectangle() {
      return Path.rectangle({
        point: [10, 10],
        size: [20, 20],
        strokeColor: 'black',
        strokeWidth: 10
      })
    }

    // A rectangle smaller than the stroke itself can't be reached, so the
    // bounds shrink to its center, without collapsing, and the stroke around
    // them is all that remains:
    let path = rectangle()
    path.strokeBounds = new Rectangle(0, 0, 6, 6)
    equals(
      path.bounds,
      new Rectangle(3, 3, 0, 0),
      'smaller than the stroke'
    )
    equals(
      path.strokeBounds,
      new Rectangle(-2, -2, 10, 10),
      'smaller than the stroke: strokeBounds'
    )
    equals(
      () => path.matrix.isInvertible(),
      true,
      'smaller than the stroke: invertible'
    )
    path = rectangle()
    path.strokeBounds = new Rectangle(0, 0, 0, 50)
    equals(path.bounds, new Rectangle(0, 5, 0, 40), 'without width')
    // Dimensions without size can't be scaled, so a horizontal line only fits
    // in width, and is centered in height:
    const line = Path.line({
      from: [10, 10],
      to: [50, 10],
      strokeColor: 'black',
      strokeWidth: 10
    })
    line.strokeBounds = new Rectangle(0, 0, 100, 50)
    equals(line.bounds, new Rectangle(0, 25, 100, 0), 'line.bounds')
    equals(
      line.strokeBounds,
      new Rectangle(0, 20, 100, 10),
      'line.strokeBounds'
    )
    // Empty items have nothing to fit, and are only moved:
    const empty = new Path({ strokeColor: 'black', strokeWidth: 10 })
    empty.strokeBounds = new Rectangle(0, 0, 100, 50)
    equals(empty.bounds, new Rectangle(50, 25, 0, 0), 'empty path')
    const group = new Group()
    group.strokeBounds = new Rectangle(0, 0, 100, 50)
    equals(group.bounds, new Rectangle(50, 25, 0, 0), 'empty group')
    // Strokes many times larger than their item change abruptly with its
    // proportions, but are reached too:
    const star = Path.star({
      center: [50, 50],
      points: 5,
      radius1: 2,
      radius2: 4,
      strokeColor: 'black',
      strokeWidth: 40
    })
    star.strokeBounds = new Rectangle(0, 0, 200, 100)
    equals(star.strokeBounds, new Rectangle(0, 0, 200, 100), 'huge stroke')
    // Negative sizes mirror the item, as with bounds, which moves the first
    // point of this triangle from the top left to the top right, at 5 inside:
    const triangle = new Path({
      segments: [[10, 10], [30, 10], [10, 30]],
      closed: true,
      strokeColor: 'black',
      strokeWidth: 10,
      strokeJoin: 'round'
    })
    triangle.strokeBounds = new Rectangle(100, 0, -100, 50)
    equals(
      triangle.strokeBounds,
      new Rectangle(0, 0, 100, 50),
      'mirrored: strokeBounds'
    )
    equals(
      triangle.firstSegment.point,
      new Point(95, 5),
      'mirrored: first point'
    )
  })

  test('item.previewBounds include shadows', () => {
    // The shadow lies 10 to the right of the square and 5 below it, and
    // blurs 6 beyond it, three standard deviations of half its blur:
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      fillColor: 'red',
      shadowColor: 'black',
      shadowOffset: [10, 5],
      shadowBlur: 4
    })
    equals(path.previewBounds, new Rectangle(10, 9, 36, 32))
    equals(path.strokeBounds, new Rectangle(10, 10, 20, 20), 'without it')
    const group = new Group({ children: [path], applyMatrix: false })
    equals(group.previewBounds, new Rectangle(10, 9, 36, 32), 'in a group')
    path.shadowOffset = [0, 0]
    equals(
      group.previewBounds,
      new Rectangle(4, 4, 32, 32),
      'after changing the shadow'
    )
    // The shadow is cast in the coordinates of the item:
    group.scale(2, [10, 10])
    equals(group.previewBounds, new Rectangle(-2, -2, 64, 64), 'scaled')
  })

  test('item.previewBounds leave out shadows that are not drawn', () => {
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      fillColor: 'red',
      shadowColor: new Color(0, 0),
      shadowOffset: [10, 5],
      shadowBlur: 4
    })
    const rect = new Rectangle(10, 10, 20, 20)
    equals(path.previewBounds, rect, 'with a transparent shadow color')
    path.shadowColor = 'black'
    equals(path.previewBounds, new Rectangle(10, 9, 36, 32), 'with a color')
    path.shadowBlur = 0
    path.shadowOffset = [0, 0]
    equals(path.previewBounds, rect, 'without blur or offset')
  })

  test('item.previewBounds after rotating items with shadows', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [20, 10],
      fillColor: 'red',
      shadowColor: 'black',
      shadowOffset: [10, 0]
    })
    equals(path.previewBounds, new Rectangle(0, 0, 30, 10))
    // The rotation goes into the segments, while the shadow keeps its offset:
    path.rotate(90, [0, 0])
    equals(path.previewBounds, new Rectangle(-10, 0, 20, 20))
  })

  test('item.previewBounds leave out the shadows of clip items', () => {
    const group = new Group({
      children: [
        Path.rectangle({
          point: [0, 0],
          size: [20, 20],
          shadowColor: 'black',
          shadowOffset: [10, 10]
        }),
        Path.circle({ center: [10, 10], radius: 20, fillColor: 'red' })
      ],
      clipped: true
    })
    equals(group.previewBounds, new Rectangle(0, 0, 20, 20))
  })

  test('group.bounds after transforming the group and changing its children', () => {
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      strokeColor: 'black',
      strokeWidth: 2
    })
    const group = new Group({ children: [path], applyMatrix: false })
    equals(group.bounds, new Rectangle(10, 10, 20, 20))
    group.scale(2, [10, 10])
    equals(group.bounds, new Rectangle(10, 10, 40, 40), 'scaled')
    path.firstSegment.point.x -= 20
    equals(group.bounds, new Rectangle(-30, 10, 80, 40), 'changed child')
    // The same as a group that measures them anew:
    path.strokeWidth = 10
    equals(
      group.strokeBounds,
      group.clone({ insert: false }).strokeBounds,
      'changed stroke of child'
    )
  })

  test('shape.strokeBounds without strokeScaling and without a parent', () => {
    const shape = Shape.rectangle({
      point: [5, 5],
      size: [20, 20],
      strokeScaling: false,
      strokeColor: 'black',
      strokeWidth: 10,
      insert: false
    })
    shape.scale(2, 2, [5, 5])
    equals(shape.strokeBounds, new Rectangle(0, 0, 50, 50), 'not inserted')
    paper.project.activeLayer.addChild(shape)
    equals(shape.strokeBounds, new Rectangle(0, 0, 50, 50), 'inserted')
  })

  test('item.strokeBounds with strokeAlignment', () => {
    const style = { strokeColor: 'red', strokeWidth: 4 }
    const items = [
      Path.rectangle({ point: [0, 0], size: [20, 20], ...style }),
      Shape.rectangle({ point: [0, 0], size: [20, 20], ...style }),
      Shape.circle({ center: [10, 10], radius: 10, ...style })
    ]
    for (const item of items) {
      const testBounds = (alignment, rect) => {
        item.strokeAlignment = alignment
        equals(item.strokeBounds, rect, `${item.className} ${alignment}`)
      }
      testBounds('center', new Rectangle(-2, -2, 24, 24))
      testBounds('inside', new Rectangle(0, 0, 20, 20))
      testBounds('outside', new Rectangle(-4, -4, 28, 28))
    }
    // Open paths have no inside, so their strokes stay centred:
    const line = new Path({
      segments: [[0, 0], [20, 0]],
      strokeAlignment: 'outside',
      ...style
    })
    equals(line.strokeBounds, new Rectangle(0, -2, 20, 4), 'open path')
  })
})
