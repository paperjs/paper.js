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
import { Path, Point, Rectangle, Shape, Size } from 'paper'
import { equals, test } from '../helpers.js'

describe('Size', () => {
  test('new Size(10, 20)', () => {
    const size = new Size(10, 20)
    equals(size.toString(), '{ width: 10, height: 20 }')
  })

  test('new Size([10, 20])', () => {
    const size = new Size([10, 20])
    equals(size.toString(), '{ width: 10, height: 20 }')
  })

  test('new Size({width: 10, height: 20})', () => {
    const size = new Size({ width: 10, height: 20 })
    equals(size.toString(), '{ width: 10, height: 20 }')
  })

  test('new Size(new Point(10, 20))', () => {
    const size = new Size(new Point(10, 20))
    equals(size.toString(), '{ width: 10, height: 20 }')
  })

  test('new Size({ x: 10, y: 20})', () => {
    const size = new Size({ x: 10, y: 20 })
    equals(size.toString(), '{ width: 10, height: 20 }')
  })

  test('Size#values', () => {
    equals(new Size(10, 20).values, [10, 20])
  })

  test('Size#modulo() and Size.random()', () => {
    equals(new Size(12, 5).modulo(new Size(5, 2)), new Size(2, 1))
    const random = Size.random()
    equals(
      random.width >= 0 &&
      random.width < 1 &&
      random.height >= 0 &&
      random.height < 1,
      true
    )
  })

  test('Changing the size of an item resizes it', () => {
    const shape = Shape.rectangle({ point: [0, 0], size: [10, 10] })
    shape.size.width = 20
    shape.size.height = 30
    equals(shape.size, new Size(20, 30))
    shape.size.set(40, 50)
    equals(shape.size, new Size(40, 50))
  })

  test('Size.from() takes a number only with its height', () => {
    expect(() => Size.from(10)).toThrow(`Invalid size: '10'`)
    equals(Size.from(10, 20), new Size(10, 20))
  })

  test('A single number stands for both dimensions in arithmetic and radii', () => {
    equals(Size.coerce(5), new Size(5, 5))
    equals(new Size(10, 20).multiply(2), new Size(20, 40))
    equals(Path.circle([0, 0], 10).bounds.size, new Size(20, 20))
    equals(new Rectangle(0, 0, 10, 20).expand(10).size, new Size(20, 30))
  })

  test('Single numbers in place of sizes throw', () => {
    expect(() => new Rectangle(new Point(0, 0), 10, 20)).toThrow(
      `Invalid size: '10'`
    )
  })
})
