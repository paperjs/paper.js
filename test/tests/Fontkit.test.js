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

import { beforeAll, describe, expect } from 'vitest'
import paper, {
  CompoundPath,
  Group,
  Path,
  PointText,
  SymbolDefinition,
  use
} from 'paper'
import { fontkit, fonts } from 'paper/fontkit'
import { ChangeFlag } from '../../src/constants.ts'
import {
  PAINT_HAS_FILL,
  PAINT_STRIDE,
  SceneSync
} from '../../src/gpu/SceneSync.ts'
import { equals, isNodeContext, test, testFontFamily } from '../helpers.js'

// The family that fontkit shapes, apart from the tests' font of the browser:
const family = 'Inter Fontkit'
const fontUrl = `${isNodeContext ? '' : '/'}assets/fonts/Inter-Regular.ttf`

beforeAll(async () => {
  use(fontkit)
  await fonts.add(family, fontUrl)
})

function createText(props) {
  return new PointText({
    point: [10, 50],
    content: 'Typo Avatar',
    fontFamily: family,
    fontSize: 40,
    fillColor: 'black',
    ...props
  })
}

describe('Fontkit', () => {
  test('lays out text in added fonts with their shaping', () => {
    const text = createText()
    const [line] = text._getLayout()
    const [piece] = line.pieces
    const { typeface, size } = piece.shaping
    const run = typeface.getRun('Typo Avatar', 'ltr')
    equals(
      line.width,
      run.advanceWidth * size / typeface.font.unitsPerEm,
      'width'
    )
    // Kerning pulls the letters of "Ty" and "Av" together:
    equals(
      run.advanceWidth <
      run.glyphs.reduce((sum, glyph) => sum + glyph.advanceWidth, 0),
      true,
      'kerned'
    )
  })

  test('adds tracking after each letter', () => {
    const plain = createText()
    const tracked = createText({ letterTracking: 100 })
    equals(
      tracked._getLayout()[0].width - plain._getLayout()[0].width,
      11 * 40 / 10,
      'width'
    )
  })

  test('leaves text that mixes directions to the browser', () => {
    const isShaped = (content, direction) =>
      createText({ content, direction })._isOutlined()
    equals(isShaped('Typo 123 (a)', 'ltr'), true, 'Latin')
    equals(isShaped('אבג דה', 'rtl'), true, 'Hebrew')
    equals(isShaped('אבג 123', 'rtl'), false, 'Hebrew with digits')
    equals(isShaped('אבג Typo', 'rtl'), false, 'Hebrew with Latin')
    equals(isShaped('אבג (דה)', 'rtl'), false, 'Hebrew with parentheses')
    equals(isShaped('Typo אבג', 'ltr'), false, 'Latin with Hebrew')
    equals(isShaped('Typo', 'rtl'), false, 'Latin from right to left')
  })

  test('leaves only the runs that mix directions to the browser', () => {
    const text = createText({ content: 'אבג דה 123', direction: 'rtl' })
    text.getRange(6, 10).fillColor = 'red'
    equals(
      text._getLayout()[0].pieces.map(piece => !!piece.shaping),
      [true, false],
      'shaped'
    )
  })

  test('creates outlines of the letters', () => {
    const text = createText({ fillColor: 'red' })
    equals(text.createOutlines({ insert: false }).parent, null)
    const outlines = text.createOutlines()
    equals(outlines instanceof Group, true, 'group')
    equals(outlines.parent, text.parent, 'parent')
    equals(outlines.index, text.index + 1, 'index')
    const [compound] = outlines.children
    equals(compound instanceof CompoundPath, true, 'compound path')
    equals(compound.fillColor.toCss(true), '#ff0000', 'fillColor')
    // The contours of T, y, p (2), o (2), A (2), v, a (2), t, a (2) and r:
    equals(compound.children.length, 15, 'contours')
    const { bounds } = outlines
    const box = text.bounds
    equals(
      bounds.left >= box.left && bounds.right <= box.right + 1,
      true,
      `within the letters' boxes horizontally`
    )
    equals(
      bounds.bottom > 50 && bounds.top < 50 - 25,
      true,
      'on the baseline, as high as the caps'
    )
  })

  test(`creates outlines that follow the text's matrix`, () => {
    const text = createText({ applyMatrix: false })
    text.rotate(90, [10, 50])
    const outlines = text.createOutlines()
    equals(outlines.matrix, text.matrix, 'matrix')
    equals(outlines.bounds.width < outlines.bounds.height, true, 'rotated')
  })

  test('refuses outlines of text in fonts that fontkit does not shape', () => {
    const text = createText({ fontFamily: testFontFamily })
    equals(text._getOutlines().length, 0, '_getOutlines()')
    expect(() => text.createOutlines()).toThrow('Unable to create outlines')
  })

  test('creates outlines only of the runs that fontkit shapes', () => {
    const text = createText()
    text.getRange(5, 11).fontFamily = testFontFamily
    equals(text._isOutlined(), false, '_isOutlined()')
    equals(text._getOutlines().length, 1, 'outlined runs')
    expect(() => text.createOutlines()).toThrow('Unable to create outlines')
  })

  test('lays out text in a font again once it is added', async () => {
    const lateFamily = 'Inter Fontkit Late'
    const text = createText({ fontFamily: lateFamily })
    equals(text._getLayout()[0].pieces[0].shaping, null, 'before')
    await fonts.add(lateFamily, fontUrl)
    equals(!!text._getLayout()[0].pieces[0].shaping, true, 'after')
    equals(text._isOutlined(), true, '_isOutlined()')
  })

  test('draws shaped text as paths in the WebGPU scene', () => {
    const sync = new SceneSync()
    createText()
    const delta = sync.sync(paper.project, 1, null, paper.view.matrix)
    equals(delta.kind, 'full', 'kind')
    equals(delta.scene.texCount, 0, 'no bitmaps')
    equals(delta.scene.segs.length > 0, true, 'segments')
    // Zooming only moves the view, and keeps the letters as they are:
    const zoomed = paper.view.matrix.clone().scale(64)
    equals(sync.sync(paper.project, 64, null, zoomed).kind, 'view', 'zoomed')
  })

  test('uploads the outline of a repeated letter once', () => {
    const getScene = () =>
      new SceneSync().sync(paper.project, 1, null, paper.view.matrix).scene
    const text = createText({ content: 'a' })
    const single = getScene()
    text.content = 'aaaaa'
    const repeated = getScene()
    equals(repeated.segs.length, single.segs.length, 'segments')
    equals(repeated.cubicCount, single.cubicCount, 'curves')
    equals(repeated.instanceCount, single.instanceCount * 5, 'instances')
    equals(repeated.itemCount, 1, 'items')
  })

  test('only moves the letters when text moves', () => {
    const sync = new SceneSync()
    const text = createText({ applyMatrix: false, underline: true })
    const { scene } = sync.sync(paper.project, 1)
    equals(scene.itemCount, 2, 'letters and underline')
    text.translate([20, 10])
    sync.invalidate(text, ChangeFlag.TRANSFORM)
    const moved = sync.sync(paper.project, 1)
    equals(moved.kind, 'patch', 'moved')
    equals(
      moved.patches.map(({ buf }) => buf),
      ['transforms'],
      'patches'
    )
    equals(moved.patches[0].data.length, 16, 'two merged transforms')
    text.fillColor = 'red'
    sync.invalidate(text, ChangeFlag.PAINT)
    equals(sync.sync(paper.project, 1).kind, 'patch', 'recolored')
  })

  test('draws dashed text as paths in the WebGPU scene', () => {
    createText({ strokeColor: 'red', dashArray: [2, 2] })
    const { scene } = new SceneSync().sync(paper.project, 1)
    equals(scene.instanceCount, 0, 'instances')
    equals(scene.texCount, 0, 'no bitmaps')
    equals(scene.cubicCount > 0, true, 'curves')
  })

  test('outlines underlines apart from the stroked letters', () => {
    const text = createText({ underline: true, strokeColor: 'red' })
    const [bar, letters] = text.createOutlines().children
    equals(bar.strokeColor, null, 'underline')
    equals(bar.bounds.height, 40 / 15, 'thickness')
    equals(letters.strokeColor.toCss(true), '#ff0000', 'letters')
  })

  // The gradient spans the text, in the coordinates of its parent:
  const gradientColor = {
    gradient: { stops: ['red', 'blue'] },
    origin: [100, 60],
    destination: [200, 60]
  }

  test('keeps the gradient of text in place in its outlines', () => {
    const text = createText({ point: [100, 100], fillColor: gradientColor })
    text.rotate(90, [100, 100])
    const [path] = text.createOutlines().children
    const { origin, destination } = path.fillColor
    const { matrix } = text
    const expected = text.fillColor
    equals(matrix.transform(origin), expected.origin, 'origin')
    equals(matrix.transform(destination), expected.destination, 'destination')
  })

  test('keeps gradients that fit the text in place in its outlines', () => {
    const text = createText({
      point: [100, 100],
      fillColor: { gradient: ['red', 'blue'] }
    })
    const { leftCenter, rightCenter } = text.bounds
    const [path] = text.createOutlines().children
    const { matrix } = text
    equals(matrix.transform(path.fillColor.origin), leftCenter)
    equals(matrix.transform(path.fillColor.destination), rightCenter)
  })

  test('draws gradients of text as of paths in the WebGPU scene', () => {
    const getGradients = () => {
      const { gradients } = new SceneSync().sync(paper.project, 1).scene
      return Array.from(new Float32Array(gradients))
    }
    const text = createText({ point: [100, 100], fillColor: gradientColor })
    const actual = getGradients()
    text.position = text.position.add([50, 0])
    const moved = getGradients()
    const { fillColor } = text
    text.remove()
    const path = Path.rectangle({
      point: [100, 60],
      size: [100, 40],
      fillColor: gradientColor
    })
    equals(actual, getGradients(), 'gradient')
    path.fillColor = fillColor
    equals(moved, getGradients(), 'after moving the text')
  })

  test('draws text in symbols in the style of each placement', () => {
    const text = createText({ fillColor: undefined, underline: true })
    const definition = new SymbolDefinition(text)
    const stroked = definition.place([50, 50])
    stroked.fillColor = null
    stroked.strokeColor = 'black'
    const filled = definition.place([150, 50])
    filled.fillColor = 'red'
    stroked.shadowColor = 'lime'
    filled.shadowColor = 'blue'
    stroked.shadowOffset = filled.shadowOffset = [4, 4]
    const { scene } = new SceneSync().sync(paper.project, 1)
    const paints = new Float32Array(scene.paints)
    const flags = new Uint32Array(scene.paints)
    const colors = []
    for (let i = 0; i < scene.itemCount; i++) {
      const off = i * PAINT_STRIDE
      if (flags[off + 11] & PAINT_HAS_FILL) {
        colors.push(Array.from(paints.subarray(off, off + 3)))
      }
    }
    // The shadows and fills of the second placement's underline and letters:
    equals(
      colors,
      [[0, 0, 1], [1, 0, 0], [0, 0, 1], [1, 0, 0]],
      'fills'
    )
  })

  test('lays out text in symbols again once its font is added', async () => {
    const lateFamily = 'Inter Fontkit Symbol'
    const text = createText({ fontFamily: lateFamily })
    const definition = new SymbolDefinition(text)
    new SymbolDefinition(new Group([definition.place()])).place([50, 50])
    equals(text._isOutlined(), false, 'before')
    await fonts.add(lateFamily, fontUrl)
    equals(text._isOutlined(), true, 'after')
  })

  test('replaces a font that is added again', async () => {
    const text = createText()
    const getTypeface = () => text._getLayout()[0].pieces[0].shaping.typeface
    const previous = getTypeface()
    await fonts.add(family, fontUrl)
    equals(getTypeface() !== previous, true)
  })

  test('draws mixed text as paths and a bitmap in the WebGPU scene', () => {
    const getScene = () =>
      new SceneSync().sync(paper.project, 1, null, paper.view.matrix).scene
    const text = createText({ fontFamily: testFontFamily })
    const bitmap = getScene()
    text.getRange(0, 5).fontFamily = family
    const mixed = getScene()
    equals(mixed.texCount, 1, 'bitmap')
    equals(mixed.segs.length > bitmap.segs.length, true, 'segments')
  })

  test('draws text in other fonts as bitmaps in the WebGPU scene', () => {
    const sync = new SceneSync()
    createText({ fontFamily: testFontFamily })
    const delta = sync.sync(paper.project, 1, null, paper.view.matrix)
    equals(delta.scene.texCount, 1, 'bitmap')
  })
})
