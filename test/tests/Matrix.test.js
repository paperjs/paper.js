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
import paper, { Matrix, Path, Point } from 'paper'
import { equals, test } from '../helpers.js'

describe('Matrix', () => {
  test('new Matrix() with invalid parameters', () => {
    expect(() => new Matrix(1, 2)).toThrow(`Invalid matrix: '1, 2'.`)
    expect(() => new Matrix(1, 2, 3, 4, 5)).toThrow(
      `Invalid matrix: '1, 2, 3, 4, 5'.`
    )
    equals(new Matrix([1, 2, 3, 4, 5, 6]), new Matrix(1, 2, 3, 4, 5, 6))
  })

  test('Decomposition: rotate()', () => {
    function testAngle(a, ea) {
      const m = new Matrix().rotate(a),
        s = 'new Matrix().rotate(' + a + ')'
      equals(m.rotation, ea ?? a, s + '.rotation')
      equals(m.scaling, new Point(1, 1), s + '.scaling')
    }

    testAngle(0)
    testAngle(1)
    testAngle(45)
    testAngle(90)
    testAngle(135)
    testAngle(180)
    testAngle(270, -90)
    testAngle(-1)
    testAngle(-45)
    testAngle(-90)
    testAngle(-135)
    testAngle(-180)
    testAngle(-270, 90)
  })

  test('Decomposition: scale()', () => {
    function testScale(sx, sy, ex, ey, ea) {
      const m = new Matrix().scale(sx, sy),
        s = 'new Matrix().scale(' + sx + ', ' + sy + ')'
      equals(m.rotation, ea || 0, s + '.rotation')
      equals(
        m.scaling,
        new Point(ex ?? sx, ey ?? sy),
        s + '.scaling'
      )
    }

    testScale(1, 1)
    testScale(1, -1)
    testScale(-1, 1, 1, -1, -180) // Decomposing results in correct flipping
    testScale(-1, -1, 1, 1, -180) // Decomposing results in correct flipping
    testScale(2, 4)
    testScale(2, -4)
    testScale(4, 2)
    testScale(-4, 2, 4, -2, -180) // Decomposing results in correct flipping
    testScale(-4, -4, 4, 4, -180) // Decomposing results in correct flipping
  })

  test('Decomposition: scale() & rotate()', () => {
    function testAngleAndScale(sx, sy, a, ex, ey, ea) {
      const m = new Matrix().rotate(a).scale(sx, sy),
        s = (
          'new Matrix().scale(' +
          sx +
          ', ' +
          sy +
          ').rotate(' +
          a +
          ')'
        )
      equals(m.rotation, ea || a, s + '.rotation')
      equals(
        m.scaling,
        new Point(ex ?? sx, ey ?? sy),
        s + '.scaling'
      )
    }

    testAngleAndScale(2, 4, 45)
    testAngleAndScale(2, -4, 45)
    testAngleAndScale(-2, 4, 45, 2, -4, -135)
    testAngleAndScale(-2, -4, 45, 2, 4, -135)
  })

  test('scale() and shear() around a center, on an item that applies them', () => {
    // The path applies each change to its matrix at once, so the matrix must
    // only change once, not for each step around the center:
    const center = new Point(15, 15)
    function getBounds(transform) {
      const path = Path.rectangle({ point: [10, 10], size: [10, 10] })
      transform(path)
      return path.bounds
    }
    equals(
      getBounds(path => path.matrix.scale(2, center)),
      getBounds(path => path.scale(2, center))
    )
    equals(
      getBounds(path => path.matrix.shear(0.5, center)),
      getBounds(path => path.shear(0.5, center))
    )
  })

  test('isInvertible() with infinite and NaN values', () => {
    equals(new Matrix(Infinity, 0, 0, 1, 0, 0).isInvertible(), false)
    equals(new Matrix(1, NaN, 0, 1, 0, 0).isInvertible(), false)
    equals(new Matrix(1, 0, 0, 1, Infinity, 0).isInvertible(), false)
    equals(new Matrix(2, 0, 0, 1, 0, 0).isInvertible(), true)
  })

  test('invert() on the matrix of an item', () => {
    const path = Path.rectangle({ point: [10, 10], size: [10, 20] })
    path.applyMatrix = false
    path.scale(2, [0, 0])
    equals(path.bounds, new paper.Rectangle(20, 20, 20, 40))
    path.matrix.invert()
    equals(path.bounds, new paper.Rectangle(5, 5, 5, 10))
  })

  test('apply() on the matrix of a view', () => {
    // Views can't apply their matrix to content, so it stays as it is:
    const { matrix } = paper.view
    matrix.scale(2)
    equals(matrix.apply(), false)
    equals(paper.view.zoom, 2)
    matrix.reset()
  })

  test('decompose() handles x-collapsed transforms in all quadrants', () => {
    for (const angle of [-135, -120, -90, -45, 45, 90, 120, 180]) {
      const m = new Matrix().rotate(angle).scale(0, 1)
      equals(m.rotation, angle, `rotate(${angle}).scale(0, 1).rotation`)
    }
  })

  test('decompose() reads the scaling of matrices without rotation exactly', () => {
    // 7.7 * 7.7 / 7.7 is 7.700000000000001:
    const values = [7.7, -7.7].flatMap(a => [[a, 7.7], [a, -7.7], [a, 0.3]])
    for (const [a, d] of values) {
      const { scaling } = new Matrix(a, 0, 0, d, 0, 0)
      const expected = a > 0 ? d : -d
      equals(scaling.y === expected, true, `(${a}, ${d}).scaling.y`)
    }
  })
})
