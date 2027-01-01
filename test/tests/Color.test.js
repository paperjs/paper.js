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
  Color,
  CompoundPath,
  Gradient,
  GradientStop,
  Group,
  Matrix,
  Path,
  PatternDefinition,
  Point,
  PointText,
  Shape,
  SwatchDefinition
} from 'paper'
import { comparePixels, equals, test } from '../helpers.js'

describe('Color', () => {
  test('Gradient stops without an offset are equal, from undefined or null', () => {
    equals(new GradientStop('red').equals(new GradientStop('red', null)), true)
  })

  test('Set named color', () => {
    const path = new Path()
    path.fillColor = 'red'
    equals(path.fillColor, new Color(1, 0, 0))
    equals(path.fillColor.toCss(), 'rgb(255,0,0)')
  })

  test('Set color to hex', () => {
    let path = new Path()
    path.fillColor = '#ff0000'
    equals(path.fillColor, new Color(1, 0, 0))
    equals(path.fillColor.toCss(), 'rgb(255,0,0)')

    path = new Path()
    path.fillColor = '#f00'
    equals(path.fillColor, new Color(1, 0, 0))
    equals(path.fillColor.toCss(), 'rgb(255,0,0)')
  })

  test('Set color to object', () => {
    let path = new Path()
    path.fillColor = { red: 1, green: 0, blue: 1 }
    equals(path.fillColor, new Color(1, 0, 1))
    equals(path.fillColor.toCss(), 'rgb(255,0,255)')

    path = new Path()
    path.fillColor = { gray: 0.2 }
    equals(path.fillColor, new Color(0.2))
    equals(path.fillColor.toCss(), 'rgb(51,51,51)')
  })

  test('Set color to array', () => {
    const path = new Path()
    path.fillColor = [1, 0, 0]
    equals(path.fillColor, new Color(1, 0, 0))
    equals(path.fillColor.toCss(), 'rgb(255,0,0)')
  })

  test('Creating Colors', () => {
    equals(
      new Color(),
      new Color(0, 0, 0),
      'Color with no arguments should be black'
    )

    equals(
      new Color('black'),
      new Color(0, 0, 0),
      'Color from name (black)'
    )

    equals(new Color('red'), new Color(1, 0, 0), 'Color from name (red)')

    equals(
      new Color('transparent'),
      new Color(0, 0, 0, 0),
      'Color from name (transparent)'
    )

    equals(
      new Color('#ff0000'),
      new Color(1, 0, 0),
      'Color from hex string'
    )

    equals(
      new Color('#FF3300'),
      new Color(1, 0.2, 0),
      'Color from uppercase hex string'
    )

    equals(
      new Color('#f009'),
      new Color(1, 0, 0, 0.6),
      'Color from 4 characters hex code with alpha'
    )

    equals(
      new Color('#ff000099'),
      new Color(1, 0, 0, 0.6),
      'Color from 8 characters hex code with alpha'
    )

    equals(
      new Color('rgb(255, 0, 0)'),
      new Color(1, 0, 0),
      'Color from rgb() string'
    )

    equals(
      new Color('rgba(255, 0, 0, 0.5)'),
      new Color(1, 0, 0, 0.5),
      'Color from rgba() string'
    )

    equals(
      new Color('rgba( 255, 0, 0, 0.5 )'),
      new Color(1, 0, 0, 0.5),
      'Color from rgba() string 2nd test'
    )

    equals(
      new Color('rgb(100%, 50%, 0%)'),
      new Color(1, 0.5, 0),
      'Color from rgb() percenst string'
    )

    equals(
      new Color('hsl(180deg, 20%, 40%)'),
      new Color({ hue: 180, saturation: 0.2, lightness: 0.4 }),
      'Color from hsl() string'
    )

    equals(
      new Color('hsl(0.5TuRn 20% 40%)'),
      new Color({ hue: 180, saturation: 0.2, lightness: 0.4 }),
      'Color from hsl() with a mixed-case angle unit'
    )

    equals(
      new Color('HsLa(200GRAD, 20%, 40%, 50%)'),
      new Color({ hue: 180, saturation: 0.2, lightness: 0.4, alpha: 0.5 }),
      'Color from a mixed-case CSS function'
    )

    equals(
      new Color('rgba(255, 0, 0, 50%)'),
      new Color(1, 0, 0, 0.5),
      'Color from rgba() string with alpha in percent'
    )

    equals(
      new Color('hsla(180deg, 20%, 40%, 50%)'),
      new Color({ hue: 180, saturation: 0.2, lightness: 0.4, alpha: 0.5 }),
      'Color from hsla() string with alpha in percent'
    )

    equals(
      new Color('rgb(255 0 0 / 0.5)'),
      new Color(1, 0, 0, 0.5),
      'Color from rgb() string with alpha after a slash'
    )

    equals(
      new Color({ red: 1, green: 0, blue: 1 }),
      new Color(1, 0, 1),
      'Color from RGB object literal'
    )

    equals(
      new Color({ gray: 0.2 }),
      new Color(0.2),
      'Color from gray object literal'
    )

    equals(
      new Color({ hue: 0, saturation: 1, brightness: 1 }),
      new Color(1, 0, 0).convert('hsb'),
      'Color from HSB object literal'
    )

    equals(new Color([1, 0, 0]), new Color(1, 0, 0), 'RGB Color from array')

    equals(new Color([1]), new Color(1), 'Gray Color from array')
  })

  test('Read long invalid hsl() colors quickly', () => {
    const start = performance.now()
    new Color(`hsl(${'a'.repeat(40000)}1, 20%, 40%)`)
    equals(performance.now() - start < 300, true, 'time')
  })

  test('Get gray from RGB Color', () => {
    let color = new Color(1, 0.5, 0.2)
    equals(color.gray, 0.6152)

    color = new Color(0.5, 0.2, 0.1)
    equals(color.gray, 0.27825)
  })

  test('Get gray from HSB Color', () => {
    const color = new Color({ hue: 0, saturation: 0, brightness: 0.2 })
    equals(color.gray, 0.19998)
  })

  test('Get red from HSB Color', () => {
    const color = new Color({ hue: 0, saturation: 1, brightness: 1 })
    equals(color.red, 1)
  })

  test('Get hue from RGB Color', () => {
    const color = new Color(1, 0, 0)
    equals(color.hue, 0)
    equals(color.saturation, 1)
  })

  test('Get gray after conversion', () => {
    const color = new Color(1)
    equals(color.gray, 1, 'color.gray')
    equals(color.red, 1, 'color.red')
    equals(color.blue, 1, 'color.blue')

    color.red = 0.5
    equals(color.gray, 0.85045, 'color.gray')

    color.green = 0.2

    equals(color.red, 0.5, 'color.red')
    equals(color.green, 0.2, 'color.green')
    equals(color.blue, 1, 'color.blue')

    equals(color.gray, 0.38085, 'color.gray')
  })

  test('Converting Colors', () => {
    const rgbColor = new Color(1, 0.5, 0.2)
    equals(rgbColor.gray, 0.6152)
    const grayColor = new Color(0.2)
    equals(grayColor.convert('rgb'), new Color(0.2, 0.2, 0.2))
    equals(
      grayColor.convert('hsb'),
      new Color({ hue: 0, saturation: 0, brightness: 0.2 })
    )
    equals(
      new Color(1, 0, 0).convert('hsb'),
      new Color({ hue: 0, saturation: 1, brightness: 1 })
    )
  })

  test('Setting Color#gray', () => {
    const color = new Color(1, 0.5, 0.2)
    color.gray = 0.1
    equals(color, new Color(0.1))
  })

  test('Setting Color#red', () => {
    const color = new Color({ hue: 180, saturation: 0, brightness: 0 })
    color.red = 1
    equals(color, new Color(1, 0, 0))
  })

  test('Setting Color#gray', () => {
    const color = new Color({ hue: 180, saturation: 0, brightness: 0 })
    color.gray = 0.5
    equals(color, new Color(0.5))
  })

  test('Color.from()', () => {
    const color = Color.from([0, 0, 1])
    equals(color, new Color(0, 0, 1))
  })

  test('Color#clone()', () => {
    const color = new Color(0, 0, 0)
    equals(() => color.clone() !== color, true)

    equals(() => new Color(color) !== color, true)
  })

  test('Color#convert()', () => {
    const color = new Color(0, 0, 0)
    const converted = color.convert('rgb')
    equals(() => converted !== color, true)
    equals(() => converted.equals(color), true)
  })

  test('Getting saturation from black RGB Color', () => {
    equals(() => new Color(0, 0, 0).saturation === 0, true)
  })

  test('Color#add()', () => {
    let color = new Color(0, 1, 1)
    equals(color.add([1, 0, 0]), new Color([1, 1, 1]))
    equals(color.add([1, 0.5, 0]), new Color([1, 1.5, 1]))
    color = new Color(0, 0.5, 0)
    equals(color.add(0.5), new Color([0.5, 1, 0.5]))
  })

  test('Color#subtract()', () => {
    let color = new Color(0, 1, 1)
    equals(color.subtract([0, 1, 1]), new Color([0, 0, 0]))
    equals(color.subtract([0, 0.5, 1]), new Color([0, 0.5, 0]))
    color = new Color(1, 1, 1)
    equals(color.subtract(0.5), new Color([0.5, 0.5, 0.5]))
  })

  test('Color#multiply()', () => {
    let color = new Color(1, 0.5, 0.25)
    equals(color.multiply([0.25, 0.5, 1]), new Color([0.25, 0.25, 0.25]))
    color = new Color(1, 1, 1)
    equals(color.multiply(0.5), new Color([0.5, 0.5, 0.5]))
    color = new Color(0.5, 0.5, 0.5)
    equals(color.multiply(2), new Color([1, 1, 1]))
  })

  test('Color#divide()', () => {
    let color = new Color(1, 1, 1)
    equals(color.divide([1, 2, 4]), new Color([1, 0.5, 0.25]))
    color = new Color(1, 0.5, 0.25)
    equals(color.divide(0.25), new Color([4, 2, 1]))
    color = new Color(1, 1, 1)
    equals(color.divide(4), new Color([0.25, 0.25, 0.25]))
  })

  test('Color#equals()', () => {
    const red = new Color('red')
    equals(() => new Color(1, 0, 0).equals(red), true)
    equals(() => new Color(1, 0, 0, 1).equals(red), true)
    equals(() => new Color(0.5).equals(0.5), true, 'a gray number')
    const gradient = new Gradient(['red', 'blue'])
    equals(() => new Color(gradient).equals(gradient), true, 'a gradient')
  })

  test('Gradient', () => {
    const stop1 = new GradientStop({ offset: 0.5 })
    const stop2 = new GradientStop('red', 0.75)
    const stop3 = new GradientStop(['white', 1])
    new Gradient([stop1, stop2, stop3], true)
    equals(() => stop1.color, new Color(0, 0, 0))
    equals(() => stop2.color, new Color(1, 0, 0))
    equals(() => stop3.color, new Color(1, 1, 1))
    equals(() => stop1.offset, 0.5)
    equals(() => stop2.offset, 0.75)
    equals(() => stop3.offset, 1)
  })

  test('Gradient with a properties object', () => {
    const stops = ['red', 'blue']
    equals(new Gradient({ stops, radial: true }).radial, true)
    equals(new Gradient({ stops, radial: 1 }).radial, true, 'as a boolean')
    equals(
      new Gradient({ stops }, true).radial,
      false,
      'the object replaces the other arguments'
    )
  })

  test('Gradients notify the items that use them', () => {
    const gradient = new Gradient(['red', 'blue'])
    const path = Path.rectangle({
      point: [0, 0],
      size: [50, 50],
      fillColor: { gradient, origin: [0, 0], destination: [50, 0] }
    })
    // The color that the item keeps uses the gradient, not a copy of it:
    equals(path.fillColor.gradient === gradient, true)
    const { view } = paper
    view.update()
    const [first] = gradient.stops
    first.color = 'green'
    equals(view.update(), true, 'a stop changes')
    gradient.radial = true
    equals(view.update(), true, 'the gradient changes')
    // New stops replace the old ones, which stop notifying it:
    gradient.stops = ['yellow', 'black']
    equals(view.update(), true, 'new stops')
    first.color = 'white'
    equals(view.update(), false, 'a replaced stop')
    // Neither does a gradient that the color no longer uses, or the item:
    const { fillColor } = path
    fillColor.gradient = new Gradient(['white', 'black'])
    view.update()
    gradient.radial = true
    equals(view.update(), false, 'a gradient replaced in the color')
    fillColor.gradient = gradient
    view.update()
    path.fillColor = 'black'
    view.update()
    gradient.radial = false
    equals(view.update(), false, 'a gradient no longer used')
    expect(() => new Gradient(['red'])).toThrow(
      'Unable to create a gradient with fewer than two stops.'
    )
  })

  test('Gradients notify the items that use copies of their colors', () => {
    const gradient = new Gradient(['red', 'blue'])
    const color = new Color(gradient, [0, 0], [50, 0])
    Path.rectangle({ point: [0, 0], size: [50, 50], fillColor: color.clone() })
    const { view } = paper
    view.update()
    gradient.stops[0].color = 'green'
    equals(view.update(), true)
  })

  test('Gradient and pattern colors with alpha', () => {
    const gradient = new Gradient(['red', 'blue'])
    equals(new Color(gradient, [0, 0], [50, 0], null, 1, 0.5).alpha, 0.5)
    const pattern = new PatternDefinition(Path.circle([4, 4], 2))
    equals(new Color(pattern, null, 0.5).alpha, 0.5)
  })

  test('Alpha is clamped however the color is created', () => {
    equals(new Color(1, 0, 0, 2).alpha, 1)
    equals(new Color({ gray: 0, alpha: -1 }).alpha, 0)
    equals(new Color(1, 0, 0, 0.5).subtract(new Color(0, 0, 0, 1)).alpha, 0)
    equals(new Color(1, 0, 0, 2).toCss(), 'rgb(255,0,0)')
  })

  test('Color#set() on group.fillColor sets it on the children', () => {
    const group = new Group([new Path(), new Path()])
    group.fillColor = 'red'
    group.fillColor.set('blue')
    equals(group.children[1].fillColor, new Color('blue'))
  })

  test('Gradient#clone() and #equals()', () => {
    const gradient = new Gradient(['red', 'blue'], true)
    const copy = gradient.clone()
    equals(copy !== gradient && copy.equals(gradient), true)
    equals(copy.radial, true)
    // The copy has stops of its own:
    copy.stops[0].color = 'green'
    equals(gradient.stops[0].color, new Color('red'))
    equals(copy.equals(gradient), false, 'different stops')
    equals(
      new Gradient(['red', 'blue', 'green']).equals(gradient),
      false,
      'more stops'
    )
    equals(gradient.equals(new Color('red')), false, 'no gradient')
    equals(gradient.equals(gradient), true)
  })

  test('Gradients with applyMatrix', () => {
    const topLeft = [100, 100]
    const bottomRight = [400, 400]
    const gradientColor = {
      gradient: {
        stops: ['yellow', 'red', 'blue']
      },
      origin: topLeft,
      destination: bottomRight
    }

    const path = Path.rectangle({
      topLeft,
      bottomRight,
      fillColor: gradientColor,
      applyMatrix: true
    })

    const shape = Shape.rectangle({
      topLeft,
      bottomRight,
      fillColor: gradientColor,
      applyMatrix: false
    })

    comparePixels(path, shape)

    path.scale(2)
    path.rotate(45)
    shape.scale(2)
    shape.rotate(45)

    comparePixels(path, shape)
  })

  test('Gradients transform with their item, also unevenly (#1744)', () => {
    // Items that keep their matrix draw their gradient through it, as it should
    // look. Items that apply it transform their gradient color, which has to
    // give the same:
    ;[true, false].forEach(radial => {
      const gradientColor = {
        gradient: { stops: ['yellow', 'red', 'blue'], radial },
        origin: [250, 250],
        destination: [400, 300],
        highlight: radial ? [280, 240] : null
      }
      const path = Path.rectangle({
        topLeft: [100, 100],
        bottomRight: [400, 400],
        fillColor: gradientColor,
        applyMatrix: true
      })
      const shape = Shape.rectangle({
        topLeft: [100, 100],
        bottomRight: [400, 400],
        fillColor: gradientColor,
        applyMatrix: false
      })
      for (const item of [path, shape]) {
        item.scale(2, 0.5)
        item.shear(0.5, 0)
        item.rotate(30)
      }
      comparePixels(path, shape, radial ? 'radial' : 'linear')
    })
  })

  test('Color#aspect', () => {
    function createColor() {
      return new Color({
        gradient: { stops: ['white', 'blue'], radial: true },
        origin: [0, 0],
        destination: [10, 0]
      })
    }
    const color = createColor()
    equals(color.aspect, 1, 'circles by default')
    color.transform(new Matrix().scale(2, 1))
    equals(color.destination, new Point(20, 0), 'the destination')
    equals(color.aspect, 0.5, 'and the aspect of an uneven scale')
    const sheared = createColor()
    sheared.transform(new Matrix().shear(1, 0))
    // A shear by 1 turns a circle into an ellipse whose axes are in the ratio
    // of the golden ratio squared:
    equals(sheared.aspect, (3 - Math.sqrt(5)) / 2, 'the aspect of a shear')
    equals(
      sheared.destination.length,
      10 * ((1 + Math.sqrt(5)) / 2),
      'its major axis'
    )
    const linear = new Color({
      gradient: { stops: ['white', 'blue'] },
      origin: [0, 0],
      destination: [10, 0]
    })
    linear.transform(new Matrix().shear(0, 1))
    equals(
      linear.destination,
      new Point(10, 0),
      'linear gradients keep running across their stripes'
    )
    const path = new Path({ fillColor: createColor() })
    equals(
      path.exportJson().includes('[10,0]]'),
      true,
      'JSON of circles as before'
    )
    path.fillColor = color
    const copy = new Path().importJson(path.exportJson())
    equals(copy.fillColor.aspect, 0.5, 'JSON of ellipses')
    const imported = paper.project.importSvg(
      path.exportSvg({ asString: true })
    )
    equals(imported.fillColor.aspect, 0.5, 'SVG, through gradientTransform')
    equals(imported.fillColor.destination, color.destination, 'its axis')
  })

  test('Elliptical radial gradients on items with a matrix', () => {
    const fillColor = {
      gradient: { stops: ['yellow', 'red', 'blue'], radial: true },
      origin: [200, 200],
      destination: [300, 200],
      highlight: [230, 180],
      aspect: 0.5
    }
    // Shapes keep their position in their matrix, paths in their segments:
    const props = { center: [200, 200], radius: [100, 50], fillColor }
    const shape = Shape.ellipse(props)
    const path = Path.ellipse(props)
    comparePixels(shape, path)
    for (const item of [shape, path]) {
      item.rotate(30)
      item.translate(50, 20)
    }
    comparePixels(shape, path, 'also when transformed')
  })

  test('Gradients with strokeScaling: false', () => {
    const topLeft = [100, 100]
    const bottomRight = [400, 400]
    const gradientColor = {
      gradient: {
        stops: ['yellow', 'red', 'blue']
      },
      origin: topLeft,
      destination: bottomRight
    }

    // strokeScaling does not affect fills, so a non-scaling shape has to look
    // the same as a scaling one:
    let expected = Shape.rectangle({
      topLeft,
      bottomRight,
      fillColor: gradientColor,
      strokeScaling: true
    })

    const shape = Shape.rectangle({
      topLeft,
      bottomRight,
      fillColor: gradientColor,
      strokeScaling: false
    })

    comparePixels(shape, expected)

    expected.scale(2)
    expected.rotate(45)
    shape.scale(2)
    shape.rotate(45)

    comparePixels(shape, expected)

    // Gradients drawn without stroke scaling depend on the view, so they must
    // not be reused when drawing at another resolution, or with scaling.
    // NOTE: comparePixels() moves the items, clearing their cached styles, so
    // we rasterize them directly here:
    shape.rasterize({ resolution: 72, insert: false })
    comparePixels(
      shape.rasterize({ resolution: 144, insert: false }),
      expected.rasterize({ resolution: 144, insert: false })
    )
    shape.strokeScaling = true
    comparePixels(
      shape.rasterize({ resolution: 144, insert: false }),
      expected.rasterize({ resolution: 144, insert: false })
    )

    // A non-scaling stroke on a transformed path has to look the same as the
    // stroke of the same width on a path with the transformation applied to
    // its geometry and gradient:
    expected = Path.rectangle({
      topLeft,
      bottomRight,
      fillColor: gradientColor,
      strokeColor: gradientColor,
      strokeWidth: 20
    })

    const path = Path.rectangle({
      topLeft,
      bottomRight,
      fillColor: gradientColor,
      strokeColor: gradientColor,
      strokeWidth: 20,
      strokeScaling: false,
      applyMatrix: false
    })

    expected.scale(2)
    expected.rotate(45)
    path.scale(2)
    path.rotate(45)

    equals(path.matrix.isIdentity(), false, 'path.matrix.isIdentity()')
    comparePixels(path, expected)
  })

  test('Modifying group.strokeColor for multiple children', () => {
    const item = new Group(new Path(), new Path())
    item.strokeColor = 'red'
    item.strokeColor
    item.strokeColor.hue = 50
    equals(() => item.strokeColor !== undefined, true)
  })

  test('Color#type converts the colors of group children', () => {
    const group = new Group(new Path(), new Path())
    group.fillColor = 'red'
    group.fillColor.type = 'gray'
    equals(
      group.children.map(child => child.fillColor.type),
      ['gray', 'gray']
    )
  })

  test('Gradient stops without offsets spread evenly', () => {
    const gradient = new Gradient([{ color: 'red' }, { color: 'blue' }])
    equals(gradient.equals(new Gradient(['red', 'blue'])), true)
    equals(gradient.stops[1].offset, null)
  })

  test('gradient.equals() compares radial', () => {
    equals(
      new Gradient(['red', 'blue']).equals(new Gradient(['red', 'blue'], true)),
      false
    )
  })

  test('Color#set() releases the gradient that it replaces', () => {
    const gradient = new Gradient(['red', 'blue'])
    const path = Path.rectangle({
      point: [0, 0],
      size: [50, 50],
      fillColor: { gradient, origin: [0, 0], destination: [50, 0] }
    })
    const { view } = paper
    path.fillColor.set(new Gradient(['white', 'black']), [0, 0], [50, 0])
    view.update()
    gradient.radial = true
    equals(view.update(), false, 'by another gradient')
    path.fillColor.set(gradient, [0, 0], [50, 0])
    path.fillColor.set('black')
    view.update()
    gradient.radial = false
    equals(view.update(), false, 'by another type')
  })

  test('Colors of a swatch that changes between a color and a gradient', () => {
    const swatch = new SwatchDefinition({ color: new Color(0.2, 0.4, 0.6) })
    const path = Path.rectangle({
      point: [0, 0],
      size: [50, 50],
      fillColor: { swatch }
    })
    equals(path.fillColor, new Color(0.2, 0.4, 0.6))
    swatch.gradient = { stops: ['red', 'blue'] }
    equals(path.fillColor.type, 'gradient')
    equals(path.fillColor.origin, new Point(0, 25), 'fits the item')
    equals(path.fillColor.destination, new Point(50, 25))
    swatch.color = 'red'
    equals(path.fillColor, new Color('red'), 'a color again')
  })

  test('Patterns redraw when a swatch of their item changes', () => {
    const swatch = new SwatchDefinition({ color: 'red' })
    const pattern = new PatternDefinition(
      Path.rectangle({
        point: [0, 0],
        size: [20, 20],
        fillColor: { swatch },
        insert: false
      }),
      { size: [20, 20] }
    )
    Path.rectangle({ point: [0, 0], size: [40, 40], fillColor: pattern })
    const getPixel = () =>
      paper.project.activeLayer
        .rasterize({ resolution: 72, insert: false })
        .getPixel(10, 10)
    equals(getPixel(), new Color(1, 0, 0, 1), null, { tolerance: 2 / 255 })
    swatch.color = 'green'
    equals(getPixel(), new Color(0, 0.5, 0, 1), null, { tolerance: 2 / 255 })
  })

  test('Switching a solid swatch to a gradient resets placement', () => {
    const swatch = new SwatchDefinition({ color: new Color(0.2, 0.4, 0.6) })
    const path = Path.rectangle({
      point: [0, 0],
      size: [50, 50],
      fillColor: { swatch }
    })
    equals(path.fillColor, new Color(0.2, 0.4, 0.6))
    swatch.gradient = { stops: ['red', 'blue'] }
    equals(path.fillColor.type, 'gradient')
    equals(path.fillColor.origin, new Point(0, 25))
    equals(path.fillColor.destination, new Point(50, 25))
  })

  test('A color set as fill and stroke of one item', () => {
    const path = Path.rectangle({ point: [0, 0], size: [50, 50] })
    path.fillColor = new Color('red')
    path.strokeColor = path.fillColor
    equals(path.fillColor === path.strokeColor, false)
    path.fillColor.green = 1
    equals(path.strokeColor, new Color('red'))
    const group = new Group([path, path.clone()])
    const color = new Color('blue')
    group.fillColor = color
    group.strokeColor = color
    path.fillColor.green = 1
    equals(path.strokeColor, new Color('blue'), 'through a group')
  })

  test('Reading a group swatch color does not clobber children when the swatch changes', () => {
    const swatch = new SwatchDefinition({ color: 'red' })
    const first = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      fillColor: { swatch }
    })
    const group = new Group([first])
    // Cache merged group color (with key), then add an untinted sibling:
    equals(group.fillColor, new Color('red'))
    const second = Path.rectangle({
      point: [20, 0],
      size: [20, 20],
      fillColor: 'yellow',
      parent: group
    })
    swatch.color = 'blue'
    equals(first.fillColor, new Color('blue'))
    equals(second.fillColor, new Color('yellow'))
  })

  test('Color#toCss() stays current after hex and color mutations', () => {
    const color = new Color('red')
    equals(color.toCss(), 'rgb(255,0,0)')
    equals(color.toCss(true), '#ff0000', 'hex after cached CSS')
    equals(color.toCss(), 'rgb(255,0,0)', 'CSS preserved after hex')
    color.green = 1
    equals(color.toCss(), 'rgb(255,255,0)', 'updated after component change')
    color.alpha = 0.5
    equals(color.toCss(), 'rgba(255,255,0,0.5)', 'updated after alpha change')
  })

  test('Moving items with gradients shifts points and keeps vector and aspect', () => {
    const linear = Path.rectangle({
      point: [10, 20],
      size: [80, 40],
      fillColor: {
        gradient: { stops: ['red', 'blue'] },
        origin: [10, 20],
        destination: [90, 60]
      }
    })
    const radial = Path.circle({
      center: [50, 50],
      radius: 40,
      fillColor: {
        gradient: { stops: ['yellow', 'purple'], radial: true },
        origin: [50, 50],
        destination: [90, 50],
        highlight: [60, 45],
        aspect: 0.4
      }
    })
    const tallRadial = Path.circle({
      center: [20, 20],
      radius: 30,
      fillColor: {
        gradient: { stops: ['white', 'black'], radial: true },
        origin: [20, 20],
        destination: [50, 20],
        aspect: 2.5
      }
    })
    const zeroLen = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      fillColor: {
        gradient: { stops: ['red', 'blue'] },
        origin: [5, 10],
        destination: [5, 10]
      }
    })

    const delta = new Point(25, -15)
    for (const item of [linear, radial, tallRadial, zeroLen]) {
      item.translate(delta)
    }

    equals(linear.fillColor.origin, new Point(35, 5), 'linear origin')
    equals(linear.fillColor.destination, new Point(115, 45), 'linear dest')
    equals(radial.fillColor.origin, new Point(75, 35), 'radial origin')
    equals(radial.fillColor.destination, new Point(115, 35), 'radial dest')
    equals(radial.fillColor.highlight, new Point(85, 30), 'radial highlight')
    equals(radial.fillColor.aspect, 0.4, 'radial aspect < 1')
    equals(tallRadial.fillColor.origin, new Point(45, 5), 'tall radial origin')
    equals(
      tallRadial.fillColor.destination,
      new Point(75, 5),
      'tall radial dest'
    )
    equals(tallRadial.fillColor.aspect, 2.5, 'tall radial aspect > 1')
    equals(zeroLen.fillColor.origin, new Point(30, -5), 'zero-length origin')
    equals(zeroLen.fillColor.destination, new Point(30, -5), 'zero-length dest')
  })

  describe('Gradients that fit their item', () => {
    const gradient = { stops: ['red', 'blue'] }
    const radial = { stops: ['red', 'blue'], radial: true }

    function testPlace(color, origin, destination, message) {
      equals(color.origin, new Point(origin), `${message}: origin`)
      equals(color.destination, new Point(destination), `${message}: end`)
    }

    function createPath(props) {
      return Path.rectangle({
        point: [10, 20],
        size: [100, 40],
        fillColor: { gradient },
        ...props
      })
    }

    test('take their place from the bounds', () => {
      const path = createPath()
      testPlace(path.fillColor, [10, 40], [110, 40], 'linear')
      path.fillColor.angle = 90
      testPlace(path.fillColor, [60, 20], [60, 60], 'top to bottom')
      path.fillColor.angle = 45
      testPlace(path.fillColor, [25, 5], [95, 75], 'through the corners')
      path.fillColor = { gradient: radial, angle: 90 }
      testPlace(path.fillColor, [60, 40], [60, 90], 'radial')
      equals(path.fillColor.angle, 90)
      path.fillColor = new Color(new Gradient(['red', 'blue']))
      testPlace(path.fillColor, [10, 40], [110, 40], 'from a gradient')
      testPlace(new Color(path.fillColor), [0, 0], [0, 0], 'without an item')
    })

    test('strokes include their width', () => {
      const path = createPath({ strokeColor: { gradient }, strokeWidth: 10 })
      testPlace(path.strokeColor, [5, 40], [115, 40], 'stroke')
      testPlace(path.fillColor, [10, 40], [110, 40], 'fill')
      path.applyMatrix = false
      path.scale(2, 1, [10, 20])
      testPlace(path.strokeColor, [0, 40], [220, 40], 'scaled with the item')
    })

    test('draw as if placed there', () => {
      const place = { origin: [10, 40], destination: [110, 40] }
      const path = createPath({ insert: false })
      const placed = createPath({
        insert: false,
        fillColor: { gradient, ...place }
      })
      const options = { tolerance: 0, resolution: 72 }
      comparePixels(path, placed, 'fill', options)
      const change = path => {
        path.lastSegment.point = path.lastSegment.point.add([100, 0])
      }
      change(path)
      change(placed)
      placed.fillColor.destination = [110, 40]
      comparePixels(path, placed, 'within the same bounds', options)
      path.bounds.width = 200
      placed.bounds.width = 200
      placed.fillColor.origin = [10, 40]
      placed.fillColor.destination = [210, 40]
      comparePixels(path, placed, 'after a change of the bounds', options)
    })

    test('keep fitting items that move and scale, and turn with others', () => {
      for (const applyMatrix of [true, false]) {
        const message = `applyMatrix = ${applyMatrix}`
        const path = createPath({ applyMatrix })
        path.translate(10, 0)
        path.scale(2, 1, [20, 20])
        testPlace(path.fillColor, [20, 40], [220, 40], `${message}, scaled`)
        path.bounds.height = 80
        testPlace(path.fillColor, [20, 60], [220, 60], `${message}, resized`)
        path.rotate(90)
        testPlace(path.fillColor, [120, -40], [120, 160], `${message}, turned`)
        path.translate(10, 0)
        path.scale(1, 2, [0, 0])
        testPlace(path.fillColor, [130, -80], [130, 320], `${message}, placed`)
        path.fillColor.origin = null
        equals(path.fillColor.angle, 90, `${message}: keeps its direction`)
        const { topCenter, bottomCenter } = path.bounds
        testPlace(path.fillColor, topCenter, bottomCenter, `${message}, again`)
        path.scale(1, -1)
        testPlace(
          path.fillColor,
          bottomCenter,
          topCenter,
          `${message}, flipped`
        )
      }
    })

    test('stop fitting when their points are set', () => {
      const path = createPath()
      path.fillColor.origin = [30, 40]
      testPlace(path.fillColor, [30, 40], [110, 40], 'origin')
      path.bounds.width = 200
      path.fillColor.angle = 90
      equals(path.fillColor.origin, new Point(50, 40), 'turns around it')
      equals(path.fillColor.angle, 90)
      const round = createPath({ fillColor: { gradient: radial } })
      round.fillColor.highlight = [70, 40]
      testPlace(round.fillColor, [60, 40], [110, 40], 'highlight')
      equals(round.fillColor.highlight, new Point(70, 40))
      round.fillColor.destination = null
      equals(round.fillColor.highlight, null)
      round.bounds.width = 200
      testPlace(round.fillColor, [110, 40], [210, 40], 'destination = null')
    })

    test('fit each item of a group, compound paths as a whole', () => {
      const first = createPath()
      const second = createPath({ point: [200, 20], size: [20, 40] })
      const group = new Group([first, second])
      group.fillColor = { gradient, angle: 0 }
      testPlace(first.fillColor, [10, 40], [110, 40], 'first')
      testPlace(second.fillColor, [200, 40], [220, 40], 'second')
      group.fillColor.angle = 90
      testPlace(second.fillColor, [210, 20], [210, 60], 'through the group')
      const compound = new CompoundPath({
        children: [first, second],
        fillColor: { gradient }
      })
      testPlace(compound.fillColor, [10, 40], [220, 40], 'compound path')
    })

    test('fit their text as a whole, also in ranges', () => {
      const text = new PointText({
        point: [10, 50],
        content: 'Hello',
        fillColor: { gradient }
      })
      const { leftCenter, rightCenter } = text.bounds
      testPlace(text.fillColor, leftCenter, rightCenter, 'text')
      const range = text.getRange(0, 2)
      range.fillColor = { gradient: { stops: ['green', 'red'] } }
      testPlace(range.fillColor, leftCenter, rightCenter, 'range')
    })

    test('keep fitting in clones, JSON and as swatches', () => {
      const path = createPath({ fillColor: { gradient, angle: 45 } })
      path.strokeColor = { gradient }
      path.strokeColor.alpha = 0.5
      const copies = {
        clone: path.clone(),
        json: paper.project.importJson(path.exportJson())
      }
      for (const [message, copy] of Object.entries(copies)) {
        equals(copy.fillColor, path.fillColor, message)
        equals(copy.fillColor.angle, 45)
        equals(copy.strokeColor.alpha, 0.5)
        copy.bounds = [0, 0, 20, 20]
        testPlace(copy.fillColor, [0, 0], [20, 20], message)
        testPlace(copy.strokeColor, [-0.5, 10], [20.5, 10], message)
      }
      const swatch = new SwatchDefinition({ gradient })
      path.fillColor = { swatch, angle: 90 }
      equals(path.fillColor.swatch === swatch, true)
      testPlace(path.fillColor, [60, 20], [60, 60], 'swatch')
    })

    test('stay where they are in the outline of a stroke', () => {
      const path = Path.line({
        from: [0, 0],
        to: [100, 0],
        strokeColor: { gradient },
        strokeWidth: 10,
        strokeCap: 'square'
      })
      const outline = path.outline()
      equals(outline.bounds.width, 110)
      path.strokeWidth = 20
      testPlace(outline.fillColor, [-5, 0], [105, 0], 'outline')
    })

    test('export to SVG in their place', () => {
      const path = createPath({ applyMatrix: false })
      path.scale(2, 1, [10, 20])
      const svg = path.exportSvg({ asString: true })
      const imported = paper.project.importSvg(svg)
      const item = imported.getItem?.({ class: Path }) ?? imported
      testPlace(item.fillColor, [10, 40], [210, 40], 'imported')
    })
  })

  describe('Freeform gradients', () => {
    const points = [
      { point: [20, 30], color: 'red' },
      { point: [80, 30], color: 'blue', spread: 0.4 }
    ]

    function createPath(props) {
      return Path.rectangle({
        point: [0, 0],
        size: [100, 60],
        fillColor: { points },
        ...props
      })
    }

    // Tests the colors at points of what the item draws, as [r, g, b, a]:
    function testPixels(item, expected, tolerance = 3) {
      const raster = item.rasterize({ resolution: 72, insert: false })
      const { topLeft } = item.strokeBounds.floor?.() ?? item.strokeBounds
      for (const [x, y, ...color] of expected) {
        const pixel = raster.getPixel(
          Math.floor(x - topLeft.x),
          Math.floor(y - topLeft.y)
        )
        const { red, green, blue, alpha } = pixel
        const actual = [red, green, blue, alpha].map(v => Math.round(v * 255))
        equals(
          actual.every((v, i) => Math.abs(v - (color[i] ?? 255)) <= tolerance),
          true,
          `${x}, ${y}: ${actual} instead of ${color}`
        )
      }
    }

    test('are read from objects and kept in copies and JSON', () => {
      const color = new Color({ points, lines: [[0, 1]], alpha: 0.5 })
      equals(color.type, 'freeform')
      equals(color.alpha, 0.5)
      equals(color.points[0].point, new Point(20, 30))
      equals(color.points[0].color, new Color('red'))
      equals(
        color.points.map(({ spread }) => spread),
        [0, 0.4]
      )
      equals(color.lines, [[0, 1]])
      equals(new Color({ points }).lines, [])
      const path = createPath({ fillColor: color })
      const imported = paper.project.importJson(path.exportJson())
      equals(path.fillColor, color, 'on an item')
      equals(imported.fillColor, color, 'imported')
      equals(path.clone().fillColor, color, 'cloned')
      equals(color.equals(new Color({ points })), false)
      equals(
        JSON.parse(createPath().exportJson()).$Path.fillColor,
        [
          'freeform',
          [
            { point: [20, 30], color: [1, 0, 0], spread: 0 },
            { point: [80, 30], color: [0, 0, 1], spread: 0.4 }
          ]
        ],
        'JSON'
      )
    })

    test('mix the colors by the distance from their points', () => {
      // Half way between points, both count the same. Within a disc, only its
      // color counts, here with a radius of 0.4 * 50:
      const path = createPath({
        fillColor: {
          points: points.map(({ point, color }) => ({
            point,
            color
          }))
        }
      })
      testPixels(
        path,
        [
          [20, 30, 255, 0, 0],
          [80, 30, 0, 0, 255],
          [50, 30, 127, 0, 127],
          // The squared distances of 900 and 4500:
          [20, 0.5, 213, 0, 42]
        ],
        6
      )
      testPixels(
        createPath(),
        [
          [65, 30, 0, 0, 255],
          [95, 30, 0, 0, 255],
          [40, 30, 127, 0, 127]
        ],
        8
      )
    })

    test('spread colors along their lines', () => {
      const path = createPath({
        fillColor: {
          points: [
            { point: [10, 10], color: 'red' },
            { point: [90, 10], color: 'blue' },
            { point: [50, 55], color: 'white' }
          ],
          // The second one names a missing point, so it draws nothing:
          lines: [[0, 1], [2, 7]]
        }
      })
      testPixels(
        path,
        [
          [50, 10, 127, 0, 127],
          [30, 10, 180, 0, 75]
        ],
        8
      )
    })

    test('draw their alpha and that of their points', () => {
      const [first] = points
      const path = createPath({
        fillColor: {
          points: [{ ...first, color: 'rgba(255, 0, 0, 0.5)' }],
          alpha: 0.5
        }
      })
      testPixels(path, [[50, 30, 255, 0, 0, 64]])
    })

    test('move with their item', () => {
      for (const applyMatrix of [true, false]) {
        const path = createPath({ applyMatrix })
        path.translate(10, 5)
        equals(path.fillColor.points[1].point, new Point(90, 35))
        path.rotate(90, [0, 0])
        equals(path.fillColor.points[1].point, new Point(-35, 90))
        path.scale(2, 1, [0, 0])
        equals(path.fillColor.points[1].point, new Point(-70, 90))
        testPixels(path, [[-70, 90, 0, 0, 255], [-70, 30, 255, 0, 0]], 6)
      }
    })

    test('redraw when their points, colors or lines change', () => {
      const path = createPath()
      testPixels(path, [[20, 30, 255, 0, 0]])
      path.fillColor.points[0].color.green = 1
      testPixels(path, [[20, 30, 255, 255, 0]])
      path.fillColor.points = points.toReversed().map(({ color }, i) => ({
        point: points[i].point,
        color
      }))
      testPixels(path, [[20, 30, 0, 0, 255], [80, 30, 255, 0, 0]])
      expect(() => {
        path.fillColor.points[0].spread = 1
      }).toThrow(TypeError)
    })

    test('keep the colors in the same place in strokes and their outlines', () => {
      const path = Path.line({
        from: [0, 30],
        to: [100, 30],
        strokeWidth: 20,
        strokeColor: {
          points: points.map(({ point, color }) => ({
            point,
            color
          }))
        }
      })
      const expected = [[20, 30, 255, 0, 0], [50, 30, 127, 0, 127]]
      testPixels(path, expected, 6)
      testPixels(path.outline(), expected, 6)
    })

    test('only take solid colors for their points', () => {
      const [first] = points
      expect(
        () => new Color({ points: [{ ...first, color: { points } }] })
      ).toThrow(`Invalid color of a freeform gradient point: 'freeform'.`)
      const path = createPath({ fillColor: { points: [first] } })
      path.fillColor.points[0].color.gradient = ['red', 'blue']
      testPixels(path, [[50, 30, 0, 0, 0]])
    })

    test('draw nothing without points', () => {
      const path = createPath({ fillColor: { points: [] } })
      testPixels(path, [[50, 30, 0, 0, 0, 0]])
      path.fillColor = 'red'
      path.fillColor.lines = [[0, 1]]
      equals(path.fillColor.type, 'freeform')
      path.translate(10, 0)
      testPixels(path, [[50, 30, 0, 0, 0, 0]])
    })

    test('export to SVG as a pattern of their image', () => {
      const path = createPath()
      const svg = path.exportSvg()
      equals(svg.querySelectorAll('pattern image').length, 1)
      equals(svg.querySelector('path, rect').getAttribute('fill-opacity'), null)
    })
  })

  test('Gradients of the current style fit each new item', () => {
    const { currentStyle } = paper.project
    currentStyle.fillColor = { gradient: ['red', 'blue'], angle: 90 }
    equals(currentStyle.fillColor.origin, new Point(0, 0))
    const path = Path.rectangle([10, 20], [100, 40])
    equals(path.fillColor.destination, new Point(60, 60))
    path.fillColor.angle = 0
    equals(path.fillColor.destination, new Point(110, 40))
    equals(currentStyle.fillColor.angle, 90)
  })
})
