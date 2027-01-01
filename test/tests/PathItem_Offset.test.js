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

import { beforeAll, describe, expect, test } from 'vitest'
import paper, {
  CompoundPath,
  Group,
  Path,
  Point,
  Project,
  Rectangle,
  Size
} from 'paper'
import { equals } from '../helpers.js'
import cases from '../offsetting/cases.json'
import { outline } from '../../src/offset/index.ts'
import { getPathArea } from '../../src/values/path.ts'
import { getRegionBounds } from '../../src/values/region.ts'
import {
  getCurvatureExtrema,
  getCuspTimes
} from '../../src/offset/curves.ts'
import known from '../offsetting/known.json'
import {
  caps,
  checkOutline,
  checkProfileOutline,
  createPath,
  getTolerance,
  joins
} from '../offsetting/check.mjs'

describe('PathItem#offset() and #outline()', () => {
  beforeAll(() => {
    new Project(new Size(500, 500))
  })

  // How far the points of the outline lie outside the pens of the path's
  // pen profile, sampled closely along it. It is measured along the pens'
  // minor axes, which underestimates the distance elsewhere:
  function getDeviation(path, outline) {
    const pens = []
    for (let offset = 0; offset <= path.length; offset += 0.05) {
      const stop = path.getPenAt(offset)
      const a = path.strokeWidth / 2 * stop.scale
      pens.push({
        point: path.getPointAt(offset),
        a,
        b: a * stop.ratio,
        angle: stop.angle
      })
    }
    let deviation = 0
    for (const curve of outline.curves) {
      for (let t = 0; t < 1; t += 0.25) {
        const point = curve.getPointAtTime(t)
        let distance = Infinity
        for (const pen of pens) {
          const { x, y } = point.subtract(pen.point).rotate(-pen.angle)
          distance = Math.min(
            distance,
            (Math.sqrt((x / pen.a) ** 2 + (y / pen.b) ** 2) - 1) * pen.b
          )
        }
        deviation = Math.max(deviation, distance)
      }
    }
    return deviation
  }

  test('outline() and dash() of paths that keep a scaled matrix', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      strokeColor: 'black',
      strokeWidth: 2,
      dashArray: [5, 5],
      applyMatrix: false
    })
    path.scale(2, [0, 0])
    equals(
      path.outline({ insert: false }).bounds,
      path.strokeBounds,
      'the outline is as wide as the drawn stroke',
      { tolerance: 1e-6 }
    )
    const uneven = path.clone()
    uneven.scale(2, 0.5, [0, 0])
    equals(
      uneven.outline({ insert: false }).bounds,
      uneven.strokeBounds,
      'also where it scales unevenly',
      { tolerance: 1e-6 }
    )
    const { strokeBounds } = uneven
    equals(
      uneven.expand({ strokes: true }).bounds,
      strokeBounds,
      'and as expand() outlines it',
      { tolerance: 1e-6 }
    )
    const dash = path.dash({ insert: false })
    equals(dash.children.length, 8, 'the dashes scale along')
    equals(dash.strokeBounds, path.strokeBounds, 'drawn as the path is', {
      tolerance: 1e-6
    })
  })

  test('outline() and dash() of compound paths whose children keep a matrix', () => {
    const style = { strokeColor: 'black', strokeWidth: 4, dashArray: [10, 5] }
    const path = Path.rectangle({
      point: [0, 0],
      size: [100, 50],
      applyMatrix: false
    })
    path.rotate(30, [0, 0])
    const compound = new CompoundPath({
      children: [path],
      applyMatrix: false,
      ...style
    })
    compound.translate(200, 0)
    // The same geometry, with the matrices applied:
    const plain = Path.rectangle({ point: [0, 0], size: [100, 50], ...style })
    plain.rotate(30, [0, 0]).translate(200, 0)
    equals(
      compound.outline({ insert: false }).bounds,
      plain.outline({ insert: false }).bounds,
      'the outline',
      { tolerance: 1e-6 }
    )
    equals(
      compound.dash({ insert: false }).strokeBounds,
      plain.dash({ insert: false }).strokeBounds,
      'the dashes',
      { tolerance: 1e-6 }
    )
  })

  test('PathItem#offset() of closed paths', () => {
    const rect = Path.rectangle({ point: [0, 0], size: [100, 50] })
    equals(rect.offset(10).bounds, new Rectangle(-10, -10, 120, 70))
    equals(rect.offset(10).area, 120 * 70)
    // The corners are quarter circles:
    equals(
      rect.offset(10, { join: 'round' }).area,
      100 * 50 + 300 * 10 + Math.PI * 100,
      null,
      { tolerance: 0.5 }
    )
    equals(rect.offset(-10).bounds, new Rectangle(10, 10, 80, 30))
    equals(rect.offset(-30).isEmpty(), true)
    // Closed paths grow by positive distances, whichever way they run:
    rect.reverse()
    equals(rect.offset(10).area, 120 * 70)
  })

  test('PathItem#offset() of compound paths', () => {
    const path = new CompoundPath({
      children: [
        Path.rectangle([0, 0], [100, 100]),
        Path.rectangle([25, 25], [50, 50])
      ],
      fillRule: 'evenodd'
    })
    path.reorient()
    equals(path.offset(5).area, 110 * 110 - 40 * 40)
    equals(path.offset(-5).area, 90 * 90 - 60 * 60)
  })

  test('PathItem#offset() of curves whose offsets have cusps close together', () => {
    // The tight part between the inner offset's cusps has an area of no
    // size, which cut a notch into the union, down to the path (#2906):
    const path = new Path({
      segments: [
        [[-29.1075, -40.0631], [-31.2708, 22.6604], [31.2708, -22.6604]],
        [[88.6804, -64.4301], [-22.3543, -30.768], [22.3543, 30.768]],
        [[60.4525, 83.2057], [31.1279, -22.857], [-31.1279, 22.857]],
        [[-35.9991, 26.1549], [22.5221, 31.6111], [-22.5221, -31.6111]]
      ],
      closed: true,
      insert: false
    })
    const offset = path.offset(28, { join: 'round', insert: false })
    let deviation = 0
    for (const curve of offset.curves) {
      for (let t = 0; t <= 1; t += 0.125) {
        const point = curve.getPointAtTime(t)
        const distance = path.getNearestPoint(point).getDistance(point)
        deviation = Math.max(deviation, Math.abs(distance - 28))
      }
    }
    equals(deviation, 0, 'the offset keeps its distance', { tolerance: 0.1 })
  })

  test('PathItem#offset() of open paths', () => {
    const line = new Path([0, 0], [100, 0])
    // Along the normals, and against them:
    equals(line.offset(10).pathData, 'M0,-10h100')
    equals(line.offset(-10).pathData, 'M0,10h100')
    // The outer side of the corner gets the join:
    const corner = new Path([0, 0], [50, 50], [100, 0])
    equals(corner.offset(-10).segments.length, 3)
    // A round join passes at the distance below the corner:
    const point = new Point(50, 60)
    equals(
      corner
        .offset(-10, { join: 'round' })
        .getNearestPoint(point)
        .getDistance(point),
      0,
      null,
      { tolerance: 0.01 }
    )
    // The inner side meets in the corner:
    const offset = corner.offset(10)
    equals(offset.segments.length, 3)
    equals(offset.segments[1].point, new Point(50, 50 - 10 * Math.SQRT2))
  })

  test('PathItem#offset() of open paths without length', () => {
    // A point, and points that lie on each other, have no sides to move:
    equals(new Path([50, 50]).offset(10).isEmpty(), true)
    equals(new Path([50, 50], [50, 50]).offset(10).isEmpty(), true)
  })

  test('PathItem#outline()', () => {
    const line = new Path({
      segments: [[0, 0], [100, 0]],
      strokeColor: 'red',
      strokeWidth: 20
    })
    const outline = line.outline()
    equals(outline.bounds, new Rectangle(0, -10, 100, 20))
    equals(outline.fillColor, line.strokeColor)
    equals(outline.strokeColor, null)
    equals(outline.index, line.index + 1)
    equals(line.outline({ insert: false }).parent, null)
    equals(
      line.outline({ width: 10, cap: 'square' }).bounds,
      new Rectangle(-5, -5, 110, 10)
    )
    const circle = Path.circle({
      center: [200, 200],
      radius: 50,
      strokeColor: 'black',
      strokeWidth: 10
    })
    equals(circle.outline().area, Math.PI * (55 * 55 - 45 * 45), null, {
      tolerance: 1
    })
  })

  test('PathItem#dash()', () => {
    const circle = Path.circle({
      center: [80, 50],
      radius: 35,
      strokeColor: 'black',
      strokeWidth: 4,
      dashArray: [12, 6]
    })
    const dashes = circle.dash()
    equals(dashes instanceof Group, true)
    equals(dashes.index, circle.index + 1)
    // Twelve whole dashes, and the part of the last one before the end,
    // which joins the first one where the circle closes, as the canvas does:
    equals(dashes.children.length, 12)
    equals(
      dashes.children.every(
        dash => !dash.closed && dash.strokeWidth === 4 && !dash.dashArray.length
      ),
      true
    )
    const { length } = circle
    equals(
      dashes.children.reduce((sum, dash) => sum + dash.length, 0),
      Math.floor(length / 18) * 12 + Math.min(12, length % 18),
      null,
      { tolerance: 1e-6 }
    )
    equals(circle.dash({ insert: false }).parent, null)
    equals(
      circle.dash({ dashArray: [5, 5], dashOffset: 2, insert: false }).children
        .length,
      Math.ceil((length + 2) / 10) - 1
    )
    // Without a pattern, the path stays as it is:
    circle.dashArray = []
    const whole = circle.dash({ insert: false })
    equals([whole.children.length, whole.firstChild.closed], [1, true])
    // The canvas ignores patterns with negative lengths, and so does dash():
    const ignored = circle.dash({ dashArray: [5, -5], insert: false })
    equals([ignored.children.length, ignored.firstChild.closed], [1, true])
    // Dashes keep the pens of the pen profile where they lie:
    const line = new Path({
      segments: [[0, 0], [100, 0]],
      strokeColor: 'black',
      dashArray: [10, 30],
      penProfile: [
        { offset: 0, scale: 1 },
        { offset: 100, scale: 3, smooth: false }
      ],
      insert: false
    })
    equals(
      line
        .dash({ insert: false })
        .children.map(dash => dash.getPenAt(0).scale),
      [0, 40, 80].map(offset => line.getPenAt(offset).scale)
    )
  })

  test('PathItem#dash() with dashes aligned to corners', () => {
    // A dash is centred on each corner, and the sides are fitted to whole
    // periods: 100 / 22 rounds to 5, so 4 dashes on each side and 4 more
    // across the corners, all of the same stretched length:
    const square = Path.rectangle({
      point: [0, 0],
      size: [100, 100],
      dashArray: [14, 8],
      dashAlignment: 'corners'
    })
    const dashes = square.dash({ insert: false }).children
    equals(dashes.length, 20)
    for (const dash of dashes) {
      equals(dash.length, 14 * 100 / 110, null, { tolerance: 1e-6 })
    }
    for (const { point } of square.segments) {
      equals(
        dashes.some(dash =>
          dash.getPointAt(dash.length / 2).isClose(point, 1e-6)
        ),
        true,
        `a dash is centred on ${point}`
      )
    }
    // Without corners, the whole circle is fitted, with no shorter dash where
    // it closes:
    const circle = Path.circle({
      center: [0, 0],
      radius: 80,
      dashArray: [20, 14],
      dashAlignment: 'corners'
    })
    const arcs = circle.dash({ insert: false }).children
    const period = circle.length / Math.round(circle.length / 34)
    equals(arcs.length, Math.round(circle.length / 34))
    for (const arc of arcs) {
      equals(arc.length, period * 20 / 34, null, { tolerance: 1e-6 })
    }
    // Open paths start and end in the middle of a dash:
    const line = new Path({ segments: [[0, 0], [100, 0]] })
    equals(
      line
        .dash({ dashArray: [10, 10], dashAlignment: 'corners', insert: false })
        .children.map(dash => [
          dash.firstSegment.point.x,
          dash.lastSegment.point.x
        ]),
      [[0, 5], [15, 25], [35, 45], [55, 65], [75, 85], [95, 100]],
      null,
      { tolerance: 1e-6 }
    )
  })

  test('PathItem#dash() with dashes that start at a corner', () => {
    // Without a curve of zero length at the start of the second dash:
    const getLengths = path =>
      path.dash({ insert: false }).children.map(dash => dash.segments.length)
    const polyline = new Path({
      segments: [[0, 0], [100, 0], [100, 50]],
      dashArray: [50, 50]
    })
    equals(getLengths(polyline), [2, 2])
    const rectangle = Path.rectangle({
      point: [0, 0],
      size: [100, 37],
      dashArray: [100, 37],
      insert: false
    })
    equals(getLengths(rectangle), [2, 2])
  })

  test('outline() of paper/offset with pen profiles and dashes', () => {
    // Plain paths with the stops of their profiles outline as the items do:
    const segments = [[0, 0], [60, 40], [120, 0]]
    const profile = [
      { offset: 0, scale: 0.2, smooth: true },
      { offset: 70, scale: 1.5, ratio: 0.5, angle: 30, smooth: true },
      { offset: 140, scale: 0.6, smooth: false }
    ]
    const path = new Path({
      segments,
      strokeColor: 'black',
      strokeWidth: 10,
      penProfile: profile,
      insert: false
    })
    for (const dashes of [{}, { dashArray: [30, 15], dashOffset: 5 }]) {
      const item = path.outline({ ...dashes, insert: false })
      const region = outline([{ segments, closed: false, profile }], {
        width: 10,
        ...dashes
      })
      const message = dashes.dashArray ? 'dashed' : 'solid'
      equals(getRegionBounds(region), item.bounds, message, { tolerance: 1e-6 })
      equals(
        region.paths.reduce((area, path) => area + getPathArea(path), 0),
        item.area,
        message,
        { tolerance: 1e-6 }
      )
    }
  })

  test('Pens at corners keep their bevel and miter joins', () => {
    // A pen that is widest at the corner, whose whole circle would reach 20
    // above it:
    const getTop = strokeJoin => {
      const path = new Path({
        segments: [[0, 100], [100, 0], [200, 100]],
        strokeWidth: 20,
        strokeJoin,
        insert: false
      })
      path.penProfile = [
        { index: 0, scale: 1 },
        { index: 1, scale: 2 },
        { index: 2, scale: 1 }
      ]
      return path.outline({ insert: false }).bounds.top
    }
    equals(getTop('round'), -20, null, { tolerance: 0.01 })
    equals(getTop('bevel') > -16, true, 'bevel')
    equals(getTop('miter') < -25, true, 'miter')
  })

  test('Pens that grow faster than they move keep their widest place', () => {
    // A dot on a thin line, between segments and at one:
    for (const segments of [
      [[0, 0], [100, 0]],
      [[0, 0], [50, 0], [100, 0]]
    ]) {
      const path = new Path({ segments, strokeWidth: 20, insert: false })
      path.penProfile = [[0, 0.2], [47, 0.2], [50, 2], [53, 0.2], [100, 0.2]]
        .map(([offset, scale]) => ({ offset, scale, smooth: false }))
      equals(path.outline({ insert: false }).bounds.height, 40, null, {
        tolerance: 0.01
      })
    }
  })

  test('Steps at the start of closed paths end straight across', () => {
    const circle = Path.circle({
      center: [0, 0],
      radius: 100,
      strokeWidth: 10,
      insert: false
    })
    const { point } = circle.firstSegment
    const tangent = circle.getTangentAt(0)
    circle.penProfile = [
      { offset: 0, scale: 1 },
      { offset: 0, scale: 3 },
      { index: 2, scale: 1 }
    ]
    const outline = circle.outline({ insert: false })
    // 12 beside the path, within the wide pen only, right after and before it:
    const [after, before] = [1, -1].map(factor => {
      const near = circle.getNearestPoint(point.add(tangent.multiply(factor)))
      return near.multiply(1.12)
    })
    equals(outline.contains(after), true, 'after the step')
    equals(outline.contains(before), false, 'before the step')
  })

  test('Stops within rounding of the end of a path are at its end', () => {
    const getArea = offset =>
      outline(
        [
          {
            segments: [[0, 0], [30, 0]],
            closed: false,
            profile: [
              { offset: 0, scale: 1.5, smooth: false },
              { offset, scale: 1, ratio: 0.5, angle: 30, smooth: false }
            ]
          }
        ],
        { width: 10 }
      ).paths.reduce((area, path) => area + getPathArea(path), 0)
    equals(getArea(30 - 1e-12), getArea(30), null, { tolerance: 1e-6 })
  })

  test('Pens on either side of steps, within rounding of them', () => {
    // Where rounding leaves the offset of a curve's end short of a step, the
    // pen stays the one before it, also on the curve after it:
    const curve = new Path({
      segments: [
        [[53.17, 182.32], [0, 0], [129.65, -585.83]],
        [[323.5, 127.23], [59.3, 597.06], [0, 0]]
      ],
      strokeWidth: 64.66,
      strokeJoin: 'miter',
      strokeCap: 'square',
      insert: false
    })
    curve.penProfile = [
      { offset: 624.17, scale: 0.11, ratio: 0.27, angle: 177.66 },
      { offset: 624.17, scale: 0.18, angle: -85.57 }
    ]
    equals(checkProfileOutline(paper, curve), [], 'step within the path')
    const path = new Path({
      segments: [[33354, 45397], [8846, 48107]],
      strokeWidth: 5209.84,
      strokeCap: 'square',
      insert: false
    })
    path.penProfile = [
      { offset: path.length, scale: 0.67, angle: -154.77 },
      { offset: path.length, scale: 0.06, ratio: 0.28, smooth: false }
    ]
    equals(
      checkProfileOutline(paper, path),
      [],
      'step at the end of a long path'
    )
  })

  test('PathItem#outline() with dashes from its options', () => {
    const line = new Path({
      segments: [[0, 0], [100, 0]],
      strokeColor: 'black',
      strokeWidth: 10,
      insert: false
    })
    const outline = line.outline({
      dashArray: [20, 30],
      dashOffset: 10,
      insert: false
    })
    equals(
      outline.children.map(child => child.bounds),
      [
        new Rectangle(0, -5, 10, 10),
        new Rectangle(40, -5, 20, 10),
        new Rectangle(90, -5, 10, 10)
      ]
    )
    equals(
      line.outline({ insert: false }).bounds,
      new Rectangle(0, -5, 100, 10)
    )
  })

  test('PathItem#offset(), #outline() and #dash() with null options', () => {
    const line = new Path({
      segments: [[0, 0], [100, 0]],
      strokeColor: 'red',
      strokeWidth: 20,
      dashArray: [10, 10]
    })
    // The results are inserted above the path, as without options:
    const offset = line.offset(10, null)
    equals(offset.pathData, 'M0,-10h100')
    equals(offset.index, line.index + 1)
    const dashes = line.dash(null)
    equals(dashes.children.length, 5)
    equals(dashes.index, line.index + 1)
    const outline = line.outline(null)
    equals(outline.bounds, new Rectangle(0, -10, 90, 20))
    equals(outline.index, line.index + 1)
  })

  test('PathItem#outline() of tight turns, with few curves', () => {
    // The start of the first curve turns tighter than the stroke's radius
    // over a length of 0.3. Its evolute ended in a chain of ever shorter
    // curves where it meets the inner offset:
    const path = new Path({
      segments: [
        [[77.17437, 161.71408], null, [0.10346, 0.51652]],
        [97.87706, 213.84809],
        [80.638, 210.00028]
      ],
      closed: true,
      strokeWidth: 75.03,
      insert: false
    })
    equals(path.outline({ insert: false }).segments.length, 6)
  })

  test('PathItem#outline() of dashed strokes', () => {
    // As the canvas draws them: each dash with the caps of the stroke, the
    // pattern shifted by the dash offset:
    const line = new Path({
      segments: [[0, 0], [100, 0]],
      strokeColor: 'black',
      strokeWidth: 4,
      dashArray: [10, 10],
      insert: false
    })
    const getDashes = item => {
      const outline = item.outline({ insert: false })
      return [outline.children.length, Math.abs(outline.area)]
    }
    equals(getDashes(line), [5, 200])
    line.dashOffset = 5
    equals(getDashes(line), [6, 200])
    // An odd number of lengths repeats, alternating dashes and gaps:
    line.set({ dashArray: [10], dashOffset: 0 })
    equals(getDashes(line), [5, 200])
    line.set({ dashArray: [10, 10], strokeCap: 'round' })
    equals(getDashes(line)[1], 5 * 40 + 5 * Math.PI * 4, null, {
      tolerance: 0.1
    })
    // Patterns without lengths draw the stroke as it is:
    line.set({ dashArray: [0, 0], strokeCap: 'butt' })
    equals(Math.abs(line.outline({ insert: false }).area), 400)
    // Closed paths start the pattern at their first segment:
    const rectangle = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      strokeColor: 'black',
      strokeWidth: 2,
      dashArray: [15, 5],
      insert: false
    })
    equals(getDashes(rectangle), [8, 240])
    // Dashes keep the pens of the pen profile where they lie:
    line.set({ dashArray: [10, 30], strokeCap: 'butt', strokeWidth: 10 })
    line.penProfile = [
      { offset: 0, scale: 0.5 },
      { offset: 100, scale: 2, smooth: false }
    ]
    const dashes = line.outline({ insert: false }).children
    equals(dashes.length, 3)
    equals(dashes[2].bounds.height > dashes[0].bounds.height * 2, true)
  })

  test('PathItem#outline() of pen profiles', () => {
    // Uniform profiles outline the stroke as without them:
    for (const strokeJoin of joins) {
      for (const strokeCap of caps) {
        const style = { strokeWidth: 30, strokeJoin, strokeCap }
        const segments = [[50, 300], [200, 100], [350, 300], [380, 150]]
        const path = new Path({ segments, ...style, insert: false })
        const plain = path.outline({ insert: false })
        path.penProfile = [{ offset: 0, scale: 1 }]
        const profiled = path.outline({ insert: false })
        equals(plain.exclude(profiled, { insert: false }).area, 0, null, {
          tolerance: 0.5
        })
      }
    }
    const createLine = (penProfile, strokeCap = 'butt') => {
      const line = new Path({
        segments: [[0, 0], [100, 0]],
        strokeWidth: 20,
        strokeCap,
        insert: false
      })
      line.penProfile = penProfile
      return line.outline({ insert: false })
    }
    // A flat pen along the line, and across it:
    equals(
      createLine([{ offset: 0, ratio: 0.2 }]).bounds,
      new Rectangle(0, -2, 100, 4)
    )
    equals(
      createLine([{ offset: 0, ratio: 0.2, angle: 90 }]).bounds,
      new Rectangle(0, -10, 100, 20)
    )
    // A taper in a straight line touches its sides behind the pens'
    // centers, where the pens grow along them, with r(s) = 5 + 0.15 s:
    const k = 0.15
    equals(
      createLine([
        { offset: 0, scale: 0.5, smooth: false },
        { offset: 100, scale: 2, smooth: false }
      ]).area,
      25 * Math.sqrt(1 - k * k) * (100 - k * 15),
      null,
      { tolerance: 0.5 }
    )
    // Steps end the parts straight across:
    equals(
      createLine([
        { offset: 0, scale: 0.5 },
        { offset: 40, scale: 0.5 },
        { offset: 40, scale: 2 }
      ]).area,
      40 * 10 + 60 * 40,
      null,
      { tolerance: 0.01 }
    )
    // Also where they lie on a smooth joint between curves:
    const stepJoint = new Path({
      segments: [[0, 0], [40, 0], [100, 0]],
      strokeWidth: 20,
      insert: false
    })
    stepJoint.penProfile = [
      { offset: 0, scale: 0.5 },
      { offset: 40, scale: 0.5 },
      { offset: 40, scale: 2 }
    ]
    equals(
      stepJoint.outline({ insert: false }).area,
      40 * 10 + 60 * 40,
      null,
      { tolerance: 0.01 }
    )
    // Pens that change up to the step leave no gap there:
    for (const segments of [
      [[0, 0], [100, 0]],
      [[0, 0], [40, 0], [100, 0]]
    ]) {
      const path = new Path({ segments, strokeWidth: 20, insert: false })
      path.penProfile = [
        { offset: 0, scale: 0.5, smooth: false },
        { offset: 40, scale: 1, smooth: false },
        { offset: 40, scale: 2, smooth: false },
        { offset: 100, scale: 0.5, smooth: false }
      ]
      const outline = path.outline({ insert: false })
      equals(outline instanceof Path, true, 'in one piece')
      equals(
        [39, 40, 41].map(x => outline.contains([x, 0])),
        [true, true, true]
      )
      equals(outline.contains([41, 19]), true, 'the whole pen after the step')
      equals(outline.contains([39, 11]), false, 'and not before it')
    }
    // Where the pen grows faster than it moves, it covers its own motion:
    const burst = createLine([
      { offset: 0, scale: 0.1 },
      { offset: 10, scale: 3 },
      { offset: 100, scale: 1 }
    ])
    const pen = Path.circle({ center: [10, 0], radius: 30, insert: false })
    equals(pen.subtract(burst, { insert: false }).area, 0, null, {
      tolerance: 0.5
    })
    // Where the strips of smooth segments meet, the union leaves no slit
    // towards the path:
    const wave = new Path({
      segments: [[100, 320], [260, 180], [420, 420]],
      strokeWidth: 60,
      strokeCap: 'round',
      insert: false
    })
    wave.smooth({ type: 'catmull-rom' })
    wave.penProfile = [
      { offset: 0, scale: 1.2, ratio: 0.15, angle: 0 },
      { offset: wave.length, angle: 180 }
    ]
    const peak = new Point(260, 180)
    equals(
      wave.outline({ insert: false }).getNearestPoint(peak).getDistance(peak) >
      1,
      true
    )
    // Where the pen changes smoothly, across curves and stops, the pieces of
    // the sides meet in the same points and continue each other, so the
    // outline has no seams there: no points close together, and no slight
    // kinks, which the seams had at 1° to 4°:
    const pressure = new Path({
      segments: [[100, 320], [260, 180], [420, 420], [580, 180], [740, 320]],
      strokeWidth: 60,
      insert: false
    })
    pressure.smooth({ type: 'catmull-rom' })
    const { length } = pressure
    pressure.penProfile = [
      { offset: 0, scale: 0.2, ratio: 0.15, angle: -35, smooth: true },
      { offset: length * 0.3, scale: 1.4 },
      { offset: length * 0.7, scale: 1.1 },
      { offset: length, scale: 0.2, smooth: true }
    ]
    const getSeams = outline =>
      outline.segments.filter(segment => {
        const { handleIn, handleOut } = segment
        const kink =
          handleIn.isZero() || handleOut.isZero()
            ? 0
            : 180 - Math.abs(handleIn.getDirectedAngle(handleOut))
        return (
          segment.point.getDistance(segment.next.point) < 0.5 ||
          kink > 0.1 && kink < 5
        )
      }).length
    const pressureOutline = pressure.outline({ insert: false })
    equals(getSeams(pressureOutline), 0, 'seams')
    // The sides take as few cubics as stay within the tolerance, with the
    // times of the points on them refined:
    equals(pressureOutline.segments.length, 26)
    // Sides that are straight are lines, without handles:
    const straight = new Path({
      segments: [[100, 100], [400, 100]],
      strokeWidth: 40,
      insert: false
    })
    straight.penProfile = [{ offset: 0, scale: 1, ratio: 0.3, angle: 30 }]
    equals(
      straight.outline({ insert: false }).pathData,
      'M86.01379,88.73057h300l27.97243,22.53886h-300z',
      'straight sides'
    )
    equals(getDeviation(pressure, pressureOutline) < 0.1, true, 'tolerance')
    // Also at a smooth stop between curves:
    const joint = pressure.clone({ insert: false })
    joint.penProfile = pressure.penProfile.concat({
      offset: joint.segments[2].location.offset,
      scale: 1.2
    })
    equals(getSeams(joint.outline({ insert: false })), 0, 'seams at joint')
    // Stops that keep values in straight lines add no pens, also where their
    // slopes on both sides differ in the last digits:
    const taper = new Path({
      segments: [[100, 320], [260, 140], [420, 420], [580, 180], [740, 320]],
      strokeWidth: 60,
      insert: false
    })
    taper.smooth({ type: 'catmull-rom' })
    const taperEnds = [
      { offset: 0, scale: 0.2, ratio: 0.15, angle: -35, smooth: false },
      {
        offset: taper.length,
        scale: 1.4,
        ratio: 0.5,
        angle: 60,
        smooth: false
      }
    ]
    taper.penProfile = taperEnds
    const taperOutline = taper.outline({ insert: false })
    const stop = taper.getPenAt(taper.segments[2].location.offset)
    stop.smooth = false
    taper.penProfile = [taperEnds[0], stop, taperEnds[1]]
    equals(
      taper.outline({ insert: false }).segments.length,
      taperOutline.segments.length,
      'segments with straight stop'
    )
    // The round caps meet the sides where they end, instead of crossing them
    // close to there:
    pressure.strokeCap = 'round'
    equals(
      pressure
        .outline({ insert: false })
        .segments.filter(
          segment => segment.point.getDistance(segment.next.point) < 0.5
        ).length,
      0,
      'points close together'
    )
    // Pens that turn much faster than they move, with points that touch the
    // edge appearing and vanishing between the samples:
    const spin = new Path({
      pathData: (
        'M100,320c0,0 110.15211,-146.61749 160,-140c58.06213,7.70796 ' +
        '106.66667,240 160,240c53.33333,0 101.93787,-232.29204 160,-240' +
        'c49.84789,-6.61749 160,140 160,140'
      ),
      strokeWidth: 60,
      strokeCap: 'round',
      insert: false
    })
    spin.penProfile = [
      { offset: 0, scale: 0.2, ratio: 0.15, angle: -35, smooth: true },
      { offset: 308.64439, scale: 1.03, angle: -47.47409 },
      { offset: 720.17024, scale: 1.1 },
      {
        offset: 1028.81462,
        scale: 3.2,
        ratio: 1.29,
        angle: 2378.48632,
        smooth: true
      }
    ]
    // The last pen lies within the outline, sampled on its exact ellipse, as
    // the cubics of Path.ellipse() bulge out a little. Its edge is the
    // outline's there:
    const end = spin.lastSegment.point
    const outline = spin.outline({ insert: false })
    const outside = []
    for (let i = 0; i < 360; i++) {
      const angle = i * Math.PI / 180
      const point = end.add(
        new Point(96 * Math.cos(angle), 96 * 1.29 * Math.sin(angle)).rotate(
          2378.48632
        )
      )
      if (
        !outline.contains(point) &&
        outline.getNearestPoint(point).getDistance(point) > 0.01
      ) {
        outside.push(point)
      }
    }
    equals(outside.length, 0, 'the last pen')
    equals(getDeviation(spin, outline) < 0.2, true, 'outside the pens')
    // Smooth profiles change their pens along curves, which the outline
    // follows as exactly:
    const brush = new Path({
      segments: [[0, 0], [[150, 80], [-60, 0], [60, 0]], [300, 0]],
      strokeWidth: 40,
      strokeCap: 'round',
      insert: false
    })
    brush.penProfile = [
      { offset: 0, scale: 0.2, ratio: 0.3, angle: 0 },
      { offset: 120, scale: 1.5, ratio: 1 },
      { offset: 220, scale: 0.6, angle: 120 },
      { offset: brush.length, scale: 1.2, ratio: 0.2, angle: 30 }
    ]
    equals(
      getDeviation(brush, brush.outline({ insert: false })) < 0.15,
      true,
      'smooth profiles'
    )
    // Samples at the ends of pieces stay on their curves, also where
    // rounding would take them beyond:
    const hook = new Path({
      pathData:
        'M695,173c0,0 10,11 0,211c10,-200 -178.35136999999997,-72.70272999999997 -600,-100z',
      strokeWidth: 4,
      insert: false
    })
    hook.penProfile = [
      { offset: 88.89864587887895, scale: 0.01, angle: 0 },
      { offset: 88.89864587887895, scale: 0.5378344890372057 },
      {
        offset: 909.1328934785826,
        scale: 1.5462994098413265,
        angle: 894.3395560580952
      }
    ]
    equals(hook.outline({ insert: false }).isEmpty(), false)
    // Strips whose ends stand still, where a curve slows down sharply at its
    // end, sweep nothing, instead of sides fitted to noise:
    const stall = new Path({
      segments: [
        [[27768.474, 36165.767], [0, 0], [56.114, 2.44]],
        [[30544.58, 35227.701], [-465.712, -857.933], [463.507, 853.87]],
        [[25350.015, 40884.779], [927.15, -383.875], [-607.547, 251.547]],
        [[23400.244, 41184.607], [653.632, -71.798], [-411.34, 45.184]],
        [[22253.338, 40709.436], [389.452, 139.892], [-4404.194, -1581.993]],
        [[11128.562, 34371.612], [5141.093, -546.481], [0, 0]]
      ],
      closed: true,
      strokeWidth: 12942.21,
      insert: false
    })
    stall.penProfile = [{ offset: 0, scale: 1.64 }]
    equals(stall.outline({ insert: false }).curves.length < 100, true)
    // Round caps are the pens at the ends:
    equals(
      createLine([{ offset: 0, ratio: 0.5, angle: 90 }], 'round').bounds,
      new Rectangle(-5, -10, 110, 20)
    )
    // Closed paths join their last curves to the first ones with the pens
    // at their ends, wherever they start:
    for (const strokeJoin of joins) {
      const createTriangle = (segments, offset) => {
        const triangle = new Path({
          segments,
          closed: true,
          strokeWidth: 20,
          strokeJoin,
          insert: false
        })
        const { length } = triangle
        triangle.penProfile = [
          { offset: offset % length, scale: 0.5 },
          { offset: (offset + length / 2) % length, scale: 2 }
        ]
        return triangle.outline({ insert: false })
      }
      const triangle1 = createTriangle([[0, 0], [200, 0], [100, 150]], 0)
      const triangle2 = createTriangle(
        [[200, 0], [100, 150], [0, 0]],
        2 * Math.hypot(100, 150)
      )
      equals(triangle1.exclude(triangle2, { insert: false }).area, 0, null, {
        tolerance: 0.01
      })
    }
    // Where a curve turns back sharply, the sides swing around the pen in a
    // short stretch, between the points that the fits sample:
    const cusp = new Path({
      segments: [
        [[0, 0], [0, 0], [0.45, -2.02]],
        [[-0.97, 6.13], [0.08, -2.07], [0, 0]]
      ],
      strokeWidth: 60,
      insert: false
    })
    cusp.penProfile = [{ offset: 0, scale: 0.84, ratio: 0.72, angle: 130 }]
    equals(
      getDeviation(cusp, cusp.outline({ insert: false })) < 0.2,
      true,
      'cusp'
    )
    // Bevel joins reach into the sides along the pens, which turn tightly
    // where flat ones touch the sides:
    const bevel = new Path({
      segments: [
        [0, 0],
        [[12.94, 0.65], [0.02, 0.06], [-1.7, -4.47]],
        [107.36, -102.88]
      ],
      strokeWidth: 70,
      strokeJoin: 'bevel',
      insert: false
    })
    bevel.penProfile = [{ offset: 0, scale: 0.04, ratio: 0.36 }]
    equals(
      getDeviation(bevel, bevel.outline({ insert: false })) < 0.1,
      true,
      'bevel join'
    )
    // Joins reach into the parts along the curves, also where a side runs
    // against its curve, as it does where the curve bends more tightly than
    // the pen. The outline then is that of the plain stroke:
    const hooked = new Path({
      segments: [
        [[77.17437, 161.71408], [0, 0], [0.10346, 0.51652]],
        [97.87706, 213.84809],
        [80.638, 210.00028]
      ],
      closed: true,
      strokeWidth: 75.03,
      strokeJoin: 'miter',
      insert: false
    })
    const plain = hooked.outline({ insert: false })
    hooked.penProfile = [{ offset: 0, scale: 1 }]
    equals(
      hooked.outline({ insert: false }).exclude(plain, { insert: false }).area,
      0,
      'join at a hook',
      { tolerance: 1 }
    )
    // A sliver that is left out at the end of a curve is added where the
    // next curve doesn't start in its points, as it does at a join that is
    // nearly smooth. Without it, a notch reaches into the stroke there:
    const notched = new Path({
      segments: [
        [[328.59799, 30.36696], [0, 0], [-4.2192, 1.55346]],
        [[317.03595, 37.31342], [0.33622, -0.29221], [-0.29045, 0.25243]],
        [[315.52567, 39.8936], [-0.76252, 0.64164], [0.62766, -0.52815]],
        [[344.25587, 11.76885], [-0.26297, 0.2066], [0, 0]]
      ],
      strokeWidth: 17.59,
      strokeJoin: 'bevel',
      strokeCap: 'round',
      insert: false
    })
    notched.penProfile = [{ offset: 0, scale: 0.18 }]
    const notchedOutline = notched.outline({ insert: false })
    equals(
      notchedOutline.contains(new Point(316.33, 36.44)),
      true,
      'sliver before a join'
    )
    // Before a square cap, the cap starts where the sliver does, so that it
    // shares its edge with the strip before it, and they become one path:
    const capped = new Path({
      segments: [
        [384.49771, 164.75992],
        [[408.92442, 153.37565], [-8.54776, 2.77105], [9.6947, -3.14286]],
        [463.88381, 137.10238]
      ],
      strokeWidth: 120,
      strokeCap: 'square',
      insert: false
    })
    capped.penProfile = [{ offset: 0, scale: 1 }]
    equals(
      capped.outline({ insert: false }).className,
      'Path',
      'sliver before a square cap'
    )
    // Where closed paths close smoothly, the slivers left out at the end are
    // added, as the first part can't start where they do:
    const closing = new Path({
      segments: [
        [[450.64579, 94.16747], [-9.17498, -2.4528], [9.17498, 2.4528]],
        [[711.05569, 189.66125], [1.70443, 7.29173], [0, 0]]
      ],
      closed: true,
      strokeWidth: 9.36,
      insert: false
    })
    const closingPlain = closing.outline({ insert: false })
    closing.strokeWidth = 72
    closing.penProfile = [{ offset: 0, scale: 0.13 }]
    equals(
      Math.max(
        ...closing
          .outline({ insert: false })
          .curves.map(({ point1 }) =>
            closingPlain.getNearestPoint(point1).getDistance(point1)
          )
      ) < 1,
      true,
      'sliver before a smooth closing joint'
    )
    // Where the pen turns faster than it moves, bevel and miter joins cover
    // the middle of the pen between the strips of the parts, but not the gap
    // that none of the pens reach:
    const spinning = new Path({
      segments: [[0, 0], [100, 0], [100 + 40 * Math.cos(1), 40 * Math.sin(1)]],
      strokeWidth: 120,
      strokeJoin: 'bevel',
      strokeCap: 'butt',
      insert: false
    })
    spinning.penProfile = [
      { offset: 0, scale: 1, ratio: 0.2, angle: 0 },
      { offset: spinning.length, scale: 1, ratio: 0.2, angle: 360 }
    ]
    const spinningOutline = spinning.outline({ insert: false })
    equals(
      spinningOutline.contains(new Point(116.8, -43)),
      true,
      'join between strips'
    )
    equals(
      spinningOutline.contains(new Point(77.7, 15.6)),
      false,
      'gap that no pen reaches'
    )
    // Round joins are the pen's arc on the outer side of the turn, so that
    // they don't reach beyond butt caps closer than the pen is wide:
    const short = new Path({
      segments: [
        [5.2913339, 1.0973412],
        [
          [5.3404572, 1.0811627],
          [-0.0161921, 0.0059179],
          [0.0610638, -0.0223178]
        ],
        [5.7842314, 1.0352302]
      ],
      strokeWidth: 120,
      strokeJoin: 'round',
      strokeCap: 'butt',
      insert: false
    })
    const { area } = short.outline({ insert: false })
    short.penProfile = [{ offset: 0, scale: 1 }]
    equals(short.outline({ insert: false }).area, area, 'round join', {
      tolerance: 100
    })
    // Also where the pen changes along the parts, which adds only the
    // segment of the pen between the arc and the bevel join:
    const changing = join =>
      new Path({
        segments: [
          [0, 0],
          [100, 0],
          [100 + 20 * Math.cos(1), 20 * Math.sin(1)]
        ],
        strokeWidth: 120,
        strokeJoin: join,
        strokeCap: 'butt',
        penProfile: [
          { offset: 0, scale: 1 },
          { offset: 120, scale: 0.9 }
        ],
        insert: false
      }).outline({ insert: false }).area
    const radius = 60 * (1 - 0.1 * 100 / 120)
    equals(
      changing('round') - changing('bevel'),
      radius ** 2 / 2 * (1 - Math.sin(1)),
      'round join of a changing pen',
      { tolerance: 10 }
    )
    // Where the pen steps at the join, the pen before takes the first half
    // of the turn, and the one after the second:
    const stepped = join =>
      new Path({
        segments: [
          [0, 0],
          [100, 0],
          [100 + 20 * Math.cos(1), 20 * Math.sin(1)]
        ],
        strokeWidth: 120,
        strokeJoin: join,
        strokeCap: 'butt',
        penProfile: [
          { offset: 0, scale: 1 },
          { offset: 100, scale: 1 },
          { offset: 100, scale: 0.8 }
        ],
        insert: false
      }).outline({ insert: false }).area
    equals(
      stepped('round') - stepped('bevel'),
      (60 ** 2 + 48 ** 2) / 4 - 60 * 48 / 2 * Math.sin(1),
      'round join of a pen that steps',
      { tolerance: 10 }
    )
    // Round joins overlap the parts instead of meeting them along their
    // ends, which left a slit into the stroke at this sharp corner:
    const cornered = new Path({
      segments: [[[26703, 28284], [0, 0], [6548, -7558]], [15231, 16971]],
      closed: true,
      strokeWidth: 11411.52,
      strokeJoin: 'round',
      insert: false
    })
    const thin = cornered.clone({ insert: false })
    thin.strokeWidth *= 0.05
    const corneredPlain = thin.outline({ insert: false })
    cornered.penProfile = [{ offset: 0, scale: 0.05 }]
    equals(
      Math.max(
        ...cornered
          .outline({ insert: false })
          .curves.map(({ point1 }) =>
            corneredPlain.getNearestPoint(point1).getDistance(point1)
          )
      ) < 1,
      true,
      'round join at a sharp corner'
    )
    // A curve that starts without a handle folds its strip at once, which
    // left a hairline behind the butt cap:
    const sudden = new Path({
      pathData: 'M695,173c0,0 10,11 0,211',
      strokeWidth: 62,
      strokeCap: 'butt',
      penProfile: [{ offset: 0, scale: 1 }],
      insert: false
    })
    equals(
      sudden.outline({ insert: false }).className,
      'Path',
      'fold at a start without a handle'
    )
  })

  // Outlines of pen profiles that went wrong once, checked against the
  // pens that they stroke with, see test/offsetting/check.mjs:
  test('PathItem#outline() of pen profiles without hairlines', () => {
    // The fold of the profile ends where the curve arrives in a sharp hook,
    // and the union kept a line of no area there, out from the outline:
    const path = new Path({
      segments: [
        [[44576.835, 29723.128], [0, 0], [113.643, 259.69]],
        [[45023.597, 30446.72], [-128.386, 252.726], [26.227, -51.628]],
        [[43997.211, 32509.914], [15.76, -966.758], [0, 0]],
        [[47491.905, 43619.426], [-11.583, -75.673], [0, 0]],
        [[48095.124, 48181.179], [0, 0], [0, 0]]
      ],
      strokeWidth: 1985.66,
      strokeJoin: 'round',
      strokeCap: 'round',
      insert: false
    })
    path.penProfile = [{ offset: 3533.48, scale: 0.04 }]
    equals(checkProfileOutline(paper, path), [])
  })

  test('PathItem#outline() of pen profiles against their pens', () => {
    // Strips that are thinner than the tolerance on average can still be
    // thick where they taper, so they aren't slivers to leave out:
    const tapering = new Path({
      segments: [
        [[351.67, 390.1], [0, 0], [556.07, -225.37]],
        [[8.56, 202.88], [0, 0], [0, 0]]
      ],
      strokeWidth: 113.8,
      strokeJoin: 'miter',
      strokeCap: 'butt',
      insert: false
    })
    tapering.penProfile = [
      { offset: 397.31, scale: 0.53 },
      { offset: 309.57, scale: 0.03, ratio: 0.21, angle: 218.24 },
      { offset: 349.3, scale: 1.6, angle: 30.44 },
      { offset: 768.91, scale: 0.16, angle: -82.67 }
    ]
    equals(checkProfileOutline(paper, tapering), [], 'tapering strips')
    // Narrow strips can vanish and appear again between two samples
    // without their ends moving far on the pen:
    const turning = new Path({
      segments: [
        [[35.99971, 456.68203], [0, 0], [-3.27969, -8.24484]],
        [[21.77263, 434.18329], [5.84564, 6.67549], [0, 0]],
        [[17.73618, 431.77267], [-1.38228, -0.75882], [21.14371, 11.60704]],
        [[54.97071, 471.02868], [-16.93929, -19.07439], [0.39668, 0.44668]],
        [[74.54154, 446.81103], [-7.66513, 6.18365], [19.09956, -15.40809]],
        [[106.33251, 420.46671], [0.23412, 7.86757], [0, 0]]
      ],
      strokeWidth: 42.32,
      strokeJoin: 'round',
      strokeCap: 'square',
      insert: false
    })
    turning.penProfile = [
      { offset: 108.71, scale: 0.04, ratio: 0.52, angle: -109.18 },
      { offset: 132.77, scale: 0.25, ratio: 0.15, angle: 352.02 }
    ]
    equals(checkProfileOutline(paper, turning), [], 'narrow strips')
    // Where a curve continues a loop, the parts on both sides of the joint
    // can miss each other, and the union leaves no slit between them:
    const loop = new Path({
      segments: [
        [[286.58, 148.84], [0, 0], [9.46, -99.55]],
        [[286.58, 148.84], [0, 0], [538.87, 263.85]],
        [[188.61, 460.4], [186.08, -570.42], [0, 0]],
        [[188.61, 460.4], [-85.69, 51.55], [85.69, -51.55]]
      ],
      closed: true,
      strokeWidth: 136.13,
      strokeJoin: 'round',
      strokeCap: 'round',
      insert: false
    })
    loop.penProfile = [
      {
        offset: 875.18,
        scale: 0.06,
        ratio: 0.32,
        angle: -171.69,
        smooth: false
      },
      { offset: 344.7, scale: 1.27, ratio: 0.52, angle: 142 }
    ]
    equals(checkProfileOutline(paper, loop), [], 'continued loop')
    // Where a sliver is left out in a tight turn, the strips around it still
    // meet, and the union leaves no slit between them:
    const sliverHook = new Path({
      segments: [
        [[1.96, 0.15], [0, 0], [0, 0]],
        [[3.91, 0.19], [0.18, 0.08], [-0.18, -0.08]],
        [[3.75, 4.35], [0, 0], [0, 0]]
      ],
      strokeWidth: 0.07,
      strokeJoin: 'bevel',
      strokeCap: 'butt',
      insert: false
    })
    sliverHook.penProfile = [
      { offset: 10.62, scale: 0.37, ratio: 0.47, smooth: false }
    ]
    equals(checkProfileOutline(paper, sliverHook), [], 'sliver in a hook')
    // A curve that reverses along its line is swept in straight runs, which
    // share its length, so the profile reaches the end of the path:
    const reversal = new Path({
      segments: [
        [[149.72, 451.36], [-98.58, 16.82], [98.58, -16.82]],
        [[149.72, 451.36], [0, 0], [0, 0]]
      ],
      closed: true,
      strokeWidth: 68.78,
      strokeJoin: 'round',
      strokeCap: 'round',
      insert: false
    })
    reversal.penProfile = [
      { offset: 0, scale: 0.13, angle: -151.84 },
      { offset: 611.18, scale: 0.01 }
    ]
    equals(checkProfileOutline(paper, reversal), [], 'reversing curve')
    // Where the strips change more than once between two samples, the
    // sides split at the first of the changes:
    const changes = new Path({
      segments: [
        [[6257.086, 14706.016], [0, 0], [0, 0]],
        [[6061.157, 14764.972], [47.374, 94.429], [-116.166, -231.548]],
        [[-592.36, 10011.299], [696.249, 237.759], [-897.572, -306.509]],
        [[-3401.212, 9556.77], [936.284, 151.51], [0, 0]]
      ],
      strokeWidth: 4004.72,
      strokeJoin: 'round',
      strokeCap: 'butt',
      insert: false
    })
    changes.penProfile = [
      {
        offset: 11419.52,
        scale: 0.01,
        ratio: 0.84,
        angle: -261.02,
        smooth: false
      },
      { offset: 10993.11, scale: 1.4 },
      { offset: 9197.46, scale: 0.04, ratio: 1.37, smooth: false }
    ]
    equals(checkProfileOutline(paper, changes), [], 'strip changes')
    // The check finds the nearest pens also where they change faster than
    // it samples them:
    const fastTaper = new Path({
      segments: [
        [1633, 9054],
        [31507, 35788]
      ],
      strokeWidth: 9544.47,
      strokeCap: 'butt',
      insert: false
    })
    fastTaper.penProfile = [
      { offset: 27214.55, scale: 1.37 },
      { offset: 28431.94, scale: 0.82 }
    ]
    equals(checkProfileOutline(paper, fastTaper), [], 'fast taper')
    // Where a piece folds over, its halves connect the strips around it, also
    // where they are thin, or where slivers moved the sides:
    const folds = {
      'fold of two slivers in a loop': {
        segments: [
          [[286.58, 148.84], [0, 0], [9.46, -99.55]],
          [[286.58, 148.84], [-8.09, 18.29], [538.87, 263.85]],
          [[188.61, 460.4], [186.08, -570.42], [-186.08, 570.42]],
          [[188.61, 460.4], [-85.69, 51.55], [85.69, -51.55]]
        ],
        closed: true,
        strokeWidth: 136.13,
        strokeJoin: 'round',
        strokeCap: 'round',
        penProfile: [
          {
            offset: 875.1773676354364,
            scale: 0.06,
            ratio: 0.32,
            angle: -171.69,
            smooth: false
          },
          { offset: 344.7, scale: 1.27, ratio: 0.52, angle: 142 }
        ]
      },
      'fold of two slivers in a tight turn': {
        segments: [
          [[2.9, 3.5], [0, 0], [0, 0]],
          [[4.98, 0.17], [-0.12, 0.16], [0.12, -0.16]],
          [[0.79, 3.92], [0, 0], [0, 0]]
        ],
        strokeWidth: 1.36,
        strokeJoin: 'round',
        strokeCap: 'butt',
        penProfile: [{ offset: 2.14, scale: 0.35, ratio: 1.44 }]
      },
      'fold with one sliver in a tight turn': {
        segments: [
          [[1.71, 3.61], [2.94, 0.58], [0, 0]],
          [[2.56, 3.99], [0.04, 0.2], [-0.04, -0.2]],
          [[4.96, 1.63], [-1, -0.04], [1.84, -2.37]],
          [[1.63, 2.93], [0.52, -0.85], [0, 0]],
          [[4.22, 0.49], [-5.75, 1.73], [0.8, 2.89]]
        ],
        closed: true,
        strokeWidth: 1.13,
        strokeJoin: 'bevel',
        strokeCap: 'round',
        penProfile: [
          { offset: 18.97, scale: 0.01, angle: -147.52 },
          {
            offset: 9.24,
            scale: 0.63,
            ratio: 0.62,
            angle: 218.42,
            smooth: false
          }
        ]
      },
      'fold that starts where a sliver moved the sides': {
        segments: [
          [[1.81, 4.24], [0, 0], [2.93, 5.24]],
          [[0.25, 4.52], [0, 0], [0, 0]],
          [[0.86, 2.89], [-2.23, 5.57], [-2.28, -1.94]]
        ],
        closed: true,
        strokeWidth: 1.47,
        strokeJoin: 'round',
        strokeCap: 'round',
        penProfile: [
          {
            offset: 16.31968273421951,
            scale: 0.3,
            angle: -204.46,
            smooth: false
          },
          { offset: 17.67, scale: 2.38, ratio: 0.05, angle: -354.92 }
        ]
      }
    }
    for (const [name, { penProfile, ...props }] of Object.entries(folds)) {
      const path = new Path({ ...props, insert: false })
      path.penProfile = penProfile
      equals(checkProfileOutline(paper, path), [], name)
    }
    // Where a fold's still point runs out and back along a chord, the fitted
    // side doesn't fold back past the points it passes:
    const foldBack = new Path({
      segments: [
        [[459.42667, 248.47858], [0, 0], [-6.92004, 6.54606]],
        [[438.65066, 268.10086], [6.25816, -7.18145], [-2.88095, 3.30599]],
        [[432.27138, 279.60607], [1.3824, -4.16154], [-2.15847, 6.49778]],
        [[428.75397, 299.8434], [2.20508, -6.48211], [-0.10302, 0.30283]],
        [[424.22235, 311.17], [0.17107, -5.87233], [-0.14639, 5.02529]],
        [[426.09466, 326.13559], [-0.09197, -5.02658], [0.01516, 0.82854]],
        [[424.48318, 325.42584], [-0.44616, -0.38138], [0.25446, 0.21751]],
        [[436.54813, 335.07129], [-4.02165, -3.21515], [0, 0]]
      ],
      strokeWidth: 7.87,
      strokeJoin: 'round',
      strokeCap: 'round',
      insert: false
    })
    foldBack.penProfile = [
      { offset: 92.11249013439037, scale: 2.48, angle: -92.54, smooth: false },
      { offset: 77.58, scale: 0.01, angle: -114.68 },
      { offset: 89.90947251479375, scale: 1.21, ratio: 0.07 },
      { offset: 54.72, scale: 0.04, ratio: 1.21, angle: 95.79, smooth: false }
    ]
    equals(checkProfileOutline(paper, foldBack), [], 'still point folding back')
    // Where the path runs along a flat pen, a sliver of a strip is too thin
    // to add, but one of its sides too long for the next strip to start in
    // its place. It stays, as the strips around it would miss each other.
    // The exact values matter here:
    const flatNib = new Path({
      segments: [
        [[82.88648830726743, 322.55005619488657], [0, 0], [0, 0]],
        [
          [271.4905671682209, 175.03099276684225],
          [-52.472294012712695, -11.39504572095288],
          [58.3263092650256, 12.666321785900578]
        ],
        [
          [407.93539399281144, 437.5390107370913],
          [-52.70093718466802, -3.7619945641484946],
          [55.293062420594424, 3.9470303826383315]
        ],
        [
          [597.6554817240685, 172.83731224946678],
          [-58.41661112008137, 1.6209399711760568],
          [46.83705537873868, -1.2996312819229558]
        ],
        [[728.8645133655518, 335.974610960111], [0, 0], [0, 0]]
      ],
      strokeWidth: 60,
      strokeJoin: 'round',
      strokeCap: 'round',
      insert: false
    })
    flatNib.penProfile = [
      { offset: 0, scale: 1, ratio: 0.2, angle: 30 },
      { offset: flatNib.length, scale: 0, ratio: 0.2, angle: 30 }
    ]
    equals(checkProfileOutline(paper, flatNib), [], 'sliver along a flat pen')
    // Where one end of the pen changes its motion twice between two samples,
    // around a change of the other end, both changes are found:
    const doubleChange = new Path({
      segments: [
        [[459.42667, 248.47858], [0, 0], [0, 0]],
        [[432.27138, 279.60607], [0, 0], [0, 0]],
        [[424.22235, 311.17], [0, 0], [0, 0]],
        [[426.09466, 326.13559], [0, 0], [0.01516, 0.82854]],
        [[424.48318, 325.42584], [-0.44616, -0.38138], [0, 0]]
      ],
      strokeWidth: 7.87,
      strokeJoin: 'round',
      strokeCap: 'round',
      insert: false
    })
    doubleChange.penProfile = [
      { offset: 92.11249013439037, scale: 2.48, angle: -92.54, smooth: false },
      { offset: 89.90947251479375, scale: 1.21, ratio: 0.07 },
      { offset: 54.72, scale: 0.04, ratio: 1.21, angle: 95.79, smooth: false }
    ]
    equals(checkProfileOutline(paper, doubleChange), [], 'double change')
    // The strips of a fold share a loop, which the union finds them to
    // overlap in, also where rounding moves their copies of it apart:
    const foldLoop = new Path({
      segments: [
        [[0.13, 0.22], [0, 0], [0, 0]],
        [[2.46, 0.4], [0, 0], [0.68, 0.74]],
        [[3.03, 1.13], [6, 0.2], [0, 0]]
      ],
      strokeWidth: 0.16,
      strokeJoin: 'bevel',
      strokeCap: 'butt',
      insert: false
    })
    foldLoop.penProfile = [{ offset: 1.91, scale: 0.38, angle: 160.52 }]
    equals(checkProfileOutline(paper, foldLoop), [], 'loop in a fold')
  })
})

