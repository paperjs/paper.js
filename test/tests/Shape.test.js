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
import { Path, Rectangle, Shape, Size } from 'paper'
import { comparePixels, equals, test } from '../helpers.js'

describe('Shape', () => {
  test('#toPath() and #toShape() with the insert option', () => {
    const shape = Shape.circle([50, 50], 20)
    const path = Path.circle([50, 50], 20)
    for (const options of [false, { insert: false }]) {
      equals(shape.toPath(options).parent, null)
      equals(shape.toShape(options).parent, null)
      equals(path.toPath(options).parent, null)
      equals(path.toShape(options).parent, null)
    }
    for (const options of [undefined, true, {}, { insert: true }]) {
      equals(shape.toPath(options).nextSibling, path)
      equals(path.toShape(options).previousSibling, path)
    }
  })

  test('shape.toPath().toShape()', () => {
    const shapes = {
      circle: Shape.circle({
        center: [100, 100],
        radius: 50,
        fillColor: 'red'
      }),

      ellipse: Shape.ellipse({
        center: [100, 200],
        radius: [50, 25],
        fillColor: 'blue',
        strokeColor: 'black',
        strokeWidth: 4,
        rotation: 20
      }),

      rect: Shape.rectangle({
        center: [100, 300],
        size: [100, 50],
        fillColor: 'green',
        strokeColor: 'black',
        strokeWidth: 4,
        rotation: -20
      }),

      roundRect: Shape.rectangle({
        center: [100, 400],
        size: [50, 100],
        radius: [15, 20],
        fillColor: 'orange',
        strokeColor: 'black',
        strokeWidth: 4,
        rotation: 20
      })
    }

    for (const [name, shape] of Object.entries(shapes)) {
      equals(
        shape.toPath().toShape(),
        shape,
        name + '.toPath().toShape()'
      )
    }
  })

  test('Shape.rectangle() with position set before size', () => {
    const shape1 = Shape.rectangle({
      position: [0, 0],
      size: new Size(100, 100)
    })
    equals(shape1.bounds.width, 100)
  })

  test('Shape.circle() sets its geometry before the other properties', () => {
    const shape = Shape.circle({
      center: [50, 50],
      radius: 10,
      bounds: [0, 0, 100, 50]
    })
    equals(shape.bounds, new Rectangle(0, 0, 100, 50))
  })

  test('Shape.rectangle() radius works with negative size', () => {
    const shape = Shape.rectangle({
      center: [50, 50],
      size: [50, 50],
      fillColor: 'black'
    })

    shape.size = [-25, -25]

    equals(shape.radius.width, 0)
    equals(shape.radius.height, 0)

    shape.radius = [10, 50]
    shape.size = [50, -25]

    equals(shape.radius.width, 10)
    equals(shape.radius.height, 12.5)

    shape.size = [50, 75]

    equals(shape.radius.height, 12.5)
  })

  test('Shape.rectangle(rectangle, radius)', () => {
    const shape = Shape.rectangle([0, 0, 10, 20], 2)
    equals(shape.size, new Size(10, 20))
    equals(shape.radius, new Size(2, 2))
  })

  test(`new Shape({ type: 'circle', radius })`, () => {
    const shape = new Shape({ type: 'circle', radius: 10 })
    equals(shape.size, new Size(20, 20))
    equals(shape.radius, 10)
  })

  test('Shape#equals() compares type, size and radius', () => {
    const rectangle = Shape.rectangle({
      point: [0, 0],
      size: [40, 20],
      radius: 5
    })
    equals(rectangle.equals(rectangle.clone()), true)
    const other = rectangle.clone()
    other.radius = 6
    equals(rectangle.equals(other), false, 'radius')
    equals(
      rectangle.equals(Shape.ellipse({ point: [0, 0], size: [40, 20] })),
      false,
      'type'
    )
  })

  test('Shape#size and #radius keep each other in shape', () => {
    // Circles take the average of width and height:
    const circle = Shape.circle({ center: [0, 0], radius: 10 })
    circle.size = [20, 40]
    equals([circle.size, circle.radius], [new Size(30, 30), 15])
    // Ellipses take half of each:
    const ellipse = Shape.ellipse({ point: [0, 0], size: [10, 10] })
    ellipse.size = [20, 40]
    equals(ellipse.radius, new Size(10, 20))
    // Rectangles grow to fit their radius:
    const rectangle = Shape.rectangle({ point: [0, 0], size: [10, 10] })
    rectangle.radius = [10, 8]
    equals(
      [rectangle.size, rectangle.radius],
      [new Size(20, 16), new Size(10, 8)]
    )
  })

  test('Shape#contains() of rounded rectangles leaves out their corners', () => {
    const rectangle = Shape.rectangle({
      point: [0, 0],
      size: [40, 40],
      radius: 10,
      fillColor: 'black'
    })
    equals(rectangle.contains([1, 1]), false, 'beyond the corner')
    equals(rectangle.contains([4, 4]), true, 'within the corner')
    equals(rectangle.contains([20, 1]), true, 'along the side')
  })

  test('Shapes with opacity draw directly unless filled and stroked', () => {
    const getAlpha = shape => {
      const raster = shape.rasterize({ resolution: 72, insert: false })
      return raster.getPixel(raster.width / 2, raster.height / 2).alpha
    }
    const circle = Shape.circle({
      center: [20, 20],
      radius: 10,
      fillColor: 'black',
      opacity: 0.5
    })
    equals(getAlpha(circle), 0.5, null, { tolerance: 0.01 })
    circle.set({ strokeColor: 'black', strokeWidth: 4 })
    equals(getAlpha(circle), 0.5, null, { tolerance: 0.01 })
  })

  test('Dashed shapes start their dashes where their paths do', () => {
    const style = { strokeColor: 'black', strokeWidth: 4, dashArray: [20, 10] }
    const rectangle = new Rectangle(10, 10, 100, 60)
    comparePixels(
      Shape.rectangle({ rectangle, radius: 15, ...style }),
      Path.rectangle({ rectangle, radius: 15, ...style }),
      'rounded rectangles'
    )
    comparePixels(
      Shape.ellipse({ rectangle, ...style }),
      Path.ellipse({ rectangle, ...style }),
      'ellipses'
    )
  })

  test('Path.ellipse() and Shape.ellipse() take a number as radius', () => {
    const props = { center: [50, 50], radius: 30 }
    equals(() => Path.ellipse(props).bounds, new Rectangle(20, 20, 60, 60))
    equals(() => Shape.ellipse(props).size, new Size(60, 60))
  })

  test('Shape#type converts the radius and changes the geometry', () => {
    const shape = Shape.circle({ center: [0, 0], radius: 10 })
    shape.type = 'rectangle'
    equals([shape.size, shape.radius], [new Size(20, 20), new Size(10, 10)])
    const rectangle = Shape.rectangle({ point: [0, 0], size: [20, 40] })
    const ellipse = Shape.ellipse({ point: [0, 0], size: [20, 40] })
    rectangle.rotate(45, [10, 20])
    ellipse.rotate(45, [10, 20])
    equals(rectangle.bounds.equals(ellipse.bounds), false)
    rectangle.type = 'ellipse'
    equals(
      [rectangle.radius, rectangle.bounds],
      [new Size(10, 20), ellipse.bounds]
    )
    // Circles take the average of width and height, as with #size:
    rectangle.type = 'circle'
    equals([rectangle.size, rectangle.radius], [new Size(30, 30), 15])
  })

  test('new Shape() with radius before size initializes size', () => {
    const ellipse = new Shape({ type: 'ellipse', radius: [20, 10] })
    equals(ellipse.size, new Size(40, 20))
    equals(ellipse.contains([10, 0]), true)
    const zero = Shape.ellipse({ center: [0, 0], radius: [10, 0] })
    equals(zero.contains([0, 0]), false)
  })

  test('Shape.circle() with zero radius does not hit-test stroke or fill', () => {
    const circle = Shape.circle({
      center: [50, 50],
      radius: 0,
      fillColor: 'red',
      strokeColor: 'black',
      strokeWidth: 12
    })
    equals(circle.hitTest([53, 50]), null, 'stroke hit with zero radius')
    equals(
      circle.hitTest([50, 50], { fill: true, tolerance: 5 }),
      null,
      'fill hit with zero radius'
    )
    circle.strokeScaling = false
    equals(
      circle.hitTest([53, 50]),
      null,
      'non-scaling stroke hit with zero radius'
    )
  })
})
