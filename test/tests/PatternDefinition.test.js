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
  Group,
  Matrix,
  Path,
  PatternDefinition,
  Point,
  PointText,
  Project,
  Raster,
  Shape,
  Size
} from 'paper'
import { comparePixels, equals, test, testFontFamily } from '../helpers.js'

// A pattern of red 5 × 5 squares in the top left corner of 10 × 10 tiles:
function createPattern(options) {
  return new PatternDefinition(
    Path.rectangle({
      point: [0, 0],
      size: [5, 5],
      fillColor: 'red'
    }),
    Object.assign({ size: [10, 10] }, options)
  )
}

// The tiles of the pattern repeated by hand, through the matrix that places
// them, clipped by the area that they fill:
function createTiles(area, matrix, options) {
  const { step = 10, size = 5, color = 'red' } = options || {}
  const squares = []
  for (let x = -10 * step; x < 20 * step; x += step) {
    for (let y = -10 * step; y < 20 * step; y += step) {
      squares.push(
        Path.rectangle({
          point: [x, y],
          size: [size, size],
          fillColor: color
        })
      )
    }
  }
  const tiles = new Group(squares)
  if (matrix) {
    tiles.transform(matrix)
  }
  area.clipMask = true
  return new Group(area, tiles)
}

// The item repeated by hand at the offsets of its columns and rows, clipped by
// the area that they fill. The rows are drawn from the top, or from the bottom
// if the top ones lie in front, and the columns in each row likewise:
function repeatItem(area, item, getOffset, options) {
  const { rightInFront = false, bottomInFront = false } = options || {}
  const getRange = isForward => {
    const range = Array.from({ length: 30 }, (_, index) => index - 10)
    return isForward ? range : range.reverse()
  }
  const tiles = []
  for (const row of getRange(bottomInFront)) {
    for (const column of getRange(rightInFront)) {
      tiles.push(item.clone().translate(getOffset(column, row)))
    }
  }
  area.clipMask = true
  return new Group(area, new Group(tiles))
}

// A red and a blue bar that reach 2 beyond a 10 × 10 tile, to the right and
// to the bottom, into parts that the tiles there leave empty, or fill with
// their blue bar, which then lies in front:
function createBars() {
  return new Group({
    children: [
      Path.rectangle({ point: [4, 0], size: [8, 4], fillColor: 'red' }),
      Path.rectangle({ point: [0, 2], size: [4, 10], fillColor: 'blue' })
    ],
    insert: false
  })
}

// The fractional part, also of negative numbers:
function getFraction(value) {
  return value - Math.floor(value)
}

function testTiles(options, getOffset, message) {
  const pattern = new PatternDefinition(
    createBars(),
    Object.assign({ size: [10, 10] }, options)
  )
  const path = Path.rectangle({
    point: [0, 0],
    size: [60, 60],
    fillColor: { pattern }
  })
  const area = () => Path.rectangle([0, 0], [60, 60])
  comparePixels(
    path,
    repeatItem(area(), createBars(), getOffset, options),
    message
  )
  // Expanding places the same tiles:
  const expanded = path.clone({ insert: false }).expand({ fills: true })
  comparePixels(
    expanded,
    repeatItem(area(), createBars(), getOffset, options),
    `${message}, expanded`
  )
  // And so does SVG, which repeats what reaches into its tiles:
  const imported = paper.project.importSVG(path.exportSVG({ asString: true }))
  comparePixels(
    imported,
    repeatItem(area(), createBars(), getOffset, options),
    `${message}, through SVG`
  )
}

