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
  CompoundPath,
  Group,
  Layer,
  Path,
  Point,
  Rectangle
} from 'paper'
import { getFontMetrics, getTextWidth } from '../../src/text/measure.ts'
import { equals, test, testFontFamily } from '../helpers.js'

describe('AreaText', () => {
  const words = (
    `Text in an area breaks into lines that fit the area's width ` +
    `where they sit, and what doesn't fit flows on.`
  )

  function createAreaText(area, content) {
    const text = new AreaText(area)
    text.content = content
    text.fontFamily = testFontFamily
    text.fontSize = 12
    return text
  }

  function getMetrics(text) {
    return getFontMetrics(text.view, 'normal 12px ' + testFontFamily)
  }

  function lineContents(text) {
    return text.lines.map(line => line.content.trim())
  }

  test('Lines break between words to fit the area', () => {
    const text = createAreaText(new Rectangle(0, 0, 100, 400), words),
      { lines } = text
    equals(lines.length > 3, true, 'several lines')
    equals(
      lines.every(
        line => line.bounds.left >= 0 && line.bounds.right <= 100.01
      ),
      true,
      `each within the area's width`
    )
    equals(lineContents(text).join(' '), words, 'all of it, word by word')
    equals(text.bounds, new Rectangle(0, 0, 100, 400), `the area's bounds`)
    equals(
      text.lines[0].baseline.point.y,
      getMetrics(text).ascent,
      `the first baseline, the font's ascent below the top`
    )
    equals(
      text.lines[1].baseline.point.y - text.lines[0].baseline.point.y,
      14.4,
      'each line its line height below the one before'
    )
  })

  test('Overflow and the visible range', () => {
    const text = createAreaText(new Rectangle(0, 0, 100, 30), words)
    equals(text.lines.length, 2, 'what fits')
    equals(text.visibleRange.end < words.length, true, 'the rest overflows')
    equals(text.visibleRange.content.trim(), lineContents(text).join(' '))
  })

  test(`Justified lines fill the area's width`, () => {
    const text = createAreaText(new Rectangle(0, 0, 100, 400), words)
    text.justification = 'justify'
    const { lines } = text,
      last = lines[lines.length - 1]
    equals(
      lines
        .slice(0, -1)
        .every(line => Math.abs(line.bounds.width - 100) < 0.01),
      true,
      'all but the last'
    )
    equals(last.bounds.left, 0, 'the last, by justificationLast', {
      tolerance: 0.01
    })
    equals(last.bounds.width < 100, true)
  })

  test('Justified lines move white space across pieces once', () => {
    // Returns the x positions of the pieces of the justified text:
    const getPositions = (content, setUp) => {
      const text = createAreaText(new Rectangle(0, 0, 200, 400), content)
      setUp(text)
      text.justification = 'justify'
      const svg = text.exportSvg({ asString: true })
      const pieces = svg.matchAll(/<tspan x="([\d.]+)" y="12"(?! text-anchor)/g)
      return [...pieces].map(match => +match[1])
    }
    // With letterKerning, each letter is a piece, and so is each space:
    const kern = text => {
      text.letterKerning = 0
    }
    equals(
      getPositions('one two  three four five six seven eight', kern).at(-1),
      getPositions('one two three four five six seven eight', kern).at(-1),
      'the last letter of a line with a double space'
    )
    // A fill color splits the runs between two spaces, without moving any:
    const content = 'Text  in an area breaks into lines that fit'
    equals(
      getPositions(content, text => {
        text.getRange(0, 5).fillColor = 'red'
      }),
      getPositions(content, () => {}),
      'the words of a line with runs split between its spaces'
    )
  })

  test('Justified uppercase text keeps its words where uppercasing grows them', () => {
    const createText = (content, letterCase) => {
      const text = createAreaText(new Rectangle(0, 0, 150, 400), content)
      text.letterCase = letterCase
      text.justification = 'justify'
      return text.exportSvg({ asString: true })
    }
    equals(
      createText('straße eins zwei drei vier fünf sechs', 'uppercase'),
      createText('STRASSE EINS ZWEI DREI VIER FÜNF SECHS', 'none')
    )
  })

  test('Columns, rows, gutter and inset', () => {
    const text = createAreaText(new Rectangle(0, 0, 210, 30), words)
    text.columns = 2
    text.gutter = 10
    const lefts = text.lines.map(line => Math.round(line.bounds.left))
    equals(lefts.join(), '0,0,110,110', 'two lines in each column')
    text.inset = 5
    equals(text.lines[0].bounds.left, 5, 'inset', { tolerance: 0.01 })
  })

  test('Any shape: lines fit where they sit', () => {
    const text = createAreaText(
      Path.circle({ center: [100, 100], radius: 100, insert: false }),
      words + ' ' + words
    )
    const { lines } = text,
      middle = lines[Math.floor(lines.length / 2)],
      first = lines[0]
    equals(
      first.bounds.width < middle.bounds.width,
      true,
      'narrower near the top of a circle'
    )
    equals(first.bounds.left > 0, true, 'and further in')
  })

  test('Paragraphs, space between them, vertical alignment', () => {
    const text = createAreaText(
      new Rectangle(0, 0, 200, 200),
      'One\nTwo\n\nFour'
    )
    equals(lineContents(text).join('|'), 'One|Two||Four', 'one per line')
    const { y } = text.lines[1].baseline.point
    text.paragraphs[1].spaceBefore = 10
    equals(text.lines[1].baseline.point.y, y + 10, 'space before')
    text.verticalAlign = 'bottom'
    equals(
      text.lines[3].baseline.point.y + getMetrics(text).descent,
      200,
      'the last descent at the bottom',
      { tolerance: 0.01 }
    )
  })

  test('Linked area texts flow into each other', () => {
    const first = createAreaText(new Rectangle(0, 0, 100, 30), words),
      second = createAreaText(new Rectangle(0, 50, 100, 400), '')
    first.link(second)
    equals(
      second.visibleRange.start,
      first.visibleRange.end,
      'the second shows where the first ends'
    )
    equals(
      lineContents(first).concat(lineContents(second)).join(' '),
      words,
      'all of it, between them'
    )
    first.textPath.bounds.height = 60
    equals(
      lineContents(first).length > 2,
      true,
      'a taller first area shows more'
    )
  })

  test('The area changing lays the text out again, and logs the text', () => {
    const text = createAreaText(new Rectangle(0, 0, 100, 400), words),
      lines = text.lines.length
    paper.project.trackChanges = true
    paper.project.takeChanges()
    text.textPath.bounds.width = 300
    equals(text.lines.length < lines, true, 'fewer, longer lines')
    equals(
      paper.project
        .takeChanges()
        .map(change => change.item === text)
        .join(),
      'true',
      'logged as the text'
    )
    paper.project.trackChanges = false
  })

  test('Rows fill one after the other, each with its columns', () => {
    const text = createAreaText(
      new Rectangle(0, 0, 210, 70),
      words + ' ' + words
    )
    text.columns = 2
    text.rows = 2
    text.gutter = 10
    const regions = text.lines.map(
      line => (
        (line.bounds.top < 30 ? 'top' : 'bottom') +
        ':' +
        Math.round(line.bounds.left)
      )
    )
    equals(
      regions.join(),
      'top:0,top:0,top:110,top:110,' +
      'bottom:0,bottom:0,bottom:110,bottom:110',
      'in reading order'
    )
  })

  test('Holes: lines fill both sides of them', () => {
    const area = new CompoundPath({
        children: [
          Path.rectangle(new Rectangle(0, 0, 200, 200)),
          Path.rectangle(new Rectangle(60, 0, 80, 200))
        ],
        insert: false
      }),
      text = createAreaText(area, words),
      { lines } = text
    equals(
      lines.every(
        line => line.bounds.right <= 60.01 || line.bounds.left >= 139.99
      ),
      true,
      'none in the hole'
    )
    equals(lines[1].bounds.left >= 139.99, true, 'the second, right of it')
    equals(
      lines[1].baseline.point.y,
      lines[0].baseline.point.y,
      'on the same baseline'
    )
    equals(lineContents(text).join(' '), words, 'all of it, in order')
  })

  test('Justification and indents', () => {
    const text = createAreaText(new Rectangle(0, 0, 200, 200), 'One\nTwo')
    text.justification = 'right'
    equals(text.lines[0].bounds.right, 200, 'right', { tolerance: 0.01 })
    text.justification = 'center'
    equals(text.lines[0].bounds.center.x, 100, 'center', {
      tolerance: 0.01
    })
    text.justification = 'start'
    text.indentStart = 10
    text.paragraphs[0].indentFirstLine = 5
    equals(text.lines[0].bounds.left, 15, 'start and first line indents', {
      tolerance: 0.01
    })
    equals(text.lines[1].bounds.left, 10, 'the start indent alone', {
      tolerance: 0.01
    })
    text.direction = 'rtl'
    equals(text.lines[1].bounds.right, 190, 'start is right in RTL', {
      tolerance: 0.01
    })
    text.justification = 'end'
    text.indentEnd = 20
    equals(text.lines[1].bounds.left, 20, 'end is left in RTL', {
      tolerance: 0.01
    })
  })

  test('Vertical alignment in the middle', () => {
    const text = createAreaText(new Rectangle(0, 0, 200, 200), 'One\nTwo')
    text.verticalAlign = 'center'
    const { lines } = text,
      { top } = lines[0].bounds,
      { bottom } = lines[1].bounds
    equals(top, 200 - bottom, 'as much space above as below', {
      tolerance: 0.01
    })
  })

  test('A word wider than the line takes the line of its own', () => {
    const text = createAreaText(
      new Rectangle(0, 0, 40, 200),
      'a extraordinarily b'
    )
    equals(lineContents(text).join('|'), 'a|extraordinarily|b')
  })

  test('The object form, clone() and JSON', () => {
    const text = new AreaText({
      textPath: Path.rectangle({
        rectangle: [0, 0, 100, 400],
        insert: false
      }),
      content: words,
      columns: 2,
      gutter: 4,
      fontSize: 12
    })
    equals(text.textPath.bounds, new Rectangle(0, 0, 100, 400), 'textPath')
    equals(text.columns, 2, 'columns')
    const lines = lineContents(text).join('|'),
      clone = text.clone(),
      imported = new AreaText({}).importJson(text.exportJson())
    equals(lineContents(clone).join('|'), lines, 'the clone lays out alike')
    equals(imported.gutter, 4, 'gutter, from JSON')
    equals(lineContents(imported).join('|'), lines, 'and so does JSON')
    clone.textPath.bounds.width = 300
    equals(
      lineContents(text).join('|'),
      lines,
      'the clone has a text path of its own'
    )
  })

  test('The next linked area follows the text changing', () => {
    const first = createAreaText(new Rectangle(0, 0, 100, 30), words),
      second = createAreaText(new Rectangle(0, 50, 100, 400), '')
    first.link(second)
    const { start } = second.visibleRange
    first.content = 'Short. ' + words
    equals(
      second.visibleRange.start !== start,
      true,
      'the second starts where the first now ends'
    )
    equals(second.visibleRange.start, first.visibleRange.end)
  })

  test('Hit testing', () => {
    const text = createAreaText(new Rectangle(0, 0, 100, 400), words)
    text.fillColor = 'black'
    const line = text.lines[0].bounds
    equals(text.hitTest(line.center) != null, true, 'on a line')
    equals(
      text.hitTest(new Point(50, 390)) == null,
      true,
      'not below the lines, where the area is empty'
    )
  })

  test(`lineWrap: 'balance' evens out the lines`, () => {
    // An area for two and a half lines, which leaves the last one short:
    const width = getTextWidth(
        paper.view,
        'normal 12px ' + testFontFamily,
        words,
        '0em'
      ) / 2.5,
      text = createAreaText(new Rectangle(0, 0, width, 400), words),
      widths = () => text.lines.map(line => line.bounds.width),
      count = text.lines.length,
      normal = widths()
    text.lineWrap = 'balance'
    const balanced = widths(),
      spread = widths => (
        Math.max.apply(Math, widths) - Math.min.apply(Math, widths)
      )
    equals(balanced.length, count, 'as many lines')
    equals(spread(balanced) < spread(normal), true, 'more even')
    equals(Math.max.apply(Math, balanced) < width, true, 'narrower')
    equals(lineContents(text).join(' '), words, 'all of it')
  })

  test(`lineWrap: 'paragraph' balances the last lines, if the last is short`, () => {
    // Find a width that leaves a short word alone on the last line:
    const content = words + ' Alas.'

    const text = createAreaText(new Rectangle(0, 0, 100, 400), content)
    let normal
    for (let width = 100; width < 300; width++) {
      text.textPath.bounds.width = width
      normal = lineContents(text)
      if (normal[normal.length - 1] === 'Alas.') break
    }
    const count = normal.length
    equals(normal[count - 1], 'Alas.', 'a short last line')
    text.lineWrap = 'paragraph'
    const wrapped = lineContents(text)
    equals(wrapped.length, count, 'as many lines')
    equals(wrapped[count - 1] !== 'Alas.', true, 'a longer last line')
    equals(
      wrapped.slice(0, count - 4).join(),
      normal.slice(0, count - 4).join(),
      'the lines before the last four as they were'
    )
    equals(wrapped.join(' '), content, 'all of it')
  })

  test('fitHeight() fits the area to its text', () => {
    const text = createAreaText(new Rectangle(0, 0, 100, 30), words)
    equals(text.visibleRange.end < words.length, true, 'it overflows')
    text.fitHeight()
    const { lines } = text,
      last = lines[lines.length - 1]
    equals(text.visibleRange.end, words.length, 'all of it fits')
    equals(
      text.textPath.bounds.bottom,
      last.baseline.point.y + getMetrics(text).descent,
      'no taller than to the last descent',
      { tolerance: 0.02 }
    )
    equals(text.textPath.bounds.top, 0, 'from its top')
    const flat = createAreaText(new Rectangle(0, 10, 100, 0), words)
    equals(flat.fitHeight(), flat, 'returns the text')
    equals(flat.textPath.bounds.width, 100, 'without a height: as wide')
    equals(flat.visibleRange.end, words.length, 'and all of it fits')
    const columns = createAreaText(new Rectangle(0, 0, 210, 30), words)
    columns.columns = 2
    columns.gutter = 10
    columns.fitHeight()
    const lefts = columns.lines.map(line => line.bounds.left > 100),
      second = lefts.indexOf(true)
    equals(
      Math.abs(lefts.length - 2 * second) <= 1,
      true,
      'columns of the same length, but for one line'
    )
  })

  // Lines that cross the rectangle, widened by the offset, with a tolerance:
  function crosses(text, rect, offset) {
    return text.lines.some(
      line => (
        line.content.trim() &&
        line.bounds.intersects(
          rect.expand(2 * offset - 0.02)
        )
      )
    )
  }

  test('textWrap: items above the text push it aside', () => {
    const content = [words, words, words, words, words, words, words].join(
        ' '
      ),
      text = createAreaText(new Rectangle(0, 0, 200, 300), content),
      rect = new Rectangle(60, 40, 80, 60),
      wrap = Path.rectangle(rect)
    equals(
      text.lines[text.lines.length - 1].bounds.bottom > 260,
      true,
      'the text fills the area'
    )
    equals(crosses(text, rect, 6), true, 'without a wrap, lines cross it')
    wrap.textWrap = true
    equals(
      wrap.textWrap,
      { offset: 6, invert: false },
      'true: the defaults'
    )
    equals(crosses(text, rect, 6), false, 'with it, none does')
    equals(
      content.indexOf(lineContents(text).join(' ')),
      0,
      'its start, in order, with the rest overflowing'
    )
    const sides = text.lines.filter(line => line.bounds.right <= rect.left)
    equals(
      sides.length > 0 &&
      text.lines.some(
        line => (
          line.bounds.left >= rect.right &&
          line.baseline.point.y === sides[0].baseline.point.y
        )
      ),
      true,
      'lines on both sides of it'
    )
    wrap.textWrap = { offset: 20 }
    equals(crosses(text, rect, 20), false, 'the offset')
    const moved = new Rectangle(60, 190, 80, 60)
    wrap.translate(0, 150)
    equals(crosses(text, rect, 6), true, 'moving it moves the gap')
    equals(crosses(text, moved, 20), false, 'to where it is now')
    wrap.visible = false
    equals(crosses(text, moved, 6), true, `hidden, it's not`)
    wrap.visible = true
    equals(crosses(text, moved, 20), false, 'shown again, it is')
    wrap.remove()
    equals(crosses(text, moved, 6), true, `removed, it's gone`)
  })

  test('textWrap: only above the text, in its layer', () => {
    const text = createAreaText(
        new Rectangle(0, 0, 200, 300),
        words + ' ' + words
      ),
      rect = new Rectangle(60, 40, 80, 60),
      wrap = Path.rectangle({ rectangle: rect, textWrap: true })
    wrap.sendToBack()
    equals(crosses(text, rect, 6), true, 'not below it')
    wrap.bringToFront()
    equals(crosses(text, rect, 6), false, 'above it')
    new Layer().addChild(wrap)
    equals(crosses(text, rect, 6), true, 'not from another layer')
  })

  test('textWrap: items that keep their matrix (#2915)', () => {
    const text = createAreaText(
        new Rectangle(0, 0, 200, 300),
        words + ' ' + words
      ),
      rect = new Rectangle(60, 40, 80, 60),
      wrap = Path.rectangle({
        rectangle: rect.size,
        applyMatrix: false,
        textWrap: true
      })
    wrap.translate(rect.point)
    equals(crosses(text, rect, 6), false)
  })

  test('textWrap: groups, and inverted', () => {
    const text = createAreaText(
        new Rectangle(0, 0, 200, 300),
        words + ' ' + words
      ),
      rect = new Rectangle(60, 40, 80, 60),
      group = new Group({
        children: [Path.rectangle(rect)],
        textWrap: { offset: 0 }
      })
    equals(crosses(text, rect, 0), false, `by the group's paths`)
    group.firstChild.translate(0, 150)
    equals(crosses(text, rect, 0), true, 'which it follows')
    group.textWrap = null
    const circle = Path.circle({
      center: [100, 100],
      radius: 80,
      textWrap: { offset: 5, invert: true }
    })
    equals(
      text.lines.every(line => {
        const { bounds } = line
        return (
          !line.content.trim() || (
            circle.contains(bounds.leftCenter) &&
            circle.contains(bounds.rightCenter)
          )
        )
      }),
      true,
      'inverted, the lines flow inside it'
    )
  })

  test('textWrap: right to left, the right side first', () => {
    const text = createAreaText(new Rectangle(0, 0, 200, 300), words)
    Path.rectangle({ rectangle: [60, 0, 80, 300], textWrap: true })
    text.direction = 'rtl'
    const { lines } = text
    equals(lines[0].bounds.left > 100, true, 'the first line on the right')
    equals(lines[1].bounds.right < 100, true, 'then the left')
  })

  test('textWrap: clone() and JSON', () => {
    const path = Path.circle({
      center: [50, 50],
      radius: 20,
      textWrap: { offset: 3, invert: true }
    })
    equals(path.clone().textWrap, { offset: 3, invert: true }, 'clone()')
    equals(
      new Path().importJson(path.exportJson()).textWrap,
      { offset: 3, invert: true },
      'JSON'
    )
  })

  test('Soft hyphens break lines, with a hyphen where they do', () => {
    // An area as wide as the first line with its hyphen, in any font:
    const font = 'normal 12px ' + testFontFamily,
      width = getTextWidth(paper.view, font, 'and hy-', '0em'),
      text = createAreaText(
        new Rectangle(0, 0, width + 0.5, 200),
        'and hy\u00adphen\u00adation'
      ),
      { lines } = text
    equals(lines[0].content, 'and hy\u00ad', 'at the soft hyphen that fits')
    equals(
      lines
        .slice(1)
        .map(line => line.content)
        .join(''),
      'phen\u00adation',
      'and on after it'
    )
    equals(lines[0].bounds.width, width, `with a hyphen's width`, {
      tolerance: 0.5
    })
    text.justification = 'justify'
    equals(
      text.lines[0].bounds.right,
      width + 0.5,
      'justified, the hyphen at the end',
      { tolerance: 0.01 }
    )
  })

  test(`hyphenation: 'none' doesn't break at soft hyphens`, () => {
    const font = 'normal 12px ' + testFontFamily,
      width = getTextWidth(paper.view, font, 'and hy-', '0em'),
      text = createAreaText(
        new Rectangle(0, 0, width + 0.5, 200),
        'and hy\u00adphen\u00adation'
      )
    text.hyphenation = 'none'
    equals(
      text.lines.map(line => line.content),
      ['and ', 'hy\u00adphen\u00adation'],
      'the word breaks as a whole'
    )
  })

  test('Space before a paragraph is kept once, also where it moves down', () => {
    const area = new CompoundPath({
        children: [
          Path.rectangle(new Rectangle(0, 0, 100, 300)),
          Path.rectangle(new Rectangle(0, 20, 100, 40))
        ],
        insert: false
      }),
      text = createAreaText(area, 'One\nTwo'),
      { ascent } = getMetrics(text)
    text.paragraphs[1].spaceBefore = 10
    const { lines } = text,
      first = lines[0].baseline.point.y,
      second = lines[1].baseline.point.y,
      steps = (second - first - 14.4 - 10) / 14.4
    equals(
      Math.abs(steps - Math.round(steps)) < 0.001,
      true,
      'the space once, then by line heights'
    )
    equals(
      second - ascent >= 60 && second - 14.4 - ascent < 60,
      true,
      'at the first height below the gap'
    )
  })

  test('Vertical alignment lays out again, to fit the shape', () => {
    const circle = Path.circle({
        center: [100, 100],
        radius: 100,
        insert: false
      }),
      text = createAreaText(circle, words),
      top = text.lines[0].baseline.point.y
    text.verticalAlign = 'center'
    const { lines } = text,
      metrics = getMetrics(text)
    equals(lines[0].baseline.point.y > top, true, 'lower down')
    equals(
      lines.every(line => {
        // The band of the line's letters, from their ascent to their descent:
        const { y } = line.baseline.point,
          band = new Rectangle(
            new Point(line.bounds.left, y - metrics.ascent),
            new Point(line.bounds.right, y + metrics.descent)
          )
        return [
          band.topLeft,
          band.topRight,
          band.bottomLeft,
          band.bottomRight
        ]
          .every(
            point => point.getDistance(circle.position) <= 100.05
          )
      }),
      true,
      'every line within the circle'
    )
  })

  test('textWrap: a text scaled to nothing has nothing to wrap', () => {
    const text = createAreaText(new Rectangle(0, 0, 200, 300), words)
    Path.rectangle({ rectangle: [60, 40, 80, 60], textWrap: true })
    text.scale(0)
    equals(text.lines.length > 0, true)
  })

  test('Mixed font sizes in a row use the tallest run for baseline and fit', () => {
    const text = createAreaText(new Rectangle(0, 0, 200, 120), 'a B\nC')
    text.words[1].fontSize = 48
    text.words[2].fontSize = 48
    const tall = getFontMetrics(text.view, 'normal 48px ' + testFontFamily)
    equals(
      text.lines[0].baseline.point.y,
      tall.ascent,
      'first baseline follows the taller run',
      { tolerance: 0.01 }
    )
    equals(
      text.lines[1].baseline.point.y - text.lines[0].baseline.point.y,
      48 * 1.2,
      'second line clears the taller row',
      { tolerance: 0.01 }
    )
    const clipped = createAreaText(new Rectangle(0, 0, 200, 30), 'a B')
    clipped.words[1].fontSize = 48
    equals(
      clipped.lines.length,
      0,
      'row that grows past the area height overflows instead of sticking'
    )
  })

  test('Soft hyphens do not affect piece width or rendered SVG text', () => {
    const plain = createAreaText(
      new Rectangle(0, 0, 200, 100),
      'pneumonoultra'
    )
    const hyphenated = createAreaText(
      new Rectangle(0, 0, 200, 100),
      'pneu\u00admo\u00adno\u00adul\u00adtra'
    )
    equals(
      hyphenated.lines.length,
      1,
      'soft hyphens on a single line take no width'
    )
    equals(
      hyphenated.lines[0].bounds.width,
      plain.lines[0].bounds.width,
      'line bounds match without soft hyphens',
      { tolerance: 0.01 }
    )
    equals(
      hyphenated.exportSvg().textContent,
      'pneumonoultra',
      'exported SVG omits unsplit soft hyphens'
    )
  })
})