// The outlines of the strokes of the cases in test/offsetting/cases.json, at
// one width. The ones in known.json are expected to fail, until they're fixed.
// test/offsetting/sweep.mjs checks all widths, and fuzz.mjs finds new cases.
describe('PathItem offsetting', () => {
  beforeAll(() => {
    new Project(new Size(2000, 2000))
  })

  const strokeWidth = 62
  for (const entry of cases) {
    for (const strokeJoin of joins) {
      for (const strokeCap of caps) {
        const key = `${entry.name} / ${strokeJoin} ${strokeCap} ${strokeWidth}`
        ;(key in known ? test.fails : test)(key, () => {
          const path = createPath(paper, entry, {
            strokeWidth,
            strokeJoin,
            strokeCap
          })
          expect(checkOutline(paper, path)).toEqual([])
        })
      }
    }
  }

  // The same with uniform pen profiles, which outline the strokes by the
  // pens' sweep instead:
  for (const entry of cases) {
    for (const strokeJoin of joins) {
      for (const strokeCap of caps) {
        const key = `${entry.name} / ${strokeJoin} ${strokeCap} profile`
        test(key, () => {
          const path = createPath(paper, entry, {
            strokeWidth,
            strokeJoin,
            strokeCap
          })
          path.penProfile = [{ offset: 0, scale: 1 }]
          expect(checkOutline(paper, path)).toEqual([])
        })
      }
    }
  }

  // Both engines give the same outline of uniform strokes. Each lies within
  // the tolerance of the true outline, so they lie within twice that of each
  // other, measured both ways:
  const getDistance = (outline, other) => {
    let max = 0
    for (const curve of outline.curves) {
      for (let i = 0; i <= 16; i++) {
        const point = curve.getPointAtTime(i / 16)
        max = Math.max(max, other.getNearestPoint(point).getDistance(point))
      }
    }
    return max
  }
  for (const entry of cases) {
    for (const strokeJoin of joins) {
      for (const strokeCap of caps) {
        const key = `${entry.name} / ${strokeJoin} ${strokeCap} engines`
        ;(key in known ? test.fails : test)(key, () => {
          const style = { strokeWidth, strokeJoin, strokeCap }
          const path = createPath(paper, entry, style)
          const profiled = createPath(paper, entry, style)
          profiled.penProfile = [{ offset: 0, scale: 1 }]
          const outline = path.outline({ insert: false })
          const other = profiled.outline({ insert: false })
          const tolerance = 2 * getTolerance(strokeWidth / 2)
          expect(getDistance(outline, other)).toBeLessThan(tolerance)
          expect(getDistance(other, outline)).toBeLessThan(tolerance)
        })
      }
    }
  }

  test('Path#offset() keeps straight segments collinear with butt caps', () => {
    const path = new Path([[0, 0], [50, 0], [50, 100], [10, 100], [10, 200]])
    const offset = path.offset(-10, { insert: false })
    equals(offset.segments.length, 5)
    equals(offset.length, 270)
  })

  test('getCurvatureExtrema() and getCuspTimes() find exact grid extrema', () => {
    const arch = [0, 0, 30, -60, 70, -60, 100, 0]
    equals(getCurvatureExtrema(arch), [0.5])
    equals(getCuspTimes(arch, 40).length, 2)
  })

  test('Path#outline() keeps wide bulbs of thin-ratio CCW holes', () => {
    const path = new Path({
      segments: [
        [0, 0],
        [2000, 0],
        [2000, 20.02],
        [1012, 20.02],
        [1012, 42.02],
        [990, 42.02],
        [990, 20.02],
        [0, 20.02]
      ],
      closed: true,
      strokeWidth: 20,
      insert: false
    })
    const outlined = path.outline({ insert: false })
    equals(outlined.className, 'CompoundPath')
    equals(outlined.children.length, 2, 'keeps the inner hole')
  })
})
