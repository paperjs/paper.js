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
  Path,
  Point,
  PointText,
  SymbolDefinition
} from 'paper'
import { equals, test } from '../helpers.js'

describe('Style values', () => {
  const isThrowing = callback => {
    try {
      callback()
      return false
    } catch (error) {
      return error instanceof TypeError
    }
  }

  const createShadowed = () =>
    Path.rectangle({
      point: [20, 20],
      size: [20, 20],
      fillColor: 'red',
      shadowColor: 'black',
      shadowBlur: 2,
      shadowOffset: [2, 2]
    })

  test('style.shadowOffset changes in place', () => {
    const path = createShadowed()
    const { width } = path.previewBounds
    paper.view.update()
    path.shadowOffset.x = 30
    equals(path.shadowOffset, new Point(30, 2))
    equals(paper.view.update(), true, 'draws again')
    equals(path.previewBounds.width > width, true, 'previewBounds')
    path.style.shadowOffset.y = 5
    equals(path.shadowOffset, new Point(30, 5), 'through the style')
    const unset = new Path()
    unset.shadowOffset.x = 3
    equals(unset.shadowOffset, new Point(3, 0), 'where it was not set')
    equals(new Path().shadowOffset, new Point(0, 0), 'the default')
  })

  test('group.shadowOffset changes in place on all children', () => {
    const group = new Group([createShadowed(), createShadowed()])
    const offset = group.shadowOffset
    offset.x = 10
    offset.y = 20
    equals(
      group.children.map(child => child.shadowOffset),
      [new Point(10, 20), new Point(10, 20)]
    )
    group.firstChild.shadowOffset.x = 0
    equals(group.shadowOffset, undefined, 'mixed')
    equals(group.lastChild.shadowOffset, new Point(10, 20), 'own values')
  })

  test('group.hasShadow() with the shadow offset of its children', () => {
    const path = createShadowed()
    path.shadowBlur = 0
    const group = new Group([path])
    equals(group.hasShadow(), true)
    group.shadowOffset.set(0, 0)
    equals([group.hasShadow(), path.hasShadow()], [false, false])
  })

  test('symbolItem.shadowOffset changes in place', () => {
    const path = createShadowed()
    path.shadowOffset = undefined
    const symbol = new SymbolDefinition(path).place([50, 50])
    symbol.shadowOffset = [2, 2]
    const { width } = symbol.previewBounds
    symbol.shadowOffset.x = 30
    equals(symbol.previewBounds.width > width, true)
    equals(path.shadowOffset, new Point(0, 0), 'the content')
  })

  test('letterScaling changes in place', () => {
    const text = new PointText({ content: 'Wide text', letterScaling: [1, 1] })
    const { width } = text.bounds
    text.letterScaling.x = 2
    equals(text.bounds.width, width * 2, 'text', { tolerance: 0.01 })
    const range = text.getRange(0, 4)
    range.letterScaling.x = 1
    equals(range.letterScaling, new Point(1, 1), 'range')
    equals(text.bounds.width < width * 2, true, 'the text of the range')
    text.letterScaling = 2
    equals(text.letterScaling, 2, 'numbers stay numbers')
  })

  test('Style values are their own', () => {
    const point = new Point(5, 5)
    const path1 = new Path({ shadowOffset: point })
    const path2 = new Path({ shadowOffset: path1.shadowOffset })
    point.x = 9
    path2.shadowOffset.y = 1
    equals(path1.shadowOffset, new Point(5, 5))
    equals(path2.shadowOffset, new Point(5, 1))
    const dashArray = [1, 2]
    const path = new Path({ strokeColor: 'black', dashArray })
    dashArray.push(3)
    equals(path.dashArray, [1, 2])
    path.dashArray = dashArray
    equals(path.dashArray, [1, 2, 3], 'set again after changing it')
    const tabStops = [{ position: 10 }]
    const text = new PointText({ tabStops })
    tabStops[0].position = 20
    equals(text.tabStops, [{ position: 10 }], 'nested')
    equals(Object.isFrozen(dashArray) || Object.isFrozen(tabStops), false)
  })

  test('Lists and objects in styles are read-only', () => {
    const path = new Path({ dashArray: [4, 4] })
    equals(
      isThrowing(() => path.dashArray.push(1)),
      true
    )
    equals(path.dashArray, [4, 4])
    equals(
      isThrowing(() => new Path().dashArray.push(7)),
      true,
      'the default'
    )
    equals(new Path().dashArray, [], 'the default afterwards')
    const text = new PointText({
      tabStops: [{ position: 10 }],
      fontVariations: { wght: 600 }
    })
    equals(
      isThrowing(() => (text.tabStops[0].position = 1)),
      true,
      'nested'
    )
    equals(
      isThrowing(() => (text.fontVariations.wght = 1)),
      true,
      'objects'
    )
  })

  test('Setting equal style values changes nothing', () => {
    const path = createShadowed()
    path.dashArray = [4, 4]
    paper.view.update()
    path.dashArray = [4, 4]
    path.shadowOffset = [2, 2]
    path.shadowOffset.x = 2
    equals(paper.view.update(), false)
  })

  describe('of the children of compound paths', () => {
    const createCompound = () =>
      new CompoundPath({
        children: [
          Path.circle({ center: [30, 30], radius: 10, fillColor: 'red' }),
          Path.circle({ center: [60, 60], radius: 10, fillColor: 'blue' })
        ],
        fillColor: 'lime'
      })

    test('are those of the compound path', () => {
      const compound = createCompound()
      const child = compound.firstChild
      equals(child.fillColor, new Color('lime'), 'read')
      child.fillColor = 'purple'
      equals(compound.fillColor, new Color('purple'), 'set')
      equals(compound.lastChild.fillColor, new Color('purple'), 'its sibling')
      child.fillColor.alpha = 0.5
      equals(compound.fillColor.alpha, 0.5, 'changed in place')
      child.strokeWidth = 5
      equals([compound.strokeWidth, child.style.strokeWidth], [5, 5])
    })

    test('are their own again outside of it', () => {
      const compound = createCompound()
      const child = compound.firstChild
      child.fillColor = 'purple'
      child.remove()
      equals(child.fillColor, new Color('red'))
      equals(compound.lastChild.clone().fillColor, new Color('purple'))
    })

    test('are kept in JSON and clones', () => {
      const compound = createCompound()
      const imported = paper.project.importJson(compound.exportJson())
      for (const item of [imported, compound.clone()]) {
        equals(item.fillColor, new Color('lime'))
        const colors = item.removeChildren().map(child => child.fillColor)
        equals(colors, [new Color('red'), new Color('blue')])
      }
    })

    test('stay when JSON is imported into a child', () => {
      const compound = createCompound()
      const child = compound.firstChild
      compound.strokeColor = 'black'
      child.importJson(
        Path.circle({
          center: [30, 30],
          radius: 10,
          fillColor: 'blue',
          insert: false
        }).exportJson()
      )
      equals(compound.fillColor, new Color('lime'), 'set in the JSON')
      equals(compound.strokeColor, new Color('black'), 'not set in the JSON')
      child.remove()
      equals(child.fillColor, new Color('blue'), 'its own')
    })

    test('include selectedColor', () => {
      const compound = createCompound()
      const child = compound.firstChild
      compound.selectedColor = 'red'
      child.selected = true
      paper.view.update()
      const { context, element } = paper.view
      const { width, height } = element
      const { data } = context.getImageData(0, 0, width, height)
      const hasPixel = (...color) => {
        for (let i = 0; i < data.length; i += 4) {
          if (color.every((value, j) => data[i + j] === value)) return true
        }
        return false
      }
      equals(hasPixel(255, 0, 0, 255), true)
    })

    test('stay when a child becomes a clip mask', () => {
      const compound = createCompound()
      compound.firstChild.clipMask = true
      equals(compound.fillColor, new Color('lime'))
    })
  })
})
