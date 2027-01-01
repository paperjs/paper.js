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

import { describe, expect, onTestFinished } from 'vitest'
import paper, { Group, Layer, Path } from 'paper'
import { equals, test } from '../helpers.js'

const { abs } = Math

describe('Project#focusedGroup', () => {
  const rectangle = (x, fillColor, props) =>
    Path.rectangle({ point: [x, 0], size: [40, 40], fillColor, ...props })

  // A group between two other items, all overlapping from left to right:
  const createScene = props => {
    const below = rectangle(0, 'red')
    const inside = rectangle(20, 'lime')
    const group = new Group({ children: [inside] })
    const parent = new Group({ children: [group], ...props })
    parent.insertChild(0, rectangle(10, 'red'))
    parent.addChild(rectangle(40, 'blue'))
    const above = rectangle(50, 'blue')
    return { below, inside, group, parent, above }
  }

  const getPixel = (x, y = 20) => {
    const { element, pixelRatio } = paper.view
    paper.view.update()
    const ctx = element.getContext('2d')
    return [...ctx.getImageData(x * pixelRatio, y * pixelRatio, 1, 1).data]
  }

  const isNear = (actual, expected, message) => {
    const isClose = actual.every((value, i) => abs(value - expected[i]) <= 2)
    equals(isClose, true, `${message}: ${actual} instead of ${expected}`)
  }

  for (const [name, props] of Object.entries({
    'plain parents': {},
    'translucent parents': { opacity: 0.5 },
    'isolated parents': { isolated: true },
    'blended parents': { blendMode: 'multiply' }
  })) {
    test(`Views dim all around it, with ${name}`, () => {
      const { group } = createScene(props)
      const opacity = props.opacity ?? 1
      paper.project.focusedGroup = group
      // Overlapping items don't show through each other:
      isNear(getPixel(5), [255, 0, 0, 128], 'below')
      isNear(
        getPixel(30).slice(3),
        [255 * (opacity + (1 - opacity) * 0.5)],
        'inside'
      )
      isNear(getPixel(85), [0, 0, 255, 128], 'above')
      if (opacity === 1 && !props.blendMode) {
        if (!props.isolated) {
          // Parents drawn apart are dimmed on their own, and show through:
          isNear(getPixel(15), [255, 0, 0, 128], 'below twice')
          isNear(getPixel(70), [0, 0, 255, 128], 'above twice')
        }
        isNear(getPixel(30), [0, 255, 0, 255], 'inside over below')
        isNear(getPixel(45), [0, 127, 128, 255], 'above over inside')
      }
      paper.project.focusedGroup = null
      isNear(getPixel(5), [255, 0, 0, 255], 'below without it')
    })
  }

  test('settings.unfocusedOpacity', () => {
    const { settings, project, view } = paper
    const { unfocusedOpacity } = settings
    onTestFinished(() => {
      settings.unfocusedOpacity = unfocusedOpacity
    })
    equals(unfocusedOpacity, 0.5)
    for (const isolated of [false, true]) {
      project.clear()
      const { group } = createScene({ isolated })
      project.focusedGroup = group
      for (const opacity of [0, 0.2, 1]) {
        settings.unfocusedOpacity = opacity
        view.update(true)
        const label = `with ${opacity}${isolated ? ', isolated' : ''}`
        isNear(getPixel(5).slice(3), [255 * opacity], `below ${label}`)
        isNear(getPixel(85).slice(3), [255 * opacity], `above ${label}`)
        isNear(getPixel(35), [0, 255, 0, 255], `inside ${label}`)
      }
    }
  })

  test('Clip masks around it only clip their own content', () => {
    const below = rectangle(0, 'red', { size: [100, 40] })
    const group = new Group({ children: [rectangle(20, 'lime')] })
    new Group({
      children: [Path.rectangle([0, 0], [30, 40]), group],
      clipped: true
    })
    paper.project.focusedGroup = group
    isNear(getPixel(10), [255, 0, 0, 128], 'below in the clip')
    isNear(getPixel(25), [0, 255, 0, 255], 'inside')
    isNear(getPixel(80), [255, 0, 0, 128], 'below outside of the clip')
    equals(below.isInserted(), true)
  })

  test('Updates of a part draw the same as updates of all', () => {
    const { group, inside } = createScene()
    paper.project.focusedGroup = group
    paper.view.update()
    inside.position.y += 10
    const xs = [5, 15, 25, 35, 45, 55, 75, 85]
    const partly = xs.map(x => getPixel(x, 5).concat(getPixel(x, 45)))
    paper.view.update(true)
    const all = xs.map(x => getPixel(x, 5).concat(getPixel(x, 45)))
    equals(partly.join(), all.join())
  })

  test('Many items with canvases of their own', () => {
    const { group, inside } = createScene()
    for (let i = 0; i < 40; i++) {
      const pair = [rectangle(0, 'red'), rectangle(0, 'red')]
      new Group({ children: pair, opacity: 0.99 }).sendToBack()
    }
    paper.view.update()
    paper.project.focusedGroup = group
    isNear(getPixel(5), [255, 0, 0, 128], 'below')
    isNear(getPixel(30), [0, 255, 0, 255], 'inside')
    equals(inside.isInserted(), true)
  })

  test('Hit-tests of the project only find what is inside', () => {
    const { group, inside, parent, below } = createScene()
    paper.project.focusedGroup = group
    equals(paper.project.hitTest([5, 20]), null)
    equals(paper.project.hitTest([55, 20])?.item, inside)
    equals(
      paper.project.hitTestAll([30, 20]).every(hit => hit.item === inside),
      true
    )
    equals(paper.project.hitTest([10, 0], { bounds: true }), null)
    equals(paper.project.activeLayer.hitTest([5, 20]).item, below)
    parent.locked = true
    equals(paper.project.hitTest([30, 20]), null)
    parent.locked = false
    paper.project.focusedGroup = null
    equals(paper.project.hitTest([5, 20]).item, below)
  })

  test('New items go into it', () => {
    const { group } = createScene()
    paper.project.focusedGroup = group
    const path = new Path()
    equals(path.parent, group)
    equals(
      new Path({ parent: paper.project.activeLayer }).parent,
      paper.project.activeLayer
    )
    equals(new Layer().parent, null)
    paper.project.focusedGroup = null
    equals(new Path().parent, paper.project.activeLayer)
  })

  test('It is null once it is removed, but not when it moves', () => {
    const { group, parent } = createScene()
    paper.project.focusedGroup = group
    paper.project.activeLayer.addChild(group)
    equals(paper.project.focusedGroup, group)
    parent.addChild(group)
    parent.sendToBack()
    equals(paper.project.focusedGroup, group)
    parent.remove()
    equals(paper.project.focusedGroup, null)
    paper.project.activeLayer.addChild(parent)
    paper.project.focusedGroup = group
    paper.project.activeLayer.removeChildren()
    equals(paper.project.focusedGroup, null)
    expect(() => {
      paper.project.focusedGroup = new Group({ insert: false })
    }).toThrow()
  })

  test('It is not saved, exported or a change', () => {
    const { group } = createScene()
    const json = paper.project.exportJson()
    const svg = paper.project.exportSvg({ asString: true })
    const getAlpha = () =>
      paper.project.activeLayer.rasterize({ insert: false }).getPixel(5, 20)
        .alpha
    const alpha = getAlpha()
    let changes = 0
    paper.project.on('change', () => changes++)
    paper.view.update()
    changes = 0
    paper.project.focusedGroup = group
    paper.view.update()
    equals(changes, 0)
    equals(paper.project.exportJson(), json)
    equals(paper.project.exportSvg({ asString: true }), svg)
    equals(getAlpha(), alpha)
  })
})

test('draw handlers around the focused group', () => {
  // Called once per update, also with nothing below the group:
  const { project, view } = paper
  const around = new Group()
  const group = new Group({ parent: around })
  Path.rectangle({ parent: group, size: [10, 10], fillColor: 'red' })
  let count = 0
  around.on('draw', () => {
    count++
  })
  project.focusedGroup = group
  view.update(true)
  expect(count).toBe(1)
  Path.rectangle({ parent: around, size: [10, 10] }).sendToBack()
  Path.rectangle({ parent: around, size: [10, 10] })
  view.update(true)
  expect(count).toBe(2)
})
