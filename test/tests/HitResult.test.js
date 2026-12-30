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
  HitResult,
  Matrix,
  Path,
  Point,
  PointText,
  Segment,
  Shape,
  Size,
  SymbolDefinition,
  SymbolItem
} from 'paper'
import { equals, test } from '../helpers.js'

describe('HitResult', () => {
  test('Hit-testing options', () => {
    const defaultOptions = {
      tolerance: paper.settings.hitTolerance,
      fill: true,
      stroke: true,
      segments: true,
      handles: false,
      ends: false,
      position: false,
      center: false,
      bounds: false,
      guides: false,
      selected: false
    }
    equals(HitResult.getOptions(), defaultOptions, 'Default options')
  })

  function testHitResult(hitResult, expeced, message) {
    equals(
      !!hitResult,
      !!expeced,
      message
        ? message
        : expeced
          ? 'A HitResult should be returned.'
          : 'No HitResult should be returned.'
    )
    if (hitResult && expeced) {
      if (expeced.type) {
        equals(
          hitResult.type,
          expeced.type,
          `hitResult.type == '` + expeced.type + `'`
        )
      }
      if (expeced.item) {
        equals(
          hitResult.item === expeced.item,
          true,
          'hitResult.item == ' + expeced.item
        )
      }
      if (expeced.name) {
        equals(
          hitResult.name,
          expeced.name,
          `hitResult.name == '` + expeced.name + `'`
        )
      }
      if (expeced.point) {
        equals(
          hitResult.point.toString(),
          expeced.point.toString(),
          `hitResult.point == '` + expeced.point + `'`
        )
      }
      if (expeced.segment) {
        equals(
          hitResult.segment === expeced.segment,
          true,
          'hitResult.segment == ' + expeced.segment
        )
      }
    }
  }

  test('hitting a filled shape', () => {
    const path = Path.circle([50, 50], 50)

    path.hitTest([75, 75])
    testHitResult(
      path.hitTest([75, 75]),
      null,
      'Since the path is not filled, the hit-test should return null.'
    )

    path.fillColor = 'red'
    testHitResult(path.hitTest([75, 75]), {
      type: 'fill',
      item: path
    })
  })

  test('hitting strokes after their color changed in place', () => {
    const path = Path.line({
      from: [0, 50],
      to: [100, 50],
      strokeColor: 'black',
      strokeWidth: 10
    })
    const point = [50, 53]
    testHitResult(path.hitTest(point), { type: 'stroke', item: path })
    path.strokeColor.alpha = 0
    testHitResult(path.hitTest(point), null, 'transparent')
    path.strokeColor.alpha = 1
    testHitResult(path.hitTest(point), { type: 'stroke', item: path }, 'again')
  })

  test('the item on top should be returned', () => {
    const path = Path.circle([50, 50], 50)
    path.fillColor = 'red'

    // The cloned path is lying above the path:
    const copy = path.clone()

    testHitResult(paper.project.hitTest([75, 75]), {
      type: 'fill',
      item: copy
    })
  })

  test('hitting a stroked path', () => {
    const path = new Path([0, 0], [50, 0])

    // We are hit-testing with an offset of 5pt on a path with a stroke width
    // of 10:

    testHitResult(
      paper.project.hitTest([25, 5]),
      null,
      'Since the path is not stroked yet, the hit-test should return null.'
    )

    path.strokeColor = 'black'
    path.strokeWidth = 10

    testHitResult(path.hitTest([25, 5]), {
      type: 'stroke',
      item: path
    })
  })

  test('hitting a selected path', () => {
    const path = Path.circle([50, 50], 50)
    path.fillColor = 'red'

    testHitResult(
      paper.project.hitTest([75, 75], { selected: true }),
      null,
      'Since the path is not stroked yet, the hit-test should return null.'
    )

    path.selected = true

    testHitResult(paper.project.hitTest([75, 75]), {
      type: 'fill',
      item: path
    })
  })

  test('hitting the stroke of a selected compound path', () => {
    const compound = new CompoundPath({
      children: [
        Path.rectangle({ point: [20, 20], size: [60, 60] }),
        Path.rectangle({ point: [40, 40], size: [20, 20] })
      ],
      strokeColor: 'red',
      strokeWidth: 4
    })
    const hit = options =>
      paper.project.hitTest([20, 50], { selected: true, ...options })

    equals(hit({ stroke: true }), null, 'not selected')
    compound.selected = true
    testHitResult(hit({ stroke: true }), {
      type: 'stroke',
      item: compound.firstChild
    })
    equals(hit({ stroke: true, class: Path }), null, 'path not selected itself')
    // As with paths, only segments that are selected themselves are hit:
    const [segment] = compound.firstChild.segments
    const hitSegment = () =>
      paper.project.hitTest(segment.point, { selected: true, segments: true })
    equals(hitSegment(), null, 'segment not selected')
    segment.selected = true
    equals(hitSegment()?.segment === segment, true, 'selected segment')
  })

  test('hitting path segments', () => {
    const path = new Path([0, 0], [10, 10], [20, 0])

    testHitResult(paper.project.hitTest([10, 10]), {
      type: 'segment',
      item: path
    })
  })

  test('hitting the center and position of a path', () => {
    const path = new Path([0, 0], [100, 100], [200, 0])
    path.closed = true
    const { center } = path.bounds,
      { position } = path,
      positionResult = {
        type: 'position',
        item: path,
        point: position
      },
      centerResult = {
        type: 'center',
        item: path,
        point: center
      }

    testHitResult(
      paper.project.hitTest(position, {
        center: true
      }),
      centerResult
    )

    const offset = new Point(1, 1)
    testHitResult(
      paper.project.hitTest(position.add(offset), {
        tolerance: offset.length,
        center: true
      }),
      centerResult,
      'position with tolerance'
    )

    testHitResult(
      paper.project.hitTest(position, {
        position: true
      }),
      positionResult
    )

    testHitResult(
      paper.project.hitTest(center, {
        position: true
      }),
      positionResult
    )

    path.pivot = [100, 100]

    testHitResult(
      paper.project.hitTest(center, {
        position: true
      }),
      null,
      'with pivot, the position should not be in the center'
    )

    testHitResult(
      paper.project.hitTest(path.position, {
        position: true
      }),
      {
        type: 'position',
        item: path,
        point: path.position
      }
    )
  })

  test('hitting the position of an item with a matrix', () => {
    const shape = Shape.circle([100, 100], 10)
    testHitResult(
      paper.project.hitTest([100, 100], {
        position: true
      }),
      {
        type: 'position',
        item: shape,
        point: new Point(100, 100)
      }
    )
  })

  test('hitting path handles (1)', () => {
    const path = Path.circle(new Point(), 10)
    path.firstSegment.handleIn = [-50, 0]
    path.firstSegment.handleOut = [50, 0]
    const firstPoint = path.firstSegment.point

    testHitResult(
      paper.project.hitTest(firstPoint.add(50, 0), {
        handles: true
      }),
      {
        type: 'handle-out',
        item: path
      }
    )

    testHitResult(
      paper.project.hitTest(firstPoint.add(-50, 0), {
        handles: true
      }),
      {
        type: 'handle-in',
        item: path
      }
    )
  })

  test('hitting path handles (2)', () => {
    const path = new Path(
      new Segment({
        point: [0, 0],
        handleIn: [-50, -50],
        handleOut: [50, 50]
      })
    )

    testHitResult(
      paper.project.hitTest([50, 50], {
        handles: true
      }),
      {
        type: 'handle-out',
        item: path
      }
    )

    testHitResult(
      paper.project.hitTest([-50, -50], {
        handles: true
      }),
      {
        type: 'handle-in',
        item: path
      }
    )
  })

  test('hit-testing stroke on segment point of a path', () => {
    const path = new Path([0, 0], [50, 50], [100, 0])
    path.strokeColor = 'black'
    path.closed = true

    let error = null
    try {
      paper.project.hitTest(path.firstSegment.point, {
        stroke: true
      })
    } catch (e) {
      error = e
    }
    let description = 'This hit-test should not throw an error'
    if (error) {
      description += ': ' + error
    }
    equals(error == null, true, description)
  })

  test('hit-testing a point that is extremely close to a curve', () => {
    const path = Path.rectangle([0, 0], [100, 100])
    // A point whose x value is extremely close to 0:
    const point = new Point(2.842 / Math.pow(10, 14), 0)
    let error
    try {
      path.hitTest(point, {
        stroke: true
      })
    } catch (e) {
      error = e
    }
    let description = 'This hit-test should not throw an error'
    if (error) {
      description += ': ' + error
    }
    equals(error == null, true, description)
  })

  test('hitting path ends', () => {
    const path = new Path([0, 0], [50, 50], [100, 0])
    path.closed = true

    equals(
      () =>
        !paper.project.hitTest(path.firstSegment.point, {
          ends: true
        }),
      true,
      'No HitResult should be returned, because the path is closed.'
    )

    path.closed = false

    testHitResult(
      paper.project.hitTest(path.lastSegment.point, {
        ends: true
      }),
      {
        type: 'segment',
        item: path,
        segment: path.lastSegment
      }
    )

    equals(
      () =>
        !paper.project.hitTest(path.segments[1].point, {
          ends: true
        }),
      true,
      'No HitResult should be returned, since the second segment is not an end'
    )
  })

  test('When a path is closed, the end of a path cannot be hit.', () => {
    const path = new Path([0, 0], [50, 50], [100, 0])
    path.closed = true

    const hitResult = paper.project.hitTest([0, 0], {
      ends: true
    })
    equals(
      () => !hitResult,
      true,
      'When a path is closed, the end of a path cannot be hit.'
    )
  })

  test('hitting path bounding box', () => {
    const path = Path.circle({
      center: [100, 100],
      radius: 50,
      fillColor: 'red'
    })

    testHitResult(
      paper.project.hitTest(path.bounds.topLeft, {
        bounds: true
      }),
      {
        type: 'bounds',
        item: path,
        name: 'top-left',
        point: path.bounds.topLeft
      }
    )
  })

  test('hitting raster bounding box', () => {
    const path = Path.circle({
      center: [100, 100],
      radius: 50,
      fillColor: 'red'
    })
    const raster = path.rasterize({ resolution: 72 })
    path.remove()

    testHitResult(
      paper.project.hitTest(raster.bounds.topLeft, {
        bounds: true
      }),
      {
        type: 'bounds',
        item: raster,
        name: 'top-left',
        point: path.bounds.topLeft
      }
    )
  })

  test('hitting guides', () => {
    const path = Path.circle({
      center: [100, 100],
      radius: 50,
      fillColor: 'red'
    })
    const copy = path.clone()

    let result = paper.project.hitTest(path.position)

    equals(
      result && result.item,
      copy,
      'The copy should be returned, because it is on top.'
    )

    path.guide = true

    result = paper.project.hitTest(path.position, {
      guides: true,
      fill: true
    })

    equals(
      result && result.item,
      path,
      'The path should be returned, because it is a guide.'
    )
  })

  test('hitting raster items', () => {
    // Create a path, rasterize it and then remove the path:
    const path = Path.rectangle(new Point(), new Size(320, 240))
    path.fillColor = 'red'
    const raster = path.rasterize({ resolution: 72 })

    let hitResult = paper.project.hitTest(new Point(160, 120))

    equals(
      () => hitResult && hitResult.item === raster,
      true,
      'Hit raster item before moving'
    )

    // Move the raster:
    raster.translate(100, 100)

    hitResult = paper.project.hitTest(new Point(160, 120))

    equals(
      () => hitResult && hitResult.item === raster,
      true,
      'Hit raster item after moving'
    )
  })

  test('hitting path with a text item in the project', () => {
    const path = Path.rectangle(new Point(50, 50), new Point(100, 100))
    path.fillColor = 'blue'

    let hitResult = paper.project.hitTest(new Point(75, 75))

    equals(
      () => hitResult && hitResult.item === path,
      true,
      'Hit path item before adding text item'
    )

    const text1 = new PointText([30, 30])
    text1.content = 'Text 1'

    hitResult = paper.project.hitTest(new Point(75, 75))

    equals(() => !!hitResult, true, 'A hitresult should be returned.')

    equals(
      () => !!hitResult && hitResult.item === path,
      true,
      'We should have hit the path'
    )
  })

  test('hit-testing of items that come after a transformed group.', () => {
    paper.project.currentStyle.fillColor = 'black'
    const point1 = new Point(100, 100)
    const point2 = new Point(140, 100)
    const delta = new Point(250, 0)

    const path1 = Path.circle(point1, 20)
    path1.name = 'path1'
    const path2 = Path.circle(point2, 20)
    path2.name = 'path2'

    const group = new Group(path2)
    group.name = 'group'

    let hitResult = paper.project.hitTest(point1)
    equals(
      () => hitResult && hitResult.item,
      path1,
      'Hit testing project for point1 should give us path1.'
    )

    hitResult = paper.project.hitTest(point2)
    equals(
      () => hitResult && hitResult.item,
      path2,
      'Hit testing project for point2 should give us path2.'
    )

    hitResult = paper.project.hitTest(point2)
    equals(
      () => hitResult && hitResult.item,
      path2,
      'Hit testing project for point2 should give us path2.'
    )

    group.translate(delta)

    hitResult = paper.project.hitTest(point1)
    equals(
      () => hitResult && hitResult.item,
      path1,
      'After translating group, hit-testing project for point1 should give us path1.'
    )

    hitResult = paper.project.hitTest(point2.add(delta))
    equals(
      () => hitResult && hitResult.item,
      path2,
      'After translating group, hit-testing project for point2 + delta should give us path2.'
    )

    hitResult = path1.hitTest(point1)
    equals(
      () => hitResult && hitResult.item,
      path1,
      'After translating group, hit-testing path1 for point1 should give us path1.'
    )

    group.insertBelow(path1)

    hitResult = paper.project.hitTest(point1)
    equals(
      () => hitResult && hitResult.item,
      path1,
      'After moving group before path1, hit-testing project for point1 should give us path1.'
    )

    hitResult = paper.project.hitTest(point2.add(delta))
    equals(
      () => hitResult && hitResult.item,
      path2,
      'After moving group before path1, hit-testing project for point2 + delta should give us path2.'
    )

    hitResult = path1.hitTest(point1)
    equals(
      () => hitResult && hitResult.item,
      path1,
      'After moving group before path1, hit-testing path1 for point1 should give us path1.'
    )
  })

  test('hit-testing of placed symbols.', () => {
    const point = new Point(100, 100)

    const path = Path.circle([0, 0], 20)
    path.fillColor = 'black'
    const definition = new SymbolDefinition(path)
    const placedItem = definition.place(point)
    const hitResult = placedItem.hitTest(point)
    equals(
      () => hitResult && hitResult.item === placedItem,
      true,
      'hitResult.item should be placedItem'
    )
  })

  test('hit-testing the corner of a rectangle with miter stroke.', () => {
    const rect = Path.rectangle({
      rectangle: [100, 100, 300, 200],
      fillColor: '#f00',
      strokeColor: 'blue',
      strokeJoin: 'miter',
      strokeWidth: 20
    })
    equals(() => rect.hitTest(rect.strokeBounds.topRight) != null, true)
  })

  test('hit-testing invisible items.', () => {
    const point = new Point(0, 0)
    const circle1 = Path.circle({
      center: point.subtract([25, 0]),
      radius: 50,
      fillColor: 'red'
    })
    const circle2 = Path.circle({
      center: point.add([25, 0]),
      radius: 50,
      fillColor: 'blue'
    })

    equals(() => paper.project.hitTest(point).item === circle2, true)

    circle2.visible = false

    equals(() => paper.project.hitTest(point).item === circle1, true)
  })

  test('hit-testing guides.', () => {
    const point = new Point(0, 0)
    const circle1 = Path.circle({
      center: point.subtract([25, 0]),
      radius: 50,
      fillColor: 'red'
    })
    const circle2 = Path.circle({
      center: point.add([25, 0]),
      radius: 50,
      fillColor: 'blue'
    })

    const strokePoint = circle2.bounds.leftCenter

    equals(() => paper.project.hitTest(strokePoint).item === circle2, true)

    circle2.guide = true

    equals(() => paper.project.hitTest(strokePoint).item === circle1, true)

    equals(() => {
      const result = paper.project.hitTest(strokePoint, {
        guides: true,
        fill: true
      })
      return result && result.item === circle2
    }, true)
  })

  test('The default tolerance is a distance in the view', () => {
    const { settings, view } = paper
    const { hitTolerance } = settings
    const path = Path.line({
      from: [0, 50],
      to: [100, 50],
      strokeColor: 'black',
      strokeWidth: 2
    })
    const options = { stroke: true }
    settings.hitTolerance = 5
    // Half the stroke and a tolerance of 5 in the view reach 11 away at a
    // zoom of 0.5, and 3.5 away at a zoom of 2:
    view.zoom = 0.5
    testHitResult(path.hitTest([50, 60], options), { type: 'stroke' })
    testHitResult(path.hitTest([50, 62], options), null)
    view.zoom = 2
    testHitResult(path.hitTest([50, 53], options), { type: 'stroke' })
    testHitResult(path.hitTest([50, 54], options), null)
    // A tolerance that is passed is in project coordinates at any zoom:
    testHitResult(path.hitTest([50, 55], { stroke: true, tolerance: 5 }), {
      type: 'stroke'
    })
    testHitResult(paper.project.hitTestAll([50, 53], options).at(0), {
      type: 'stroke'
    })
    settings.hitTolerance = hitTolerance
  })

  test('hit-testing fills with tolerance', () => {
    const path = Path.rectangle({
      from: [50, 50],
      to: [200, 200],
      fillColor: 'red'
    })

    const tolerance = 10
    let point = path.bounds.bottomRight.add(tolerance / Math.SQRT2)

    equals(() => {
      const result = paper.project.hitTest(point, {
        tolerance,
        fill: true
      })
      return result && result.item === path
    }, true)

    point = new Point(20, 20)
    const size = new Size(40, 40)
    const hitPoint = new Point(10, 10)
    const options = {
      fill: true,
      tolerance: 20
    }

    const shapeRect = Shape.rectangle(point, size)
    shapeRect.fillColor = 'black'

    const pathRect = Path.rectangle(point, size)
    pathRect.fillColor = 'black'

    equals(() => {
      const hit = shapeRect.hitTest(hitPoint, options)
      return hit && hit.type === 'fill'
    }, true)

    equals(() => {
      const hit = pathRect.hitTest(hitPoint, options)
      return hit && hit.type === 'fill'
    }, true)
  })

  test('hit-testing point texts with tolerance (#632)', () => {
    const text = new PointText({
      point: [50, 50],
      content: 'Hello',
      fontSize: 20,
      fillColor: 'black'
    })

    // Hit the bounds of the text, and within the tolerance of 10 around them:
    function testHit(offset, origin, expected, message) {
      const point = text.bounds[origin].add(offset),
        hit = text.hitTest(point, { fill: true, tolerance: 10 })
      equals(
        () => !!hit && hit.type === 'fill' && hit.item === text,
        expected,
        message
      )
    }

    function testHits(name) {
      testHit([0, 0], 'center', true, name + ': center')
      testHit([9, 0], 'rightCenter', true, name + ': 9 right of bounds')
      testHit(
        [11, 0],
        'rightCenter',
        false,
        name + ': 11 right of bounds'
      )
      testHit([0, -9], 'topCenter', true, name + ': 9 above bounds')
      testHit([0, -11], 'topCenter', false, name + ': 11 above bounds')
      // At the corners, the distance counts, not the expanded rectangle:
      testHit(
        [6, 6],
        'bottomRight',
        true,
        name + ': 6 * sqrt(2) diagonally from corner'
      )
      testHit(
        [8, 8],
        'bottomRight',
        false,
        name + ': 8 * sqrt(2) diagonally from corner'
      )
    }

    testHits('text')
    // The tolerance is in project coordinates, also when the text is scaled:
    text.scale(2)
    testHits('scaled text')
  })

  test('hit-testing compound-paths', () => {
    const center = new Point(100, 100)
    const path1 = Path.circle({
      center,
      radius: 100
    })
    const path2 = Path.circle({
      center,
      radius: 50
    })
    const compoundPath = new CompoundPath({
      children: [path1, path2],
      fillColor: 'blue',
      fillRule: 'evenodd'
    })
    // When hit-testing a side, we should get a result on the torus
    equals(() => {
      const result = paper.project.hitTest(center.add([75, 0]), {
        fill: true
      })
      return result && result.item === compoundPath
    }, true)
    // When hit-testing the center, we should not get a result on the torus
    equals(() => {
      const result = paper.project.hitTest(center, {
        fill: true
      })
      return result === null
    }, true)
    // When asking specifically for paths, she should get the top-most path in
    // the center (the one that cuts out the hole)
    equals(() => {
      const result = paper.project.hitTest(center, {
        class: Path,
        fill: true
      })
      return result && result.item === path2
    }, true)
  })

  test('hit-testing clipped items', () => {
    const rect = Path.rectangle({
      point: [50, 150],
      size: [100, 50],
      fillColor: 'red'
    })
    const circle = Path.circle({
      center: [100, 200],
      radius: 20,
      fillColor: 'green'
    })
    const group = new Group({
      children: [rect, circle]
    })
    group.clipped = true

    const point1 = new Point(100, 190)
    const point2 = new Point(100, 210)

    equals(() => {
      const result = paper.project.hitTest(point1)
      return result && result.item === circle
    }, true)

    equals(() => {
      const result = paper.project.hitTest(point2)
      return result === null
    }, true)
  })

  test('hit-testing with a match function', () => {
    const point = new Point(100, 100),
      red = new Color('red'),
      green = new Color('green'),
      blue = new Color('blue')
    const c1 = Path.circle({
      center: point,
      radius: 50,
      fillColor: red
    })
    const c2 = Path.circle({
      center: point,
      radius: 50,
      fillColor: green
    })
    const c3 = Path.circle({
      center: point,
      radius: 50,
      fillColor: blue
    })

    equals(() => {
      const result = paper.project.hitTest(point, {
        fill: true,
        match(res) {
          return res.item.fillColor === red
        }
      })
      return result && result.item === c1
    }, true)
    equals(() => {
      const result = paper.project.hitTest(point, {
        fill: true,
        match(res) {
          return res.item.fillColor === green
        }
      })
      return result && result.item === c2
    }, true)
    equals(() => {
      const result = paper.project.hitTest(point, {
        fill: true,
        match(res) {
          return res.item.fillColor === blue
        }
      })
      return result && result.item === c3
    }, true)
  })

  test('hit-testing for all items', () => {
    const c1 = Path.circle({
      center: [100, 100],
      radius: 40,
      fillColor: 'red'
    })
    const c2 = Path.circle({
      center: [120, 120],
      radius: 40,
      fillColor: 'green'
    })
    const c3 = Path.circle({
      center: [140, 140],
      radius: 40,
      fillColor: 'blue'
    })

    equals(() => {
      const result = paper.project.hitTestAll([60, 60])
      return result.length === 0
    }, true)

    equals(() => {
      const result = paper.project.hitTestAll([80, 80])
      return result.length === 1 && result[0].item === c1
    }, true)

    equals(() => {
      const result = paper.project.hitTestAll([100, 100])
      return (
        result.length === 2 &&
        result[0].item === c2 &&
        result[1].item === c1
      )
    }, true)

    equals(() => {
      const result = paper.project.hitTestAll([120, 120])
      return (
        result.length === 3 &&
        result[0].item === c3 &&
        result[1].item === c2 &&
        result[2].item === c1
      )
    }, true)

    equals(() => {
      const result = paper.project.hitTestAll([140, 140])
      return (
        result.length === 2 &&
        result[0].item === c3 &&
        result[1].item === c2
      )
    }, true)

    equals(() => {
      const result = paper.project.hitTestAll([160, 160])
      return result.length === 1 && result[0].item === c3
    }, true)

    equals(() => {
      const result = paper.project.hitTestAll([180, 180])
      return result.length === 0
    }, true)
  })

  test('hit-testing shapes with strokes and rounded corners (#1207)', () => {
    const rect = Shape.rectangle({
      size: [300, 180],
      strokeWidth: 30,
      strokeColor: 'black',
      fillColor: 'blue',
      radius: 90
    })

    const path = rect.toPath()
    path.visible = false

    // Test a few shape stroke hit-test edge cases that are right between the
    // rounded corners and the straight parts.

    testHitResult(paper.project.hitTest([90, -10]), {
      type: 'stroke'
    })
    testHitResult(paper.project.hitTest([90, 190]), {
      type: 'stroke'
    })
    testHitResult(paper.project.hitTest([-10, 90]), {
      type: 'stroke'
    })

    // Test at regular intervals along the stroke, and step away from the center
    // in both directions to hit-test

    for (let pos = 0; pos < path.length; pos += 10) {
      const loc = path.getLocationAt(pos),
        step = loc.normal.multiply(5)
      testHitResult(paper.project.hitTest(loc.point.add(step)), {
        type: 'stroke'
      })
      testHitResult(paper.project.hitTest(loc.point.subtract(step)), {
        type: 'stroke'
      })
    }
  })

  test('hit-testing scaled items with different settings of view.zoom and item.strokeScaling (#1195)', () => {
    function testItem(ctor, zoom, strokeScaling) {
      const item = ctor.rectangle({
        point: [100, 100],
        size: [100, 100],
        fillColor: 'red',
        strokeColor: 'black',
        strokeWidth: 10,
        strokeScaling,
        applyMatrix: true
      })
      item.scale(2)
      paper.view.zoom = zoom

      const tolerance = 10,
        options = { tolerance, fill: true, stroke: true },
        bounds = item.strokeBounds,
        point = bounds.leftCenter,
        name = (
          ctor.name +
          '.Rectangle, strokeScaling = ' +
          strokeScaling +
          ', zoom = ' +
          zoom
        )

      testHitResult(
        paper.project.hitTest(
          point.subtract(tolerance + 1, 0),
          options
        ),
        null,
        name + ' outside of stroke'
      )
      testHitResult(
        paper.project.hitTest(point.subtract(tolerance, 0), options),
        { type: 'stroke' },
        name + ' on stroke within tolerance'
      )
      testHitResult(
        paper.project.hitTest(point, options),
        { type: 'stroke' },
        name + ' on stroke'
      )
      item.remove()
    }

    testItem(Shape, 1, false)
    testItem(Shape, 1, true)
    testItem(Shape, 2, false)
    testItem(Shape, 2, true)

    testItem(Path, 1, false)
    testItem(Path, 1, true)
    testItem(Path, 2, false)
    testItem(Path, 2, true)
  })

  test('hit-testing stroke caps with tolerance (#1460)', () => {
    // A horizontal stroke from 100 to 200, 20 wide, tested with tolerance 5:
    function testCap(cap, hits, misses) {
      const path = new Path({
        segments: [[100, 100], [200, 100]],
        strokeColor: 'black',
        strokeWidth: 20,
        strokeCap: cap
      })
      function hitTest(point) {
        return path.hitTest(point, { stroke: true, tolerance: 5 })
      }
      hits.forEach(point => {
        const hitResult = hitTest(point)
        equals(
          hitResult && hitResult.type,
          'stroke',
          cap + ' cap: ' + point + ' should hit the stroke'
        )
      })
      misses.forEach(point => {
        equals(
          hitTest(point),
          null,
          cap + ' cap: ' + point + ' should miss the stroke'
        )
      })
      path.remove()
    }

    // The butt cap ends flat at x = 100 and x = 200, between y = 90 and 110:
    testCap(
      'butt',
      [
        [100, 100],
        [100, 105],
        [95, 105],
        [205, 95],
        // 5 away from the corner at [100, 110]:
        [97, 114],
        // The middle of the stroke, 5 away from its side:
        [150, 115]
      ],
      [
        [94, 105],
        [206, 95],
        // sqrt(34) away from the corner at [100, 110]:
        [97, 115],
        [150, 116]
      ]
    )
    // The square cap extends the stroke to x = 90:
    testCap('square', [[85, 100], [87, 114]], [[84, 100], [87, 115]])
    // The round cap reaches 10 around the end point:
    testCap('round', [[85, 100], [97, 114]], [[84, 100], [97, 115]])

    // The example from the issue, with the default stroke width and cap:
    const path = new Path({
      segments: [[30, 30], [300, 300]],
      strokeColor: 'black'
    })
    const hitResult = path.hitTest([300, 300], {
      stroke: true,
      tolerance: 50
    })
    equals(
      hitResult && hitResult.location.segment === path.lastSegment,
      true
    )
  })

  test('hit-testing items scaled to 0', () => {
    const item = Shape.rectangle({
      point: [0, 0],
      size: [100, 100],
      fillColor: 'red',
      selected: true
    })

    item.scale(0)

    testHitResult(
      paper.project.hitTest(item.position),
      null,
      'should not throw an exception.'
    )
  })

  // TODO: project.hitTest(point, {type: AnItemType});

  test('Hit-testing groups (#2069)', () => {
    function getItems(hits) {
      return hits.map(hit => hit.item)
    }

    const red = Path.rectangle({
        point: [0, 0],
        size: [50, 50],
        fillColor: 'red'
      }),
      blue = Path.rectangle({
        point: [100, 0],
        size: [50, 50],
        strokeColor: 'blue'
      }),
      inner = new Group([red, blue]),
      outer = new Group([inner])
    // Groups are hit wherever one of their children is hit, whatever their
    // styles, and layers aren't:
    equals(
      getItems(paper.project.hitTestAll([25, 25])),
      [red, inner, outer],
      'hitTestAll() on the filled child'
    )
    equals(
      getItems(paper.project.hitTestAll([100, 25])),
      [blue, inner, outer],
      'hitTestAll() on the stroked child'
    )
    equals(
      getItems(paper.project.hitTestAll([75, 25])),
      [],
      'hitTestAll() between the children'
    )
    // The group's hit takes the type of the child's hit:
    const options = { fill: true, stroke: true, class: Group },
      hit = paper.project.hitTest([100, 25], options)
    equals(() => hit.item === inner && hit.type, 'stroke')
    equals(() => paper.project.hitTest([75, 25], options), null)
    equals(
      () => (
        paper.project.hitTest([25, 25], {
          fill: true,
          match(hit) {
            return hit.item === outer
          }
        }).item === outer
      ),
      true
    )
    // Without filters, the children are still hit first:
    equals(() => paper.project.hitTest([25, 25]).item === red, true)
    // Groups with children that share a fill were hit before too:
    blue.fillColor = 'red'
    equals(
      getItems(paper.project.hitTestAll([125, 25])),
      [blue, inner, outer],
      'hitTestAll() with shared fills'
    )
  })

  test('Item#hitTest() on items in transformed groups (#1803)', () => {
    const path = Path.rectangle({
        point: [0, 0],
        size: [50, 50],
        fillColor: 'red'
      }),
      inner = new Group({ children: [path], applyMatrix: false }),
      outer = new Group({ children: [inner], applyMatrix: false })
    inner.matrix = new Matrix(1, 0, 0, 1, 10, 0)
    outer.matrix = new Matrix(2, 0, 0, 2, 100, 100)
    // The path's local point 25, 25 is at 35, 25 in inner and at
    // 2 * 35 + 100, 2 * 25 + 100 = 170, 150 in global coordinates:
    equals(() => path.hitTest([170, 150]).item === path, true)
    equals(() => inner.hitTest([170, 150]).item === path, true)
    equals(() => paper.project.hitTest([170, 150]).item === path, true)
    equals(() => path.hitTest([25, 25]), null)
    // The hit point is in global coordinates too: the segment at 0, 0 is at
    // 2 * 10 + 100, 100 = 120, 100.
    const hit = path.hitTest([121, 101], { segments: true, tolerance: 5 })
    equals(() => hit.type, 'segment')
    equals(hit.point, new Point(120, 100))
  })

  test('hit-testing with tolerance on items in transformed groups (#1278)', () => {
    // The tolerance is in project coordinates, regardless of the
    // transformations of the item, its parents and the view.
    const options = { segments: true, tolerance: 10 }

    function testTolerance(item, point, name) {
      // The tolerance circle around point, through the closest misses:
      const hits = [[9, 0], [-9, 0], [0, 9], [0, -9], [7, 7]],
        misses = [[11, 0], [-11, 0], [0, 11], [0, -11], [7.2, 7.2]]
      function test(owner, offset, expected) {
        const hit = owner.hitTest(point.add(offset), options)
        equals(
          () => !!hit && hit.item === item && hit.type === 'segment',
          expected,
          name +
          ', ' +
          (owner === paper.project ? 'project' : 'item') +
          '.hitTest() at offset ' +
          offset
        )
      }
      for (let i = 0; i < hits.length; i++) {
        test(paper.project, hits[i], true)
        test(item, hits[i], true)
        test(paper.project, misses[i], false)
        test(item, misses[i], false)
      }
    }

    function createPath(point) {
      return new Path({ segments: [point, [0, 0]], strokeColor: 'black' })
    }

    function createGroup(matrix, child) {
      const group = new Group({ children: [child], applyMatrix: false })
      group.matrix = matrix
      return group
    }

    let path = createPath([100, 100])
    testTolerance(path, new Point(100, 100), 'untransformed')
    path.remove()

    // 2 * 50, 2 * 50 = 100, 100:
    path = createPath([50, 50])
    let group = createGroup(new Matrix(2, 0, 0, 2, 0, 0), path)
    testTolerance(path, new Point(100, 100), 'scaled')
    // Zooming the view doesn't change the tolerance:
    paper.view.zoom = 2
    testTolerance(path, new Point(100, 100), 'scaled, zoomed view')
    paper.view.zoom = 1
    group.remove()

    // The local 50, 0 is scaled to 100, 0 and rotated by 30°:
    path = createPath([50, 0])
    group = createGroup(new Matrix().rotate(30).scale(2), path)
    const angle = 30 * Math.PI / 180
    testTolerance(
      path,
      new Point(100 * Math.cos(angle), 100 * Math.sin(angle)),
      'rotated and scaled'
    )
    group.remove()

    // x' = -y + 200, y' = 3 * x, so the local 40, 100 is at 100, 120, and the
    // tolerance turns into an ellipse in local coordinates:
    path = createPath([40, 100])
    group = createGroup(new Matrix(0, 3, -1, 0, 200, 0), path)
    testTolerance(path, new Point(100, 120), 'rotated and scaled unevenly')
    group.remove()

    // 1.5 * 2 * 40, 1.5 * 2 * 30 = 120, 90:
    path = createPath([40, 30])
    group = createGroup(
      new Matrix(1.5, 0, 0, 1.5, 0, 0),
      createGroup(new Matrix(2, 0, 0, 2, 0, 0), path)
    )
    testTolerance(path, new Point(120, 90), 'nested groups')
    group.remove()

    // Symbol items transform their definition the same way, 2 * 50 = 100:
    const item = new SymbolItem(
      new SymbolDefinition(createPath([50, 50]), true)
    )
    item.matrix = new Matrix(2, 0, 0, 2, 0, 0)
    testTolerance(item, new Point(100, 100), 'scaled symbol item')
  })

  test('hitTestAll() points of items in transformed groups', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: 'red'
    })
    const group = new Group({ children: [path], applyMatrix: false })
    group.translate(100, 100)
    const options = { segments: true, tolerance: 2 }
    const hit = paper.project.hitTest([100, 100], options)
    const hits = paper.project.hitTestAll([100, 100], options)
    equals(hit.point, new Point(100, 100), 'hitTest()')
    // The path's segment, then the group, which is hit through its child:
    equals(hits.length, 2)
    equals(hits[0].item === path, true)
    equals(hits[0].point, new Point(100, 100), 'hitTestAll(): path')
    equals(hits[1].item === group, true)
    equals(hits[1].point, new Point(100, 100), 'hitTestAll(): group')
  })

  test('hitTestAll() reports all segments of a path in range (#1294)', () => {
    const path = Path.regularPolygon({
      center: [100, 100],
      sides: 16,
      radius: 40,
      fillColor: 'grey'
    })
    // The neighbouring segments are 2 * 40 * sin(PI / 16), about 15.6 away,
    // the next ones about 30.6:
    const { point } = path.firstSegment,
      options = { segments: true, fill: true, tolerance: 20 }
    const hits = paper.project.hitTestAll(point, options)
    const segments = hits.filter(hit => hit.type === 'segment')
    equals(segments.length, 3)
    equals(
      segments.every(
        (hit, i) => (
          hit.item === path && (
            !i || (
              hit.point.getDistance(point) >=
              segments[i - 1].point.getDistance(point)
            )
          )
        )
      ),
      true,
      'closest first'
    )
    equals(segments[0].point, point)
    // The fill hit follows the segments:
    equals(hits.length, 4)
    equals(hits[3].type, 'fill')
    // hitTest() still returns the first hit only:
    const hit = paper.project.hitTest(point, options)
    equals(hit.type, 'segment')
    equals(hit.point, point)
  })

  test('Transparent fills are hit, unlike no fill (#1157)', () => {
    const transparent = new Color(0, 0, 0, 0)
    const path = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      fillColor: transparent
    })
    const shape = Shape.circle({
      center: [60, 10],
      radius: 10,
      fillColor: transparent
    })
    let hit = paper.project.hitTest([10, 10])
    equals(hit && hit.item === path && hit.type, 'fill', 'path')
    hit = paper.project.hitTest([60, 10])
    equals(hit && hit.item === shape && hit.type, 'fill', 'shape')
    // As in SVG, only items without a fill aren't hit:
    path.fillColor = null
    shape.fillColor = null
    equals(paper.project.hitTest([10, 10]), null, 'path without a fill')
    equals(paper.project.hitTest([60, 10]), null, 'shape without a fill')
  })

  test('hit-testing strokes next to smooth segments with any join (#2342)', () => {
    function hitTest(item, point) {
      return item.hitTest(point, { stroke: true, fill: false })
    }
    // Smooth segments are joined round, whatever the join. The stroke of the
    // circle reaches from radius 45 to 55 around [100, 100]:
    ;['miter', 'bevel', 'round'].forEach(join => {
      const circle = Path.circle({
        center: [100, 100],
        radius: 50,
        strokeColor: 'black',
        strokeWidth: 10,
        strokeJoin: join
      })
      ;[[153, 100], [146, 100], [100, 154]].forEach(point => {
        const hitResult = hitTest(circle, point)
        equals(
          hitResult && hitResult.type,
          'stroke',
          join + ' join: ' + point + ' should hit the stroke'
        )
      })
      ;[[156, 100], [144, 100], [100, 156]].forEach(point => {
        equals(
          hitTest(circle, point),
          null,
          join + ' join: ' + point + ' should miss the stroke'
        )
      })
      circle.remove()
    })
    // The miter of the corner at [400, 100] reaches to [410, 90]:
    const rect = Path.rectangle({
      rectangle: [100, 100, 300, 200],
      strokeColor: 'black',
      strokeWidth: 20,
      strokeJoin: 'miter'
    })
    const hitResult = hitTest(rect, [409, 91])
    equals(
      hitResult && hitResult.type,
      'stroke',
      'the miter tip should hit the stroke'
    )
    equals(
      hitTest(rect, [411, 89]),
      null,
      'beyond the miter tip should miss the stroke'
    )
  })

  test('hit-testing non-scaling strokes under non-uniform matrices (#2334)', () => {
    // A non-scaling stroke is drawn around the transformed geometry, so a path
    // that keeps its matrix is hit where the same path with the matrix applied
    // to its geometry is:
    function compare(name, attributes, transform) {
      function create(applyMatrix) {
        const path = new Path(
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
        transform(path)
        return path
      }
      const kept = create(false)
      const applied = create(true)
      const bounds = applied.strokeBounds.expand(10)
      const options = { stroke: true, fill: false }
      let count = 0
      for (let x = bounds.left; x <= bounds.right; x += 2) {
        for (let y = bounds.top; y <= bounds.bottom; y += 2) {
          const point = new Point(x, y)
          if (
            !kept.hitTest(point, options) !==
            !applied.hitTest(point, options)
          ) {
            count++
          }
        }
      }
      equals(count, 0, name + ': points hit differently')
      kept.remove()
      applied.remove()
    }
    const star = Path.star({
        center: [50, 50],
        points: 5,
        radius1: 20,
        radius2: 40,
        insert: false
      }).segments,
      line = [[20, 80], [50, 20], [80, 70], [110, 30]]
    function scale(path) {
      path.scale(2.5, 0.6)
    }
    function shear(path) {
      path.shear(0.8, 0)
      path.scale(1, 1.7)
    }
    compare('round joins', { segments: star, closed: true }, scale)
    compare(
      'miter joins, sheared',
      { segments: star, closed: true, strokeJoin: 'miter' },
      shear
    )
    compare(
      'square caps and bevel joins',
      { segments: line, strokeCap: 'square', strokeJoin: 'bevel' },
      scale
    )
  })

  test('hit-testing strokes where a line runs into a curve with a miter join', () => {
    // The rounded corners meet the straight sides in the same direction, with
    // a handle of zero length on the side of the line, so the join adds
    // nothing there. Points inside the stroke at these segments are hit:
    const rect = Path.rectangle({
      point: [0, 0],
      size: [300, 180],
      radius: 90,
      strokeColor: 'black',
      strokeWidth: 30,
      strokeJoin: 'miter'
    })
    rect.segments.forEach(segment => {
      const normal = segment.location.normal.multiply(5)
      ;[
        segment.point.add(normal),
        segment.point.subtract(normal)
      ].forEach(
        point => {
          const hitResult = rect.hitTest(point, {
            stroke: true,
            fill: false
          })
          equals(
            hitResult && hitResult.type,
            'stroke',
            'point ' + point + ' should hit the stroke'
          )
        }
      )
    })
  })

  test('hit-testing the strokes of shapes as those of their paths', () => {
    // Shapes are hit where their paths are, see Shape#toPath(): ellipses and
    // rounded corners, also with non-scaling strokes under non-uniform
    // matrices (#2334):
    function compare(name, shape, transform) {
      shape.set({ strokeColor: 'black', strokeWidth: 10 })
      transform(shape)
      const path = shape.toPath(false)
      const bounds = path.strokeBounds.expand(10)
      const options = { stroke: true, fill: false }
      let count = 0
      for (let x = bounds.left; x <= bounds.right; x += 2) {
        for (let y = bounds.top; y <= bounds.bottom; y += 2) {
          const point = new Point(x, y)
          if (
            !shape.hitTest(point, options) !==
            !path.hitTest(point, options)
          ) {
            count++
          }
        }
      }
      equals(count, 0, name + ': points hit differently')
      shape.remove()
    }
    function none() {}
    function scale(shape) {
      shape.strokeScaling = false
      shape.scale(2.5, 0.6)
      shape.rotate(30)
    }
    compare(
      'ellipse',
      Shape.ellipse({
        center: [100, 60],
        radius: [90, 30]
      }),
      none
    )
    compare(
      'rounded rectangle',
      Shape.rectangle({
        point: [20, 20],
        size: [160, 60],
        radius: [40, 20]
      }),
      none
    )
    compare(
      'circle with a non-scaling stroke',
      Shape.circle([50, 50], 30),
      scale
    )
  })

  test('hit-testing the stroke of a shape returns the point on it', () => {
    const shape = Shape.circle({
      center: [50, 50],
      radius: 20,
      strokeColor: 'black',
      strokeWidth: 4
    })
    shape.translate(100, 0)
    const hit = shape.hitTest([171, 50], { stroke: true, fill: false })
    equals(hit.type, 'stroke')
    equals(hit.item === shape, true)
    equals(hit.point, new Point(170, 50))
    // The location would be on the path that stands in for the shape:
    equals(hit.location, undefined)
    // All hits get their point in project coordinates too:
    const [hitOfAll] = shape.hitTestAll([171, 50], {
      stroke: true,
      fill: false
    })
    equals(hitOfAll.point, new Point(170, 50))
  })

  test('hit-testing the position at a pivot outside the bounds', () => {
    const path = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      fillColor: 'red'
    })
    path.pivot = [100, 100]
    const options = { position: true, fill: false, tolerance: 2 }
    const hit = paper.project.hitTest([101, 100], options)
    equals(hit?.type, 'position')
    equals(hit?.item === path, true)
    equals(paper.project.hitTest([110, 100], options), null)
  })

  test('hitTest() of strokes with strokeAlignment', () => {
    const style = { strokeColor: 'red', strokeWidth: 4 }
    const items = [
      Path.rectangle({ point: [-10, -10], size: [20, 20], ...style }),
      Shape.circle({ center: [0, 0], radius: 10, ...style })
    ]
    const getHit = (item, x) => item.hitTest([x, 0])?.type ?? null
    for (const item of items) {
      const name = item.className
      equals(getHit(item, 9), 'stroke', `${name} center inside`)
      equals(getHit(item, 11), 'stroke', `${name} center outside`)
      item.strokeAlignment = 'inside'
      equals(getHit(item, 7), 'stroke', `${name} inside`)
      equals(getHit(item, 11), null, `${name} inside, outside`)
      item.strokeAlignment = 'outside'
      equals(getHit(item, 13), 'stroke', `${name} outside`)
      equals(getHit(item, 9), null, `${name} outside, inside`)
      // The fill is hit where the stroke isn't:
      item.fillColor = 'blue'
      equals(getHit(item, 9), 'fill', `${name} outside, fill`)
    }
    // Children of a compound path that keep their own matrix align to the
    // compound path in its coordinates:
    const child = Path.rectangle({
      point: [-10, -10],
      size: [20, 20],
      applyMatrix: false
    }).translate([100, 0])
    const compound = new CompoundPath({
      children: [child],
      fillColor: 'blue',
      strokeAlignment: 'inside',
      ...style
    })
    equals(getHit(compound, 107), 'stroke', 'CompoundPath child inside')
    equals(getHit(compound, 111), null, 'CompoundPath child inside, outside')
    compound.strokeAlignment = 'outside'
    equals(getHit(compound, 113), 'stroke', 'CompoundPath child outside')
    equals(getHit(compound, 109), 'fill', 'CompoundPath child outside, fill')
  })

  test('hitTest() with ends on an empty path returns null', () => {
    const empty = new Path()
    equals(empty.hitTest([0, 0], { ends: true, segments: false }), null)
  })
})
