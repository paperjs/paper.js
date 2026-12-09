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
import paper, { Color, CompoundPath, Path, PathText, PointText } from 'paper'
import { getTextWidth } from '../../src/text/measure.ts'
import { equals, test, testFontFamily } from '../helpers.js'

describe('PathText', () => {
  function createPathText(from, to, content) {
    return new PathText({
      textPath: Path.line(from, to),
      content,
      fontFamily: testFontFamily,
      fontSize: 12
    })
  }

  function letterWidth(text, content) {
    return getTextWidth(
      text.view,
      'normal 12px ' + testFontFamily,
      content,
      '0em'
    )
  }

  test('The text path guides the text', () => {
    const text = createPathText([0, 0], [200, 0], 'Hello')
    equals(text.textPath instanceof Path, true, 'textPath')
    equals(text.children, null, `which isn't one of its children`)
    equals(text.firstChild, null, 'nor its first child')
    equals(
      paper.project.getItems({ class: Path }).indexOf(text.textPath),
      -1,
      `nor found among the project's items`
    )
    equals(text.bounds.left, 0, `the text starts at the path's start`, {
      tolerance: 0.01
    })
    equals(
      text.bounds.width,
      letterWidth(text, 'Hello'),
      'and runs along it',
      { tolerance: 0.01 }
    )
  })

  test(`Letters turn to the path's direction`, () => {
    const text = createPathText([0, 0], [0, 200], 'Down')
    // Along a vertical path, the letters stand on their sides, so the text is
    // as tall as it is wide along the path:
    equals(
      text.bounds.height,
      letterWidth(text, 'Down'),
      'along the path',
      { tolerance: 0.01 }
    )
    equals(text.bounds.width, 14.4, 'across it, one line height', {
      tolerance: 0.01
    })
  })

  test('A text path with a transformation of its own', () => {
    const path = Path.line([0, 0], [200, 0])
    path.applyMatrix = false
    path.rotate(90, [50, 0])
    const text = new PathText({
      textPath: path,
      content: 'Down',
      fontFamily: testFontFamily,
      fontSize: 12
    })
    equals(
      text.bounds.height,
      letterWidth(text, 'Down'),
      'the letters follow the transformed path',
      { tolerance: 0.01 }
    )
    equals(text.bounds.width, 14.4, 'across it, one line height', {
      tolerance: 0.01
    })
  })

  test('Without a text path, no letters are laid out', () => {
    const text = new PathText({ content: '\u{200b}' })
    equals(text.bounds.isEmpty(), true)
    equals(text.visibleRange.content, '')
  })

  test('Paths without length hold no letters', () => {
    for (const textPath of [
      Path.line([10, 10], [10, 10]),
      new Path([[10, 10]])
    ]) {
      const text = new PathText({ textPath, content: '\u{200b}' })
      equals(text.bounds.isEmpty(), true)
      equals(text.visibleRange.content, '')
    }
    // In compound paths, the letters go on along the next path:
    const text = new PathText({
      textPath: new CompoundPath({
        children: [Path.line([10, 10], [10, 10]), Path.line([0, 50], [200, 50])]
      }),
      content: '\u{200b}'
    })
    equals(text.visibleRange.content, '\u{200b}')
    equals(text.bounds.bottom > 50, true)
  })

  test('Offsets, overflow and the visible range', () => {
    const text = createPathText([0, 0], [200, 0], 'Hello world'),
      width = letterWidth(text, 'Hello ')
    text.endOffset = width + 1
    equals(text.visibleRange.content, 'Hello ', 'what fits')
    text.startOffset = 50
    text.endOffset = null
    equals(text.bounds.left, 50, 'from the start offset', {
      tolerance: 0.01
    })
    equals(text.visibleRange.content, 'Hello world', 'all of it again')
  })

  test('Changing the path lays the text out again', () => {
    const text = createPathText([0, 0], [20, 0], 'Hello world')
    const shown = text.visibleRange.content.length
    text.textPath.lastSegment.point = [300, 0]
    equals(
      text.visibleRange.content,
      'Hello world',
      'the longer path fits it'
    )
    equals(shown < 11, true, `which the short one didn't`)
  })

  test('Compound paths: one path after the other', () => {
    const width = letterWidth(new PointText(), 'AB'),
      text = new PathText({
        textPath: new CompoundPath({
          children: [
            Path.line([0, 0], [width + 1, 0]),
            Path.line([0, 50], [200, 50])
          ]
        }),
        content: 'ABCD',
        fontFamily: testFontFamily,
        fontSize: 12
      })
    equals(text.visibleRange.content, 'ABCD', 'all of it fits')
    equals(text.bounds.bottom > 50, true, 'some of it on the second path')
  })

  test('Linked text items flow into each other', () => {
    const first = createPathText([0, 0], [40, 0], 'One two three four'),
      second = createPathText([0, 50], [400, 50], 'five')
    equals(first.link(second), true, 'link()')
    equals(first.isLinked() && second.isLinked(), true, 'isLinked()')
    equals(first.story, second.story, 'one story')
    equals(first.content, 'One two three fourfive', 'joined')
    equals(first.nextTextItem, second, 'nextTextItem')
    equals(second.previousTextItem, first, 'previousTextItem')
    const visible = first.visibleRange
    equals(visible.start, 0)
    equals(
      second.visibleRange.start,
      visible.end,
      'the second shows where the first ends'
    )
    equals(second.visibleRange.end, first.content.length, 'the rest')
    first.getRange(0, 3).fillColor = 'red'
    equals(
      second.story.getRange(0, 3).fillColor,
      new Color('red'),
      `styles are the story's`
    )
    equals(first.link(second), false, 'already linked')
    const { bounds } = second
    first.textPath.lastSegment.point = [80, 0]
    equals(
      second.visibleRange.start > visible.end,
      true,
      'a longer first path shows more'
    )
    equals(
      second.bounds.width < bounds.width,
      true,
      'and leaves the second less, in its bounds too'
    )
  })

  test('Unlinking', () => {
    const a = createPathText([0, 0], [400, 0], 'One'),
      b = createPathText([0, 50], [400, 50], 'Two'),
      c = createPathText([0, 100], [400, 100], 'Three')
    a.link(b)
    b.link(c)
    equals(a.story.textItems.length, 3)
    equals(b.unlink(), true, 'unlink()')
    equals(b.content, '', 'the item leaves with nothing')
    equals(a.content, 'OneTwoThree', 'the story keeps all of it')
    equals(a.nextTextItem, c, 'and flows on through the others')
    a.link(b)
    equals(
      a.story.textItems
        .map(item => (item === a ? 'a' : item === b ? 'b' : 'c'))
        .join(),
      'a,b,c',
      'linked again after a'
    )
    equals(b.unlink('after'), true, `unlink('after')`)
    equals(c.isLinked(), false, 'the story breaks after b')
    equals(a.story.textItems.length, 2)
    equals(a.unlink('before'), false, 'nothing before the first')
  })

  test(`unlink() keeps the style the item's text starts with`, () => {
    const a = createPathText([0, 0], [40, 0], 'One Two Three'),
      b = createPathText([0, 50], [400, 50], '')
    a.link(b)
    const { start } = b.visibleRange
    equals(start > 0 && b.visibleRange.content !== '', true, 'b shows text')
    a.story.getRange(0, start).fillColor = 'red'
    a.story.getRange(start, a.story.content.length).fillColor = 'blue'
    b.unlink()
    equals(b.fillColor, new Color('blue'))
  })

  test('unlink() keeps the paragraph style', () => {
    const a = createPathText([0, 0], [40, 0], 'One Two Three'),
      b = createPathText([0, 50], [400, 50], '')
    a.link(b)
    a.justification = 'center'
    b.unlink()
    equals(b.justification, 'center')
  })

  test('unlink(null) unlinks both sides, as unlink()', () => {
    const a = createPathText([0, 0], [400, 0], 'One'),
      b = createPathText([0, 50], [400, 50], 'Two'),
      c = createPathText([0, 100], [400, 100], 'Three')
    a.link(b)
    b.link(c)
    equals(b.unlink(null), true)
    equals(b.isLinked(), false, 'the item is on its own')
    equals(a.nextTextItem, c, 'and the story flows on through the others')
  })

  test('JSON keeps the text path and offsets', () => {
    const text = createPathText([0, 0], [200, 0], 'Hello')
    text.startOffset = 20
    const imported = new PathText({}).importJSON(text.exportJSON())
    equals(imported.textPath.length, 200, 'the text path')
    equals(imported.startOffset, 20, 'startOffset')
    equals(imported.content, 'Hello')
  })

  test(`Changes of the text path are logged as the text's`, () => {
    const text = createPathText([0, 0], [200, 0], 'On a path')
    paper.project.trackChanges = true
    paper.project.takeChanges()
    text.textPath.lastSegment.point = [300, 0]
    equals(
      paper.project
        .takeChanges()
        .map(change => (change.item === text ? 'text' : change.item.className))
        .join(),
      'text',
      `as the text's`
    )
    paper.project.trackChanges = false
  })

  test(`Selecting the text path is logged as the text's change`, () => {
    const text = createPathText([0, 0], [200, 0], 'On a path')
    paper.project.trackChanges = true
    paper.project.takeChanges()
    text.textPath.selected = true
    text.textPath.firstSegment.selected = false
    equals(
      paper.project
        .takeChanges()
        .map(change => (change.item === text ? 'text' : change.item.className))
        .join(),
      'text',
      `as the text's`
    )
    paper.project.trackChanges = false
  })

  test('new PathText(path, orientation), clones and transformed bounds', () => {
    const path = Path.line([0, 0], [200, 0])
    const text = new PathText(path, 'vertical')
    equals([text.textPath === path, text.orientation], [true, 'vertical'])
    text.orientation = 'horizontal'
    text.set({ content: 'Abc', fontFamily: testFontFamily, fontSize: 12 })
    text.startOffset = 10
    // Clones copy the path, which is the text's child, and keep the offsets:
    const copy = text.clone()
    equals(
      [
        copy.textPath !== path && copy.textPath.compare(path),
        copy.startOffset,
        copy.content
      ],
      [true, 10, 'Abc']
    )
    // The bounds turn with the text:
    const { width, height } = text.bounds
    text.rotate(90, [0, 0])
    equals(text.bounds.size, new paper.Size(height, width), null, {
      tolerance: 1e-6
    })
  })

  test('The justification places the text, the alignment its height', () => {
    const text = createPathText([0, 0], [200, 0], 'Hi')
    const width = letterWidth(text, 'Hi')
    const lefts = ['left', 'center', 'right'].map(justification => {
      text.justification = justification
      return text.bounds.left
    })
    equals(lefts, [0, (200 - width) / 2, 200 - width], null, {
      tolerance: 0.01
    })
    // The letters sit on the path with their baseline, or with the other
    // heights of the font:
    text.justification = 'left'
    const bottoms = ['baseline', 'ascender', 'descender', 'center'].map(
      alignment => {
        text.alignment = alignment
        return text.bounds.bottom
      }
    )
    const [baseline, ascender, descender, center] = bottoms
    equals(ascender > baseline && descender < baseline, true, 'ascender')
    equals(center > baseline && center < ascender, true, 'center')
  })

  test('Stroke bounds pad the letters by half the stroke width', () => {
    const text = createPathText([0, 0], [200, 0], 'Abc')
    const { bounds } = text
    text.set({ strokeColor: 'black', strokeWidth: 4 })
    equals(text.strokeBounds, bounds.expand(4))
  })
})
