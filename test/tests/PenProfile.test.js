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
  CompoundPath,
  Path,
  PenStop,
  Point,
  Project,
  Rectangle,
  Segment
} from 'paper'
import { convertJson } from 'paper/legacy'
import { equals, test } from '../helpers.js'

describe('PenProfile', () => {
  // A straight path from 0 to 200 along x, with a stroke of width 10 that
  // tapers from half of it to twice of it, in a straight line:
  function createTaper(segments = [[0, 0], [200, 0]]) {
    return new Path({
      segments,
      strokeWidth: 10,
      penProfile: [
        { offset: 0, scale: 0.5, smooth: false },
        { offset: 200, scale: 2, smooth: false }
      ]
    })
  }

  function getOffsets(path) {
    return path.penProfile.map(stop => stop.offset)
  }

  // The absolute widths of the pen at the offsets:
  function getWidths(path, offsets) {
    return offsets.map(
      offset => path.getPenAt(offset).scale * path.strokeWidth
    )
  }

  test('Path#getPenAt()', () => {
    const path = createTaper()
    equals(path.penProfile[0] instanceof PenStop, true)
    equals(path.penProfile[0].path === path, true)
    equals(getOffsets(path), [0, 200])
    equals(getWidths(path, [0, 100, 200]), [5, 12.5, 20])
    // Beyond the ends, the widths stay as at the first and last stops:
    equals(getWidths(path, [-10, 250]), [5, 20])
    path.penProfile = null
    const stop = path.getPenAt(100)
    equals(stop instanceof PenStop, true)
    equals(stop.path, null, 'not on the path')
    equals(stop.offset, 100)
    equals(
      [stop.scale, stop.ratio, stop.angle],
      [1, 1, 0],
      'a round pen of the stroke scale without one'
    )
  })

  test('Path#pen is the only pen of the whole path', () => {
    const path = createTaper()
    equals(path.pen, null)
    path.pen = { ratio: 0.3, angle: -35 }
    equals(path.penProfile.length, 1)
    equals(path.pen === path.penProfile[0], true)
    equals(path.pen === path.firstSegment.pen, true)
    path.pen.angle = 20
    for (const offset of [0, 50, path.length]) {
      const { scale, ratio, angle } = path.getPenAt(offset)
      equals([scale, ratio, angle], [1, 0.3, 20])
    }
    // It is null where the pen changes along the path, and setting it replaces
    // these pens:
    path.lastSegment.pen = { scale: 2 }
    equals(path.pen, null)
    path.pen = { scale: 3 }
    equals(path.penProfile.length, 1)
    equals(path.getPenAt(path.length).scale, 3)
    path.pen = null
    equals(path.penProfile, null)
    // Pens of other paths are copied:
    const other = new Path({ segments: [[0, 0], [50, 0]], pen: { scale: 2 } })
    path.pen = other.pen
    equals(path.pen.scale, 2)
    equals(path.pen !== other.pen && other.pen.path === other, true)
  })

  test('Segment#pen is the stop at the segment', () => {
    const path = createTaper([[0, 0], [100, 0], [200, 0]])
    const [first, middle] = path.segments
    equals(first.pen === path.penProfile[0], true)
    equals(middle.pen, null, 'no stop at the segment')
    middle.pen = { scale: 3 }
    equals(getOffsets(path), [0, 100, 200])
    middle.pen.angle = 20
    equals(path.getPenAt(100).angle, 20)
    equals(path.getPenAt(middle.location).angle, 20)
    middle.point = [120, 0]
    equals(getOffsets(path), [0, 120, 200], 'moves with the segment')
    path.insert(1, [50, 0])
    equals(middle.pen.scale, 3, 'after inserting a segment before it')
    // Pens can be passed on, as copies:
    first.pen = middle.pen
    equals(first.pen !== middle.pen, true)
    equals([first.pen.scale, first.pen.offset], [3, 0])
    middle.pen = null
    equals(getOffsets(path), [0, 200])
    first.pen = path.lastSegment.pen = null
    equals(path.penProfile, null, 'without any stops')
  })

  test('Segment#pen at steps and around closed paths', () => {
    const path = Path.rectangle({ point: [0, 0], size: [100, 100] })
    path.penProfile = [
      { offset: 100, scale: 1 },
      { offset: 100, scale: 2 },
      { index: 4, scale: 3 }
    ]
    equals(path.firstSegment.pen.scale, 3, 'at the end of the closed path')
    equals(path.segments[1].pen.scale, 2, 'after the step')
    path.penProfile = path.penProfile.concat(new PenStop({ scale: 6 }))
    equals(path.firstSegment.pen.scale, 6, 'after the end, as in getPenAt()')
    equals(path.getPenAt(0).scale, 6)
    path.segments[1].pen = { scale: 4 }
    path.firstSegment.pen = { scale: 5 }
    equals(
      path.penProfile.map(stop => stop.scale),
      [5, 4]
    )
  })

  test('Segment#pen of segments without paths', () => {
    const { firstSegment } = createTaper()
    equals(firstSegment.clone().pen, null)
    expect(() => {
      new Segment([0, 0]).pen = { scale: 2 }
    }).toThrow('Unable to set the pen of a segment without a path.')
  })

  test('Segment#pen stays at the segments where paths change', () => {
    const createPath = () => {
      const path = new Path({
        segments: [[0, 0], [100, 30], [170, 90], [30, 130]],
        closed: true
      })
      path.smooth()
      path.segments.forEach((segment, i) => {
        segment.pen = { scale: i + 1 }
      })
      return path
    }
    const getScales = path => path.segments.map(({ pen }) => pen?.scale)
    const reversed = createPath()
    reversed.reverse()
    equals(getScales(reversed), [4, 3, 2, 1])
    const split = createPath()
    split.splitAt(split.segments[2].location)
    equals(getScales(split), [3, 4, 1, 2, 3])
    equals(getScales(createPath().clone()), [1, 2, 3, 4])
    const moved = createPath().unite(
      Path.circle({ center: [500, 500], radius: 10 })
    )
    equals(getScales(moved.firstChild).sort(), [1, 2, 3, 4])
  })

  test('JSON of 0.17 loads its stroke profile', () => {
    const path = new Project().importJson(
      convertJson([
        'Path',
        {
          segments: [[0, 0], [100, 0], [200, 0]],
          strokeProfile: [
            { index: 0, width: 0.5 },
            { index: 1.5, width: 2, aspect: 0.3, angle: 45, smooth: false }
          ]
        }
      ])
    )
    equals(
      path.penProfile.map(({ offset, scale, ratio, angle, smooth }) => [
        offset,
        scale,
        ratio,
        angle,
        smooth
      ]),
      [[0, 0.5, null, null, true], [150, 2, 0.3, 45, false]]
    )
  })

  test('Each value changes between the stops that set it', () => {
    const path = createTaper()
    path.penProfile = [
      { offset: 0, scale: 1, angle: 0, smooth: false },
      { offset: 50, ratio: 0.2, smooth: false },
      { offset: 100, angle: 90, smooth: false },
      { offset: 200, scale: 2, ratio: 0.6, angle: 450, smooth: false }
    ]
    const stop = path.getPenAt(150)
    equals(stop.scale, 1.75)
    equals(stop.ratio, 0.2 + 0.4 * 100 / 150)
    // Angles aren't wrapped, so the pen turns a whole turn more:
    equals(stop.angle, 270)
    equals(path.getPenAt(25).ratio, 0.2, 'beyond the first')
  })

  test('Changing a stop leaves the stops that set the value as they are', () => {
    const path = createTaper()
    path.penProfile = [
      { offset: 0, angle: 0 },
      { offset: 100, scale: 2 },
      { offset: 200, angle: 0 }
    ]
    path.penProfile[0].angle = 90
    equals(path.penProfile[2].angle, 0)
    equals(path.getPenAt(200).angle, 0)
    // The stop between them doesn't set an angle, so it follows them:
    equals(path.penProfile[1].angle, null)
    equals(path.getPenAt(100).angle, 45)
  })

  test('Adding the pen at an offset leaves the profile as it is', () => {
    const path = createTaper()
    // In straight lines, which a stop in between that isn't smooth
    // continues:
    path.penProfile = [
      { offset: 0, scale: 1, smooth: false },
      { offset: 200, scale: 2, angle: 45, smooth: false }
    ]
    const offsets = [0, 60, 120, 180],
      before = offsets.map(offset => path.getPenAt(offset))
    const stop = path.getPenAt(100)
    stop.smooth = false
    path.penProfile = path.penProfile.concat(stop)
    equals(path.penProfile.length, 3)
    offsets.forEach((offset, i) => {
      const stop = path.getPenAt(offset)
      equals(
        [stop.scale, stop.ratio, stop.angle],
        [before[i].scale, before[i].ratio, before[i].angle]
      )
    })
  })

  test('Smooth stops ease in and out', () => {
    const path = createTaper()
    path.penProfile = [
      { offset: 0, scale: 0.5, smooth: true },
      { offset: 200, scale: 2, smooth: true }
    ]
    // Two stops ease from one to the other, flat at both:
    equals(
      path.getPenAt(50).scale,
      0.5 + 1.5 * (3 * 0.25 ** 2 - 2 * 0.25 ** 3)
    )
    equals(path.getPenAt(100).scale, 1.25)
    // A stop in between a smaller and a larger one doesn't make a steady
    // change pause there: the value passes through it at a slant:
    path.penProfile = [
      { offset: 0, scale: 1, smooth: true },
      { offset: 100, scale: 2 },
      { offset: 200, scale: 3, smooth: true }
    ]
    // The slopes before and after an offset:
    const getSlopes = offset => {
      const { scale } = path.getPenAt(offset)
      return [
        (scale - path.getPenAt(offset - 0.001).scale) / 0.001,
        (path.getPenAt(offset + 0.001).scale - scale) / 0.001
      ]
    }
    equals(getSlopes(100), [0.01, 0.01], null, { tolerance: 1e-4 })
    equals(path.getPenAt(50).scale < 1.5, true, 'eased at the end')
    // Where the value turns at the stop, it is flat there:
    path.penProfile[2].scale = 1
    equals(getSlopes(100), [0, 0], null, { tolerance: 1e-4 })
    // Without smoothing, it changes in straight lines on both sides:
    path.penProfile = [
      { offset: 0, scale: 1, smooth: false },
      { offset: 100, scale: 2, smooth: false },
      { offset: 200, scale: 4, smooth: false }
    ]
    equals(getSlopes(100), [0.01, 0.02], null, { tolerance: 1e-4 })
    path.penProfile[1].smooth = true
    const [before, after] = getSlopes(100)
    equals(before, after, null, { tolerance: 1e-4 })
  })

  test('Stops ease where the path has no corner by default', () => {
    // Returns how the profile eases at each of its stops:
    const getSmooth = path =>
      path.penProfile.map(stop => {
        const { offset } = stop
        const { scale } = path.getPenAt(offset)
        return [-0.001, 0.001]
          .map(d => offset + d)
          .filter(x => x > 0 && x < path.length)
          .every(x => Math.abs(path.getPenAt(x).scale - scale) < 1e-6)
      })
    const path = new Path([0, 0], [100, 0], [200, 0], [200, 100])
    // Peaks are flat where they ease, and pointed otherwise:
    path.penProfile = [
      { index: 0, scale: 1 },
      { index: 0.5, scale: 3 },
      { index: 1, scale: 1 },
      { index: 2, scale: 3 },
      { index: 3, scale: 1 }
    ]
    equals(getSmooth(path), [false, true, true, false, false])
    equals(path.penProfile[2].smooth, null)
    // It follows the path:
    path.segments[2].point = [150, 0]
    path.segments[3].point = [200, 0]
    equals(getSmooth(path), [false, true, true, true, false])
    // Explicit settings override it:
    path.segments[1].pen.smooth = false
    path.firstSegment.pen.smooth = true
    equals(getSmooth(path), [true, true, false, true, false])
    path.segments[1].pen.smooth = null
    equals(getSmooth(path), [true, true, true, true, false])
    equals(
      new Project()
        .importJson(path.exportJson())
        .penProfile.map(stop => stop.smooth),
      [true, null, null, null, null]
    )
    // Closed paths also ease at their start:
    const circle = Path.circle({ center: [0, 0], radius: 50 })
    circle.firstSegment.pen = { scale: 2 }
    circle.segments[2].pen = { scale: 1 }
    equals(getSmooth(circle), [true, true])
  })

  test('Interpolated paths ease the same way at every step', () => {
    // A straight line that becomes a corner:
    const [from, to] = [[200, 0], [100, 100]].map(end => {
      const path = new Path([0, 0], [100, 0], end)
      path.segments[1].pen = { scale: 2 }
      return path
    })
    const path = new Path()
    equals(
      [0.01, 0.5, 0.99].map(factor => {
        path.interpolate(from, to, factor)
        return path.penProfile.map(stop => stop.smooth)
      }),
      [[false], [false], [false]]
    )
  })

  test('Reading Path#strokeProfile throws an error', () => {
    const path = createTaper()
    path.penProfile = [{ offset: 0, scale: 2 }]
    expect(() => path.strokeProfile).toThrow(/penProfile/)
    // Copying, comparing and exporting don't read it:
    equals(path.clone().equals(path), true)
    equals(path.exportJson().includes('strokeProfile'), false)
  })

  test('Paths without a length keep their stops', () => {
    const path = new Path({ segments: [[0, 0], [0, 0]], closed: true })
    path.penProfile = [{ offset: 0, scale: 2 }]
    equals(path.firstSegment.pen?.scale, 2)
    equals(path.segments[1].pen, null)
  })

  test('Paths that are cut keep easing as before', () => {
    const path = new Path([0, 0], [100, 0], [200, 0])
    path.penProfile = [
      { scale: 1 },
      { index: 1, scale: 3 },
      { index: 2, scale: 2 }
    ]
    const offsets = [20, 50, 80, 120, 150, 180]
    const widths = offsets.map(offset => path.getPenAt(offset).scale)
    const rest = path.splitAt(100)
    equals(
      offsets.map(offset =>
        offset < 100
          ? path.getPenAt(offset).scale
          : rest.getPenAt(offset - 100).scale
      ),
      widths
    )
    path.join(rest)
    equals(
      offsets.map(offset => path.getPenAt(offset).scale),
      widths
    )
    equals(path.segments[1].pen.smooth, null, 'by default again')
  })

  test('Smooth stops keep peaks and plateaus where they are', () => {
    const path = createTaper()
    path.penProfile = [
      { offset: 0, scale: 1 },
      { offset: 60, scale: 1 },
      { offset: 100, scale: 3 },
      { offset: 200, scale: 0.5 }
    ]
    const widths = []
    for (let offset = 0; offset <= 200; offset += 2) {
      widths.push(path.getPenAt(offset).scale)
    }
    equals(Math.max(...widths), 3, 'the peak at its stop')
    equals(Math.min(...widths), 0.5, 'no overshoot')
    equals(path.getPenAt(30).scale, 1, 'flat between equal stops')
  })

  test('Smooth stops survive clones and JSON', () => {
    const path = createTaper()
    path.penProfile[0].smooth = true
    equals(path.penProfile[1].smooth, false)
    equals(
      path.clone().penProfile.map(stop => stop.smooth),
      [true, false]
    )
    const json = path.exportJson()
    equals(json.includes('"smooth":false'), true)
    const copy = new Project().importJson(json)
    equals(
      copy.penProfile.map(stop => stop.smooth),
      [true, false]
    )
  })

  test('Two stops at the same offset make a step', () => {
    const path = createTaper()
    path.penProfile = [
      { offset: 100, scale: 1 },
      { offset: 100, scale: 2 }
    ]
    equals(getWidths(path, [50, 100, 150]), [10, 20, 20])
  })

  test('Closed paths interpolate around their ends', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [100, 100],
      strokeWidth: 10,
      penProfile: [
        { offset: 50, scale: 1, smooth: false },
        { offset: 150, scale: 3, smooth: false }
      ]
    })
    // From 150 at 3 around to 450 at 1:
    equals(getWidths(path, [350, 0]), [
      (3 - 2 * 200 / 300) * 10,
      (3 - 2 * 250 / 300) * 10
    ])
  })

  test('Stops stay between the same segments when they move', () => {
    const path = createTaper([[0, 0], [100, 0], [200, 0]])
    path.penProfile = [{ offset: 150, scale: 1 }]
    path.segments[2].point.x = 300
    equals(getOffsets(path), [200], 'halfway along the curve')
    path.segments[0].point.x = -100
    equals(getOffsets(path), [300], 'after the longer curve')
  })

  test('Changing stops changes the profile', () => {
    const path = createTaper()
    const [first, last] = path.penProfile
    last.scale = 3
    equals(getWidths(path, [200]), [30])
    first.offset = 150
    last.offset = 100
    equals(path.penProfile[0] === last, true, 'sorted again')
    equals(getOffsets(path), [100, 150])
    last.offset = 300
    equals(getOffsets(path), [150, 200], 'within the path')
  })

  test('Path#divideAt() keeps the stops where they are', () => {
    const path = createTaper()
    path.penProfile = [
      { offset: 0, scale: 1 },
      { offset: 50, scale: 2 },
      { offset: 150, scale: 1 }
    ]
    path.divideAt(100)
    equals(getOffsets(path), [0, 50, 150])
    equals(getWidths(path, [25, 100]), [16.25, 15])
  })

  test('Inserting segments keeps the stops between the segments', () => {
    const path = createTaper([[0, 0], [100, 0], [200, 0]])
    path.penProfile = [
      { offset: 50, scale: 1 },
      { offset: 150, scale: 2 }
    ]
    path.insert(0, [-100, 0])
    equals(getOffsets(path), [150, 250], 'before the path')
    path.add([300, 0])
    equals(getOffsets(path), [150, 250], 'after the path')
    // The stop on the curve that the segment divides stays at its fraction
    // of the curves between the segments around it:
    path.insert(2, [50, 100])
    const { curves } = path,
      length = curves[1].length + curves[2].length
    equals(
      path.penProfile[0].offset,
      curves[0].length + length / 2,
      'halfway between the segments'
    )
  })

  test('Removing segments keeps the stops between the segments', () => {
    const path = createTaper([[0, 0], [100, 0], [300, 0]])
    path.penProfile = [
      { offset: 50, scale: 1 },
      { offset: 100, scale: 2 },
      { offset: 200, scale: 3 }
    ]
    path.removeSegment(1)
    equals(getOffsets(path), [50, 100, 200])
    equals(path.penProfile.length, 3)
    path.removeSegment(0)
    equals(path.penProfile, null, 'the ones beyond the ends go')
  })

  test('Removing the end segments lets go of the stops beyond', () => {
    const path = createTaper([[0, 0], [100, 0], [200, 0]])
    path.penProfile = [
      { offset: 50, scale: 1 },
      { offset: 150, scale: 2 }
    ]
    const [first, last] = path.penProfile
    path.removeSegment(2)
    equals(path.penProfile.length, 1)
    equals(path.penProfile[0] === first, true)
    equals(last.path, null)
    equals(last.offset, 150, 'keeping its offset')
    path.removeSegment(0)
    equals(path.penProfile, null)
  })

  test('Path#reverse() reverses the stops', () => {
    const path = createTaper([[0, 0], [100, 0], [200, 0]])
    path.reverse()
    equals(getOffsets(path), [0, 200])
    equals(getWidths(path, [0, 50, 200]), [20, 16.25, 5])
    const rectangle = Path.rectangle({
      point: [0, 0],
      size: [100, 100],
      penProfile: [
        { offset: 50, scale: 1, smooth: false },
        { offset: 150, scale: 3, smooth: false }
      ]
    })
    rectangle.reverse()
    equals(getOffsets(rectangle), [150, 250])
    equals(rectangle.penProfile[0].scale, 3)
  })

  test('Path#splitAt() gives both parts their widths at the cut', () => {
    const path = createTaper([[0, 0], [100, 0], [200, 0]])
    const part = path.splitAt(150)
    equals(getWidths(path, [0, 75, 150]), [5, 10.625, 16.25])
    equals(getWidths(part, [0, 50]), [16.25, 20])
    const rectangle = Path.rectangle({
      point: [0, 0],
      size: [100, 100],
      strokeWidth: 10,
      penProfile: [
        { offset: 50, scale: 1, smooth: false },
        { offset: 150, scale: 3, smooth: false }
      ]
    })
    const offsets = [0, 100, 200, 300, 399],
      widths = getWidths(rectangle, offsets)
    rectangle.splitAt(100)
    equals(
      getWidths(
        rectangle,
        offsets.map(offset => (offset + 300) % 400)
      ),
      widths,
      'a closed path, opened at the cut'
    )
  })

  test('Path#join() keeps the widths of both paths', () => {
    const path = createTaper([[0, 0], [100, 0]])
    path.penProfile = [
      { offset: 0, scale: 1 },
      { offset: 100, scale: 2 }
    ]
    const other = new Path([
      [200, 0],
      [100, 0]
    ])
    path.join(other)
    equals(path.segments.length, 3)
    equals(getWidths(path, [50, 100, 150, 200]), [15, 10, 10, 10])
    equals(getOffsets(path), [0, 100, 100])
    const prepended = createTaper([[100, 0], [200, 0]])
    prepended.penProfile = [{ offset: 0, scale: 2 }]
    prepended.join(new Path([[0, 0], [100, 0]]))
    equals(getWidths(prepended, [0, 50, 100, 200]), [10, 10, 20, 20])
    // With a gap between them, which the scale crosses linearly:
    const apart = createTaper([[0, 0], [100, 0]])
    apart.penProfile = [{ offset: 0, scale: 2 }]
    apart.join(new Path([[200, 0], [300, 0]]))
    equals(getWidths(apart, [50, 150, 250]), [20, 15, 10])
  })

  test('Path#join() keeps the default pen of paths without profiles', () => {
    const path = createTaper([
      [0, 0],
      [100, 0]
    ])
    path.penProfile = [{ offset: 0, ratio: 0.2, angle: 45 }]
    path.join(new Path([[100, 0], [200, 0]]))
    const [first, second] = [50, 150].map(offset => path.getPenAt(offset))
    equals([first.ratio, first.angle], [0.2, 45])
    equals([second.ratio, second.angle], [1, 0])
  })

  test('Path#interpolate() blends the profiles at the stops of both', () => {
    const from = createTaper()
    const to = new Path({
      segments: [[0, 0], [400, 0]],
      penProfile: [{ offset: 200, scale: 3, smooth: false }]
    })
    const path = new Path()
    path.interpolate(from, to, 0.5)
    equals(getOffsets(path), [0, 150, 300])
    equals(
      path.penProfile.map(stop => [stop.scale, stop.smooth]),
      [[1.75, false], [2.125, false], [2.5, false]]
    )
  })

  test('Path#interpolate() blends steps with paths without profiles', () => {
    const from = new Path({
      segments: [[0, 0], [200, 0]],
      penProfile: [
        { offset: 100, scale: 1 },
        { offset: 100, scale: 2 }
      ]
    })
    const path = new Path()
    path.interpolate(from, new Path([[0, 0], [200, 0]]), 0.5)
    equals(getOffsets(path), [100, 100])
    equals(
      path.penProfile.map(stop => [stop.scale, stop.ratio]),
      [[1, null], [1.5, null]]
    )
  })

  test('Path#join() of the ends closes the profile around them', () => {
    const path = createTaper([[0, 0], [100, 0], [100, 100], [0, 0]])
    path.penProfile = [
      { offset: 0, scale: 1 },
      { offset: path.length, scale: 2 }
    ]
    path.join()
    equals(path.closed, true)
    equals(getOffsets(path), [0, 0])
    equals(getWidths(path, [0]), [10], 'the scale after the step')
  })

  // A square from 0 to 100, which starts at [0, 0] and runs along x first,
  // with a stroke that widens from once its scale there to three times at
  // the opposite corner, and back, in straight lines:
  function createSquare() {
    return Path.rectangle({
      point: [0, 0],
      size: [100, 100],
      strokeWidth: 10,
      penProfile: [
        { offset: 0, scale: 1, smooth: false },
        { offset: 200, scale: 3, smooth: false }
      ]
    })
  }

  // The relative widths of the pen at the points on the item:
  function getWidthsAt(item, points) {
    return points.map(point => {
      const { path, offset } = item.getNearestLocation(point)
      return path.getPenAt(offset).scale
    })
  }

  test('Boolean operations keep the profiles along their paths', () => {
    const square = createSquare()
    const right = Path.rectangle({ point: [50, -50], size: [100, 200] })
    // Along the square as on it, and the default pen along the other path:
    const united = square.unite(right)
    equals(
      getWidthsAt(united, [[0, 50], [0, 0], [25, 0], [25, 100], [150, 50]]),
      [1.5, 1, 1.25, 2.25, 1]
    )
    equals(
      getWidthsAt(square.subtract(right), [[0, 50], [25, 0], [50, 50]]),
      [1.5, 1.25, 1]
    )
    equals(
      getWidthsAt(square.intersect(right), [[100, 50], [75, 0], [50, 50]]),
      [2.5, 1.75, 1]
    )
    // With steps where the paths meet:
    const offset = united.getOffsetOf([50, 0])
    equals(
      united.penProfile
        .filter(stop => Math.abs(stop.offset - offset) < 1e-6)
        .map(stop => stop.scale)
        .sort(),
      [1, 1.5]
    )
    // The profile of the other path, along it:
    equals(
      getWidthsAt(right.unite(square), [[0, 50], [25, 0], [150, 50]]),
      [1.5, 1.25, 1]
    )
    // Paths that stay whole keep their stops as they are:
    const apart = square.unite(
      Path.rectangle({ point: [200, 0], size: [10, 10] })
    )
    equals(getOffsets(apart.children[0]), [0, 200])
    equals(getWidthsAt(apart, [[0, 50], [100, 50]]), [1.5, 2.5])
    equals(apart.children[1].penProfile, null)
    equals(right.unite(right.clone()).penProfile, null, 'no profiles')
    // Also where the result only follows paths without profiles:
    const around = new CompoundPath({
      children: [
        Path.rectangle({ point: [-10, -10], size: [120, 120] }),
        Path.rectangle({ point: [50, 50], size: [100, 100] })
      ],
      fillRule: 'nonzero'
    })
    equals(square.unite(around).penProfile, null, 'not along the square')
  })

  test('Boolean operations keep the pens of segments that results start at', () => {
    const path = new Path({
      segments: [[20, 10], [100, 80], [70, 10], [100, 60]],
      closed: true
    })
    path.segments.forEach((segment, i) => {
      segment.pen = { scale: i + 1, smooth: false }
    })
    const segments = path.unite().children.flatMap(child => child.segments)
    const segment = segments.find(({ point }) => point.equals([100, 80]))
    equals(segment.pen?.scale, 2)
  })

  test('Boolean operations keep the first profile where paths coincide', () => {
    const square = createSquare()
    const other = createSquare()
    other.penProfile = [{ offset: 0, scale: 5 }]
    equals(getWidthsAt(square.unite(other), [[0, 50], [100, 50]]), [1.5, 2.5])
    equals(getWidthsAt(other.unite(square), [[0, 50], [100, 50]]), [5, 5])
  })

  test('Splitting paths keeps the profiles along their pieces', () => {
    // A line along the square's profile, split where it crosses the right
    // rectangle, without tracing:
    const line = new Path([[0, 50], [200, 50]])
    line.penProfile = [
      { offset: 0, scale: 1 },
      { offset: 200, scale: 3 }
    ]
    const right = Path.rectangle({ point: [100, 0], size: [200, 100] })
    // The same widths at the ends of the pieces as on the line. Between
    // them, the pieces ease anew from the stop at the cut:
    const inner = [[100, 50], [200, 50]]
    const outer = [[0, 50], [100, 50]]
    equals(
      getWidthsAt(line.intersect(right, { trace: false }), inner),
      getWidthsAt(line, inner)
    )
    equals(
      getWidthsAt(line.subtract(right, { trace: false }), outer),
      getWidthsAt(line, outer)
    )
  })

  test('PathItem#resolveCrossings() keeps the profile on both sides', () => {
    // The square with its top corners swapped, which crosses at its center:
    const path = createSquare()
    path.segments = [[0, 100], [100, 0], [0, 0], [100, 100]]
    const length = Math.SQRT2 * 100
    path.penProfile = [
      { offset: 0, scale: 1, smooth: false },
      { offset: length, scale: 3, smooth: false },
      { offset: length + 100, scale: 1, smooth: false }
    ]
    const resolved = path.resolveCrossings()
    equals(resolved.children.length, 2)
    equals(
      getWidthsAt(resolved, [[25, 75], [75, 25], [50, 0], [25, 25], [50, 100]]),
      [1.5, 2.5, 2, 1, 1]
    )
  })

  test('PathItem#offset() carries the stops over along the normals', () => {
    const square = createSquare()
    square.penProfile = [
      { offset: 0, scale: 0.5 },
      { offset: 150, scale: 2, ratio: 0.5, angle: 30 },
      { offset: 250, scale: 3, smooth: false }
    ]
    // The stops in the order of their widths, as the offset starts elsewhere:
    const getStops = path =>
      [...path.penProfile].sort((stop1, stop2) => stop1.scale - stop2.scale)
    const getPoints = path =>
      getStops(path).map(stop => path.getPointAt(stop.offset))
    const getValues = path =>
      getStops(path).map(({ scale, ratio, angle, smooth }) => [
        scale,
        ratio,
        angle,
        smooth
      ])
    const options = { tolerance: 1e-6 }
    // At the distance all along, whatever the profile, with the stop at the
    // corner along the normal of the first curve:
    const grown = square.offset(10)
    equals(grown.bounds, new Rectangle(-10, -10, 120, 120), null, options)
    equals(
      getPoints(grown),
      [new Point(0, -10), new Point(110, 50), new Point(50, 110)],
      null,
      options
    )
    equals(getValues(grown), getValues(square))
    // Inwards, the corner is the nearest point to it:
    const shrunk = square.offset(-10)
    equals(shrunk.bounds, new Rectangle(10, 10, 80, 80), null, options)
    equals(
      getPoints(shrunk),
      [new Point(10, 10), new Point(90, 50), new Point(50, 90)],
      null,
      options
    )
    equals(getValues(shrunk), getValues(square))
    equals(getOffsets(square), [0, 150, 250], 'the path keeps its profile')
    // Open paths, to both sides:
    const line = createTaper()
    for (const distance of [10, -10]) {
      const side = line.offset(distance)
      const { y } = side.firstSegment.point
      equals(Math.abs(y), 10)
      equals(getPoints(side), [new Point(0, y), new Point(200, y)])
      equals(getValues(side), getValues(line))
    }
    // Without a distance, the profile stays:
    equals(getOffsets(line.offset(0)), [0, 200])
  })

  test('Path#closed = false lets go of the stops on the closing curve', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [100, 100],
      penProfile: [
        { offset: 50, scale: 1 },
        { offset: 350, scale: 3 }
      ]
    })
    path.closed = false
    equals(getOffsets(path), [50])
  })

  test('New segments keep the stops at their fractions of the length', () => {
    const path = createTaper([[0, 0], [100, 0], [200, 0]])
    path.segments = [
      [0, 0],
      [400, 0]
    ]
    equals(getOffsets(path), [0, 400])
  })

  test('JSON stores the stops with their indices', () => {
    const path = createTaper([[0, 0], [100, 0], [300, 0]])
    path.penProfile = [{ offset: 150, scale: 2 }]
    const json = path.exportJson({ asString: false })
    equals(json.$Path.penProfile, [{ index: 1.25, scale: 2 }])
    path.penProfile = [{ offset: 150, ratio: 0.5, angle: 30 }]
    equals(path.exportJson({ asString: false }).$Path.penProfile, [
      { index: 1.25, ratio: 0.5, angle: 30 }
    ])
    path.penProfile = [{ offset: 150, scale: 2 }]
    const copy = new Project().importJson(json)
    equals(getOffsets(copy), [150])
    equals(copy.penProfile[0].scale, 2)
    // Offsets take the segments that follow them in the description:
    const described = new Path({
      penProfile: [{ offset: 150, scale: 2 }],
      segments: [
        [0, 0],
        [100, 0],
        [300, 0]
      ]
    })
    equals(getOffsets(described), [150])
  })

  test('JSON stores the offsets of stops without paths', () => {
    const stop = new PenStop({ offset: 40, scale: 2 })
    equals(JSON.stringify(stop), '{"offset":40,"scale":2}')
    // Also after their path lets go of them:
    const path = createTaper()
    path.penProfile = [stop]
    path.penProfile = null
    equals(JSON.stringify(stop), '{"offset":40,"scale":2}')
  })

  test('Path#clone() copies the stops', () => {
    const path = createTaper()
    path.penProfile[1].ratio = 0.5
    path.penProfile[1].angle = 30
    const copy = path.clone()
    equals(copy.penProfile.length, 2)
    equals(copy.penProfile[1].ratio, 0.5)
    equals(copy.penProfile[1].angle, 30)
    equals(copy.penProfile[0] !== path.penProfile[0], true)
    equals(copy.penProfile[0].path === copy, true)
    equals(getOffsets(copy), [0, 200])
    equals(copy.compare(path), true)
  })

  test('Paths draw, bound and hit-test the outline of their profile', () => {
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
    // Changing the profile changes all of them:
    path.penProfile[1].scale = 1
    equals(path.strokeBounds.height, 10, null, { tolerance: 0.01 })
    equals(isHit([190, 8]), false)
    // Dashes too, and changing them changes the outline:
    path.dashArray = [20, 20]
    equals([isHit([10, 0]), isHit([30, 0])], [true, false])
    path.dashOffset = 20
    equals([isHit([10, 0]), isHit([30, 0])], [false, true])
  })

  test('Paths with strokeScaling: false outline their profile in view coordinates', () => {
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
    // Check that the rendered view keeps its unscaled profile thickness:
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
    // Scaled items with both fill and stroke keep the view profile thickness:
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

  test('Compound paths with strokeScaling: false outline profiles in view coordinates', () => {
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

  test('Compound paths draw the profiles of their children as one', () => {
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
    // In the compound path's style, and without profiles as before:
    compound.strokeWidth = 20
    equals(getSides(compound.strokeBounds), [-20, 60], null, options)
    compound.children[0].penProfile = null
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

  test('PenStop#equals() compares its values and place', () => {
    // Without a path, by its offset:
    const stop = new PenStop()
    stop.offset = 20
    equals(stop.offset, 20)
    const other = new PenStop({ offset: 20 })
    equals(stop.equals(other), true)
    equals(stop.equals(stop), true)
    equals(stop.equals({ offset: 20 }), false, 'no stop')
    for (const [key, value] of Object.entries({
      offset: 30,
      scale: 2,
      ratio: 0.5,
      angle: 45,
      smooth: false
    })) {
      const changed = other.clone()
      changed[key] = value
      equals(stop.equals(changed), false, key)
    }
    // On paths, by its place between the segments:
    equals(
      createTaper().penProfile[1].equals(createTaper().penProfile[1]),
      true
    )
  })

  test('Path#outline() skips trailing curves within GEOMETRIC_EPSILON', () => {
    const path = new Path([[0, 0], [100, 0], [100, 8e-8], [100, 1.6e-7]])
    path.strokeColor = 'black'
    path.strokeWidth = 20
    path.penProfile = [
      { offset: 0, scale: 1, smooth: false },
      { offset: 100, scale: 2, smooth: false },
      { offset: 100 + 1.6e-7, scale: 1, smooth: false }
    ]
    const outlined = path.outline({ insert: false })
    equals(outlined.segments.length, 4)
  })

  test('Path#segments = [] clears penProfile', () => {
    const path = createTaper()
    equals(path.penProfile != null, true)
    path.segments = []
    equals(path.penProfile, null)
    equals(path._hasPenProfile(), false)
  })
})