describe('PatternDefinition', () => {
  test('Pattern fills', () => {
    const pattern = createPattern()
    const path = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern }
    })
    equals(path.fillColor.type, 'pattern')
    equals(path.fillColor.pattern, pattern)
    equals(path.fillColor.matrix, new Matrix())
    comparePixels(path, createTiles(Path.rectangle([0, 0], [40, 40])))
  })

  test('Image patterns', () => {
    // Rasters are centered at 0, 0, and their bounds give the default size:
    const raster = new Raster(new Size(10, 10))
    const ctx = raster._changePixels()
    ctx.fillStyle = 'red'
    ctx.fillRect(0, 0, 5, 5)
    const path = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern: new PatternDefinition(raster) }
    })
    comparePixels(
      path,
      createTiles(
        Path.rectangle([0, 0], [40, 40]),
        new Matrix().translate(-5, -5)
      )
    )
  })

  test('Tiles take the size of the bounds of their item', () => {
    // A stroked square, whose strokes reach 1 into the tiles around it:
    const square = Path.rectangle({
      point: [1, 1],
      size: [8, 8],
      strokeColor: 'red',
      strokeWidth: 2
    })
    const pattern = new PatternDefinition(square, { spacing: 2 })
    equals(pattern.size, new Size(8, 8))
    const path = Path.rectangle({
      point: [0, 0],
      size: [60, 60],
      fillColor: { pattern }
    })
    comparePixels(
      path,
      repeatItem(
        Path.rectangle([0, 0], [60, 60]),
        square.clone(),
        (x, y) => [x * 10, y * 10]
      )
    )
  })

  test('Tiles draw what the effects of their items reach into', () => {
    // A square whose effect reaches 1 beyond its tile, to the right and to
    // the bottom, where nothing else draws:
    const square = Path.rectangle({
      point: [6, 6],
      size: [2, 2],
      fillColor: 'red'
    })
    square.addEffect({ type: 'offset', parameters: { distance: 3 } })
    const pattern = new PatternDefinition(square, { size: [10, 10] })
    const path = Path.rectangle({
      point: [0, 0],
      size: [60, 60],
      fillColor: { pattern }
    })
    comparePixels(
      path,
      repeatItem(
        Path.rectangle([0, 0], [60, 60]),
        // The tiles as they look, with their effect applied:
        square.clone({ insert: false }).expand(),
        (x, y) => [x * 10, y * 10]
      )
    )
  })

  test('Tiles draw what the shadows of their items reach into', () => {
    // A square whose shadow reaches 1 beyond its tile, to the right and to
    // the bottom, where nothing else draws:
    const square = Path.rectangle({
      point: [6, 6],
      size: [2, 2],
      fillColor: 'red',
      shadowColor: 'black',
      shadowOffset: [3, 3]
    })
    const pattern = new PatternDefinition(square, { size: [10, 10] })
    const path = Path.rectangle({
      point: [0, 0],
      size: [60, 60],
      fillColor: { pattern }
    })
    comparePixels(
      path,
      repeatItem(
        Path.rectangle([0, 0], [60, 60]),
        square.clone({ insert: false }),
        (x, y) => [x * 10, y * 10]
      )
    )
  })

  test('Pattern strokes', () => {
    const path = Path.rectangle({
      point: [10, 10],
      size: [40, 40],
      strokeColor: { pattern: createPattern() },
      strokeWidth: 10
    })
    const area = Path.rectangle([5, 5], [50, 50]).subtract(
      Path.rectangle([15, 15], [30, 30])
    )
    comparePixels(path, createTiles(area))
  })

  test('Pattern with a rotated matrix', () => {
    const matrix = new Matrix().rotate(90)
    const path = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: new Color(createPattern(), matrix)
    })
    comparePixels(
      path,
      createTiles(Path.rectangle([0, 0], [40, 40]), matrix)
    )
  })

  test('Pattern with spacing', () => {
    const pattern = createPattern({ spacing: 5 })
    equals(pattern.spacing, new Size(5, 5))
    const path = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern }
    })
    comparePixels(
      path,
      createTiles(Path.rectangle([0, 0], [40, 40]), null, { step: 15 })
    )
  })

  test('Items that reach beyond their tile lie over the tiles around it', () => {
    testTiles(null, (x, y) => [x * 10, y * 10], 'without spacing')
    testTiles({ spacing: 5 }, (x, y) => [x * 15, y * 15], 'with spacing')
    testTiles(
      { spacing: [-2, -4] },
      (x, y) => [x * 8, y * 6],
      'with negative spacing'
    )
  })

  test('Pitches and shifts arrange the tiles', () => {
    testTiles(
      { shift: [0.5, 0] },
      (x, y) => [x * 10 + y * 5, y * 10],
      'bricks in rows'
    )
    // Tiles that shifted columns move down by less than a row stay in the row
    // of their height:
    testTiles(
      { shift: [0, 0.2] },
      (x, y) => [x * 10, (y + getFraction(x * 0.2)) * 10],
      'bricks in columns'
    )
    // Pitches and shifts count in tiles with their spacing, here of 12 × 12:
    testTiles(
      { pitch: [0.75, 1], shift: [0, 0.5], spacing: 2 },
      (x, y) => [x * 9, (y + getFraction(x * 0.5)) * 12],
      'hexagons in columns'
    )
    testTiles(
      { pitch: [1, 0.75], shift: [0.5, 0], spacing: 2 },
      (x, y) => [x * 12 + y * 6, y * 9],
      'hexagons in rows'
    )
    // Shifts are taken to the closest fractions:
    testTiles(
      { shift: [0.501, 0] },
      (x, y) => [x * 10 + y * 5, y * 10],
      'rounded'
    )
  })

  test('rightInFront and bottomInFront set which tiles lie in front', () => {
    const bricks = (x, y) => [x * 10, (y + getFraction(x * 0.5)) * 10]
    testTiles({ rightInFront: true }, (x, y) => [x * 10, y * 10], 'right')
    testTiles({ bottomInFront: true }, (x, y) => [x * 10, y * 10], 'bottom')
    testTiles(
      { shift: [0, 0.5], rightInFront: true, bottomInFront: true },
      bricks,
      'bricks in columns'
    )
    testTiles(
      { pitch: [0.75, 1], shift: [0, 0.5], rightInFront: true },
      (x, y) => [x * 7.5, (y + getFraction(x * 0.5)) * 10],
      'hexagons in columns'
    )
  })

  test('Rows and columns cannot both be shifted', () => {
    const pattern = createPattern({ shift: [0.5, 0] })
    let message = null
    try {
      pattern.shift = [0.5, 0.5]
    } catch (error) {
      message = error.message
    }
    equals(
      message,
      `Invalid shift: '{ x: 0.5, y: 0.5 }', rows and columns can't both be shifted.`
    )
    equals(pattern.shift, new Point(0.5, 0))
    // Switching from shifted rows to shifted columns takes one shift:
    pattern.shift = [0, 0.5]
    equals(pattern.shift, new Point(0, 0.5))
  })

  test('SVG import clips the content of patterns by their tiles', () => {
    const imported = paper.project.importSVG(
      '<svg xmlns="http://www.w3.org/2000/svg">' +
      '<pattern id="p" width="10" height="10" patternUnits="userSpaceOnUse">' +
      '<rect width="15" height="5" fill="red" fill-opacity="0.5"/>' +
      '</pattern>' +
      '<rect width="40" height="40" fill="url(#p)"/></svg>'
    )
    comparePixels(
      imported,
      repeatItem(
        Path.rectangle([0, 0], [40, 40]),
        Path.rectangle({
          point: [0, 0],
          size: [10, 5],
          fillColor: new Color(1, 0, 0, 0.5),
          insert: false
        }),
        (x, y) => [x * 10, y * 10]
      )
    )
  })

  test('SVG import scales patterns to the bounds of their item', () => {
    // Tiles in fractions of the item's bounds, with their content mapped
    // through the viewBox or in fractions too:
    for (const pattern of [
      '<pattern id="p" width="0.5" height="0.5" viewBox="0 0 10 10">' +
      '<rect width="10" height="5" fill="red" fill-opacity="0.5"/>',
      '<pattern id="p" width="0.5" height="0.5" ' +
      'patternContentUnits="objectBoundingBox">' +
      '<rect width="0.5" height="0.25" fill="red" fill-opacity="0.5"/>'
    ]) {
      const imported = paper.project.importSVG(
        '<svg xmlns="http://www.w3.org/2000/svg">' +
        pattern +
        '</pattern>' +
        '<rect x="20" y="20" width="40" height="40" fill="url(#p)"/></svg>'
      )
      comparePixels(
        imported,
        repeatItem(
          Path.rectangle([20, 20], [40, 40]),
          Path.rectangle({
            point: [0, 0],
            size: [20, 10],
            fillColor: new Color(1, 0, 0, 0.5),
            insert: false
          }),
          (x, y) => [20 + x * 20, 20 + y * 20]
        )
      )
      imported.remove()
    }
  })

  test('Pattern colors transform with their item', () => {
    const matrix = new Matrix().translate(3, 7).scale(2)
    // Shapes keep their matrix, paths apply it to their segments:
    for (const item of [
      Shape.rectangle({
        point: [0, 0],
        size: [20, 20],
        fillColor: { pattern: createPattern() }
      }),
      Path.rectangle({
        point: [0, 0],
        size: [20, 20],
        fillColor: { pattern: createPattern() }
      })
    ]) {
      item.transform(matrix)
      equals(item.fillColor.matrix, matrix, item.className)
      comparePixels(
        item,
        createTiles(Path.rectangle([3, 7], [40, 40]), matrix),
        item.className
      )
    }
  })

  test('Pattern strokes with strokeScaling: false', () => {
    // A non-scaling stroke of a scaled item has to look like the scaling
    // stroke of half the width, with the pattern scaled along with the item:
    const pattern = createPattern()
    const create = strokeScaling =>
      Shape.rectangle({
        point: [10, 10],
        size: [20, 20],
        strokeColor: { pattern },
        strokeWidth: strokeScaling ? 5 : 10,
        strokeScaling
      }).scale(2, [10, 10])
    comparePixels(create(false), create(true))
  })

  test('Changing the pattern item updates the drawings that use it', () => {
    const pattern = createPattern()
    const path = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern }
    })
    comparePixels(path, createTiles(Path.rectangle([0, 0], [40, 40])))
    pattern.item.fillColor = 'blue'
    comparePixels(
      path,
      createTiles(Path.rectangle([0, 0], [40, 40]), null, {
        color: 'blue'
      })
    )
    pattern.size = [5, 5]
    comparePixels(
      path,
      createTiles(Path.rectangle([0, 0], [40, 40]), null, {
        step: 5,
        color: 'blue'
      })
    )
  })

  test('Changing the children of the pattern item updates the drawings', () => {
    const square = Path.rectangle({
      point: [0, 0],
      size: [5, 5],
      fillColor: 'red'
    })
    const pattern = new PatternDefinition(new Group(square), {
      size: [10, 10]
    })
    const path = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern }
    })
    const area = () => Path.rectangle([0, 0], [40, 40])
    comparePixels(path, createTiles(area()))
    square.fillColor = 'blue'
    comparePixels(path, createTiles(area(), null, { color: 'blue' }), 'style')
    square.scale(2, [0, 0])
    comparePixels(
      path,
      createTiles(area(), null, { size: 10, color: 'blue' }),
      'geometry'
    )
  })

  test('PointText with a pattern fill', () => {
    // A tile that is red all over fills the text as red does:
    const pattern = new PatternDefinition(
      Path.rectangle({
        point: [0, 0],
        size: [10, 10],
        fillColor: 'red'
      })
    )
    const create = fillColor =>
      new PointText({
        point: [10, 40],
        content: 'PatternDefinition',
        fontFamily: testFontFamily,
        fontSize: 30,
        fillColor
      })
    comparePixels(create({ pattern }), create('red'))
  })

  test('SVG export and import', () => {
    const items = [
      Path.rectangle({
        point: [0, 0],
        size: [40, 40],
        fillColor: new Color(createPattern(), new Matrix().rotate(90)),
        strokeColor: { pattern: createPattern({ spacing: 5 }) },
        strokeWidth: 10
      }),
      // Patterns on an element with a transform, one with a tile that doesn't
      // contain its item, with spacing:
      Shape.rectangle({
        point: [0, 0],
        size: [40, 40],
        fillColor: {
          pattern: createPattern({
            size: [3, 3],
            spacing: [2, 4]
          })
        },
        strokeColor: { pattern: createPattern() },
        strokeWidth: 10
      })
        .rotate(30)
        .scale(2)
    ]
    for (const item of items) {
      const svg = item.exportSVG({ asString: true })
      const imported = paper.project.importSVG(svg)
      equals(imported.fillColor.type, 'pattern', item.className)
      comparePixels(imported, item, item.className)
    }
  })

  test('JSON export and import', () => {
    const pattern = createPattern({
      spacing: 5,
      pitch: [0.75, 1],
      shift: [0, 0.5],
      rightInFront: true
    })
    Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern }
    })
    Shape.rectangle({
      point: [0, 0],
      size: [40, 40],
      strokeColor: new Color(pattern, new Matrix().rotate(45)),
      strokeWidth: 10
    }).scale(2)
    const { project } = paper
    const json = project.exportJSON()
    equals(
      json.match(/"PatternDefinition"/g).length,
      1,
      'the pattern is shared'
    )
    const copy = new Project()
    copy.importJSON(json)
    equals(copy, project, null, { dontShareProject: true })
    const [path, shape] = copy.activeLayer.children
    equals(path.fillColor.pattern === shape.strokeColor.pattern, true)
    equals(path.fillColor.pattern.spacing, new Size(5, 5))
    equals(path.fillColor.pattern.pitch, new Size(0.75, 1))
    equals(path.fillColor.pattern.shift, new Point(0, 0.5))
    equals(path.fillColor.pattern.rightInFront, true)
    comparePixels(path, project.activeLayer.firstChild)
    comparePixels(shape, project.activeLayer.lastChild)
  })
})
