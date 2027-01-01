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
  CompoundPath,
  Path,
  Pen,
  Point,
  Project,
  Rectangle,
  Segment
} from 'paper'
import { equals, test } from '../helpers.js'

describe('Pen', () => {
  // A path with a pen of the scales at its points, null for none, and a stroke
  // of width 10:
  function createPath(points, scales, props) {
    return new Path({
      segments: points.map((point, i) => ({
        point,
        pen: scales[i] == null ? null : { scale: scales[i] }
      })),
      strokeWidth: 10,
      ...props
    })
  }

  // A straight path from 0 to 200 along x, with a stroke that tapers from half
  // of its width to twice of it, in a straight line:
  function createTaper() {
    return createPath([[0, 0], [200, 0]], [0.5, 2])
  }

  // The pens that the segments set, with the sides of steps as lists:
  function getScales(path) {
    return path.segments.map(({ penIn, penOut }) =>
      penIn.scale === penOut.scale ? penIn.scale : [penIn.scale, penOut.scale]
    )
  }

  // The absolute widths of the pen at the offsets:
  function getWidths(path, offsets) {
    return offsets.map(
      offset => path.getPenAt(offset).scale * path.strokeWidth
    )
  }

  function getValues({ scale, ratio, angle, smooth }) {
    return [scale, ratio, angle, smooth]
  }

  test('new Pen()', () => {
    const pen = new Pen({ scale: 2, angle: 30 })
    equals(getValues(pen), [2, null, 30, null])
    pen.ratio = 0.5
    pen.scale = null
    equals(getValues(pen), [null, 0.5, 30, null])
    equals(getValues(new Pen()), [null, null, null, null])
    const copy = pen.clone()
    equals(copy.equals(pen), true)
    for (const [key, value] of Object.entries({
      scale: 2,
      ratio: 0.2,
      angle: 45,
      smooth: false
    })) {
      const changed = pen.clone()
      changed[key] = value
      equals(changed.equals(pen), false, key)
    }
    equals(pen.equals({ ratio: 0.5, angle: 30 }), false, 'no pen')
  })

  test('Segment#pen is linked to the segment', () => {
    const path = new Path([[0, 0], [100, 0]])
    const segment = path.firstSegment
    const { pen } = segment
    equals([segment.hasPen(), path.hasPen()], [false, false])
    equals(getValues(pen), [null, null, null, null])
    pen.scale = 2
    equals([segment.hasPen(), path.hasPen()], [true, true])
    equals([segment.pen.scale, segment.penIn.scale], [2, 2])
    // Setting copies the values, and doesn't link the segments:
    path.lastSegment.pen = segment.pen
    pen.scale = 3
    equals(getScales(path), [3, 2])
    segment.pen = null
    equals(getValues(pen), [null, null, null, null])
    path.lastSegment.pen.scale = null
    equals([segment.hasPen(), path.hasPen()], [false, false])
  })

  test('Segment#penIn and #penOut make steps', () => {
    const path = createPath([[0, 0], [100, 0], [200, 0]], [])
    const segment = path.segments[1]
    segment.pen = { scale: 1, angle: 30 }
    segment.penOut.scale = 2
    equals([segment.penIn.scale, segment.penOut.scale], [1, 2])
    equals(getValues(segment.pen), [undefined, null, 30, null])
    equals(getWidths(path, [50, 100, 150]), [10, 20, 20])
    equals(segment.pen.equals(segment.pen), false, 'different values')
    // Setting a value of both keeps the others as they are:
    segment.pen.angle = 45
    equals([segment.penIn.scale, segment.penOut.scale], [1, 2])
    segment.pen.scale = 3
    equals(getValues(segment.pen), [3, null, 45, null])
    // On one side only, it holds on both:
    segment.pen = null
    segment.penIn = { scale: 2 }
    equals(getWidths(path, [50, 150]), [20, 20])
  })

  test('Segments keep their pens in copies, and swap them when reversed', () => {
    const segment = new Segment({
      point: [10, 20],
      penIn: { scale: 1 },
      penOut: { scale: 2 }
    })
    const getSides = ({ penIn, penOut }) => [penIn.scale, penOut.scale]
    equals(getSides(segment), [1, 2])
    equals(getSides(segment.clone()), [1, 2])
    equals(getSides(new Segment(segment)), [1, 2])
    equals(getSides(segment.reversed()), [2, 1])
    equals(segment.clone().equals(segment), true)
    equals(segment.reversed().equals(segment), false)
    segment.reverse()
    equals(getSides(segment), [2, 1])
  })

  test('Path#pen stands for the pens of all segments', () => {
    const path = new Path([[0, 0], [100, 0], [200, 0]])
    equals(getValues(path.pen), [null, null, null, null])
    path.pen = { ratio: 0.2, angle: -35 }
    equals(
      path.segments.map(segment => segment.hasPen()),
      [true, false, false]
    )
    equals(getValues(path.pen), [null, 0.2, -35, null])
    path.segments[1].pen = { angle: 90, scale: 2 }
    equals(getValues(path.pen), [2, 0.2, undefined, null])
    // Setting one value leaves the others:
    path.pen.angle = 10
    equals(getValues(path.segments[0].pen), [null, 0.2, 10, null])
    equals(getValues(path.segments[1].pen), [2, null, null, null])
    path.pen.smooth = true
    equals(
      path.segments.map(segment => segment.pen.smooth),
      [true, true, null]
    )
    path.pen.scale = null
    equals([path.pen.scale, path.segments[1].pen.smooth], [null, true])
    path.pen = { scale: 3 }
    equals(getScales(path), [3, null, null], 'removes the others')
    path.pen = null
    equals(path.hasPen(), false)
  })

  test('Path#pen waits for the first segment', () => {
    const path = new Path({ pen: { scale: 2 } })
    path.pen.angle = 30
    equals([path.hasPen(), path.pen.scale, path.pen.angle], [true, 2, 30])
    equals(path.clone().pen.scale, 2)
    const copy = new Project().importJson(path.exportJson())
    equals([copy.pen.scale, copy.pen.angle], [2, 30])
    path.moveTo([0, 0])
    // A second moveTo() replaces the segment:
    path.moveTo([10, 0])
    path.lineTo([100, 0])
    equals(getScales(path), [2, null])
    equals(path.firstSegment.pen.angle, 30)
    // Also in descriptions, in any order:
    const described = new Path({
      pen: { scale: 2 },
      segments: [[0, 0], [1, 1]]
    })
    equals(getScales(described), [2, null])
  })

  test('CompoundPath#pen stands for the pens of all its paths', () => {
    const compound = new CompoundPath({
      children: [createTaper(), createTaper()]
    })
    equals([compound.hasPen(), compound.pen.scale], [true, undefined])
    compound.pen.angle = 30
    equals(
      compound.children.map(path => path.pen.angle),
      [30, 30]
    )
    compound.pen = { scale: 2 }
    equals(compound.children.map(getScales), [[2, null], [2, null]])
    equals(compound.pen.scale, 2)
    compound.pen = null
    equals(compound.hasPen(), false)
  })

  test('Path#getPenAt()', () => {
    const path = createTaper()
    equals(path.getPenAt(0) instanceof Pen, true)
    equals(getWidths(path, [0, 100, 200]), [5, 12.5, 20])
    equals(getValues(path.getPenAt(path.getLocationAt(100))), [
      1.25,
      1,
      0,
      null
    ])
    equals([path.getPenAt(-10), path.getPenAt(250)], [null, null])
    // It isn't linked to the path:
    path.getPenAt(0).scale = 3
    equals(getWidths(path, [0]), [5])
    path.pen = null
    equals(getValues(path.getPenAt(100)), [1, 1, 0, null])
  })

  test('Segments only set some of the values', () => {
    const path = createPath([[0, 0], [50, 0], [200, 0]], [1, null, 2])
    path.segments[1].pen.ratio = 0.2
    path.segments[2].pen = { scale: 2, ratio: 0.6, angle: 450 }
    path.segments[0].pen.angle = 0
    path.pen.smooth = false
    const pen = path.getPenAt(150)
    equals(pen.scale, 1.75)
    equals(pen.ratio, 0.2 + 0.4 * 100 / 150)
    // Angles aren't wrapped, so the pen turns a whole turn more:
    equals(pen.angle, 450 * 150 / 200)
    equals(path.getPenAt(25).ratio, 0.2, 'before the first one')
  })

  test('Dividing a path and setting the pen there keeps the stroke', () => {
    const path = createTaper()
    path.lastSegment.pen.angle = 45
    const offsets = [0, 60, 120, 180]
    const getPens = () =>
      offsets.map(offset => getValues(path.getPenAt(offset)))
    const before = getPens()
    const pen = path.getPenAt(100)
    const segment = path.divideAt(100)
    equals(segment.hasPen(), false)
    equals(getPens(), before)
    pen.smooth = false
    segment.pen = pen
    equals(getPens(), before)
  })

  test('Smooth pens ease in and out', () => {
    const path = createTaper()
    path.pen.smooth = true
    // Two pens ease from one to the other, flat at both:
    equals(
      path.getPenAt(50).scale,
      0.5 + 1.5 * (3 * 0.25 ** 2 - 2 * 0.25 ** 3)
    )
    equals(path.getPenAt(100).scale, 1.25)
    // A pen in between a smaller and a larger one doesn't make a steady change
    // pause there: the value passes through it at a slant:
    const steady = createPath([[0, 0], [100, 0], [200, 0]], [1, 2, 3])
    steady.pen.smooth = true
    // The slopes before and after an offset:
    const getSlopes = offset => {
      const [before, at, after] = [-0.001, 0, 0.001].map(
        delta => steady.getPenAt(offset + delta).scale
      )
      return [(at - before) / 0.001, (after - at) / 0.001]
    }
    equals(getSlopes(100), [0.01, 0.01], null, { tolerance: 1e-4 })
    equals(steady.getPenAt(50).scale < 1.5, true, 'eased at the end')
    // Where the value turns at the segment, it is flat there:
    steady.lastSegment.pen.scale = 1
    equals(getSlopes(100), [0, 0], null, { tolerance: 1e-4 })
    // Without smoothing, it changes in straight lines on both sides:
    steady.lastSegment.pen.scale = 4
    steady.pen.smooth = false
    equals(getSlopes(100), [0.01, 0.02], null, { tolerance: 1e-4 })
    steady.segments[1].pen.smooth = true
    const [before, after] = getSlopes(100)
    equals(before, after, null, { tolerance: 1e-4 })
  })

  test('Pens ease by default where the path has no corner', () => {
    // The slopes of the scale before and after the middle segment are the same
    // only where it eases:
    const isEased = path => {
      const { offset } = path.segments[1].location
      const [before, at, after] = [-0.001, 0, 0.001].map(
        delta => path.getPenAt(offset + delta).scale
      )
      return Math.abs(before + after - 2 * at) < 1e-6
    }
    const straight = createPath([[0, 0], [100, 0], [200, 0]], [1, 2, 4])
    equals(isEased(straight), true, 'in a straight line')
    straight.segments[1].pen.smooth = false
    equals(isEased(straight), false, 'not if turned off')
    const corner = createPath([[0, 0], [100, 0], [100, 100]], [1, 2, 4])
    equals(isEased(corner), false, 'not at a corner')
    corner.segments[1].pen.smooth = true
    equals(isEased(corner), true, 'unless turned on')
    corner.pen.smooth = null
    corner.smooth()
    equals(isEased(corner), true, 'in a curve')
    // At the ends of open paths, values change in straight lines:
    equals(createTaper().getPenAt(50).scale, 0.875)
  })

  test('Smooth pens keep peaks and plateaus where they are', () => {
    const path = createPath(
      [[0, 0], [60, 0], [100, 0], [200, 0]],
      [1, 1, 3, 0.5]
    )
    const scales = []
    for (let offset = 0; offset <= 200; offset += 2) {
      scales.push(path.getPenAt(offset).scale)
    }
    equals(Math.max(...scales), 3, 'the peak at its segment')
    equals(Math.min(...scales), 0.5, 'no overshoot')
    equals(path.getPenAt(30).scale, 1, 'flat between equal pens')
  })

  // A square from 0 to 100, which starts at [0, 0] and runs along x first,
  // with a stroke that widens from once its width there to three times at the
  // opposite corner, and back, in straight lines:
  function createSquare() {
    return createPath(
      [[0, 0], [100, 0], [100, 100], [0, 100]],
      [1, null, 3],
      { closed: true }
    )
  }

  test('Closed paths interpolate around their ends', () => {
    const path = createSquare()
    path.segments[0].pen = null
    path.segments[1].pen = { scale: 1 }
    // From 200 at 3 around to 500 at 1:
    equals(getWidths(path, [350, 0]), [20, (3 - 2 * 200 / 300) * 10])
  })

  test('The outer pens of open ends stay, without being drawn', () => {
    const path = createTaper()
    path.firstSegment.penIn.scale = 5
    path.lastSegment.penOut.scale = 5
    equals(getWidths(path, [0, 200]), [5, 20])
    path.closed = true
    equals(getWidths(path, [399.999]), [50], null, { tolerance: 0.01 })
  })

  test('Changing pens changes the stroke', () => {
    const path = createTaper()
    path.strokeColor = 'black'
    equals(path.strokeBounds.height, 20, null, { tolerance: 0.1 })
    path.lastSegment.pen.scale = 3
    equals(path.strokeBounds.height, 30, null, { tolerance: 0.1 })
    path.pen = null
    equals(path.strokeBounds.height, 10)
    path.pen.scale = 2
    equals(path.strokeBounds.height, 20, null, { tolerance: 0.1 })
  })

  test('Removing segments hands on the values that only they set', () => {
    const points = [[0, 0], [100, 0], [200, 0]]
    const path = createPath(points, [])
    path.pen = { ratio: 0.2, angle: 30 }
    path.segments[1].pen.scale = 2
    path.segments[2].pen.scale = 3
    path.removeSegment(0)
    equals(getValues(path.segments[0].pen), [2, 0.2, 30, null])
    equals(getValues(path.segments[1].pen), [3, null, null, null])
    // Not where the removed ones differ:
    const other = createPath(points, [1, 2])
    other.removeSegments(0, 2)
    equals(other.hasPen(), false)
    // Without segments left, the pens go:
    path.removeSegments()
    equals(path.hasPen(), false)
    path.add([0, 0])
    equals(path.hasPen(), false)
  })

  test('Setting segments replaces the pens', () => {
    const path = createTaper()
    path.segments = [[0, 0], { point: [400, 0], pen: { scale: 3 } }]
    equals(getScales(path), [null, 3])
    path.segments = []
    equals([path.hasPen(), path._hasStrokeProfile()], [false, false])
  })

  test('Curve#remove() keeps the pens of both segments', () => {
    const path = createPath([[0, 0], [100, 0], [200, 0]], [1, 2, 3])
    path.segments[1].pen.angle = 30
    path.segments[2].pen.angle = 40
    path.curves[0].remove()
    equals(path.segments.length, 2)
    equals(getScales(path), [[1, 2], 3])
    const { penIn, penOut } = path.firstSegment
    equals([penIn.angle, penOut.angle], [30, 30], 'each value')
  })

  test('Path#reverse() reverses the pens', () => {
    const path = createPath([[0, 0], [100, 0], [200, 0]], [0.5, null, 2])
    path.segments[1].penIn.angle = 10
    path.segments[1].penOut.angle = 20
    path.reverse()
    equals(getScales(path), [2, null, 0.5])
    const { penIn, penOut } = path.segments[1]
    equals([penIn.angle, penOut.angle], [20, 10])
    equals(getWidths(path, [0, 50, 200]), [20, 16.25, 5])
  })

  test('Path#splitAt() gives both parts their pens at the cut', () => {
    const path = createPath([[0, 0], [100, 0], [200, 0]], [0.5, null, 2])
    const part = path.splitAt(150)
    equals(getWidths(path, [0, 75, path.length]), [5, 10.625, 16.25])
    equals(getWidths(part, [0, 50]), [16.25, 20])
    const square = createSquare()
    const offsets = [0, 100, 200, 300, 399]
    const widths = getWidths(square, offsets)
    square.splitAt(100)
    equals(
      getWidths(
        square,
        offsets.map(offset => (offset + 300) % 400)
      ),
      widths,
      'a closed path, opened at the cut'
    )
  })

  test('Path#join() keeps the pens of both paths', () => {
    const path = createPath([[0, 0], [100, 0]], [1, 2])
    path.join(new Path([[200, 0], [100, 0]]))
    path.pen.smooth = false
    equals(getScales(path), [1, [2, 1], null])
    equals(getWidths(path, [50, 100, 150, 200]), [15, 10, 10, 10])
    const prepended = createPath([[100, 0], [200, 0]], [2])
    prepended.join(new Path([[0, 0], [100, 0]]))
    equals(getWidths(prepended, [0, 50, 100, 200]), [10, 10, 20, 20])
    // With a gap between them, which the width crosses linearly:
    const apart = createPath([[0, 0], [100, 0]], [2])
    apart.join(new Path([[200, 0], [300, 0]]))
    apart.pen.smooth = false
    equals(getWidths(apart, [50, 150, 250]), [20, 15, 10])
    // Paths without pens keep the default one:
    const nib = new Path([[0, 0], [100, 0]])
    nib.pen = { ratio: 0.2, angle: 45 }
    nib.join(new Path([[100, 0], [200, 0]]))
    equals(getValues(nib.getPenAt(50)), [1, 0.2, 45, null])
    equals(getValues(nib.getPenAt(150)), [1, 1, 0, null])
  })

  test('Path#join() of the ends keeps the pens on both sides', () => {
    const path = createPath(
      [[0, 0], [100, 0], [100, 100], [0, 0]],
      [1, null, null, 2]
    )
    path.join()
    equals(path.closed, true)
    equals(getScales(path), [[2, 1], null, null])
    equals(getWidths(path, [0]), [10], 'the width after the step')
  })

  test('Path#interpolate() blends the pens at the segments of both', () => {
    const from = createPath([[0, 0], [100, 0], [200, 0]], [0.5, null, 2])
    const to = createPath([[0, 0], [200, 0], [400, 0]], [null, 3])
    from.pen.smooth = false
    to.pen.smooth = true
    const path = new Path()
    path.interpolate(from, to, 0.5)
    equals(
      path.segments.map(({ pen }) => [pen.scale, pen.smooth]),
      [[1.75, false], [2.125, true], [2.5, false]]
    )
    // Steps, with a path without pens:
    const step = createPath([[0, 0], [100, 0], [200, 0]], [])
    step.segments[1].penIn.scale = 1
    step.segments[1].penOut.scale = 2
    path.interpolate(step, new Path([[0, 0], [100, 0], [200, 0]]), 0.5)
    equals(getScales(path), [null, [1, 1.5], null])
    equals(path.segments[1].pen.ratio, null)
  })

  test('Path#flatten() and #simplify() keep the pens in place', () => {
    const path = createPath([[0, 0], [100, 50], [200, 0]], [1, 2, 4])
    path.smooth()
    const offsets = [0, 0.25, 0.5, 0.75, 1]
    const getScalesAt = path =>
      offsets.map(offset => path.getPenAt(offset * path.length).scale)
    const before = getScalesAt(path)
    const flat = path.clone().flatten(0.1)
    equals(getScalesAt(flat), before, null, { tolerance: 0.01 })
    equals(flat.segments.filter(segment => segment.hasPen()).length, 3)
    flat.simplify()
    equals(getScalesAt(flat), before, null, { tolerance: 0.02 })
    // Closed, and a range of the segments:
    const circle = Path.circle([0, 0], 50)
    circle.segments[1].pen = { scale: 2 }
    circle.segments[3].pen = { scale: 1 }
    const closedBefore = getScalesAt(circle)
    circle.flatten(0.1)
    circle.simplify()
    equals(getScalesAt(circle), closedBefore, null, { tolerance: 0.05 })
    const range = path.clone().flatten(0.1)
    range.simplify({ from: 0, to: Math.floor(range.segments.length / 3) })
    equals(getScalesAt(range), before, null, { tolerance: 0.02 })
  })

  test('Path#reduce() keeps the segments with pens', () => {
    const points = [[0, 0], [50, 0], [100, 0], [200, 0]]
    const path = createPath(points, [1, null, 3, 1])
    path.reduce({ simplify: true })
    equals(getScales(path), [1, 3, 1])
  })

  // The relative widths of the pen at the points on the item:
  function getScalesAt(item, points) {
    return points.map(point => {
      const location = item.getNearestLocation(point)
      return location.path.getPenAt(location).scale
    })
  }

  test('Boolean operations keep the pens along their paths', () => {
    const square = createSquare()
    const right = Path.rectangle({ point: [50, -50], size: [100, 200] })
    // Along the square as on it, and the default pen along the other path:
    const united = square.unite(right)
    equals(
      getScalesAt(united, [[0, 50], [0, 0], [25, 0], [25, 100], [150, 50]]),
      [1.5, 1, 1.25, 2.25, 1]
    )
    equals(
      getScalesAt(square.subtract(right), [[0, 50], [25, 0], [50, 50]]),
      [1.5, 1.25, 1]
    )
    equals(
      getScalesAt(square.intersect(right), [[100, 50], [75, 0], [50, 50]]),
      [2.5, 1.75, 1]
    )
    // With steps where the paths meet:
    const { penIn, penOut } = united.segments.find(
      ({ point }) => point.isClose([50, 0], 1e-6)
    )
    equals([penIn.scale, penOut.scale].sort(), [1, 1.5])
    // The pen of the other path, along it:
    equals(
      getScalesAt(right.unite(square), [[0, 50], [25, 0], [150, 50]]),
      [1.5, 1.25, 1]
    )
    // Paths that stay whole keep their pens as they are:
    const apart = square.unite(
      Path.rectangle({ point: [200, 0], size: [10, 10] })
    )
    equals(getScales(apart.children[0]), [1, null, 3, null])
    equals(getScalesAt(apart, [[0, 50], [100, 50]]), [1.5, 2.5])
    equals(apart.children[1].hasPen(), false)
    equals(right.unite(right.clone()).hasPen(), false, 'no pens')
    // Also where the result only follows paths without pens:
    const around = new CompoundPath({
      children: [
        Path.rectangle({ point: [-10, -10], size: [120, 120] }),
        Path.rectangle({ point: [50, 50], size: [100, 100] })
      ],
      fillRule: 'nonzero'
    })
    equals(square.unite(around).hasPen(), false, 'not along the square')
  })
  test('Boolean operations keep the pens of corners that stay', () => {
    const square = createSquare()
    square.segments[1].pen = { angle: 30, smooth: true }
    const other = Path.rectangle([-50, 50], [100, 100])
    const united = square.unite(other)
    const corner = united.segments.find(
      ({ point }) => point.isClose([100, 0], 1e-6)
    )
    equals(getValues(corner.pen), [null, null, 30, true])
  })

  test('Boolean operations keep the first pen where paths coincide', () => {
    const square = createSquare()
    const other = createSquare()
    other.pen = { scale: 5 }
    equals(getScalesAt(square.unite(other), [[0, 50], [100, 50]]), [1.5, 2.5])
    equals(getScalesAt(other.unite(square), [[0, 50], [100, 50]]), [5, 5])
  })
  test('Splitting paths keeps the pens along their pieces', () => {
    // A line along the square's pen, split where it crosses the right
    // rectangle, without tracing:
    const line = createPath([[0, 50], [200, 50]], [1, 3])
    const right = Path.rectangle({ point: [100, 0], size: [200, 100] })
    // The same widths at the ends of the pieces as on the line. Between
    // them, the pieces ease anew from the pen at the cut:
    const inner = [[100, 50], [200, 50]]
    const outer = [[0, 50], [100, 50]]
    equals(
      getScalesAt(line.intersect(right, { trace: false }), inner),
      getScalesAt(line, inner)
    )
    equals(
      getScalesAt(line.subtract(right, { trace: false }), outer),
      getScalesAt(line, outer)
    )
  })
  test('PathItem#resolveCrossings() keeps the pens on both sides', () => {
    // The square with its top corners swapped, which crosses at its center:
    const path = createPath(
      [[0, 100], [100, 0], [0, 0], [100, 100]],
      [1, 3, 1],
      { closed: true }
    )
    const resolved = path.resolveCrossings()
    equals(resolved.children.length, 2)
    equals(
      getScalesAt(resolved, [[25, 75], [75, 25], [50, 0], [25, 25], [50, 100]]),
      [1.5, 2.5, 2, 1, 1]
    )
  })

  test('PathItem#reorient() keeps the pens', () => {
    // Two squares that overlap, which reorienting unites:
    const compound = new CompoundPath({
      children: [createSquare(), Path.rectangle([50, -50], [100, 200])],
      fillRule: 'nonzero'
    })
    const reoriented = compound.clone().reorient(true)
    equals(
      getScalesAt(reoriented, [[0, 50], [25, 0], [150, 50]]),
      [1.5, 1.25, 1]
    )
  })

  test('PathItem#offset() carries the pens over along the normals', () => {
    const square = createSquare()
    square.segments[0].pen = { scale: 0.5 }
    square.divideAt(150).pen = { scale: 2, ratio: 0.5, angle: 30 }
    square.divideAt(250).pen = { scale: 3, smooth: false }
    square.segments[3].pen = null
    // The segments in the order of their scales, as the offset starts
    // elsewhere:
    const getSegments = path =>
      path.segments
        .filter(segment => segment.hasPen())
        .sort(({ pen: pen1 }, { pen: pen2 }) => pen1.scale - pen2.scale)
    const getPoints = path => getSegments(path).map(({ point }) => point)
    const getPens = path => getSegments(path).map(({ pen }) => getValues(pen))
    const before = getPens(square)
    const options = { tolerance: 1e-6 }
    // At the distance all along, whatever the pens, with the one at the corner
    // along the normal of the first curve:
    const grown = square.offset(10)
    equals(grown.bounds, new Rectangle(-10, -10, 120, 120), null, options)
    equals(
      getPoints(grown),
      [new Point(0, -10), new Point(110, 50), new Point(50, 110)],
      null,
      options
    )
    equals(getPens(grown), before)
    // Inwards, the corner is the nearest point to it:
    const shrunk = square.offset(-10)
    equals(shrunk.bounds, new Rectangle(10, 10, 80, 80), null, options)
    equals(
      getPoints(shrunk),
      [new Point(10, 10), new Point(90, 50), new Point(50, 90)],
      null,
      options
    )
    equals(getPens(shrunk), before)
    equals(getPens(square), before, 'the path keeps its pens')
    // Open paths, to both sides:
    const line = createTaper()
    for (const distance of [10, -10]) {
      const side = line.offset(distance)
      const { y } = side.firstSegment.point
      equals(Math.abs(y), 10)
      equals(getPoints(side), [new Point(0, y), new Point(200, y)])
      equals(getPens(side), getPens(line))
    }
    equals(getScales(line.offset(0)), [0.5, 2])
  })

  test('JSON stores the pens of the segments', () => {
    const path = new Path([[0, 0], [100, 0], [200, 0]])
    path.firstSegment.pen = { scale: 2, smooth: false }
    path.lastSegment.penIn = { ratio: 0.5, angle: 30 }
    const json = path.exportJson({ asString: false })
    const [[first], , [last]] = json[1].segments
    equals(first.pen, { scale: 2, smooth: false })
    equals([last.penIn, last.penOut], [{ ratio: 0.5, angle: 30 }, undefined])
    const copy = new Project().importJson(json)
    equals(copy.segments, path.segments)
    equals(path.clone().equals(path), true)
    const changed = path.clone()
    changed.lastSegment.pen.angle = 40
    equals(changed.equals(path), false)
  })

  test('JSON of stroke profiles sets the pens of the segments', () => {
    const copy = new Project().importJson([
      'Path',
      {
        applyMatrix: true,
        segments: [[0, 0], [100, 0], [300, 0]],
        strokeProfile: [
          { index: 0, width: 0.5, aspect: 0.2, angle: 30 },
          { index: 1.25, width: 2, smooth: false },
          { index: 2, width: 1 },
          { index: 2, width: 3 }
        ]
      }
    ])
    equals(
      copy.segments.map(({ point }) => point.x),
      [0, 100, 150, 300]
    )
    equals(
      copy.segments.map(({ pen }) => getValues(pen)),
      [
        [0.5, 0.2, 30, true],
        [null, null, null, null],
        [2, null, null, false],
        [undefined, null, null, true]
      ]
    )
    equals(copy.exportJson().includes('strokeProfile'), false)
  })

  test('SVG keeps the pens of the segments', () => {
    const path = createTaper()
    path.strokeColor = 'black'
    path.lastSegment.penOut = { angle: 30 }
    const copy = paper.project.importSvg(path.exportSvg({ asString: true }))
    equals(copy.segments, path.segments)
  })

  test('Paths draw, bound and hit-test the outline of their pens', () => {
    const path = createTaper()
    path.strokeColor = 'black'
    // From 5 wide at the start to 20 at the end:
    equals(path.strokeBounds, new Rectangle(0, -10, 200, 20), null, {
      tolerance: 0.5
    })
    equals(path.previewBounds, path.strokeBounds)
    equals(path.outline({ insert: false }).bounds, path.strokeBounds)
    const isHit = point => !!path.hitTest(point, { stroke: true, tolerance: 0 })
    equals([isHit([190, 8]), isHit([10, 8])], [true, false])
    const raster = path.rasterize({ resolution: 72, insert: false })
    const getAlpha = point =>
      raster.getPixel(raster.globalToLocal(point).add(raster.size.divide(2)))
        .alpha
    equals([getAlpha([190, 8]), getAlpha([10, 8])], [1, 0])
    // Changing a pen changes all of them:
    path.lastSegment.pen.scale = 1
    equals(path.strokeBounds.height, 10, null, { tolerance: 0.01 })
    equals(isHit([190, 8]), false)
    // Dashes too, and changing them changes the outline:
    path.dashArray = [20, 20]
    equals([isHit([10, 0]), isHit([30, 0])], [true, false])
    path.dashOffset = 20
    equals([isHit([10, 0]), isHit([30, 0])], [false, true])
  })
  test('Paths with strokeScaling: false outline their pens in view coordinates', () => {
    const path = createTaper()
    path.strokeColor = 'black'
    path.strokeScaling = false
    const { view } = path
    view.viewSize = [1000, 100]
    view.center = [100, 0]
    view.zoom = 4
    const options = { tolerance: 0.1 }
    equals(path.strokeBounds.height, 5, null, options)
    equals(path.previewBounds, path.strokeBounds)
    const isHit = point => !!path.hitTest(point, { stroke: true, tolerance: 0 })
    equals([isHit([190, 2]), isHit([190, 8])], [true, false])
    // Check that the rendered view keeps the unscaled thickness of the stroke:
    view.update(true)
    const ctx = view.element.getContext('2d')
    const hasInk = (x, y) => {
      const point = view.projectToView(new Point(x, 0)).add(0, y)
      const { pixelRatio } = view
      const { data } = ctx.getImageData(
        Math.round(point.x * pixelRatio),
        Math.round(point.y * pixelRatio),
        1,
        1
      )
      return data[3] > 0
    }
    equals([hasInk(190, 6), hasInk(190, 15)], [true, false])
    // Resetting the zoom updates bounds, hits, and rendered pixels:
    view.zoom = 1
    equals(path.strokeBounds.height, 20, null, options)
    equals(isHit([190, 8]), true)
    // Scaled items with both fill and stroke keep that of the view:
    const filled = createTaper()
    filled.set({
      fillColor: 'red',
      strokeColor: 'black',
      strokeScaling: false,
      applyMatrix: false
    })
    filled.scale(2, [0, 0])
    view.center = [200, 0]
    view.zoom = 2
    equals(filled.strokeBounds.height, 10, null, options)
    const isFilledStrokeHit = point =>
      !!filled.hitTest(point, { stroke: true, tolerance: 0 })
    equals(
      [isFilledStrokeHit([380, 3]), isFilledStrokeHit([380, 8])],
      [true, false]
    )
    view.update(true)
    equals([hasInk(380, 6), hasInk(380, 15)], [true, false])
  })
  test('Compound paths with strokeScaling: false outline pens in view coordinates', () => {
    const compound = new CompoundPath({
      strokeColor: 'black',
      strokeWidth: 10,
      strokeScaling: false,
      children: [createTaper(), new Path([[0, 50], [200, 50]])]
    })
    compound.view.zoom = 4
    const getSides = rectangle => [rectangle.top, rectangle.bottom]
    const isHit = point =>
      !!compound.hitTest(point, { stroke: true, tolerance: 0 })
    const options = { tolerance: 0.1 }
    equals(getSides(compound.strokeBounds), [-2.5, 51.25], null, options)
    equals(
      [
        isHit([190, 2]),
        isHit([190, 8]),
        isHit([100, 51]),
        isHit([100, 53])
      ],
      [true, false, true, false]
    )
  })
  test('Compound paths draw the pens of their children as one', () => {
    // The taper, and a plain line from 0 to 200, 50 below it:
    const compound = new CompoundPath({
      strokeColor: 'black',
      strokeWidth: 10,
      children: [createTaper(), new Path([[0, 50], [200, 50]])]
    })
    const getSides = rectangle => [rectangle.top, rectangle.bottom]
    const isHit = point => !!compound.hitTest(point, { stroke: true })
    const options = { tolerance: 0.1 }
    equals(getSides(compound.strokeBounds), [-10, 55], null, options)
    equals(
      [isHit([190, 8]), isHit([10, 4]), isHit([100, 54])],
      [true, false, true]
    )
    // As the outline of all their strokes:
    const output = compound.getEffectOutput()
    equals(getSides(output.bounds), [-10, 55], null, options)
    equals(output.fillColor, compound.strokeColor)
    equals(output.hasStroke(), false)
    equals(compound.children[0].getEffectOutput(), null, 'not the children')
    equals(getSides(compound.clone().strokeBounds), [-10, 55], null, options)
    // In the compound path's style, and without pens as before:
    compound.strokeWidth = 20
    equals(getSides(compound.strokeBounds), [-20, 60], null, options)
    compound.children[0].pen = null
    equals(compound.getEffectOutput(), null)
    equals(getSides(compound.strokeBounds), [-10, 60])
    compound.strokeWidth = 10
    equals(getSides(compound.strokeBounds), [-5, 55])
    // New compound paths take the stroke of the project's style:
    const { currentStyle } = paper.project
    currentStyle.strokeWidth = 20
    equals(new CompoundPath().strokeWidth, 20)
    currentStyle.strokeWidth = 1
  })
  test('Path#outline() skips trailing curves within GEOMETRIC_EPSILON', () => {
    const path = createPath(
      [[0, 0], [100, 0], [100, 8e-8], [100, 1.6e-7]],
      [1, 2, null, 1],
      { strokeColor: 'black', strokeWidth: 20 }
    )
    path.pen.smooth = false
    const outlined = path.outline({ insert: false })
    equals(outlined.segments.length, 4)
  })

  test('Path#closePath() keeps the pens on both sides of ends that meet', () => {
    const path = createPath(
      [[0, 0], [100, 0], [100, 100], [0, 0]],
      [1, null, 3]
    )
    path.closePath()
    equals(path.segments.length, 3)
    equals(getScales(path), [[3, 1], null, 3])
  })

  test('Path#unite() keeps values linear where corners become straight', () => {
    const path1 = createPath(
      [[0, 0], [100, 0], [100, 100], [0, 100]],
      [1, 3],
      { closed: true }
    )
    const path2 = createPath(
      [[100, 0], [200, 0], [200, 100], [100, 100]],
      [],
      { closed: true }
    )
    const united = path1.unite(path2)
    const getScale = x =>
      united.getPenAt(united.getNearestLocation([x, 0])).scale
    equals([25, 50, 75].map(getScale), [1.5, 2, 2.5])
  })

  test('CompoundPath#reorient() keeps the pens of open paths that cross', () => {
    const compound = new CompoundPath({
      children: [
        createPath([[0, 0], [100, 0], [100, 100]], [1, null, 3]),
        createPath([[20, 20], [80, 20], [80, 120]], [])
      ]
    })
    compound.reorient()
    const getScale = point => compound.getNearestLocation(point).path.getPenAt(
        compound.getNearestLocation(point)
      ).scale
    equals(
      [[0, 0], [50, 0], [100, 0], [100, 100]].map(getScale),
      [1, 1.5, 2, 3]
    )
  })

  test('CompoundPath#pen is undefined where only some paths set a value', () => {
    const compound = new CompoundPath({
      children: [
        createPath([[0, 0], [100, 0]], [2]),
        createPath([[0, 50], [100, 50]], [])
      ]
    })
    equals([compound.pen.scale, compound.pen.ratio], [undefined, null])
    compound.pen.scale = 3
    equals(compound.pen.scale, 3)
    equals(
      compound.children.map(path => path.pen.scale),
      [3, 3]
    )
    equals(new CompoundPath().pen.scale, null)
  })

  test('Pens that only set smooth leave the stroke as it is', () => {
    const path = createPath([[0, 0], [100, 0]], [], { strokeColor: 'black' })
    path.pen = { scale: 2, smooth: true }
    equals(path.hasPen(), true)
    path.pen.scale = null
    equals([path.hasPen(), path.pen.smooth], [false, true])
    equals(path.getEffectOutput(), null)
    path.pen.scale = 2
    equals([path.hasPen(), path.pen.smooth], [true, true])
  })

  test('Path#flatten() of a path with a single segment and a pen', () => {
    const path = createPath([[0, 0]], [2])
    equals(path.flatten() === path, true)
  })

  test('Path#removeSegments() around the start hands on no differing values', () => {
    const points = [[0, 0], [100, 0], [100, 100], [0, 100]]
    const path = createPath(points, [3, null, null, 2], { closed: true })
    path.removeSegments(3, 1)
    equals(getScales(path), [null, null])
    const same = createPath(points, [2, null, null, 2], { closed: true })
    same.removeSegments(3, 1)
    equals(getScales(same), [2, null])
  })

  test('Path#simplify() around the start keeps the pens', () => {
    const path = Path.circle([0, 0], 100).flatten(0.5)
    path.segments.at(-1).pen = { scale: 2 }
    path.segments[2].pen = { scale: 0.5 }
    const getScalesAt = points =>
      points.map(point => path.getPenAt(path.getNearestLocation(point)).scale)
    const points = [path.segments.at(-1).point, path.segments[2].point]
    path.simplify({ from: -3, to: 4 })
    equals(getScalesAt(points), [2, 0.5], null, { tolerance: 0.05 })
  })

  test('Path#dash() keeps the pens that were there', () => {
    const path = createPath([[0, 0], [100, 0]], [1, 3])
    const dashes = path.dash({ dashArray: [25, 25], insert: false })
    equals(
      dashes.children.map(dash =>
        [dash.firstSegment, dash.lastSegment].map(({ pen }) => pen.scale)
      ),
      [[1, 1.5], [2, 2.5]]
    )
  })

  test('Path#strokeProfile with the stops of 0.17 scripts throws', () => {
    const path = createPath([[0, 0], [100, 0]], [])
    let error = null
    try {
      path.strokeProfile = [{ offset: 0, width: 2 }]
    } catch (err) {
      error = err
    }
    equals(error?.message, 'Path#strokeProfile was replaced by Segment#pen')
    equals(path.hasPen(), false)
  })

  test('Pens ease at smooth points with handles rounded to a grid', () => {
    // A handle of 20 units that is off by one turns by almost 3 degrees:
    const getMiddle = y => {
      const path = createPath([[0, 0], [100, 0], [200, 0]], [1, 2, 4])
      path.segments[1].handleIn = [-20, 0]
      path.segments[1].handleOut = [20, y]
      return path.getPenAt(path.segments[1].location.offset / 2).scale
    }
    equals(getMiddle(1), getMiddle(0), null, { tolerance: 0.001 })
    equals(getMiddle(1) < 1.5, true)
    equals(getMiddle(4), 1.5, null, { tolerance: 0.001 })
  })

  test('JSON of stroke profiles merges stops that set different values', () => {
    const path = new Project().importJson([
      'Path',
      {
        segments: [[0, 0], [100, 0]],
        strokeProfile: [
          { index: 0, width: 0.5 },
          { index: 0, angle: 30 }
        ]
      }
    ])
    equals(getValues(path.getPenAt(50)), [0.5, 1, 30, null])
  })

  test('SVG keeps the pens of paths without a stroke', () => {
    const path = createTaper()
    path.fillColor = 'black'
    path.strokeColor = null
    path.lastSegment.penIn.angle = 30
    const svg = path.exportSvg({ asString: true })
    equals(svg.includes('data-paper-segments'), true)
    equals(paper.project.importSvg(svg).segments, path.segments)
  })

  test('Pens in the data of items keep their values in JSON', () => {
    const pen = new Pen({ scale: 2, angle: 30, smooth: false })
    const path = new Path({ data: { pen } })
    const copy = new Project().importJson(path.exportJson())
    equals(copy.data.pen instanceof Pen && copy.data.pen.equals(pen), true)
  })
})
