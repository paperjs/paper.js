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
import { CompoundPath, Path, Point } from 'paper'
import { equals, test } from '../helpers.js'

describe('CurveLocation', () => {
  test('CurveLocation#offset', () => {
    const path = new Path()
    path.add(new Point(100, 100))
    path.add(new Point(200, 100))
    path.add(new Point(300, 100))
    path.add(new Point(400, 100))

    for (let i = 0; i < 4; i++) {
      equals(path.segments[i].location.offset, i * 100)
    }
  })

  test('CurveLocation#segment is the nearer one inside a curve', () => {
    const path = new Path([[0, 0], [100, 0]])
    equals(path.getLocationAt(20).segment === path.firstSegment, true)
    equals(path.getLocationAt(80).segment === path.lastSegment, true)
  })

  test('CurveLocation#divide()', () => {
    const path = new Path([[0, 0], [100, 0]])
    const location = path.getLocationAt(30)
    location.divide()
    equals(path.segments.length, 3)
    // The location moves to the new segment:
    equals(location.segment === path.segments[1], true)
    equals([location.point, location.time], [new Point(30, 0), 0])
  })

  test('CurveLocation#distance and #toString()', () => {
    const path = new Path([[0, 0], [100, 0]])
    const location = path.getNearestLocation([30, 10])
    equals(location.distance, 10)
    // Lines without handles move slower near their ends, so their time isn't
    // their fraction of the length:
    equals(
      location.toString(),
      '{ point: { x: 30, y: 0 }, index: 0, time: 0.36326, distance: 10 }'
    )
  })

  test('CurveLocation#intersection, #isCrossing() and #isTouching()', () => {
    const line = new Path([[0, 0], [100, 0]])
    // Crossing:
    const [crossing] = line.getIntersections(new Path([[50, -50], [50, 50]]))
    equals(crossing.intersection.intersection === crossing, true)
    equals([crossing.isCrossing(), crossing.isTouching()], [true, false])
    // Touching, by a circle on the line:
    const circle = Path.circle({ center: [50, -50], radius: 50 })
    const [touching] = line.getIntersections(circle)
    equals([touching.isCrossing(), touching.isTouching()], [false, true])
    // Locations that aren't intersections do neither:
    const location = line.getLocationAt(10)
    equals([location.isCrossing(), location.isTouching()], [false, false])
  })

  test('#isCrossing() and #isTouching() through matrices that paths keep', () => {
    const line = new Path([[-100, 0], [100, 0]])
    // Turns the path by its matrix, as far as its segments are turned back:
    const turn = (path, angle) => {
      path.rotate(-angle, [0, 0])
      path.applyMatrix = false
      return path.rotate(angle, [0, 0])
    }
    const check = (path, crossing, touching, message) => {
      for (const [path1, path2] of [[line, path], [path, line]]) {
        const locations = path1.getIntersections(path2)
        equals(
          locations.map(location => location.isCrossing()),
          crossing,
          message
        )
        equals(
          locations.map(location => location.isTouching()),
          touching,
          message
        )
        equals(
          path1.getCrossings(path2).length,
          crossing.filter(Boolean).length,
          message
        )
      }
    }
    const createDiamond = () =>
      Path.regularPolygon({ center: [0, 0], sides: 4, radius: 50 }).rotate(45)
    const arch = new Path([
      { point: [-50, 60], handleOut: [25, -80] },
      { point: [50, 60], handleIn: [-25, -80] }
    ])

    check(turn(arch, 90), [false], [true], 'arch on the line')
    check(turn(createDiamond(), 90), [true, true], [false, false], 'corners')
    check(
      new CompoundPath({ children: [turn(createDiamond(), 90)] }),
      [true, true],
      [false, false],
      'child of a compound path'
    )
    check(
      turn(new CompoundPath({ children: [createDiamond()] }), 90),
      [true, true],
      [false, false],
      'compound path'
    )
  })

  test('CurveLocation#segment follows changes of the path', () => {
    const path = new Path([0, 0], [100, 0], [100, 100])
    const location = path.getLocationAt(30)
    equals(location.segment === path.firstSegment, true)
    path.insert(1, [20, 0])
    equals(location.segment === path.segments[1], true)
  })

  test('CurveLocation#time after transforming its path', () => {
    const path = Path.line([0, 0], [100, 0])
    const location = path.getLocationAt(50)
    path.scale(2, [0, 0])
    // As after editing segments, the location keeps its point:
    equals(location.point, new Point(50, 0), 'point')
    equals(location.curve.getPointAtTime(location.time), location.point)
    equals(location.offset, 50, 'offset')
  })
})
