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
  Layer,
  Matrix,
  Path,
  PathItem,
  Point,
  Rectangle,
  Segment,
  Size
} from 'paper'
import { equals, test } from '../helpers.js'

describe('Path', () => {
  test('new Path([]) creates an empty path', () => {
    equals(new Path([]).segments.length, 0)
    equals(
      new Path([10, 20]).segments.length,
      1,
      'an array of numbers is a point'
    )
  })

  test('Path#firstSegment and others are null on an empty path', () => {
    const path = new Path()
    expect(path.firstSegment).toBe(null)
    expect(path.lastSegment).toBe(null)
    expect(path.firstCurve).toBe(null)
    expect(path.lastCurve).toBe(null)
  })

  test('new Path({ x, y, strokeColor })', () => {
    // The segment's keys make the segment, and the rest goes to set():
    const path = new Path({ x: 10, y: 20, strokeColor: 'red', insert: false })
    equals(path.segments.toString(), '{ point: { x: 10, y: 20 } }')
    equals(path.strokeColor, new Color('red'))
    equals(path.parent, null)
  })

  test('new Path({ point, handleIn, handleOut, name })', () => {
    const path = new Path({
      point: [10, 20],
      handleIn: [-5, 0],
      handleOut: [5, 0],
      name: 'curve'
    })
    equals(
      path.segments.toString(),
      '{ point: { x: 10, y: 20 }, handleIn: { x: -5, y: 0 }, handleOut: { x: 5, y: 0 } }'
    )
    equals(path.name, 'curve')
  })

  test('Path#length', () => {
    const path = new Path([
      new Segment(
        [121, 334],
        [-19, 38],
        [30.7666015625, -61.53369140625]
      ),
      new Segment([248, 320], [-42, -74], [42, 74])
    ])

    equals(() => path.length, 172.10112809179614)

    equals(
      () => path.curves[0].getTimeAt(path.length / 4),
      0.2255849553116685
    )
  })

  test('Path#area', () => {
    const rect = Path.rectangle({
      point: [0, 0],
      size: [10, 10]
    })

    equals(() => rect.area, 100)

    const circle = Path.circle({
      center: [0, 0],
      radius: 10
    })

    equals(() => circle.area, Math.PI * 100, null, { tolerance: 0.1 })
  })

  test('Path#equals(path)', () => {
    const path1 = new Path({
      segments: [
        [1, 1],
        [2, 2],
        [3, 3]
      ]
    })

    const path2 = new Path({
      segments: [
        [1, 1],
        [2, 2],
        [3, 3]
      ]
    })

    equals(() => path1.equals(path2), true)

    path2.strokeWidth = path1.strokeWidth

    equals(() => path1.equals(path2), true)

    path1.strokeWidth = path2.strokeWidth

    equals(() => path1.equals(path2), true)

    path1.strokeWidth = path2.strokeWidth = 10

    equals(() => path1.equals(path2), true)
  })

  test('Path#join(path)', () => {
    let path1 = new Path()
    path1.add([0, 0])
    path1.add([10, 0])

    let path2 = new Path()
    path2.add([10, 0])
    path2.add([20, 10])

    path1.join(path2)
    equals(
      path1.segments.toString(),
      '{ point: { x: 0, y: 0 } },{ point: { x: 10, y: 0 } },{ point: { x: 20, y: 10 } }'
    )
    equals(() => paper.project.activeLayer.children.length, 1)

    path1 = new Path()
    path1.add([0, 0])
    path1.add([10, 0])

    path2 = new Path()
    path2.add([20, 10])
    path2.add([10, 0])
    path1.join(path2)
    equals(
      path1.segments.toString(),
      '{ point: { x: 0, y: 0 } },{ point: { x: 10, y: 0 } },{ point: { x: 20, y: 10 } }'
    )

    path1 = new Path()
    path1.add([0, 0])
    path1.add([10, 0])

    path2 = new Path()
    path2.add([30, 10])
    path2.add([40, 0])
    path1.join(path2)
    equals(
      path1.segments.toString(),
      '{ point: { x: 0, y: 0 } },{ point: { x: 10, y: 0 } },{ point: { x: 30, y: 10 } },{ point: { x: 40, y: 0 } }'
    )

    path1 = new Path()
    path1.add([0, 0])
    path1.add([10, 0])
    path1.add([20, 10])

    path2 = new Path()
    path2.add([0, 0])
    path2.add([10, 5])
    path2.add([20, 10])

    path1.join(path2)

    equals(
      path1.segments.toString(),
      '{ point: { x: 0, y: 0 } },{ point: { x: 10, y: 0 } },{ point: { x: 20, y: 10 } },{ point: { x: 10, y: 5 } }'
    )
    equals(() => path1.closed, true)
  })

  test('Path#join(path, tolerance)', () => {
    const path1 = new Path()
    path1.add([0, 0])
    path1.add([10, 0])

    const path2 = new Path()
    path2.add(path1.lastSegment.point.add(1e-14))
    path2.add([20, 10])

    equals(() => path1.clone().join(path2.clone(), 0).segments.length, 4)
    equals(
      () => path1.clone().join(path2.clone(), 1e-12).segments.length,
      3
    )
  })

  test('Path#remove()', () => {
    const path = new Path()
    path.add([0, 0])
    path.add([10, 0])
    path.add([20, 0])
    path.add([30, 0])

    path.removeSegment(0)
    equals(() => path.segments.length, 3)

    path.removeSegment(0)
    equals(() => path.segments.length, 2)

    path.removeSegments(0, 1)
    equals(() => path.segments.length, 1)

    path.remove()

    equals(() => paper.project.activeLayer.children.length, 0)
  })

  test('Path#removeSegments()', () => {
    const path = new Path()
    path.add([0, 0])
    path.add([10, 0])
    path.add([20, 0])
    path.add([30, 0])

    path.removeSegments()
    equals(() => path.segments.length, 0)
  })

  test('Path#removeSegments(from, to) with from > to (#1881)', () => {
    const points = [[0, 0], [10, 0], [20, 10], [20, 20], [10, 30], [0, 20]]

    function getPoints(segments) {
      return segments.map(segment => segment.point.toString())
    }

    function getExpected(indices) {
      return indices.map(index => new Point(points[index]).toString())
    }

    // On closed paths, it wraps around from the end to the beginning:
    let path = new Path({ segments: points, closed: true }),
      removed = path.removeSegments(4, 2)
    equals(getPoints(removed), getExpected([4, 5, 0, 1]), 'removed')
    equals(
      () =>
        removed.every(
          segment => segment.path === null && segment.index === null
        ),
      true
    )
    equals(
      path,
      new Path({
        segments: [points[2], points[3]],
        closed: true
      }),
      'path'
    )
    equals(path.curves.length, 2, 'path.curves.length')
    equals(path.lastCurve.segment2, path.firstSegment, 'closing curve')

    // With to = 0, only the end is removed:
    path = new Path({ segments: points, closed: true })
    removed = path.removeSegments(4, 0)
    equals(getPoints(removed), getExpected([4, 5]), 'to = 0: removed')
    equals(
      getPoints(path.segments),
      getExpected([0, 1, 2, 3]),
      'to = 0: path.segments'
    )

    // On open paths, nothing is removed:
    path = new Path({ segments: points })
    equals(path.removeSegments(4, 2).length, 0, 'open: removed')
    equals(path.segments.length, 6, 'open: path.segments.length')
  })

  test('Is the path deselected after setting a new list of segments?', () => {
    const path = new Path([0, 0])
    path.selected = true
    equals(() => path.selected, true)
    equals(() => paper.project.selectedItems.length, 1)

    path.segments = [[0, 10]]
    equals(() => path.selected, true)
    equals(() => paper.project.selectedItems.length, 1)
  })

  test('Path#segments unlinks the segments it replaces', () => {
    const path = new Path([0, 0], [10, 0], [10, 10])
    const replaced = path.segments[1]
    path.segments = [[0, 10], [20, 10]]
    equals(() => replaced.path, null)
    equals(() => replaced.index, null)
    // Removing the replaced segment leaves the new ones alone:
    replaced.remove()
    equals(() => path.segments.length, 2)
  })

  test('Closing an empty path with curves', () => {
    const path = new Path()
    equals(() => path.curves.length, 0)
    path.closed = true
    equals(() => Object.keys(path.curves).length, 0)
    path.add([0, 0], [10, 0], [10, 10])
    equals(() => path.curves.length, 3)
    equals(() => path.length, 10 + 10 + Math.sqrt(200))
  })

  test('Path#segments set to null empties the path', () => {
    const path = new Path([0, 0], [10, 0], [10, 10])
    path.segments = null
    equals(() => path.segments.length, 0)
  })

  test('PathItem#pathData set to null empties the path', () => {
    const path = new Path([0, 0], [10, 0], [10, 10])
    path.pathData = null
    equals(() => path.segments.length, 0)
  })

  test('Path#segments set to its own segments', () => {
    const path = new Path([0, 0], [10, 0], [10, 10])
    const { segments } = path
    path.segments = segments
    equals(() => path.segments.length, 3)
    equals(() => path.length, 20)
  })

  test('Setting Path#fullySelected=true on an empty path selects nothing', () => {
    const path = new Path()
    path.fullySelected = true
    equals(() => path.fullySelected, false)
    equals(() => path.selected, false)
  })

  test('After removing all segments of a fully selected path, it is no longer selected', () => {
    const path = new Path([10, 20], [30, 40])
    path.fullySelected = true
    equals(() => path.fullySelected, true)
    path.removeSegments()
    equals(() => path.fullySelected, false)
    equals(() => path.selected, false)
  })

  test('A path is selected by its own state or while any segment is', () => {
    const path = new Path([10, 20], [30, 40])
    path.segments[0].selected = true
    equals(() => path.selected, true)
    equals(paper.project.selectedItems, [path])
    path.segments[0].selected = false
    equals(() => path.selected, false)
    equals(paper.project.selectedItems, [])

    path.selected = true
    path.segments[0].selected = true
    path.segments[0].selected = false
    equals(() => path.selected, true)

    path.segments[1].selected = true
    path.selected = false
    equals(() => path.selected, false)
    equals(() => path.segments[1].selected, false)
    equals(paper.project.selectedItems, [])

    path.fullySelected = true
    path.segments[0].selected = false
    path.segments[1].selected = false
    equals(() => path.selected, false)
  })

  test('Path#clone() and bounds.selected keep the segment selection', () => {
    const path = new Path([10, 20], [30, 40])
    path.segments[1].selected = true
    const copy = path.clone()
    equals(() => copy.selected, true)
    equals(() => copy.segments[1].selected, true)
    path.bounds.selected = true
    path.bounds.selected = false
    equals(() => path.segments[1].selected, true)
    copy.segments[1].selected = false
    equals(() => copy.selected, false)
  })

  test('After removing all segments of a selected path, it should still be selected.', () => {
    const path = new Path([10, 20], [30, 40])
    path.selected = true
    path.removeSegments()
    equals(() => path.selected, true)
  })

  test('After simplifying a path using #simplify(), the path should stay fullySelected', () => {
    const path = new Path()
    for (let i = 0; i < 30; i++) {
      path.add([i * 10, 10])
    }
    path.fullySelected = true
    equals(() => path.selected, true)

    path.simplify()

    equals(() => path.selected, true)

    equals(() => path.fullySelected, true)
  })

  test('After cloning a selected item, it should be added to the Project#selectedItems array', () => {
    const path = Path.circle(new Size(80, 50), 35)
    path.selected = true
    path.clone()

    equals(() => paper.project.selectedItems.length, 2)
  })

  test('After simplifying a path using #simplify(), the path should stay selected', () => {
    const path = new Path()
    for (let i = 0; i < 30; i++) {
      path.add([i * 10, i % 2 ? 20 : 40])
    }
    path.selected = true
    path.simplify()
    equals(() => path.selected, true)
  })

  test('Path#simplify(options) with a range', () => {
    const path = new Path()
    for (let i = 0; i < 20; i++) {
      path.add([i * 10, i % 2 ? 0 : 1])
    }
    const points = path.segments.map(segment => segment.point.clone())
    equals(() => path.simplify({ from: 5, to: 14 }), true)
    // The segments outside of the range stay, and the range shrinks:
    equals(() => path.segments.length < 20, true)
    equals(
      () => path.segments.slice(0, 6).map(({ point }) => point),
      points.slice(0, 6)
    )
    equals(
      () => path.segments.slice(-5).map(({ point }) => point),
      points.slice(-5)
    )
    equals(
      () =>
        path.segments.slice(0, 5).every(({ handleOut }) => handleOut.isZero()),
      true
    )
  })

  test('After simplifying a range of a fullySelected path, it should stay fullySelected', () => {
    const path = new Path()
    for (let i = 0; i < 20; i++) {
      path.add([i * 10, i % 2 ? 0 : 1])
    }
    path.fullySelected = true
    path.simplify({ from: 5, to: 14 })
    equals(() => path.fullySelected, true)
  })

  test('Path#simplify(tolerance) is #simplify({ tolerance })', () => {
    const create = () => {
      const path = new Path()
      for (let i = 0; i < 30; i++) {
        path.add([i * 10, Math.sin(i / 3) * 20])
      }
      return path
    }
    const path = create()
    path.simplify(10)
    const other = create()
    other.simplify({ tolerance: 10 })
    equals(() => other.pathData, path.pathData)
  })

  test('Path#simplify(options) with a range wrapping around a closed path', () => {
    const path = new Path({ closed: true })
    for (let i = 0; i < 24; i++) {
      path.add(new Point({ angle: i * 15, length: 100 }))
    }
    const points = path.segments.map(segment => segment.point.clone())
    equals(() => path.simplify({ from: -6, to: 6 }), true)
    equals(() => path.segments.length < 24, true)
    // The segments between the range's ends stay in place:
    equals(
      () => path.segments.slice(0, 11).map(({ point }) => point),
      points.slice(7, 18)
    )
  })

  test('Path#simplify(options) up to a negative index on a closed path', () => {
    const path = new Path({ closed: true })
    for (let i = 0; i < 24; i++) {
      path.add(new Point({ angle: i * 15, length: 100 }))
    }
    equals(() => path.simplify({ from: 0, to: -1 }), true)
    equals(() => path.segments.length < 24, true)
  })

  test('Path#simplify(options) joins curves outside of the range tangentially', () => {
    const path = new Path([
      [[0, 0], null, [50, 0]],
      [[100, 50], [0, -40], null],
      [110, 70],
      [120, 80],
      [130, 90],
      [[200, 100], null, null]
    ])
    path.simplify({ from: 1, to: 5 })
    const { handleIn, handleOut } = path.segments[1]
    equals(() => handleIn, new Point(0, -40))
    equals(() => handleOut.normalize(), new Point(0, 1))
  })

  test('Path#simplify() keeps a single-point closed path', () => {
    const path = new Path({ segments: [[10, 10]], closed: true })
    equals(path.simplify(), true)
    equals(path.segments.length, 1)
    equals(path.firstSegment.point, new Point(10, 10))
  })

  test('Path#getLocationAt() returns null for negative offsets', () => {
    const path = Path.line([0, 0], [100, 0])
    equals(path.getLocationAt(-20), null)
    equals(path.getLocationAt(-200), null)
  })

  test('Path#smooth(options) up to a negative index on a closed path', () => {
    const path = Path.rectangle({ point: [0, 0], size: [100, 100] })
    path.smooth({ type: 'continuous', from: 0, to: -1 })
    equals(() => path.segments[1].handleIn.isZero(), false)
  })

  test('Path#smooth(options) up to the closing curve of a closed path', () => {
    const path = Path.rectangle({ point: [0, 0], size: [100, 100] })
    const { curves } = path
    path.smooth({ type: 'continuous', from: curves[2], to: curves[3] })
    equals(() => path.segments[0].handleIn.isZero(), false)
    equals(() => path.segments[1].handleIn.isZero(), true)
    // A range over all curves smoothes the whole loop:
    const other = Path.rectangle({ point: [0, 0], size: [100, 100] })
    other.smooth({ from: other.firstCurve, to: other.lastCurve })
    equals(other.segments, path.clone().smooth().segments)
  })

  test('Path#smooth(options) with null for the ends of the range', () => {
    const path = Path.rectangle({ point: [0, 0], size: [100, 100] })
    path.smooth({ type: 'continuous', from: null, to: null })
    equals(path.segments, path.clone().smooth({ type: 'continuous' }).segments)
  })

  test('After smoothing a path using #smooth(), the path should stay fullySelected', () => {
    const path = new Path()
    for (let i = 0; i < 30; i++) {
      path.add([i * 10, i % 2 ? 20 : 40])
    }
    path.fullySelected = true
    path.smooth()
    equals(() => path.fullySelected, true)
  })

  test('After smoothing a path using #smooth(), the path should stay selected', () => {
    const path = new Path()
    for (let i = 0; i < 30; i++) {
      path.add([i * 10, i % 2 ? 20 : 40])
    }
    path.selected = true
    path.smooth()
    equals(() => path.selected, true)
  })

  test('After selecting a segment, Path#selected should return true', () => {
    const path = new Path()
    path.add([10, 10])
    path.firstSegment.selected = true
    equals(() => path.selected, true)
  })

  test('Path#reverse()', () => {
    const path = Path.circle([100, 100], 30)
    path.reverse()
    equals(
      path.segments.toString(),
      '{ point: { x: 100, y: 70 }, handleIn: { x: 16.56854, y: 0 }, handleOut: { x: -16.56854, y: 0 } },{ point: { x: 70, y: 100 }, handleIn: { x: 0, y: -16.56854 }, handleOut: { x: 0, y: 16.56854 } },{ point: { x: 100, y: 130 }, handleIn: { x: -16.56854, y: 0 }, handleOut: { x: 16.56854, y: 0 } },{ point: { x: 130, y: 100 }, handleIn: { x: 0, y: 16.56854 }, handleOut: { x: 0, y: -16.56854 } }'
    )
  })

  test('Path#reverse() should adjust segment indices', () => {
    const path = new Path([[0, 0], [10, 10], [20, 20]])
    path.reverse()
    equals(path.segments[0].index, 0)
    equals(path.segments[1].index, 1)
    equals(path.segments[2].index, 2)
  })

  test('Path#fullySelected', () => {
    const path = Path.circle([100, 100], 10)
    path.fullySelected = true
    path.segments[1].selected = false
    equals(() => path.fullySelected, false)
  })

  test('Simplifying a path with three segments of the same position should not throw an error', () => {
    const path = new Path([20, 20], [20, 20], [20, 20])
    path.simplify()
    equals(() => path.segments.length, 1)
  })

  test('Path#interpolate(from, to, factor)', () => {
    const path = new Path(),
      path0 = Path.circle({
        center: [0, 0],
        radius: 10
      }),
      path1 = Path.ellipse({
        center: [10, 20],
        radius: [20, 10]
      }),
      halfway = Path.ellipse({
        center: [5, 10],
        radius: [15, 10]
      })

    path.interpolate(path0, path1, 0)
    equals(path, path0)

    path.interpolate(path0, path1, 1)
    equals(path, path1)

    path.interpolate(path0, path1, 0.5)
    equals(path, halfway)
  })

  //////////////////////////////////////////////////////////////////////////////
  // Path Curves

  test('Path#curves synchronisation', () => {
    let path = new Path()

    path.add(new Point(100, 100))
    equals(
      path.segments.toString(),
      '{ point: { x: 100, y: 100 } }',
      'path.segments: path.add(new Point(100, 100));'
    )
    equals(
      path.curves.toString(),
      '',
      'path.curves: path.add(new Point(100, 100));'
    )
    path.insert(0, new Point(0, 100))
    equals(
      path.segments.toString(),
      '{ point: { x: 0, y: 100 } },{ point: { x: 100, y: 100 } }',
      'path.segments: path.insert(0, new Point(0, 100));'
    )
    equals(
      path.curves.toString(),
      '{ point1: { x: 0, y: 100 }, point2: { x: 100, y: 100 } }',
      'path.curves: path.insert(0, new Point(0, 100));'
    )
    path.insert(1, {
      point: [50, 0],
      handleIn: [-25, 0],
      handleOut: [25, 0]
    })
    equals(
      path.segments.toString(),
      '{ point: { x: 0, y: 100 } },{ point: { x: 50, y: 0 }, handleIn: { x: -25, y: 0 }, handleOut: { x: 25, y: 0 } },{ point: { x: 100, y: 100 } }',
      'path.segments: path.insert(1, {point:[50, 0], handleIn:[-25, 0], handleOut:[25, 0]});'
    )
    equals(
      path.curves.toString(),
      '{ point1: { x: 0, y: 100 }, handle2: { x: -25, y: 0 }, point2: { x: 50, y: 0 } },{ point1: { x: 50, y: 0 }, handle1: { x: 25, y: 0 }, point2: { x: 100, y: 100 } }',
      'path.curves: path.insert(1, {point:[50, 0], handleIn:[-25, 0], handleOut:[25, 0]});'
    )
    path.closed = true
    equals(
      path.segments.toString(),
      '{ point: { x: 0, y: 100 } },{ point: { x: 50, y: 0 }, handleIn: { x: -25, y: 0 }, handleOut: { x: 25, y: 0 } },{ point: { x: 100, y: 100 } }',
      'path.segments: path.closed = true;'
    )
    equals(
      path.curves.toString(),
      '{ point1: { x: 0, y: 100 }, handle2: { x: -25, y: 0 }, point2: { x: 50, y: 0 } },{ point1: { x: 50, y: 0 }, handle1: { x: 25, y: 0 }, point2: { x: 100, y: 100 } },{ point1: { x: 100, y: 100 }, point2: { x: 0, y: 100 } }',
      'path.curves: path.closed = true;'
    )
    path.removeSegments(2, 3)
    equals(
      path.segments.toString(),
      '{ point: { x: 0, y: 100 } },{ point: { x: 50, y: 0 }, handleIn: { x: -25, y: 0 }, handleOut: { x: 25, y: 0 } }',
      'path.segments: path.removeSegments(2, 3);'
    )
    equals(
      path.curves.toString(),
      '{ point1: { x: 0, y: 100 }, handle2: { x: -25, y: 0 }, point2: { x: 50, y: 0 } },{ point1: { x: 50, y: 0 }, handle1: { x: 25, y: 0 }, point2: { x: 0, y: 100 } }',
      'path.curves: path.removeSegments(2, 3);'
    )
    path.add(new Point(100, 100))
    path.removeSegments(1, 2)
    equals(
      path.segments.toString(),
      '{ point: { x: 0, y: 100 } },{ point: { x: 100, y: 100 } }',
      'path.segments: path.add(new Point(100, 100));\npath.removeSegments(1, 2);'
    )
    equals(
      path.curves.toString(),
      '{ point1: { x: 0, y: 100 }, point2: { x: 100, y: 100 } },{ point1: { x: 100, y: 100 }, point2: { x: 0, y: 100 } }',
      'path.curves: path.add(new Point(100, 100));\npath.removeSegments(1, 2);'
    )

    // Transform the path, and the curves length should be invalidated. Force-
    // cache the first segment's length first, by accessing it:
    path.curves[0].length
    path.scale(2, [0, 0])
    equals(
      path.curves[0].length,
      200,
      'Curve length should be updated when path is transformed'
    )

    const points = []
    for (let i = 0; i < 40; i++) {
      points.push(Point.random())
    }
    path = new Path(points)
    equals(path.segments.length, 40, 'segments.length')
    equals(path.curves.length, 39, 'curves.length')
    path.removeSegments()
    equals(path.segments.length, 0, 'segments.length')
    equals(path.curves.length, 0, 'curves.length')
  })

  test('Path#curves on closed paths', () => {
    const path = Path.circle(new Point(100, 100), 100)
    equals(
      path.curves.toString(),
      '{ point1: { x: 200, y: 100 }, handle1: { x: 0, y: 55.22847 }, handle2: { x: 55.22847, y: 0 }, point2: { x: 100, y: 200 } },{ point1: { x: 100, y: 200 }, handle1: { x: -55.22847, y: 0 }, handle2: { x: 0, y: 55.22847 }, point2: { x: 0, y: 100 } },{ point1: { x: 0, y: 100 }, handle1: { x: 0, y: -55.22847 }, handle2: { x: -55.22847, y: 0 }, point2: { x: 100, y: 0 } },{ point1: { x: 100, y: 0 }, handle1: { x: 55.22847, y: 0 }, handle2: { x: 0, y: -55.22847 }, point2: { x: 200, y: 100 } }'
    )
    // Remove the segment on the left:
    path.removeSegments(2, 3)
    equals(
      path.curves.toString(),
      '{ point1: { x: 200, y: 100 }, handle1: { x: 0, y: 55.22847 }, handle2: { x: 55.22847, y: 0 }, point2: { x: 100, y: 200 } },{ point1: { x: 100, y: 200 }, handle1: { x: -55.22847, y: 0 }, handle2: { x: -55.22847, y: 0 }, point2: { x: 100, y: 0 } },{ point1: { x: 100, y: 0 }, handle1: { x: 55.22847, y: 0 }, handle2: { x: 0, y: -55.22847 }, point2: { x: 200, y: 100 } }'
    )
  })

  test('Path#flatten(maxDistance)', () => {
    const path = Path.circle(new Size(80, 50), 35)

    // Convert its curves to points, with a flatness of 5:
    path.flatten(5)

    equals(
      () => path.segments.length,
      8,
      'Using a flatness of 10, we should end up with 8 segments.'
    )

    equals(
      () => path.lastSegment.point.equals(path.firstSegment.point),
      false,
      'The points of the last and first segments should not be the same.'
    )

    equals(
      () => (
        path.lastSegment.point.toString() !==
        path.lastSegment.previous.point.toString()
      ),
      true,
      'The points of the last and before last segments should not be so close, that calling toString on them returns the same string value.'
    )
  })

  test('Path#flatten(0) uses the default flatness', () => {
    const path = Path.circle(new Size(80, 50), 35)
    const { segments } = path.clone().flatten()
    equals(() => path.flatten(0).segments.length, segments.length)
  })

  test('Path#single segment closed path flatten (#1338)', () => {
    const p = PathItem.create(
      'm445.26701,223.69688c6.1738,8.7566 -7.05172,14.0468 0,0z'
    )
    p.strokeColor = 'red'
    p.flatten()
    expect.assertions(0)
  })

  test('Path#curves after removing a segment - 1', () => {
    const path = new paper.Path([0, 0], [1, 1], [2, 2])
    const prevCurves = path.curves.slice()

    equals(
      () => path.curves.length,
      2,
      'After creating a path with three segments, we should have two curves. By accessing path.curves we also make sure the curves are created internally.'
    )

    equals(
      () => path.segments[1].remove(),
      true,
      'Removing the paths second segment should be successful.'
    )

    equals(
      () => path.curves.length,
      1,
      'After removing the middle segment, we should be left with one curve.'
    )

    equals(
      () => path.curves[0] === prevCurves[0],
      true,
      'The remaining curve should be the same as in the previous state of the curves array.'
    )

    equals(
      () => path.curves[0].path === path,
      true,
      'The remaining curve should stay linked to the path.'
    )

    equals(
      () => prevCurves[1].path === null,
      true,
      'The removed curve should not stay linked to the path.'
    )
  })

  test('Path#curves after removing a segment - 2', () => {
    const path = new paper.Path([0, 0], [1, 1], [2, 2])

    equals(
      () => path.curves.length,
      2,
      'After creating a path with three segments, we should have two curves. By accessing path.curves we also make sure the curves are created internally.'
    )

    equals(
      () => path.lastSegment.remove(),
      true,
      'Removing the last segment should be successful.'
    )

    equals(
      () => path.curves.length,
      1,
      'After removing the last segment, we should be left with one curve.'
    )

    equals(
      () => path.lastSegment.remove(),
      true,
      'Removing last segment should be successful.'
    )

    equals(
      () => path.curves.length,
      0,
      'After removing the last segment, we should be left with no curves.'
    )

    equals(
      () => path.lastSegment.remove(),
      true,
      'Removing the final remaining segment should be successful.'
    )

    equals(
      () => path.curves.length,
      0,
      'After removing all segments, we should be left with no curves.'
    )

    path.addSegment([0, 0])
    path.addSegment([1, 1])

    equals(
      () => path.curves.length,
      1,
      'After adding two new segments, we should have one curve again.'
    )

    path.addSegment([2, 2])

    equals(
      () => path.curves.length,
      2,
      'After adding a new segment, we should have two curves again.'
    )

    equals(
      () => path.curves[1].segment1 === path.curves[0].segment2,
      true,
      `The newly created curve's first segment needs to be the same as the previous curve's second segment.`
    )

    path.addSegments([[3, 3], [4, 4]])

    equals(
      () => path.curves.length,
      4,
      'After adding two new segments at the end, we should have four curves now.'
    )
  })

  test('Splitting a straight path should produce segments without handles', () => {
    const path1 = Path.line([0, 0], [50, 50])
    const path2 = path1.splitAt(path1.length / 2)
    equals(
      () => (
        !path1.lastSegment.hasHandles() &&
        !path2.firstSegment.hasHandles()
      ),
      true
    )
  })

  test('Splitting a path with one curve in the middle result in two paths of the same length with one curve each', () => {
    const path1 = Path.line([0, 0], [100, 100])
    const loc = path1.getLocationAt(path1.length / 2)
    const path2 = path1.splitAt(loc)
    equals(() => path1.curves.length, 1)
    equals(() => path2.curves.length, 1)
    equals(() => path1.length === path2.length, true)
  })

  test('Path#splitAt() with locations on other paths (#2021)', () => {
    const path = new Path([0, 0], [100, 0], [100, 100]),
      segments = path.segments.toString()

    function testSplitAt(location, message) {
      equals(path.splitAt(location), null, message)
      equals(
        path.segments.toString(),
        segments,
        'The path should keep its segments.'
      )
    }

    testSplitAt(
      path.clone().getLocationAt(50),
      'A location on a clone should not split the path.'
    )
    testSplitAt(
      path.firstCurve.clone().getLocationAtTime(0.5),
      'A location on a cloned curve should not split the path.'
    )
    testSplitAt(
      path.length + 1,
      'An offset beyond the length should not split the path.'
    )

    const path2 = path.splitAt(path.getLocationAt(50))
    equals(
      path.segments.toString(),
      '{ point: { x: 0, y: 0 } },{ point: { x: 50, y: 0 } }'
    )
    equals(
      path2.segments.toString(),
      '{ point: { x: 50, y: 0 } },{ point: { x: 100, y: 0 } },' +
      '{ point: { x: 100, y: 100 } }'
    )
  })

  test('Path#splitAt() on closed paths keeps the curves after the split', () => {
    const path = Path.rectangle([0, 0], [100, 100])
    const curves = path.curves.slice()
    path.splitAt(path.curves[1].getLocationAtTime(0.5))
    // -1 marks the curves created by the split:
    equals(
      () => path.curves.map(curve => curves.indexOf(curve)).join(),
      '2,3,-1,0,-1'
    )
  })

  test('Path#copyContent() keeps the curves in sync when closing', () => {
    const segments = [[0, 0], [10, 0], [10, 10]]
    const path = new Path(segments)
    equals(() => path.curves.length, 2)
    path.copyContent(new Path({ segments, closed: true }))
    equals(() => path.closed, true)
    equals(() => path.curves.length, 3)
    equals(() => path.length, 20 + Math.sqrt(200))
  })

  //////////////////////////////////////////////////////////////////////////////
  // Path Drawing Commands

  test('Path#lineTo(point);', () => {
    const path = new Path()
    path.moveTo([50, 50])
    path.lineTo([100, 100])
    equals(
      path.segments.toString(),
      '{ point: { x: 50, y: 50 } },{ point: { x: 100, y: 100 } }'
    )
  })

  test('Path#arcTo(from, through, to);', () => {
    const path = new Path()
    path.moveTo([0, 20])
    path.arcTo([75, 75], [100, 0])
    equals(
      path.segments.toString(),
      '{ point: { x: 0, y: 20 }, handleOut: { x: -2.62559, y: 23.01251 } },{ point: { x: 30.89325, y: 74.75812 }, handleIn: { x: -21.05455, y: -9.65273 }, handleOut: { x: 21.05455, y: 9.65273 } },{ point: { x: 92.54397, y: 62.42797 }, handleIn: { x: -15.72238, y: 17.00811 }, handleOut: { x: 15.72238, y: -17.00811 } },{ point: { x: 100, y: 0 }, handleIn: { x: 11.27458, y: 20.23247 } }'
    )
  })

  test('Path#arcTo(from, through, to); where from, through and to all share the same y position and through lies in between from and to', () => {
    const path = new Path()
    path.strokeColor = 'black'

    path.add([40, 75])
    path.arcTo([50, 75], [100, 75])
    equals(
      path.lastSegment.point.toString(),
      '{ x: 100, y: 75 }',
      'We expect the last segment point to be at the position where we wanted to draw the arc to.'
    )
  })

  test('Path#arcTo(from, through, to); where from, through and to all share the same y position and through lies to the right of to', () => {
    const path = new Path()
    path.strokeColor = 'black'

    path.add([40, 75])
    let error = null
    try {
      path.arcTo([150, 75], [100, 75])
    } catch (e) {
      error = e
    }
    equals(
      error != null,
      true,
      'We expect this arcTo() command to throw an error'
    )
  })

  test('Path#arcTo(from, through, to); where from, through and to all share the same y position and through lies to the left of to', () => {
    const path = new Path()
    path.strokeColor = 'black'

    path.add([40, 75])
    let error = null
    try {
      path.arcTo([10, 75], [100, 75])
    } catch (e) {
      error = e
    }
    equals(
      error != null,
      true,
      'We expect this arcTo() command to throw an error'
    )
  })

  test('Path#getOffsetsWithTangent()', () => {
    const path = Path.circle(new Point(0, 0), 50)
    const { length } = path
    equals(
      path.getOffsetsWithTangent(),
      [],
      'should return empty array when called without argument'
    )
    equals(
      path.getOffsetsWithTangent([1, 0]),
      [0.25 * length, 0.75 * length],
      'should not return duplicates when tangent is at segment point'
    )
    equals(
      path.getOffsetsWithTangent([1, 1]).length,
      2,
      'should return 2 values when called on a circle with a diagonal vector'
    )
  })

  test('Path#add() with a lot of segments (#1493)', () => {
    const segments = []
    for (let i = 0; i < 100000; i++) {
      segments.push(new Point(0, 0))
    }
    const path = new Path(segments)
    path.clone()
    expect.assertions(0)
  })

  test('Path#segments with named segments', () => {
    const path = new Path([10, 10], [50, 10], [50, 50])
    const segment = path.segments[1]
    const name = 'corner'
    segment.name = name
    equals(() => path.segments[name] === segment, true)
    equals(() => path.segments.corner === segment, true)
    equals(() => path.segments.length, 3)
  })

  test('Path#segments with duplicate names', () => {
    const path = new Path([10, 10], [50, 10], [50, 50])
    path.segments[2].name = 'corner'
    path.segments[1].name = 'corner'
    const [, segment1, segment2] = path.segments
    equals(() => path.segments.corner === segment2, true)
    segment2.remove()
    equals(() => path.segments.corner === segment1, true)
    segment1.remove()
    equals(() => path.segments.corner, undefined)
  })

  test('Path#segments after renaming segments', () => {
    const path = new Path([10, 10], [50, 10], [50, 50])
    const segment = path.segments[1]
    segment.name = 'corner'
    segment.name = 'top'
    equals(() => path.segments.corner, undefined)
    equals(() => path.segments.top === segment, true)
    segment.name = null
    equals(() => path.segments.top, undefined)
  })

  test('Path#segments after removing segments', () => {
    const path = new Path([10, 10], [50, 10], [50, 50], [10, 50])
    path.segments[1].name = 'corner'
    path.segments[2].name = 'other'
    const segment = path.removeSegment(1)
    equals(() => path.segments.corner, undefined)
    equals(() => path.segments.other === path.segments[1], true)
    path.removeSegments()
    equals(() => path.segments.other, undefined)
    // Removed segments keep their names, and take them along:
    path.add(segment)
    equals(() => path.segments.corner === segment, true)
    path.segments = [new Segment({ point: [10, 10], name: 'other' })]
    equals(() => path.segments.corner, undefined)
    equals(() => path.segments.other === path.segments[0], true)
  })

  test('Path#segments after inserting named segments', () => {
    const path = new Path([10, 10], [50, 50])
    path.insert(1, new Segment({ point: [50, 10], name: 'corner' }))
    equals(() => path.segments.corner === path.segments[1], true)
    const other = new Path()
    other.add(path.segments.corner)
    // Segments of other paths are cloned when added, names included:
    equals(() => other.segments.corner === other.segments[0], true)
    equals(() => path.segments.corner === path.segments[1], true)
  })

  test('Path#clone() with named segments', () => {
    const path = new Path([10, 10], [50, 10], [50, 50])
    path.segments[1].name = 'corner'
    const clone = path.clone()
    equals(() => clone.segments.corner === clone.segments[1], true)
    const copy = new Path().importJson(path.exportJson())
    equals(() => copy.segments.corner === copy.segments[1], true)
  })

  test('Path#arcTo(through, to) is on through point side (#1477)', () => {
    const p1 = new Point(16, 21.5)
    const p2 = new Point(22.5, 15)
    const p3 = new Point(16.000000000000004, 8.5)
    const path = new Path()
    path.add(p1)
    path.arcTo(p2, p3)
    equals(true, path.segments[1].point.x > p1.x)
  })

  test('Path#arcTo(to, radius, rotation, clockwise, large) when from and to are equal (#1613)', () => {
    const point = new Point(10, 10)
    const path = new Path()
    path.moveTo(point)
    path.arcTo(point, new Size(10), 0, true, true)
    expect.assertions(0)
  })

  test('Path#arcAround(center, angle)', () => {
    const path = new Path()
    path.moveTo([100, 0])
    path.arcAround([0, 0], 90)
    equals(() => path.lastSegment.point, new Point(0, 100))
    equals(() => path.segments.length, 2)
    path.arcAround([0, 0], -180)
    equals(() => path.lastSegment.point, new Point(0, -100))
    equals(() => path.bounds, new Rectangle(0, -100, 100, 200))
  })

  test('Path#arcAround(center, angle) with full circles and no angle', () => {
    const path = new Path()
    path.moveTo([100, 0])
    path.arcAround([0, 0], 0)
    equals(() => path.segments.length, 1)
    path.arcAround([0, 0], 360)
    equals(() => path.segments.length, 5)
    equals(() => path.lastSegment.point, new Point(100, 0))
    equals(() => path.bounds, new Rectangle(-100, -100, 200, 200))
  })

  test('Path#arcAround(center, angle) with tiny angles', () => {
    const path = new Path()
    path.moveTo([100, 0])
    path.arcAround([0, 0], 1e-6)
    equals(() => path.segments.length, 2)
    equals(() => path.lastSegment.point, new Point(100, 0).rotate(1e-6))
  })

  test('Path#arcAround(center, angle) with tiny angles that end where they start', () => {
    const path = new Path()
    path.moveTo([101, 1])
    path.arcAround([1, 1], 1e-17)
    equals(() => path.segments.length, 1)
  })

  test('Path#arcTowards(to)', () => {
    const path = new Path()
    path.moveTo([0, 0])
    path.lineTo([100, 0])
    path.arcTowards([200, 100])
    equals(() => path.lastSegment.point, new Point(200, 100))
    equals(() => path.segments[1].handleOut.normalize(), new Point(1, 0))
    equals(() => path.bounds, new Rectangle(0, 0, 200, 100))
  })

  test('Path#arcTowards(to) beyond half circles', () => {
    const path = new Path()
    path.moveTo([0, 0])
    path.lineTo([100, 0])
    path.arcTowards([50, 50])
    equals(() => path.lastSegment.point, new Point(50, 50))
    equals(() => path.segments[1].handleOut.normalize(), new Point(1, 0))
    equals(() => path.bounds, new Rectangle(0, 0, 150, 100))
  })

  test('Path#arcTowards(to) after curves', () => {
    const path = new Path()
    path.moveTo([0, 100])
    path.cubicCurveTo([0, 50], [50, 0], [100, 0])
    path.arcTowards([200, 100])
    equals(() => path.segments[1].handleOut.normalize(), new Point(1, 0))
    equals(() => path.lastSegment.point, new Point(200, 100))
  })

  test('Path#arcTowards(to) on the tangent', () => {
    const path = new Path()
    path.moveTo([0, 0])
    path.lineTo([100, 0])
    path.arcTowards([200, 0])
    equals(() => path.segments.length, 3)
    equals(() => path.lastSegment.point, new Point(200, 0))
    expect(() => path.arcTowards([100, 0])).toThrow(
      'Unable to create an arc with the given arguments.'
    )
  })

  test('Path#arcTowards(to) without a tangent', () => {
    const path = new Path()
    path.moveTo([0, 0])
    expect(() => path.arcTowards([100, 100])).toThrow(
      'Unable to create an arc with the given arguments.'
    )
  })

  test('Path#closed with blend mode', () => {
    new Path({
      strokeColor: 'black',
      blendMode: 'negation',
      closed: true
    })
    paper.view.update()
    expect.assertions(0)
  })

  test('Path#dashArray and #dashOffset draw dashes', () => {
    const layer = new Layer(),
      path = new Path({
        segments: [[0, 5], [40, 5]],
        strokeColor: 'red',
        strokeWidth: 10,
        dashArray: [10, 5]
      }),
      red = new Color(1, 0, 0, 1),
      none = new Color(0, 0, 0, 0)

    function testPixels(pixels, message) {
      const raster = layer.rasterize({ resolution: 72, insert: false })
      for (const x in pixels) {
        equals(
          raster.getPixel(+x, 5),
          pixels[x] ? red : none,
          message + ', pixel at x = ' + x
        )
      }
    }

    // Dashes from 0 to 10, 15 to 25 and 30 to 40:
    testPixels({ 2: 1, 12: 0, 17: 1, 27: 0, 37: 1 }, 'dashArray')
    path.dashOffset = 5
    // Dashes from 0 to 5, 10 to 20 and 25 to 35:
    testPixels({ 2: 1, 7: 0, 17: 1, 22: 0, 37: 0 }, 'dashOffset')
  })

  test('Path#dashAlignment draws the dashes of each path aligned', () => {
    const layer = new Layer()
    const red = new Color(1, 0, 0, 1)
    const none = new Color(0, 0, 0, 0)
    // The paths of a compound path are each fitted to their own length:
    const path = new CompoundPath({
      children: [
        new Path({ segments: [[0, 5], [40, 5]] }),
        new Path({ segments: [[0, 15], [70, 15]] })
      ],
      strokeColor: 'red',
      strokeWidth: 8,
      dashArray: [10, 5],
      dashAlignment: 'corners'
    })
    const testPixels = (y, pixels) => {
      const raster = layer.rasterize({ resolution: 72, insert: false })
      for (const x in pixels) {
        equals(
          raster.getPixel(+x, y),
          pixels[x] ? red : none,
          `pixel at ${x}, ${y}`
        )
      }
    }
    // 40 / 15 rounds to 3 periods: dashes from 0 to 4.4, 8.9 to 17.8,
    // 22.2 to 31.1 and 35.6 to 40:
    testPixels(5, { 2: 1, 6: 0, 13: 1, 20: 0, 27: 1, 33: 0, 38: 1 })
    // 70 / 15 rounds to 5 periods: dashes from 0 to 4.7, 9.3 to 18.7, ...,
    // 65.3 to 70:
    testPixels(15, { 2: 1, 6: 0, 14: 1, 20: 0, 67: 1 })
    // The dashes follow changes of the paths and of the style:
    path.firstChild.lastSegment.point.x = 70
    testPixels(5, { 2: 1, 6: 0, 14: 1, 20: 0, 67: 1 })
    path.dashArray = [20, 10]
    // 70 / 30 rounds to 2 periods: dashes from 0 to 11.7, 23.3 to 46.7 and
    // 58.3 to 70:
    testPixels(15, { 2: 1, 15: 0, 30: 1, 50: 0, 67: 1 })
  })

  test('Path#dashAlignment with the fill after the stroke', () => {
    const layer = new Layer()
    // The fill covers all paths, not only the last one stroked:
    new CompoundPath({
      children: [
        Path.rectangle({ point: [0, 0], size: [20, 20], insert: false }),
        Path.rectangle({ point: [40, 0], size: [20, 20], insert: false })
      ],
      fillColor: 'blue',
      strokeColor: 'red',
      dashArray: [4, 2],
      dashAlignment: 'corners',
      paintOrder: 'stroke'
    })
    const raster = layer.rasterize({ resolution: 72, insert: false })
    equals(raster.getPixel(10, 10), new Color(0, 0, 1, 1), 'first path')
    equals(raster.getPixel(50, 10), new Color(0, 0, 1, 1), 'second path')
  })

  test('Path#cubicCurveTo() and #quadraticCurveTo() with coordinates, as canvas takes them', () => {
    const path = new Path()
    path.moveTo(0, 0)
    path.cubicCurveTo(10, 0, 20, 10, 20, 20)
    path.quadraticCurveTo(20, 30, 10, 30)
    const expected = new Path()
    expected.moveTo([0, 0])
    expected.cubicCurveTo([10, 0], [20, 10], [20, 20])
    expected.quadraticCurveTo([20, 30], [10, 30])
    equals(path.pathData, expected.pathData)
  })

  test('Path#cubicCurveBy() and #quadraticCurveBy() with coordinates', () => {
    const path = new Path()
    path.moveTo(10, 10)
    path.cubicCurveBy(10, 0, 20, 10, 20, 20)
    path.quadraticCurveBy(0, 10, -10, 10)
    const expected = new Path()
    expected.moveTo([10, 10])
    expected.cubicCurveBy([10, 0], [20, 10], [20, 20])
    expected.quadraticCurveBy([0, 10], [-10, 10])
    equals(path.pathData, expected.pathData)
  })

  test('Path#cubicCurveTo() with too few coordinates throws', () => {
    const path = new Path()
    path.moveTo(0, 0)
    expect(() => path.cubicCurveTo(10, 0, 20, 10)).toThrow(
      'Invalid coordinates: expected 6 numbers.'
    )
  })

  test('Path#smooth() with geometric type avoids NaN on coincident segments', () => {
    const path = new Path([[10, 10], [10, 10], [10, 10]])
    path.smooth({ type: 'geometric' })
    equals(path.segments[1].handleIn, new Point(0, 0))
    equals(path.segments[1].handleOut, new Point(0, 0))
  })

  test('Path#reverse() swaps handle selection and updates CurveLocation', () => {
    const path = new Path([
      [[0, 0], [10, 0], [0, 0]],
      [[100, 0], [0, 0], [0, 10]]
    ])
    path.firstSegment.handleIn.selected = true
    const location = path.getLocationAt(25)
    path.reverse()
    equals(path.firstSegment.handleIn.selected, false)
    equals(path.firstSegment.handleOut.selected, false)
    equals(path.lastSegment.handleIn.selected, false)
    equals(path.lastSegment.handleOut.selected, true)
    equals(location.curve, path.firstCurve)
    equals(location.offset, 75)
  })

  test('Path#removeSegments() keeps curves in sync when to exceeds count', () => {
    const path = new Path([[0, 0], [50, 0], [100, 0], [150, 0]])
    equals(path.curves.length, 3)
    path.removeSegments(2, 10)
    equals(path.segments.length, 2)
    equals(path.curves.length, 1)
    equals(path.lastCurve.point2, new Point(50, 0))
  })

  test('Path#join() prepending a closed path closes the loop at the start', () => {
    const path = new Path([[0, 100], [200, 100]])
    const loop = Path.rectangle([0, 0], [100, 100])
    path.join(loop)
    equals(path.segments.length, 6)
    equals(path.firstSegment.point, new Point(0, 100))
    equals(path.lastSegment.point, new Point(200, 100))
    equals(path.length, 600)
  })

  test('Path#resolveCrossings() closes an open path resolved to one path', () => {
    const path = new Path([
      [0, 0],
      [100, 0],
      [100, 100],
      [50, 100],
      [50, 50],
      [80, 50],
      [80, 80],
      [0, 80]
    ])
    const resolved = path.resolveCrossings()
    equals(resolved, path)
    equals(resolved.closed, true)
    equals(resolved.area, 9000)
  })

  test('Path#strokeAlignment draws the stroke inside or outside', () => {
    const layer = new Layer()
    const red = new Color(1, 0, 0, 1)
    const none = new Color(0, 0, 0, 0)
    // An empty frame keeps the raster at the origin, whatever the strokes:
    Path.rectangle({ point: [0, 0], size: [60, 60] })
    const path = Path.rectangle({
      point: [20, 20],
      size: [20, 20],
      strokeColor: 'red',
      strokeWidth: 8
    })
    const testPixels = (pixels, message) => {
      const raster = layer.rasterize({ resolution: 72, insert: false })
      for (const x in pixels) {
        equals(
          raster.getPixel(+x, 30),
          pixels[x] ? red : none,
          `${message}: pixel at ${x}`
        )
      }
    }
    testPixels({ 13: 0, 17: 1, 22: 1, 26: 0 }, 'center')
    path.strokeAlignment = 'inside'
    testPixels({ 17: 0, 21: 1, 26: 1, 29: 0 }, 'inside')
    path.strokeAlignment = 'outside'
    testPixels({ 10: 0, 13: 1, 18: 1, 21: 0 }, 'outside')
    // Open paths have no inside, so their strokes stay centred:
    path.remove()
    new Path({
      segments: [[20, 10], [20, 50]],
      strokeColor: 'red',
      strokeWidth: 8,
      strokeAlignment: 'inside'
    })
    testPixels({ 13: 0, 17: 1, 22: 1, 26: 0 }, 'open')
  })

  test('CompoundPath#strokeAlignment follows the fill rule', () => {
    const layer = new Layer()
    const red = new Color(1, 0, 0, 1)
    const none = new Color(0, 0, 0, 0)
    new CompoundPath({
      children: [
        Path.rectangle({ point: [0, 0], size: [60, 60], insert: false }),
        Path.rectangle({ point: [20, 20], size: [20, 20], insert: false })
      ],
      fillRule: 'evenodd',
      strokeColor: 'red',
      strokeWidth: 4,
      strokeAlignment: 'inside'
    })
    const raster = layer.rasterize({ resolution: 72, insert: false })
    // The inside of the hole's edge is on the side of the frame:
    equals(raster.getPixel(1, 30), red, 'outer edge')
    equals(raster.getPixel(10, 30), none, 'frame')
    equals(raster.getPixel(17, 30), red, 'hole edge')
    equals(raster.getPixel(22, 30), none, 'hole')
  })

  test('Path#strokeAlignment in Path#outline()', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      strokeColor: 'red',
      strokeWidth: 4
    })
    const getArea = () => Math.abs(path.outline({ insert: false }).area)
    equals(getArea(), 24 * 24 - 16 * 16, 'center')
    path.strokeAlignment = 'inside'
    equals(getArea(), 20 * 20 - 12 * 12, 'inside')
    path.strokeAlignment = 'outside'
    equals(getArea(), 28 * 28 - 20 * 20, 'outside')
  })

  test('CurveLocation#split() and #divide() return null after segments are removed', () => {
    const path = new Path([[0, 0], [100, 0]])
    const location = path.getLocationAt(50)
    path.removeSegments()
    equals(location.split(), null)
    equals(location.divide(), null)
  })

  test('Translating a path shifts points, keeps handles and selection, and updates curves', () => {
    const path = Path.circle({
      center: [30, 40],
      radius: 20,
      strokeColor: 'black',
      strokeWidth: 4,
      dashArray: [6, 3]
    })
    const handlesBefore = path.segments.map(seg => [
      seg.handleIn.clone(),
      seg.handleOut.clone()
    ])
    const curve = path.curves[0]
    const curveBoundsBefore = curve.bounds.clone()
    path.segments[0].selected = true
    path.segments[1].handleIn.selected = true

    path.translate([15, -10])
    path.transform(new Matrix().translate(5, 5), { strokes: true })

    equals(path.position, new Point(50, 35), 'path position')
    path.segments.forEach((seg, i) => {
      equals(seg.handleIn, handlesBefore[i][0], `handleIn ${i}`)
      equals(seg.handleOut, handlesBefore[i][1], `handleOut ${i}`)
    })
    equals(
      curve.bounds,
      new Rectangle(
        curveBoundsBefore.point.add([20, -5]),
        curveBoundsBefore.size
      ),
      'curve bounds updated'
    )
    equals(path.segments[0].selected, true, 'segment selection preserved')
    equals(
      path.segments[1].handleIn.selected,
      true,
      'handle selection preserved'
    )
    equals(path.strokeWidth, 4, 'strokeWidth unchanged')
    equals(path.dashArray, [6, 3], 'dashArray unchanged')
  })
})
