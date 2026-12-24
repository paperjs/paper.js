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
  ChangeFlag,
  Color,
  Gradient,
  Group,
  Path,
  PatternDefinition,
  Point,
  SwatchDefinition
} from 'paper'
import { equals, isNodeContext, test } from '../helpers.js'

const red = new Color(1, 0, 0)
const green = new Color(0, 1, 0)
const blue = new Color(0, 0, 1)

const createPath = props =>
  Path.rectangle({ point: [0, 0], size: [10, 10], ...props })

// Each with a color that uses it, and a change that its colors hear of:
const createShared = {
  gradient() {
    const gradient = new Gradient([red, blue])
    return {
      shared: gradient,
      color: new Color(gradient, [0, 0], [10, 0]),
      change: () => (gradient.stops[0].color = green)
    }
  },

  swatch() {
    const swatch = new SwatchDefinition({ color: red })
    return {
      shared: swatch,
      color: new Color(swatch),
      change: () => (swatch.color = green)
    }
  },

  pattern() {
    const pattern = new PatternDefinition(createPath({ fillColor: red }))
    return {
      shared: pattern,
      color: new Color(pattern),
      change: () => (pattern.spacing = [2, 2])
    }
  }
}

// Only the points of freeform gradients can use swatches:
createShared.freeform = () => {
  const swatch = new SwatchDefinition({ color: red })
  return {
    shared: swatch,
    color: new Color({
      points: [
        { point: [0, 0], color: new Color(swatch) },
        { point: [10, 10], color: blue }
      ]
    }),
    change: () => (swatch.color = green)
  }
}

describe('Colors that use gradients, swatches and patterns', () => {
  for (const [type, create] of Object.entries(createShared)) {
    describe(type, () => {
      test('Colors read from groups leave the children alone', () => {
        const { color, change } = create()
        const [path1, path2] = [1, 2].map(() =>
          createPath({ fillColor: color })
        )
        const group = new Group([path1, path2])
        equals(group.fillColor, color)
        path2.fillColor = blue
        change()
        equals(path2.fillColor, blue, 'a child with a new color')
        equals(group.fillColor, undefined)
        path2.fillColor = color
        equals(group.fillColor, path1.fillColor)
        group.fillColor = blue
        change()
        equals(path1.fillColor, blue, 'after setting the color of the group')
      })
    })
  }

  test('Colors read from groups leave the children alone as swatches go', () => {
    const swatches = [
      new SwatchDefinition({ color: red }),
      new SwatchDefinition({ gradient: [red, blue] })
    ]
    for (const swatch of swatches) {
      const [path1, path2] = [1, 2].map(() =>
        createPath({ fillColor: new Color(swatch) })
      )
      const group = new Group([path1, path2])
      const { fillColor } = group
      path2.fillColor = green
      swatch._unlink()
      equals(path2.fillColor, green)
      equals(path1.fillColor.swatch, null)
      equals(fillColor.swatch, null)
    }
  })

  test('Colors read from groups change the children when they change', () => {
    const { color } = createShared.gradient()
    const paths = [1, 2].map(() => createPath({ fillColor: color }))
    const group = new Group(paths)
    group.fillColor.destination = [20, 0]
    for (const path of paths) {
      equals(path.fillColor.destination, new Point(20, 0))
    }
  })

  test('Moved children keep the place of their gradient', () => {
    const { color, change } = createShared.gradient()
    const [path1, path2] = [1, 2].map(() => createPath({ fillColor: color }))
    const group = new Group([path1, path2])
    equals(group.fillColor, color)
    path2.position.x += 50
    change()
    equals(path1.fillColor.origin, new Point(0, 0))
    equals(path2.fillColor.origin, new Point(50, 0))
  })
})

// Only Node lets tests collect garbage:
describe.runIf(isNodeContext)('Memory of colors', () => {
  // Creates objects that nothing else refers to, and returns how many of them
  // are still there after collecting garbage:
  const countKept = async create => {
    const { setFlagsFromString } = await import('node:v8')
    const { runInNewContext } = await import('node:vm')
    setFlagsFromString('--expose_gc')
    const collectGarbage = runInNewContext('gc')
    const refs = Array.from({ length: 20 }, () => new WeakRef(create()))
    // The view knows the items that changed until it draws again:
    paper.view.update()
    // References only let go of their objects in later tasks:
    for (let i = 0; i < 3; i++) {
      await new Promise(resolve => setTimeout(resolve, 0))
      collectGarbage()
    }
    return refs.filter(ref => ref.deref()).length
  }

  for (const [type, create] of Object.entries(createShared)) {
    test(`Unused colors and items are freed: ${type}`, async () => {
      const { shared, color, change } = create()
      const group = new Group(
        [1, 2].map(() => createPath({ fillColor: color }))
      )
      equals(await countKept(() => color.clone()), 0, 'copies')
      equals(await countKept(() => group.fillColor), 0, 'read from a group')
      equals(
        await countKept(() => {
          const path = createPath({ fillColor: color })
          path.remove()
          return path
        }),
        0,
        'removed items'
      )
      // The gradient, swatch or pattern still tells the others:
      const removed = createPath({ fillColor: color })
      removed.remove()
      change()
      equals(group.firstChild.fillColor, removed.fillColor)
      equals(!!shared, true)
    })
  }
})

describe('Colors that change in place', () => {
  test('Strokes that turn transparent change the bounds', () => {
    const path = createPath({ strokeColor: red, strokeWidth: 4 })
    equals(path.strokeBounds.width, 14)
    path.strokeColor.alpha = 0
    equals(path.strokeBounds.width, 10)
    path.strokeColor.alpha = 1
    equals(path.strokeBounds.width, 14)
  })

  test('Shadows that turn transparent change the bounds', () => {
    const path = createPath({ shadowColor: red, shadowOffset: [5, 0] })
    const { width } = path.previewBounds
    path.shadowColor.alpha = 0
    equals(path.previewBounds.width < width, true)
  })

  test('Other changes only report the paint', () => {
    const path = createPath({ strokeColor: red, strokeWidth: 4 })
    const { project } = paper
    project.trackChanges = true
    const getFlags = change => {
      project.takeChanges()
      change()
      return project.takeChanges()[0].flags
    }
    const { PAINT, STROKE } = ChangeFlag
    const { strokeColor } = path
    equals(
      getFlags(() => (strokeColor.red = 0.5)),
      PAINT
    )
    equals(
      getFlags(() => (strokeColor.alpha = 0.5)),
      PAINT
    )
    equals(
      getFlags(() => (strokeColor.alpha = 0)),
      STROKE | PAINT
    )
    equals(
      getFlags(() => (strokeColor.alpha = 1)),
      STROKE | PAINT
    )
  })

  test('Strokes with swatches that turn transparent change the bounds', () => {
    const swatch = new SwatchDefinition({ color: red })
    const path = createPath({ strokeColor: new Color(swatch), strokeWidth: 4 })
    equals(path.strokeBounds.width, 14)
    swatch.color = new Color(0, 0, 1, 0)
    equals(path.strokeBounds.width, 10)
  })
})
