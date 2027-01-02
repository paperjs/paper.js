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
import { Matrix, Path, Point, Segment, Size } from 'paper'
import { equals, test } from '../helpers.js'

describe('Point', () => {
  test('new Point(10, 20)', () => {
    const point = new Point(10, 20)
    equals(point.x, 10, 'point.x')
    equals(point.y, 20, 'point.y')
  })

  test('new Point([10, 20])', () => {
    const point = new Point([10, 20])
    equals(point.x, 10, 'point.x')
    equals(point.y, 20, 'point.y')
  })

  test('new Point({x: 10, y: 20})', () => {
    const point = new Point({ x: 10, y: 20 })
    equals(point.x, 10, 'point.x')
    equals(point.y, 20, 'point.y')
  })

  test('new Point(new Size(10, 20))', () => {
    equals(new Point(new Size(10, 20)), new Point(10, 20))
  })

  test('new Point({ width: 10, height: 20})', () => {
    equals(new Point({ width: 10, height: 20 }), new Point(10, 20))
  })

  test('new Point({ angle: 45, length: 20})', () => {
    equals(
      new Point({ angle: 40, length: 20 }),
      new Point(15.32089, 12.85575)
    )
  })

  test('new Point({ angleInRadians: 1, length: 20 })', () => {
    equals(
      new Point({ angleInRadians: 1, length: 20 }),
      new Point(20 * Math.cos(1), 20 * Math.sin(1))
    )
  })

  test('normalize(length)', () => {
    const point = new Point(0, 10).normalize(20)
    equals(point, new Point(0, 20))
  })

  test('normalize(0) keeps the current direction', () => {
    const point = new Point(0, 10)
    const zero = point.normalize(0)
    equals(zero.angle, 90)
    zero.length = 10
    equals(zero, point)
    equals(point.angle, 90)
    point.x = 10
    equals(point.normalize(0).angle, 45)
    equals(new Point(0, 10).normalize(1e-13).angle, 90)
  })

  test('set length', () => {
    const point = new Point(0, 10)
    point.length = 20
    equals(point, new Point(0, 20))
  })

  test('get angle', () => {
    const { angle } = new Point(0, 10)
    equals(angle, 90)
  })

  test('getAngle(point)', () => {
    const angle = new Point(0, 10).getAngle([10, 10])
    equals(Math.round(angle), 45)
  })

  test('rotate(degrees)', () => {
    const point = new Point(100, 50).rotate(90)
    equals(point, new Point(-50, 100))
  })

  test('set angle', () => {
    const point = new Point(10, 20)
    point.angle = 92
    equals(point.angle, 92)
    equals(
      point,
      new Point({
        angle: 92,
        length: Math.sqrt(10 * 10 + 20 * 20)
      })
    )
  })

  test('get and set angleInRadians', () => {
    const point = new Point(0, 10)
    equals(point.angleInRadians, Math.PI / 2)
    point.angleInRadians = Math.PI
    equals(point, new Point(-10, 0))
    equals(point.angle, 180)
    // A point of zero length keeps the angle that it is given:
    const zero = new Point(0, 0)
    zero.angleInRadians = 1
    equals(zero.angleInRadians, 1)
  })

  test('set angle & length', () => {
    const point1 = new Point()
    point1.length = Math.SQRT2
    point1.angle = -45

    const point2 = new Point()
    point2.angle = -45
    point2.length = Math.SQRT2

    equals(point2, point1)
  })

  test('getting angle after x / y change', () => {
    const vector = new Point(1, 0)
    equals(vector.angle, 0, 'angle before x / y change')
    vector.x = 0
    vector.y = 1
    equals(vector.angle, 90, 'angle after x / y change')
  })

  test('getDirectedAngle(point)', () => {
    equals(() => new Point(10, 10).getDirectedAngle(new Point(1, 0)), -45)

    equals(() => new Point(-10, 10).getDirectedAngle(new Point(1, 0)), -135)

    equals(() => new Point(-10, -10).getDirectedAngle(new Point(1, 0)), 135)

    equals(() => new Point(10, -10).getDirectedAngle(new Point(1, 0)), 45)
  })

  test('equals()', () => {
    equals(() => new Point(10, 10).equals([10, 10]), true)

    equals(() => new Point(0, 0).equals({}), false)

    equals(() => new Point(0, 0).equals(null), false)
  })

  test('clamp(min, max)', () => {
    const min = new Point(0, 10),
      max = new Point(100, 50)
    equals(new Point(-5, 60).clamp(min, max), new Point(0, 50))
    equals(new Point(150, 0).clamp(min, max), new Point(100, 10))
    equals(new Point(20, 30).clamp(min, max), new Point(20, 30))
    equals(new Point(-5, 60).clamp([0, 10], [100, 50]), new Point(0, 50))
  })

  test('isCollinear()', () => {
    equals(() => new Point(10, 5).isCollinear(new Point(20, 10)), true)
    equals(() => new Point(5, 10).isCollinear(new Point(-5, -10)), true)
    equals(() => new Point(10, 10).isCollinear(new Point(20, 10)), false)
    equals(() => new Point(10, 10).isCollinear(new Point(10, -10)), false)
  })

  test('isOrthogonal()', () => {
    equals(() => new Point(10, 5).isOrthogonal(new Point(5, -10)), true)
    equals(() => new Point(5, 10).isOrthogonal(new Point(-10, 5)), true)
    equals(() => new Point(10, 10).isOrthogonal(new Point(20, 20)), false)
    equals(() => new Point(10, 10).isOrthogonal(new Point(10, -20)), false)
  })

  test('Point#values', () => {
    equals(new Point(10, 20).values, [10, 20])
    // Points linked to their owners read through them:
    const path = new Path([[30, 40], [50, 60]])
    equals(path.firstSegment.point.values, [30, 40], 'segment point')
  })

  test('Point.min() and Point.max()', () => {
    equals(Point.min([1, 5], [3, 2]), new Point(1, 2))
    equals(Point.max([1, 5], [3, 2]), new Point(3, 5))
  })

  test('Point#project()', () => {
    equals(new Point(3, 4).project([1, 0]), new Point(3, 0))
    equals(new Point(3, 4).project([0, 0]), new Point(0, 0), 'onto nothing')
  })

  test('Point#isNaN()', () => {
    equals(new Point(NaN, 0).isNaN(), true)
    equals(new Point(0, NaN).isNaN(), true)
    equals(new Point(0, 0).isNaN(), false)
  })

  test('Point#quadrant and #isInQuadrant()', () => {
    const points = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(p => new Point(p))
    equals(
      points.map(point => point.quadrant),
      [1, 2, 3, 4]
    )
    equals(
      points.map(point => [1, 2, 3, 4].filter(q => point.isInQuadrant(q))),
      [[1], [2], [3], [4]]
    )
  })

  test('Point#rotate() around a center', () => {
    equals(new Point(20, 10).rotate(90, [10, 10]), new Point(10, 20))
  })

  test('Point#getDistance() squared', () => {
    equals(new Point(0, 0).getDistance([3, 4], true), 25)
  })

  test('Points of zero length keep their angle', () => {
    equals(new Point({ angle: 45 }).angle, 45)
    const point = new Point({ angle: 30, length: 10 })
    point.length = 0
    equals([point.x, point.y, point.angle], [0, 0, 30])
    const copy = point.clone()
    equals(copy.angle, 30)
    copy.length = 10
    equals(copy, new Point({ angle: 30, length: 10 }))
    point.length = 10
    equals(point.angle, 30)
  })

  test('Changing the position of an item moves it', () => {
    const path = Path.rectangle({ point: [0, 0], size: [10, 10] })
    path.position.y = 25
    equals(path.bounds.topLeft, new Point(0, 20))
    path.position.set(15, 15)
    equals(path.bounds.topLeft, new Point(10, 10))
  })

  test('Point.from() takes a number only with its y-coordinate', () => {
    expect(() => Point.from(10)).toThrow(`Invalid point: '10'`)
    equals(Point.from(10, 20), new Point(10, 20))
  })

  test('A single number stands for both coordinates in arithmetic', () => {
    equals(Point.coerce(5), new Point(5, 5))
    equals(new Point(10, 20).add(5), new Point(15, 25))
    equals(new Point(10, 20).multiply(2), new Point(20, 40))
  })

  test('A single number translates by the same distance in both directions', () => {
    const path = Path.rectangle([0, 0, 10, 10])
    path.translate(5)
    equals(path.bounds.topLeft, new Point(5, 5))
    equals(new Matrix().translate(5), new Matrix(1, 0, 0, 1, 5, 5))
  })

  test('Single numbers in place of points throw', () => {
    const path = Path.rectangle([0, 0, 10, 10])
    expect(() => new Segment(10, 20)).toThrow(`Invalid point: '10'`)
    expect(() => path.rotate(90, 10, 20)).toThrow(`Invalid point: '10'`)
    expect(() => path.hitTest(10, 10)).toThrow(`Invalid point: '10'`)
    expect(() => path.add(0, 0)).toThrow(`Invalid point: '0'`)
  })
})
