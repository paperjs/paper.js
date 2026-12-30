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
  Layer,
  Path,
  PointText,
  Project,
  SymbolDefinition
} from 'paper'
import { equals, isNodeContext, test } from '../helpers.js'
import * as CanvasProvider from '../../src/canvas/canvasProvider.ts'

describe('View Partial Updates', () => {
  function getPixels() {
    const { element } = paper.view
    const { width, height } = element
    return element.getContext('2d').getImageData(0, 0, width, height).data
  }

  // A pixel drawn on the canvas behind the back of the view, in a corner
  // that the scenes leave empty: partial updates leave it, full ones clear it.
  function mark() {
    const ctx = paper.view.element.getContext('2d')
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = 'black'
    ctx.fillRect(0, ctx.canvas.height - 1, 1, 1)
    ctx.restore()
  }

  // Draws what changed so far, before the change that the test is about:
  function settle() {
    paper.view.update()
    mark()
  }

  function getMarkIndex() {
    const { width, height } = paper.view.element
    return (height - 1) * width * 4
  }

  function isMarked() {
    return getPixels()[getMarkIndex() + 3] === 255
  }

  // Draws the scene, changes it and updates the view, and compares the
  // result with a full update of the same scene:
  function testUpdate(name, isPartial, change, prepare) {
    test(name, () => {
      // Sets up the project or its view before the scene is created:
      prepare?.()
      const { view } = paper
      const scene = createScene()
      settle()
      change(scene)
      view.update()
      equals(isMarked(), isPartial, 'updates partially')
      const updated = getPixels()
      view.update(true)
      const expected = getPixels()
      let differences = 0
      const markIndex = getMarkIndex()
      for (let i = 0; i < expected.length; i++) {
        // Skip the mark:
        if (
          updated[i] !== expected[i] &&
          (i < markIndex || i > markIndex + 3)
        ) {
          differences++
        }
      }
      equals(differences, 0, 'values that differ from a full update')
    })
  }

  // Items that overlap, so what an update draws again lies above and below
  // others, in a view of 100 by 100. They are rectangles on whole pixels, as
  // the canvas may antialias the same curve differently from one update to
  // the next, by what else it draws:
  function createScene() {
    const back = Path.rectangle({
      point: [10, 10],
      size: [60, 60],
      fillColor: 'yellow',
      strokeColor: 'black',
      strokeWidth: 2
    })
    const box = Path.rectangle({
      point: [26, 26],
      size: [28, 28],
      fillColor: 'red',
      strokeColor: 'blue',
      strokeWidth: 4
    })
    const group = new Group({
      children: [
        Path.rectangle({ point: [50, 30], size: [20, 20], fillColor: 'green' }),
        Path.rectangle({ point: [44, 48], size: [36, 6], fillColor: 'purple' })
      ]
    })
    const front = Path.rectangle({
      point: [48, 44],
      size: [24, 24],
      fillColor: new Color(0, 0.5, 1, 0.5)
    })
    return { back, box, group, front }
  }

  testUpdate('moving a path', true, ({ box }) => {
    box.translate(20, 10)
  })

  testUpdate('moving a path partly out of the view', true, ({ box }) => {
    box.translate(-35, -20)
  })

  testUpdate('changing a fill color', true, ({ box }) => {
    box.fillColor = 'orange'
  })

  testUpdate('changing a stroke width', true, ({ box }) => {
    box.strokeWidth = 12
  })

  testUpdate('changing segments', true, ({ box }) => {
    box.firstSegment.point.x -= 20
    box.lastSegment.point.y += 16
  })

  testUpdate('hiding and showing items', true, ({ box, front }) => {
    box.visible = false
    front.visible = false
    settle()
    front.visible = true
  })

  testUpdate('changing the opacity', true, ({ box }) => {
    box.opacity = 0.4
  })

  testUpdate('removing an item', true, ({ box }) => {
    box.remove()
  })

  testUpdate('inserting an item', true, () => {
    Path.rectangle({ point: [66, 66], size: [20, 20], fillColor: 'black' })
  })

  testUpdate('inserting a removed item again', true, ({ box }) => {
    box.remove()
    settle()
    paper.project.activeLayer.addChild(box)
  })

  testUpdate('changing the order of items', true, ({ box, back }) => {
    box.sendToBack()
    back.bringToFront()
  })

  testUpdate('moving an item to another parent', true, ({ box, group }) => {
    group.insertChild(0, box)
  })

  testUpdate('removing children', true, ({ group }) => {
    group.removeChildren()
  })

  testUpdate('changing a child of a group', true, ({ group }) => {
    group.lastChild.strokeColor = 'black'
    group.firstChild.translate(-10, 15)
  })

  testUpdate('moving a group', true, ({ group }) => {
    group.translate(-15, 10)
  })

  testUpdate('moving a group that keeps its matrix', true, ({ group }) => {
    group.applyMatrix = false
    settle()
    group.rotate(90)
    settle()
    // Its children are drawn elsewhere, and change there:
    group.firstChild.fillColor = 'black'
  })

  testUpdate('changing below a group that moved its children', true, scene => {
    scene.group.applyMatrix = false
    settle()
    scene.group.translate(0, 30)
    settle()
    // Only in the area where the children are now:
    Path.rectangle({
      point: [54, 64],
      size: [8, 8],
      fillColor: 'black'
    }).sendToBack()
  })

  testUpdate('changing the style of a group', true, ({ group }) => {
    group.strokeColor = 'black'
    group.strokeWidth = 8
  })

  testUpdate('changing a child of a group with opacity', true, ({ group }) => {
    group.opacity = 0.5
    settle()
    group.firstChild.translate(10, 10)
  })

  testUpdate('changing a child of a buffered group', true, ({ group }) => {
    group.buffered = true
    settle()
    group.firstChild.translate(10, 10)
  })

  testUpdate('moving a buffered group that keeps its matrix', true, scene => {
    scene.group.applyMatrix = false
    scene.group.buffered = true
    settle()
    scene.group.translate(4, 4)
  })

  testUpdate('changing a child and then its group', true, ({ group }) => {
    group.applyMatrix = false
    settle()
    // The group no longer knows its area when it moves:
    group.firstChild.fillColor = 'black'
    group.translate(-20, 0)
  })

  testUpdate(
    'changing below a child that left its group’s area',
    true,
    scene => {
      scene.group.firstChild.translate(-36, 40)
      settle()
      // The group reaches there now:
      scene.back.fillColor = 'white'
    }
  )

  testUpdate('changing a child of a nested group', true, ({ group, box }) => {
    const outer = new Group([group, box])
    outer.sendToBack()
    settle()
    group.lastChild.translate(-30, 10)
    settle()
    outer.opacity = 0.5
  })

  testUpdate('moving a group with selected bounds', true, ({ group }) => {
    group.bounds.selected = true
    settle()
    group.translate(-10, 4)
  })

  testUpdate('changing an item below a buffered group', true, scene => {
    scene.group.buffered = true
    settle()
    scene.back.fillColor = 'white'
  })

  for (const blendMode of ['multiply', 'negation', 'add']) {
    testUpdate(`moving an item with blend mode ${blendMode}`, true, scene => {
      scene.front.blendMode = blendMode
      settle()
      scene.front.translate(-10, -5)
    })

    testUpdate(`changing below blend mode ${blendMode}`, true, scene => {
      scene.front.blendMode = blendMode
      scene.group.blendMode = blendMode
      settle()
      scene.box.translate(15, 10)
    })
  }

  testUpdate('changing an item with a shadow', true, ({ box }) => {
    box.set({ shadowColor: 'black', shadowBlur: 8, shadowOffset: [10, 6] })
    settle()
    box.translate(5, 15)
  })

  testUpdate('changing the shadow of an item', true, ({ box }) => {
    box.set({ shadowColor: 'black', shadowBlur: 8, shadowOffset: [10, 6] })
    settle()
    box.shadowOffset = [-12, 0]
  })

  testUpdate('moving a clip mask', true, ({ group }) => {
    const mask = Path.rectangle({ point: [48, 34], size: [24, 22] })
    group.insertChild(0, mask)
    mask.clipMask = true
    settle()
    mask.translate(10, 0)
  })

  testUpdate('changing a clipped item', true, ({ group }) => {
    const mask = Path.rectangle({ point: [48, 34], size: [24, 22] })
    group.insertChild(0, mask)
    mask.clipMask = true
    settle()
    group.lastChild.translate(0, -6)
  })

  // Compound paths draw their paths as one:
  for (const width of [1, 2]) {
    let compound
    testUpdate(
      `moving a drawn child of a compound path, stroke profile width ${width}`,
      true,
      () => {
        compound.lastChild.translate(0, 10)
      },
      () => {
        compound = new CompoundPath({
          children: [
            Path.line([10, 80], [40, 80]),
            Path.line([50, 80], [90, 80])
          ],
          strokeColor: 'black',
          strokeWidth: 4
        })
        if (width !== 1) {
          compound.firstChild.strokeProfile = [{ offset: 0, width }]
        }
      }
    )
  }

  testUpdate('changing a child of a compound path', true, () => {
    const compound = new CompoundPath({
      children: [
        Path.rectangle({ point: [14, 60], size: [30, 30] }),
        Path.rectangle({ point: [24, 70], size: [10, 10] })
      ],
      fillColor: 'black'
    })
    settle()
    compound.lastChild.translate(6, -4)
  })

  testUpdate('selecting and deselecting items', true, scene => {
    scene.box.selected = true
    scene.group.selected = true
    settle()
    scene.box.selected = false
  })

  testUpdate('moving a child of a selected group', true, ({ group }) => {
    group.selected = true
    settle()
    group.firstChild.translate(-10, -10)
  })

  testUpdate('selecting and deselecting a clipped group', true, () => {
    const clip = Path.rectangle({ point: [15, 65], size: [20, 20] })
    const art = Path.rectangle({
      point: [5, 60],
      size: [45, 30],
      fillColor: 'orange'
    })
    const line = Path.line({
      from: [5, 92],
      to: [85, 92],
      strokeColor: 'black'
    })
    const group = new Group({ children: [clip, art, line], clipped: true })
    settle()
    group.selected = true
    settle()
    group.selected = false
  })

  testUpdate('moving a selected path', true, ({ box }) => {
    box.fullySelected = true
    settle()
    box.translate(15, 20)
  })

  testUpdate('moving next to a selected path', true, ({ box, front }) => {
    box.fullySelected = true
    settle()
    front.translate(-15, -15)
  })

  testUpdate('changing selected segments', true, ({ box }) => {
    box.firstSegment.selected = true
    settle()
    box.firstSegment.point = [22, 60]
    box.lastSegment.selected = true
  })

  testUpdate('moving a selected path with handles', true, () => {
    // Only its selection is drawn, and its handles reach beyond its bounds:
    const path = new Path({
      segments: [
        [[30, 80], null, [0, -40]],
        [[60, 80], [20, -30], null]
      ],
      fullySelected: true
    })
    settle()
    path.translate(10, 10)
  })

  testUpdate('changing the bounds and position selection', true, scene => {
    scene.box.bounds.selected = true
    scene.group.position.selected = true
    scene.back.pivot = [90, 90]
    scene.back.position.selected = true
    settle()
    scene.box.translate(10, 10)
    scene.group.translate(5, 5)
    scene.back.translate(-5, -5)
  })

  testUpdate('changing a stroke that does not scale', true, ({ box }) => {
    box.strokeScaling = false
    settle()
    box.scale(2)
  })

  testUpdate('changing a text', true, () => {
    const text = new PointText({
      point: [10, 90],
      content: 'Before',
      fontSize: 16,
      fillColor: 'black'
    })
    settle()
    text.content = 'After it'
  })

  testUpdate('changing an item with an effect', true, ({ box }) => {
    box.effects = [{ type: 'offset', parameters: { distance: 6 } }]
    settle()
    box.translate(10, 5)
  })

  testUpdate('changing a child of a group with an effect', true, scene => {
    scene.group.effects = [{ type: 'offset', parameters: { distance: 6 } }]
    settle()
    scene.group.firstChild.translate(-10, 10)
  })

  testUpdate('moving a symbol item', true, ({ box }) => {
    const item = new SymbolDefinition(box.clone()).place([70, 70])
    settle()
    item.rotate(90)
    item.translate(-20, 0)
  })

  testUpdate('changing another layer', true, ({ box }) => {
    const layer = new Layer()
    Path.rectangle({ point: [42, 42], size: [16, 16], fillColor: 'black' })
    settle()
    layer.sendToBack()
    box.translate(5, 5)
  })

  testUpdate('changing items after the view zoomed', true, ({ box }) => {
    box.strokeScaling = false
    box.strokeWidth = 12
    settle()
    paper.view.zoom = 0.5
    settle()
    box.translate(10, 10)
  })

  testUpdate(
    'moving an item in a rotated view',
    true,
    ({ box }) => {
      box.translate(-10, 6)
    },
    () => paper.view.rotate(90)
  )

  if (!isNodeContext) {
    // Half a point is a whole pixel there:
    testUpdate(
      'moving an item at a pixel ratio of 2',
      true,
      ({ box }) => {
        equals(paper.view.pixelRatio, 2)
        box.translate(4.5, -2.5)
      },
      () => {
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 100
        const { devicePixelRatio } = window
        window.devicePixelRatio = 2
        new Project(canvas)
        window.devicePixelRatio = devicePixelRatio
      }
    )
  }

  testUpdate('moving a raster', true, ({ box }) => {
    const raster = box.rasterize()
    settle()
    raster.translate(16, -12)
  })

  testUpdate('changing an item below a raster', true, ({ box, back }) => {
    box.rasterize()
    settle()
    back.fillColor = 'white'
  })

  // A definition's changes draw its placements again, the others stay:
  testUpdate('changing a symbol definition', true, ({ box }) => {
    const definition = new SymbolDefinition(box.clone())
    definition.place([70, 70])
    definition.place([20, 80])
    settle()
    definition.item.fillColor = 'black'
  })

  testUpdate('changing the view', false, () => {
    paper.view.translate(10, 5)
  })

  // The view moves its picture where it can, and only draws what that leaves
  // uncovered. A square drawn behind its back shows where the picture went:
  function testMove(name, change, expected) {
    test(name, () => {
      const { view } = paper
      const scene = createScene()
      // Outside of the view, until it shifts or zooms out:
      Path.rectangle({ point: [-30, 80], size: [10, 10], fillColor: 'black' })
      Path.rectangle({ point: [110, 20], size: [10, 10], fillColor: 'black' })
      view.update()
      const ctx = view.element.getContext('2d')
      ctx.fillRect(0, 96, 4, 4)
      const getAlpha = (x, y) =>
        getPixels()[(y * view.element.width + x) * 4 + 3]
      const isSame = () => {
        const shown = getPixels()
        view.update(true)
        return shown.join() === getPixels().join()
      }
      change(view, scene)
      equals(view.update(), true, 'updated')
      expected(getAlpha, isSame, view, scene)
    })
  }

  testMove(
    'shifting the view by whole pixels',
    view => view.translate(35, -5),
    (getAlpha, isSame) => {
      equals(getAlpha(36, 92), 255, 'the picture moved')
      equals(getAlpha(10, 80), 255, 'the uncovered area is drawn')
      equals(getAlpha(1, 97), 0, 'and cleared')
      // The square moved along:
      equals(isSame(), false, 'not drawn in full')
    }
  )

  testMove(
    'shifting the view by parts of pixels',
    view => view.translate(10.5, -5),
    (getAlpha, isSame) => {
      equals(getAlpha(11, 92), 0, 'the picture did not move')
      equals(isSame(), true, 'drawn in full')
    }
  )

  testMove(
    'shifting the view and changing an item',
    (view, { box }) => {
      view.translate(10, -5)
      box.fillColor = 'orange'
    },
    (getAlpha, isSame, view) => {
      equals(getAlpha(11, 92), 255, 'the picture moved')
      view.element.getContext('2d').clearRect(10, 91, 4, 4)
      equals(isSame(), true, 'the same as drawn in full')
    }
  )

  testMove(
    'zooming the view',
    view => view.scale(0.5, [50, 50]),
    (getAlpha, isSame) => {
      equals(getAlpha(26, 73), 0, 'the picture did not move')
      equals(isSame(), true, 'drawn in full')
    }
  )

  // Fast zooms show the last picture scaled, and draw the next one behind it
  // in steps, for a few milliseconds in each update. Enough items for two
  // steps, and a clock that lets each update take one, show them apart.
  // Stubbed, as the time that drawing takes can't be set otherwise:
  function testFastZoom(name, factor, expected) {
    const { now } = performance
    testMove(
      name,
      view => {
        for (let i = 0; i < 40; i++) {
          Path.rectangle({
            point: [40 + (i % 8) * 2, 40 + Math.floor(i / 8) * 2],
            size: [1, 1],
            fillColor: 'black'
          })
        }
        view.update()
        view.element.getContext('2d').fillRect(0, 96, 4, 4)
        view.fastZoom = true
        view.scale(factor, [0, 100])
        let time = 0
        performance.now = () => (time += 10)
      },
      (getAlpha, isSame, view, scene) => {
        try {
          expected(getAlpha, isSame, view, scene)
        } finally {
          performance.now = now
        }
      }
    )
  }

  // Updates the view until the next picture is taken, and tells whether one
  // was:
  function takePicture(view) {
    const { kept } = view._renderer
    for (let i = 0; i < 10 && view._renderer.kept === kept; i++) {
      view.update()
    }
    return view._renderer.kept !== kept
  }

  testFastZoom('zooming out with fastZoom', 0.75, (getAlpha, isSame, view) => {
    equals(getAlpha(1, 98), 255, 'the picture was scaled')
    equals(getAlpha(86, 43), 0, 'the uncovered area waits')
    // A picture of all items comes first, and shows around the scaled one:
    equals(view.update(), false, 'the overview is still being drawn')
    equals(view.update(), true, 'and then shown')
    equals(getAlpha(1, 98), 255, 'around the scaled picture')
    equals(getAlpha(86, 43), 255, 'with the uncovered area')
    // The next picture is drawn for a zoom further out, to cover the view if
    // the zoom goes on. As it doesn't, the picture for this zoom follows:
    for (const name of ['next picture', 'picture after it']) {
      equals(view.update(), false, `the ${name} is started`)
      equals(view.update(), false, 'and drawn')
      equals(view.update(), true, 'and taken')
      equals(getAlpha(1, 98), 0, 'drawn anew')
    }
    equals(view.update(), false, 'and stays')
    equals(isSame(), true, 'the same as drawn in full')
  })

  testFastZoom(
    'zooming out further with fastZoom',
    0.75,
    (getAlpha, isSame, view) => {
      takePicture(view)
      view.scale(0.8, [0, 100])
      equals(view.update(), true, 'and scaled')
      // The picture was drawn for a zoom further out than the view's, so it
      // still covers the view, which the overview doesn't tell apart:
      equals(
        view._renderer.kept.matrix.a < view.matrix.a,
        true,
        'it covers what the zoom uncovered'
      )
    }
  )

  testFastZoom('zooming in with fastZoom', 1.5, (getAlpha, isSame, view) => {
    equals(getAlpha(1, 98), 255, 'the picture was scaled')
    equals(takePicture(view), true, 'the next picture is taken')
    equals(getAlpha(1, 98), 0, 'drawn anew')
    equals(view.update(), false, 'and stays')
    equals(isSame(), true, 'the same as drawn in full')
  })

  // The overview takes too long to be there for the start of a zoom, so it
  // is kept for the next ones, until items change:
  testFastZoom(
    'zooming out again with fastZoom',
    1.5,
    (getAlpha, isSame, view, { box }) => {
      takePicture(view)
      view.fastZoom = false
      view.update()
      const zoomOut = () => {
        view.fastZoom = true
        view.scale(0.5, [0, 100])
        view.update()
        return getAlpha(86, 43)
      }
      equals(zoomOut(), 255, 'the overview shows at once')
      view.fastZoom = false
      box.fillColor = 'orange'
      view.update()
      equals(zoomOut(), 0, 'but not after items changed')
    }
  )

  testFastZoom('panning with fastZoom', 1.5, (getAlpha, isSame, view) => {
    takePicture(view)
    // The square outside of the view moves in, beside the kept picture:
    view.translate(30, 0)
    equals(view.update(), true, 'the picture was moved')
    equals(getAlpha(7, 77), 255, 'the overview shows beside it')
    takePicture(view)
    equals(isSame(), true, 'the same as drawn in full')
  })

  testFastZoom(
    'zooming on with fastZoom before the next picture is there',
    0.75,
    (getAlpha, isSame, view) => {
      view.scale(0.75, [0, 100])
      equals(view.update(), true, 'the kept picture is scaled on')
      takePicture(view)
      equals(getAlpha(0, 99), 0, 'drawn anew')
      // It was drawn for where the zoom was heading. As it ends there, the
      // picture for where it ended follows:
      equals(takePicture(view), true, 'the one after it is taken')
      equals(takePicture(view), false, 'which stays')
      equals(isSame(), true, 'the same as drawn in full')
    }
  )

  // Changes of items draw in full, as the pictures don't have them:
  testFastZoom(
    'changing an item while fastZoom draws the next picture',
    0.75,
    (getAlpha, isSame, view, { box }) => {
      box.fillColor = 'orange'
      equals(view.update(), true, 'updated')
      equals(getAlpha(1, 98), 0, 'drawn in full')
      equals(isSame(), true, 'the same as drawn in full')
    }
  )

  testFastZoom(
    'turning fastZoom off while it draws the next picture',
    1.5,
    (getAlpha, isSame, view) => {
      view.fastZoom = false
      equals(view.update(), true, 'updated')
      equals(getAlpha(1, 98), 0, 'drawn in full')
      equals(isSame(), true, 'the same as drawn in full')
    }
  )

  testMove(
    'shifting the view past most of its items',
    view => view.translate(80, 0),
    (getAlpha, isSame) => {
      equals(getAlpha(81, 98), 0, 'the picture did not move')
      equals(isSame(), true, 'drawn in full')
    }
  )

  testUpdate(
    'zooming the view with strokes that do not scale',
    false,
    ({ box }) => {
      box.strokeScaling = false
      paper.view.zoom = 0.5
    }
  )

  testUpdate('resizing the view', false, () => {
    paper.view.viewSize = [80, 120]
  })

  testUpdate('with partialUpdate turned off', false, ({ box }) => {
    paper.view.partialUpdate = false
    box.translate(20, 10)
  })

  // Draw handlers may draw anywhere:
  testUpdate('changing many items', false, ({ back }) => {
    const paths = []
    for (let i = 0; i < 300; i++) {
      paths.push(back.clone().scale(0.02, [20 + (i % 10) * 4, 60]))
    }
    settle()
    for (const path of paths) {
      path.fillColor = 'black'
    }
  })

  // Each item counts once, however often it changes:
  testUpdate('changing fewer items many times', true, ({ back }) => {
    for (let i = 0; i < 60; i++) {
      const path = back.clone().scale(0.02, [20 + (i % 10) * 4, 60])
      path.fillColor = 'black'
      path.translate(1, 0)
      path.translate(0, 1)
    }
  })

  testUpdate('with an onDraw handler', false, ({ box, front }) => {
    front.onDraw = event => {
      event.context.fillRect(80, 0, 20, 20)
    }
    box.translate(20, 10)
  })

  test('Moving a symbol whose content has an onDraw handler', () => {
    const path = Path.rectangle({ point: [0, 0], size: [10, 10] })
    path.onDraw = ({ context }) => context.fillRect(20, 20, 10, 10)
    const definition = new SymbolDefinition(path)
    const placement = definition.place([20, 20])
    settle()
    placement.translate(30, 0)
    paper.view.update()
    const updated = getPixels()
    paper.view.update(true)
    equals(updated.join() === getPixels().join(), true, 'nothing left behind')
    const { project } = paper
    equals(project._hasDrawHandlers(), true, 'of the content')
    path.onDraw = null
    equals(project._hasDrawHandlers(), false, 'removed')
    const group = new Group({ insert: false })
    definition.item = group
    path.onDraw = () => {}
    equals(project._hasDrawHandlers(), false, 'of the previous content')
    group.addChild(path)
    equals(project._hasDrawHandlers(), true, 'of an item added to the content')
    definition.item = new Group({ insert: false })
    equals(project._hasDrawHandlers(), false, 'of replaced content')
    project.activeLayer.addChild(group)
    equals(project._hasDrawHandlers(), true, 'of the inserted group')
  })

  test('Updates skip the items outside of the changed area', () => {
    const { back, box, front } = createScene()
    const far = Path.rectangle({
      point: [78, 8],
      size: [14, 14],
      fillColor: 'black'
    })
    const drawn = []
    for (const item of [back, box, front, far]) {
      const draw = item._draw
      // The only way to tell what is drawn again when nothing changes.
      item._draw = function (...args) {
        drawn.push(item)
        return draw.apply(this, args)
      }
    }
    paper.view.update()
    equals(drawn.length, 4, 'the first update draws all')
    drawn.length = 0
    box.translate(-10, -10)
    paper.view.update()
    equals(drawn.includes(box), true, 'the changed item')
    equals(drawn.includes(far), false, 'an item outside of its area')
    drawn.length = 0
    front.remove()
    paper.view.update()
    equals(drawn.includes(back), true, 'an item below a removed one')
    equals(drawn.includes(far), false, 'an item outside of its area')
  })

  test('Changes made while drawing do not ask for another update', () => {
    const { box, front } = createScene()
    box.onDraw = () => {
      front.fillColor = 'black'
    }
    equals(paper.view.update(), true, 'the update')
    equals(paper.view.update(), false, 'the one after')
  })

  // Two small items in opposite corners of the view, away from the mark:
  function createCorners() {
    return [
      [2, 2],
      [88, 88]
    ].map(point => Path.rectangle({ point, size: [8, 8], fillColor: 'black' }))
  }

  testUpdate('changing items far apart', true, () => {
    const corners = createCorners()
    settle()
    for (const corner of corners) {
      corner.fillColor = 'orange'
    }
  })

  testUpdate('changing items far apart below a blended item', true, () => {
    const corners = createCorners()
    Path.rectangle({
      point: [1, 0],
      size: [99, 98],
      fillColor: 'gray',
      blendMode: 'negation'
    })
    settle()
    for (const corner of corners) {
      corner.translate(2, -1)
    }
  })

  // Shifts by both axes uncover two parts of the view, which are drawn each
  // on their own:
  test('shifting the view below an item with a blend mode of ours', () => {
    const { view } = paper
    Path.rectangle({ point: [10, 10], size: [60, 60], fillColor: 'yellow' })
    Path.rectangle({
      point: [-50, -50],
      size: [300, 300],
      fillColor: 'red',
      blendMode: 'negation'
    })
    view.update()
    view.translate(10, 5)
    view.update()
    const shown = getPixels()
    view.update(true)
    equals(shown.join() === getPixels().join(), true, 'as a full update')
  })

  test('shifting the view below a translucent item larger than it', () => {
    const { view } = paper
    // Larger than the canvases that CanvasProvider creates at least, but
    // not so large that it releases their pixels:
    view.viewSize = [200, 200]
    Path.circle({
      center: [100, 100],
      radius: 800,
      fillColor: 'red',
      strokeColor: 'black',
      opacity: 0.5
    })
    view.update()
    view.translate(10, 5)
    CanvasProvider.canvases.length = 0
    view.update()
    const sizes = CanvasProvider.canvases.map(
      ({ width, height }) => Math.min(width, height)
    )
    equals(sizes.length > 0, true, 'drawn through temporary canvases')
    equals(Math.max(...sizes) < 20, true, 'of the size of the uncovered parts')
    const shown = getPixels()
    view.update(true)
    equals(shown.join() === getPixels().join(), true, 'as a full update')
  })

  // The areas that items with strokes that don't scale were drawn in change
  // with the zoom, also of those that an update skips:
  function createUnscaledStroke() {
    const path = Path.rectangle({
      point: [40, 40],
      size: [20, 20],
      strokeColor: 'black',
      strokeWidth: 10,
      strokeScaling: false
    })
    new Group([path])
    return path
  }

  function isSameAsFullUpdate() {
    const shown = getPixels()
    paper.view.update(true)
    return shown.join() === getPixels().join()
  }

  test('changing an item after zooming while it was out of the view', () => {
    const { view } = paper
    const path = createUnscaledStroke()
    view.update()
    view.translate(500, 0)
    view.update()
    view.scale(0.25, view.center)
    view.update()
    view.center = [50, 50]
    view.update()
    path.visible = false
    view.update()
    equals(isSameAsFullUpdate(), true, 'as a full update')
  })

  test('changing an item after zooming out with fastZoom', () => {
    const { view } = paper
    const path = createUnscaledStroke()
    view.update()
    view.fastZoom = true
    view.scale(0.8, [50, 50])
    view.update()
    view.scale(0.8, [50, 50])
    view.update()
    view.fastZoom = false
    view.update()
    path.visible = false
    view.update()
    equals(isSameAsFullUpdate(), true, 'as a full update')
  })

  testUpdate('changing more items apart than areas are kept', true, () => {
    const dots = []
    for (let i = 0; i < 36; i++) {
      dots.push(
        Path.rectangle({
          point: [4 + (i % 6) * 12, 4 + Math.floor(i / 6) * 12],
          size: [4, 4],
          fillColor: 'black'
        })
      )
    }
    settle()
    for (const dot of dots) {
      dot.fillColor = 'orange'
    }
  })

  test('Updates skip the items between changes far apart', () => {
    const { box } = createScene()
    const corners = createCorners()
    let drawn = 0
    const draw = box._draw
    // The only way to tell what is drawn again.
    box._draw = function (...args) {
      drawn++
      return draw.apply(this, args)
    }
    paper.view.update()
    equals(drawn, 1, 'first update')
    for (const corner of corners) {
      corner.fillColor = 'orange'
    }
    paper.view.update()
    equals(drawn, 1, 'between the changes')
    corners[0].translate(30, 30)
    paper.view.update()
    equals(drawn, 2, 'touched by a change')
  })

  test('Updates skip the items outside of the view', () => {
    const { box } = createScene()
    const outside = Path.rectangle({
      point: [140, 40],
      size: [20, 20],
      fillColor: 'black'
    })
    const drawn = []
    const draw = outside._draw
    // The only way to tell what is drawn outside of the view.
    outside._draw = function (...args) {
      drawn.push(outside)
      return draw.apply(this, args)
    }
    paper.view.update()
    equals(drawn.length, 0, 'outside')
    outside.fillColor = 'red'
    equals(paper.view.update(), false, 'nothing to update')
    outside.translate(-100, 0)
    box.remove()
    paper.view.update()
    equals(drawn.length, 1, 'moved inside')
    // Also when many items change at once:
    outside.translate(100, 0)
    paper.view.update()
    drawn.length = 0
    for (let i = 0; i < 120; i++) {
      box.clone().translate(i % 10, 0)
    }
    outside.fillColor = 'red'
    paper.view.update()
    equals(drawn.length, 0, 'outside, with many changes')
  })
})
