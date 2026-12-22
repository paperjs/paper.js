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
  AreaText,
  Color,
  Group,
  Matrix,
  Path,
  PathText,
  Point,
  PointText,
  Rectangle,
  Shape
} from 'paper'
import { getTextWidth } from '../../src/text/measure.ts'
// The canvas pool is internal, so it's imported from its module:
import * as CanvasProvider from '../../src/canvas/canvasProvider.ts'
import {
  comparePixels,
  equals,
  isNodeContext,
  test,
  testFontFamily
} from '../helpers.js'

describe('TextItem', () => {
  test('PointText', () => {
    const text = new PointText({
      fontFamily: 'Arial, Helvetica',
      fontSize: 14,
      point: [100, 100],
      content: 'Hello World!'
    })
    equals(
      text.fillColor,
      new Color(0, 0, 0),
      'text.fillColor should be black by default'
    )
    equals(text.point, new Point(100, 100), 'text.point')
    equals(
      text.bounds,
      new Rectangle(100, 87.4, 76.25, 16.8),
      'text.bounds',
      { tolerance: 1.0 }
    )
    equals(() => text.hitTest(text.bounds.center) != null, true)
  })

  test('TextStory#replace() without an end inserts', () => {
    const text = new PointText({ content: 'ac' })
    text.story.replace('b', 1)
    equals(text.content, 'abc')
  })

  test('PointText#strokeBounds (#1322)', () => {
    const text = new PointText({
      fontFamily: 'Arial, Helvetica',
      fontSize: 40,
      point: [100, 100],
      content: 'WAVE'
    })
    equals(
      text.strokeBounds,
      text.bounds,
      'text.strokeBounds without stroke'
    )
    // The stroke adds half its width all around:
    text.strokeColor = 'black'
    text.strokeWidth = 10
    equals(text.strokeBounds, text.bounds.expand(10), 'text.strokeBounds')
    // The stroke of text always scales with it:
    const bounds = text.internalBounds.expand(10)
    text.rotate(30)
    text.scale(2, 1)
    equals(
      text.strokeBounds,
      text.matrix._transformBounds(bounds),
      'text.strokeBounds after transforming'
    )
  })

  test('PointText with stroke and opacity (#1322)', () => {
    // Draw the text with a semi-transparent stroke color directly, and with
    // opacity through a separate canvas, which needs to fit the stroke. Use a
    // single glyph, as the strokes of overlapping glyphs add up when drawn
    // directly:
    function createText(opacity, strokeColor) {
      const text = new PointText({
        fontFamily: 'Arial, Helvetica',
        fontSize: 40,
        point: [20, 60],
        content: 'W',
        fillColor: null,
        strokeColor,
        strokeWidth: 10,
        strokeJoin: 'round',
        opacity
      })
      // Rasterize on a background large enough for the stroke:
      return new Group(
        Shape.rectangle({
          rectangle: text.bounds.expand(200),
          fillColor: 'white'
        }),
        text
      )
    }
    comparePixels(
      createText(0.5, 'black'),
      createText(1, new Color(0, 0, 0, 0.5))
    )
  })

  test('PointText with strokeScaling: false (#1703)', () => {
    // A scaled text with a non-scaling stroke draws like one whose stroke
    // scales, with its width and dashes divided by the scale:
    function createText(strokeWidth, dashArray, strokeScaling) {
      const text = new PointText({
        fontFamily: 'Arial, Helvetica',
        fontSize: 10,
        point: [5, 15],
        content: 'W',
        fillColor: null,
        strokeColor: 'black',
        strokeWidth,
        dashArray,
        strokeScaling
      })
      text.scale(4, new Point(0, 0))
      return new Group(
        Shape.rectangle({
          rectangle: text.bounds.expand(20),
          fillColor: 'white'
        }),
        text
      )
    }
    comparePixels(
      createText(2, [4, 2], false),
      createText(0.5, [1, 0.5], true)
    )
  })

  test('PointText#paintOrder (#1731)', () => {
    // Text that paints its stroke first draws like its stroke beneath its
    // fill:
    function createText(props) {
      return new PointText(
        Object.assign(
          {
            fontFamily: 'Arial, Helvetica',
            fontSize: 40,
            point: [20, 60],
            content: 'Wo',
            strokeWidth: 6,
            strokeJoin: 'round'
          },
          props
        )
      )
    }
    comparePixels(
      createText({
        fillColor: 'red',
        strokeColor: 'blue',
        paintOrder: 'stroke'
      }),
      new Group(
        createText({ fillColor: null, strokeColor: 'blue' }),
        createText({ fillColor: 'red' })
      )
    )
  })

  test('PointText with a font size in percent', () => {
    // Percentages are of the canvas's default font size of 10px:
    const create = fontSize =>
      new PointText({ fontFamily: testFontFamily, fontSize, content: 'Hello' })
    equals(create('50%').bounds, create(5).bounds)
  })

  test('PointText#letterTracking', () => {
    const text = new PointText({
      point: [10, 20],
      content: 'Hello'
    })
    equals(text.letterTracking, 0, 'text.letterTracking by default')
    text.letterTracking = 100
    equals(text.letterTracking, 100, 'text.letterTracking')
    const imported = paper.project.importJson(text.exportJson())
    equals(imported.letterTracking, 100, 'imported.letterTracking from JSON')
  })

  // node-canvas doesn't support letterSpacing:
  if (!isNodeContext) {
    test('PointText#bounds with tracking', () => {
      const text = new PointText({
        fontFamily: 'Arial, Helvetica',
        fontSize: 14,
        point: [50, 100],
        content: 'Hello World!'
      })
      const { bounds } = text
      // Tracking is in thousandths of an em, and canvas adds the spacing
      // after each of the 12 characters, including the last one:
      text.letterTracking = 500
      equals(
        text.bounds,
        new Rectangle(
          bounds.x,
          bounds.y,
          bounds.width + 12 * 7,
          bounds.height
        ),
        'text.bounds'
      )
      text.letterTracking = 1000
      equals(
        text.bounds,
        new Rectangle(
          bounds.x,
          bounds.y,
          bounds.width + 12 * 14,
          bounds.height
        ),
        'text.bounds, 1 em'
      )
      text.justification = 'right'
      equals(
        text.bounds,
        new Rectangle(
          bounds.x - bounds.width - 12 * 14,
          bounds.y,
          bounds.width + 12 * 14,
          bounds.height
        ),
        'text.bounds right-justified'
      )
      // No tracking ignores spacing left on the view's context:
      paper.view.context.letterSpacing = '5px'
      text.letterTracking = 0
      text.justification = 'left'
      equals(text.bounds, bounds, 'text.bounds without tracking')
      paper.view.context.letterSpacing = '0px'
    })

    test('PointText with tracking', () => {
      // Draw the same text with the same spacing directly on a canvas, and
      // compare it with what the view draws: A tracking of 250 at a font
      // size of 20 is 5 pixels.
      const text = new PointText({
        fontFamily: 'Arial, Helvetica',
        fontSize: 20,
        letterTracking: 250,
        point: [10, 60],
        content: 'Hello'
      })
      const { pixelRatio } = paper.view,
        size = paper.view.viewSize.multiply(pixelRatio),
        canvas = CanvasProvider.getCanvas(size),
        ctx = canvas.getContext('2d')
      ctx.scale(pixelRatio, pixelRatio)
      ctx.font = '20px Arial, Helvetica'
      ctx.letterSpacing = '5px'
      ctx.fillText('Hello', 10, 60)
      paper.view.update(true)
      const actual = paper.view.context.getImageData(
        0,
        0,
        size.width,
        size.height
      )
      const expected = ctx.getImageData(0, 0, size.width, size.height)
      let differences = 0
      let inked = 0
      for (let i = 3, l = expected.data.length; i < l; i += 4) {
        if (actual.data[i] !== expected.data[i]) {
          differences++
        }
        if (expected.data[i]) {
          inked++
        }
      }
      equals(inked > 0, true, 'drawn pixels')
      equals(differences, 0, 'differing pixels')
      text.remove()
    })
  }

  test('PointText#clipMask (#1845)', () => {
    // The glyph outlines aren't known, so text clips with its bounds without
    // drawing itself, also after other paths were drawn before it:
    function createClipped(clipItem) {
      clipItem.clipMask = true
      return new Group([
        Path.circle({
          center: [100, 100],
          radius: 50,
          fillColor: 'blue'
        }),
        new Group([
          clipItem,
          Path.rectangle({
            point: [0, 0],
            size: [200, 200],
            fillColor: 'red'
          })
        ])
      ])
    }

    function createText() {
      return new PointText({
        fontFamily: 'Arial, Helvetica',
        fontSize: 40,
        point: [20, 60],
        content: 'Clip',
        fillColor: 'green'
      })
    }

    function createRectangle() {
      const text = createText()
      text.remove()
      return Path.rectangle(text.bounds)
    }

    function createCircle() {
      return Path.circle({ center: [150, 150], radius: 20 })
    }

    comparePixels(
      createClipped(createText()),
      createClipped(createRectangle())
    )
    // Also together with other items in a group used as clip mask:
    comparePixels(
      createClipped(new Group([createText(), createCircle()])),
      createClipped(new Group([createRectangle(), createCircle()]))
    )
  })

  test('PointText with shadow (#2347)', () => {
    // The shadow is offset below the text, so the text's bounds moved by the
    // offset only contain pixels of the shadow, in its color:
    const offset = new Point(0, 45)

    function countPixels(rect, color) {
      const { pixelRatio } = paper.view

      const { data } = paper.view.context.getImageData(
        rect.x * pixelRatio,
        rect.y * pixelRatio,
        rect.width * pixelRatio,
        rect.height * pixelRatio
      )

      let count = 0
      for (let i = 0, l = data.length; i < l; i += 4) {
        if (
          color
            ? data[i] === color[0] &&
              data[i + 1] === color[1] &&
              data[i + 2] === color[2] &&
              data[i + 3] === 255
            : data[i + 3] > 0
        ) {
          count++
        }
      }
      return count
    }

    function drawText(props) {
      const text = new PointText(
        Object.assign(
          {
            fontFamily: 'Arial, Helvetica',
            fontSize: 30,
            point: [20, 40],
            content: 'W',
            fillColor: 'black'
          },
          props
        )
      )
      paper.view.update(true)
      const bounds = text.strokeBounds,
        rect = new Rectangle(bounds.point.add(offset), bounds.size)
      text.remove()
      return {
        shadow: countPixels(rect, [255, 0, 0]),
        all: countPixels(rect)
      }
    }

    const shadow = { shadowColor: 'red', shadowOffset: offset },
      filled = drawText(shadow)
    equals(filled.shadow > 0, true, 'the shadow of the fill')
    equals(drawText().all, 0, 'no shadow without shadowColor')
    // Text with a fill and a stroke casts the shadow of both, which reaches
    // further than that of the fill alone:
    const stroked = drawText(
      Object.assign(
        {
          strokeColor: 'blue',
          strokeWidth: 4
        },
        shadow
      )
    )
    equals(
      stroked.shadow > filled.shadow,
      true,
      'the shadow of the fill and the stroke'
    )
  })

  test(`The tests' own font is loaded`, () => {
    const { view } = paper,
      width = family =>
        getTextWidth(view, 'normal 20px ' + family, 'Wide iii', '0em')
    equals(
      width(testFontFamily) !== width('No Such Font'),
      true,
      'measured in it, not a fallback'
    )
  })

  test('TextItem#equals() compares textPath and layout properties', () => {
    const p1 = new PointText({ point: [0, 0], content: 'Hi' })
    const p2 = new PointText({
      point: [0, 0],
      content: 'Hi',
      orientation: 'vertical'
    })
    equals(p1.equals(p2), false, 'orientation')

    const a1 = new AreaText(new Rectangle(0, 0, 100, 100))
    a1.content = 'Hello'
    const a2 = a1.clone({ insert: false })
    equals(a1.equals(a2), true, 'equal AreaText')
    a2.columns = 2
    equals(a1.equals(a2), false, 'AreaText columns')
    a2.columns = 1
    a2.verticalAlign = 'center'
    equals(a1.equals(a2), false, 'AreaText verticalAlign')

    const pt1 = new PathText(Path.line([0, 0], [100, 0]))
    pt1.content = 'Hello'
    const pt2 = pt1.clone({ insert: false })
    equals(pt1.equals(pt2), true, 'equal PathText')
    pt2.startOffset = 10
    equals(pt1.equals(pt2), false, 'PathText startOffset')
    pt2.startOffset = 0
    pt2.textPath = Path.line([0, 0], [200, 0])
    equals(pt1.equals(pt2), false, 'PathText textPath')
  })

  test('PointText justifies without counting trailing whitespace', () => {
    const createText = content =>
      new PointText({
        point: [210, 30],
        content,
        fontFamily: testFontFamily,
        fontSize: 12,
        justification: 'justify',
        justificationLast: 'justify',
        indentStart: -200
      })
    comparePixels(createText('a b   '), createText('a b'))
  })

  describe('gradients and patterns', () => {
    const getColor = () => ({
      gradient: { stops: ['red', 'blue'] },
      origin: [10, 20],
      destination: [110, 20]
    })

    test('move along with their text, as with paths', () => {
      const path = Path.rectangle({
        point: [10, 20],
        size: [100, 40],
        fillColor: getColor()
      })
      const text = new PointText({
        point: [10, 50],
        content: 'Gradient',
        fillColor: getColor()
      })
      for (const item of [path, text]) {
        item.translate([50, 10])
        item.rotate(30, [0, 0])
        item.scale(2, 3, [0, 0])
      }
      equals(text.fillColor.origin, path.fillColor.origin, 'origin')
      equals(
        text.fillColor.destination,
        path.fillColor.destination,
        'destination'
      )
      const { origin } = text.fillColor
      text.transform(new Matrix().translate(5, 5), { gradients: false })
      equals(text.fillColor.origin, origin, 'without gradients')
    })

    test('move once in each run', () => {
      const text = new PointText({ point: [10, 50], content: 'Two runs' })
      text.fillColor = getColor()
      text.getRange(0, 3).fontWeight = 'bold'
      text.translate([50, 0])
      for (const [start, end] of [[0, 3], [3, 8]]) {
        equals(
          text.getRange(start, end).fillColor.origin,
          new Point(60, 20),
          `from ${start}`
        )
      }
    })

    test('stay where they are set, before or after the point', () => {
      const props = { content: 'Gradient', fillColor: getColor() }
      const before = new PointText({ ...props, point: [10, 50] })
      const after = new PointText({ point: [10, 50], ...props })
      equals(before.fillColor.origin, new Point(10, 20), 'before')
      equals(after.fillColor.origin, new Point(10, 20), 'after')
    })

    test('move with the first of linked text items', () => {
      const [first, second] = [0, 60].map(
        x =>
          new AreaText({
            textPath: Path.rectangle({ point: [x, 0], size: [50, 20] }),
            content: 'Linked'
          })
      )
      first.link(second)
      first.fillColor = getColor()
      second.translate([50, 0])
      equals(first.fillColor.origin, new Point(10, 20), 'second')
      first.translate([50, 0])
      equals(first.fillColor.origin, new Point(60, 20), 'first')
    })
  })
})
