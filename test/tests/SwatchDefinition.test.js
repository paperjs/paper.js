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
import {
  Color,
  Gradient,
  GradientStop,
  Path,
  Point,
  Project,
  SwatchDefinition
} from 'paper'
import { equals, test } from '../helpers.js'

const red = new Color(1, 0, 0),
  blue = new Color(0, 0, 1)

function getPixel(item, x, y) {
  return item.rasterize({ resolution: 72, insert: false }).getPixel(x, y)
}

describe('SwatchDefinition', () => {
  test('Colors refer to swatches and change with them', () => {
    const ink = new SwatchDefinition({ color: 'red', name: 'Ink' })
    const fill = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      fillColor: { swatch: ink }
    })
    const stroke = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      strokeColor: new Color(ink),
      strokeWidth: 4
    })
    equals(fill.fillColor.swatch === ink, true)
    equals(fill.fillColor.type, 'rgb', 'with the type of its color')
    equals(fill.fillColor, red)
    equals(stroke.strokeColor.swatch === ink, true)
    ink.color = 'blue'
    equals(fill.fillColor, blue, 'a new color')
    equals(stroke.strokeColor, blue)
    ink.color.green = 1
    equals(fill.fillColor, new Color(0, 1, 1), 'a change of its color')
    equals(getPixel(fill, 10, 10), new Color(0, 1, 1, 1), 'drawn')
  })

  test('Tints mix the color of the swatch towards white', () => {
    const ink = new SwatchDefinition({ color: 'red' })
    const color = new Color({ swatch: ink, tint: 0.5 })
    equals(color, new Color(1, 0.5, 0.5))
    color.tint = 0.2
    equals(color, new Color(1, 0.8, 0.8))
    equals(color.swatch === ink, true, 'keeping the reference')
    ink.color = 'blue'
    equals(color, new Color(0.8, 0.8, 1))
    let message = null
    try {
      new Color('red').tint = 0.5
    } catch (error) {
      ;({ message } = error)
    }
    equals(message, 'Unable to tint a color without a solid swatch.')
  })

  test('Tints are clamped, however they are set', () => {
    const ink = new SwatchDefinition({ color: 'red' })
    const color = new Color({ swatch: ink, tint: 2 })
    equals(() => color.tint, 1)
    equals(color, new Color(1, 0, 0))
    color.tint = -1
    equals(() => color.tint, 0)
    equals(color, new Color(1, 1, 1))
  })

  test('Changing a referring color makes it a color of its own', () => {
    const ink = new SwatchDefinition({ color: 'red' })
    const colors = Array.from({ length: 4 }, () => new Color({ swatch: ink }))
    colors[0].green = 1
    colors[1].alpha = 0.5
    colors[2].type = 'hsb'
    colors[3].swatch = null
    ink.color = 'blue'
    equals(colors[0], new Color(1, 1, 0))
    equals(colors[1], new Color(1, 0, 0, 0.5))
    equals(colors[2], new Color(red).convert('hsb'))
    equals(colors[3], red, 'keeping the color of the swatch')
    equals(
      colors.every(color => !color.swatch),
      true
    )
  })

  test('Gradient swatches share their gradient, placed by each color', () => {
    const rainbow = new SwatchDefinition({
      gradient: { stops: ['red', 'blue'] }
    })
    const path = Path.rectangle({
      point: [0, 0],
      size: [100, 20],
      fillColor: {
        swatch: rainbow,
        origin: [0, 0],
        destination: [100, 0]
      }
    })
    const color = path.fillColor
    equals(color.type, 'gradient')
    equals(color.gradient === rainbow.gradient, true, 'the same gradient')
    equals(getPixel(path, 1, 10).red > 0.9, true)
    rainbow.gradient.stops[0].color = 'yellow'
    equals(getPixel(path, 1, 10).green > 0.9, true, 'its stops')
    color.destination = [50, 0]
    equals(color.swatch === rainbow, true, 'keeping the reference')
    rainbow.gradient = { stops: ['black', 'white'] }
    equals(color.gradient === rainbow.gradient, true, 'a new gradient')
    equals(color.destination, new Point(50, 0), 'with its placement')
    color.gradient = { stops: ['red', 'blue'] }
    equals(color.swatch, null, 'a gradient of its own')
  })

  test('equals() compares the colors that swatches resolve to', () => {
    const ink = new SwatchDefinition({ color: 'red' })
    equals(new Color({ swatch: ink }).equals('red'), true)
    equals(new Color({ swatch: ink, tint: 0.5 }).equals('red'), false)
  })

  test('Gradient stops can refer to swatches', () => {
    const ink = new SwatchDefinition({ color: 'red' })
    const stop = new GradientStop(ink, 0.5)
    equals(stop.color.swatch === ink, true)
    const gradient = new Gradient([ink, { swatch: ink }])
    ink.color = 'blue'
    equals(stop.color, blue)
    equals(gradient.stops[0].color, blue)
    equals(gradient.stops[1].color, blue)
  })

  test('Swatches take plain copies of colors that refer to swatches', () => {
    const ink = new SwatchDefinition({ color: 'red' })
    const light = new SwatchDefinition({ color: { swatch: ink, tint: 0.5 } })
    equals(light.color.swatch, null)
    ink.color = 'blue'
    equals(light.color, new Color(1, 0.5, 0.5), 'without following it')
  })

  test('Swatch colors are solid colors', () => {
    let message = null
    try {
      new SwatchDefinition({ color: { stops: ['red', 'blue'] } })
    } catch (error) {
      ;({ message } = error)
    }
    equals(message, `Invalid swatch color: 'gradient'.`)
  })

  // Scriptographer calls this when a swatch gets removed:
  test('_unlink() lets all colors keep the color of the swatch', () => {
    const swatch = new SwatchDefinition({ color: red })
    const paths = [1, 2, 3].map(() =>
      Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        fillColor: new Color(swatch)
      })
    )
    swatch._unlink()
    swatch.color = blue
    for (const { fillColor } of paths) {
      equals(fillColor.swatch, null)
      equals(fillColor, red)
    }
  })

  test('project.definitions.swatches lists the swatches in use', () => {
    const project = new Project()
    const ink = new SwatchDefinition({ color: 'red' })
    const paint = new SwatchDefinition({ color: 'blue' })
    new SwatchDefinition({ color: 'green' })
    Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: { swatch: ink }
    })
    Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: { swatch: ink },
      strokeColor: { swatch: paint }
    })
    equals(
      project.definitions.swatches,
      [ink, paint],
      'without the unused one'
    )
  })

  test('Copies of items refer to the same swatches', () => {
    const ink = new SwatchDefinition({ color: 'red' })
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: { swatch: ink, tint: 0.5 }
    })
    const copy = path.clone()
    ink.color = 'blue'
    equals(copy.fillColor.swatch === ink, true)
    equals(copy.fillColor, new Color(0.5, 0.5, 1))
  })

  test('JSON export and import', () => {
    const ink = new SwatchDefinition({ color: 'red', name: 'Ink' })
    const rainbow = new SwatchDefinition({
      gradient: { stops: ['red', 'blue'] }
    })
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: { swatch: ink, tint: 0.5 },
      strokeColor: {
        swatch: rainbow,
        origin: [0, 0],
        destination: [10, 0]
      }
    })
    const [[, definitions], [, props]] = path.exportJson({ asString: false })
    const [[fill], [stroke]] = [props.fillColor[1], props.strokeColor[1]]
    equals(props.fillColor, ['swatch', [fill], 0.5])
    equals(props.strokeColor, ['swatch', [stroke], [0, 0], [10, 0]])
    equals(definitions[fill], [
      'SwatchDefinition',
      { color: [1, 0, 0], name: 'Ink' }
    ])
    const [className, { gradient }] = definitions[stroke]
    equals(className, 'SwatchDefinition')
    equals(definitions[gradient[0]][0], 'Gradient')
    const copy = new Project().importJson(path.exportJson())
    const { swatch } = copy.fillColor
    equals(swatch instanceof SwatchDefinition, true)
    equals(swatch.name, 'Ink')
    equals(copy.fillColor, new Color(1, 0.5, 0.5))
    equals(copy.strokeColor.swatch.gradient === copy.strokeColor.gradient, true)
    swatch.color = 'blue'
    equals(copy.fillColor, new Color(0.5, 0.5, 1), 'still referring to it')
  })

  test('SVG export writes the colors that swatches resolve to', () => {
    const ink = new SwatchDefinition({ color: 'red' })
    const path = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: { swatch: ink, tint: 0.5 }
    })
    equals(path.exportSvg().getAttribute('fill'), '#ff8080')
  })
})
