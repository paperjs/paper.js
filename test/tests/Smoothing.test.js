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
import { Path } from 'paper'
import { simplify, smooth } from '../../src/smoothing/index.ts'
import { equals, test } from '../helpers.js'

// paper/smoothing gives the same results as the methods of Path, on plain
// descriptions of paths:
describe('paper/smoothing', () => {
  const points = [
    [0, 0],
    [10, 6],
    [20, 10],
    [30, 11],
    [40, 9],
    [50, 4],
    [60, 0],
    [70, -3],
    [80, -2],
    [90, 2],
    [100, 8]
  ]
  const getValues = path => ({
    segments: path.segments.map(({ point, handleIn, handleOut }) => [
      [point.x, point.y],
      [handleIn.x, handleIn.y],
      [handleOut.x, handleOut.y]
    ]),
    closed: path.closed
  })
  const createPath = closed =>
    new Path({ segments: points, closed, insert: false })

  test('smooth() as Path#smooth()', () => {
    for (const closed of [false, true]) {
      for (const type of [
        'asymmetric', 'continuous', 'catmull-rom', 'geometric'
      ]) {
        for (const range of [{}, { from: 2, to: 6 }, { from: -3, to: 2 }]) {
          const options = { type, ...range }
          const path = createPath(closed).smooth(options)
          equals(
            smooth({ segments: points, closed }, options),
            getValues(path),
            `${type}, ${closed ? 'closed' : 'open'}, ${JSON.stringify(range)}`,
            { tolerance: 1e-9 }
          )
        }
      }
    }
  })

  test('simplify() as Path#simplify()', () => {
    for (const closed of [false, true]) {
      for (const range of [{}, { from: 2, to: 8 }, { from: -3, to: 3 }]) {
        const options = { tolerance: 1, ...range }
        const path = createPath(closed)
        path.simplify(options)
        equals(
          simplify({ segments: points, closed }, options),
          getValues(path),
          `${closed ? 'closed' : 'open'}, ${JSON.stringify(range)}`,
          { tolerance: 1e-9 }
        )
      }
    }
  })

  test('simplify() leaves the input as it is', () => {
    const path = { segments: points.slice(), closed: false }
    const simplified = simplify(path)
    equals(path.segments.length, points.length)
    equals(simplified.segments.length < points.length, true, 'fewer segments')
  })

  test('smooth() and simplify() of empty paths', () => {
    for (const closed of [false, true]) {
      const path = { segments: [], closed }
      equals(smooth(path), path, `smooth(), closed: ${closed}`)
      equals(simplify(path), path, `simplify(), closed: ${closed}`)
    }
  })
})
