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

import {
  beforeAll,
  describe,
  onTestFinished,
  test as vitestTest,
  vi
} from 'vitest'
import paper, {
  AreaText,
  Color,
  CompoundPath,
  Effect,
  Gradient,
  Group,
  HostItem,
  Layer,
  Matrix,
  Path,
  PatternDefinition,
  Point,
  PointText,
  Project,
  Raster,
  Rectangle,
  Shape,
  SymbolDefinition,
  SymbolItem,
  use
} from 'paper/hosted'
import { fontkit, fonts } from 'paper/fontkit'
import { ChangeFlag } from '../../src/constants.ts'
import { registerClasses } from '../../src/core/serialization.ts'
import {
  BLEND_MODE_INDEX,
  CUBIC_END_CAP,
  CUBIC_FILL_ONLY,
  CUBIC_ITEM_MASK,
  CUBIC_START_CAP,
  INSTANCE_STRIDE,
  INVALID_U32,
  PAINT_AS_DOT,
  PAINT_BLEND_SHIFT,
  PAINT_FILL_TEX,
  PAINT_FULL_RECT,
  PAINT_POP_LAYER,
  PAINT_PUSH_LAYER,
  PAINT_STRIDE,
  SceneSync,
  isClearingBlend
} from '../../src/gpu/SceneSync.ts'
import {
  TextureAtlas,
  rasterizeShadowBitmap
} from '../../src/gpu/TextureAtlas.ts'
import {
  MAX_WORK_PER_TILE,
  WebGpuPipeline,
  computeSceneBufferBounds,
  evaluateDotItem
} from '../../src/webgpu/WebGpuPipeline.ts'
import { SHADER_FLATTEN } from '../../src/webgpu/shaders.ts'
import { WebGpuRenderer } from '../../src/webgpu/WebGpuRenderer.ts'
import { webGpuRenderer } from '../../src/renderers/webgpu.ts'
import { equals, isNodeContext, test } from '../helpers.js'

const textFontFamily = 'Inter SceneSync'
const textFontUrl = `${isNodeContext ? '' : '/'}assets/fonts/Inter-Regular.ttf`

function cloneSceneBuffers(scene) {
  return {
    segs: new Float32Array(scene.segs),
    transforms: new Float32Array(scene.transforms),
    paints: new Uint32Array(scene.paints.slice(0)),
    gradients: new Uint32Array(scene.gradients.slice(0)),
    gradStops: new Float32Array(scene.gradStops),
    texInfos: new Float32Array(scene.texInfos)
  }
}

function applyScenePatches(buffers, patches) {
  for (const { buf, offsetBytes, data } of patches) {
    buffers[buf].set(data, offsetBytes / 4)
  }
}

function assertBuffersMatchFull(buffers, label) {
  const fresh = cloneSceneBuffers(new SceneSync().sync(paper.project, 1).scene)
  for (const key of [
    'segs',
    'transforms',
    'paints',
    'gradients',
    'gradStops',
    'texInfos'
  ]) {
    equals(Array.from(buffers[key]), Array.from(fresh[key]), `${label}: ${key}`)
  }
}

// Wires SceneSync into the active project's real View renderer invalidation so
// tests exercise the exact Change flags Paper.js emits.
function attachSync(project = paper.project) {
  const sync = new SceneSync()
  const renderer = project._view?._renderer
  if (renderer) {
    const original = renderer.invalidate.bind(renderer)
    renderer.invalidate = (item, flags) => {
      sync.invalidate(item, flags)
      original(item, flags)
    }
    onTestFinished(() => {
      renderer.invalidate = original
    })
  }
  return sync
}

function sampleTileCenter(scene, texIndex = 0) {
  const ctx = scene.atlasCanvas.getContext('2d')
  const off = texIndex * 12
  const cx = Math.floor(
    (scene.texInfos[off] + scene.texInfos[off + 2] * 0.5) * scene.atlasWidth
  )
  const cy = Math.floor(
    (scene.texInfos[off + 1] + scene.texInfos[off + 3] * 0.5) *
    scene.atlasHeight
  )
  return ctx.getImageData(cx, cy, 1, 1).data
}

class HostedContainer extends HostItem {
  static {
    registerClasses({ TestSceneSyncHostContainer: this })
    Object.assign(this.prototype, {
      _hasChildren: true
    })
  }
}

describe('SceneSync', () => {
  test('SceneSync packs full scenes, skips unchanged/view-only frames, and updates on edits', () => {
    const sync = attachSync()
    const rect = Path.rectangle({
      point: [10, 20],
      size: [50, 40],
      applyMatrix: false,
      fillColor: 'red',
      strokeColor: 'black',
      strokeWidth: 2
    })
    const compound = new CompoundPath({
      children: [
        Path.circle({ center: [100, 100], radius: 30 }),
        Path.circle({ center: [100, 100], radius: 12 })
      ],
      fillColor: 'blue',
      fillRule: 'evenodd'
    })
    const shape = Shape.circle({
      center: [180, 60],
      radius: 20,
      fillColor: new Color({
        gradient: {
          stops: ['yellow', 'green']
        },
        origin: [160, 40],
        destination: [200, 80]
      })
    })
    const clipped = new Group([
      Path.circle({ center: [50, 150], radius: 25, clipMask: true }),
      Path.rectangle({ point: [20, 120], size: [60, 60], fillColor: 'purple' })
    ])
    new paper.PointText({
      point: [10, 210],
      content: 'AtlasKeep',
      fillColor: 'black'
    })

    const d1 = sync.sync(paper.project)
    equals(d1.kind, 'full')
    // rect + compound + shape + clipMask + clipped rect + text = 6 items
    equals(d1.scene.itemCount, 6)
    equals(d1.scene.gradientCount, 1)
    equals(d1.scene.stopCount, 2)
    equals(d1.scene.cubicCount > 10, true)
    equals(!!d1.scene.atlasCanvas, true, 'initial sync builds atlas')

    // No changes -> 'none'
    equals(sync.sync(paper.project).kind, 'none')

    // Real view pan without effects:
    // no viewMatrix -> 'none', with viewMatrix -> 'view'
    const dViewInit = sync.sync(paper.project, 1, null, paper.view.matrix)
    equals(dViewInit.kind, 'view', 'first viewMatrix reports view change')
    equals(sync.sync(paper.project, 1, null, paper.view.matrix).kind, 'none')
    paper.view.translate([10, -5])
    equals(sync.sync(paper.project, 1, null, paper.view.matrix).kind, 'view')
    equals(sync.sync(paper.project).kind, 'none')

    // Transform and paint edits emit surgical patches without full repack:
    rect.translate(15, -5)
    const d2 = sync.sync(paper.project)
    equals(d2.kind, 'patch', 'applyMatrix:false translate patches transform')
    equals(d2.patches.length, 1)
    equals(d2.patches[0].buf, 'transforms')
    equals(d2.patches[0].offsetBytes, 0)
    equals(d2.patches[0].data[2], 15)
    equals(d2.patches[0].data[6], -5)

    rect.fillColor = 'green'
    const d3 = sync.sync(paper.project)
    equals(d3.kind, 'patch', 'solid fill change patches paint slot')
    equals(d3.patches.length, 1)
    equals(d3.patches[0].buf, 'paints')
    equals(d3.patches[0].offsetBytes, 0)

    // Style change on clip mask falls back to full sync without re-uploading
    // the unchanged atlas:
    clipped.firstChild.fillColor = 'yellow'
    const dClip = sync.sync(paper.project)
    equals(dClip.kind, 'full')
    equals(dClip.scene.atlasCanvas, null, 'atlas skipped when text unchanged')

    // Editing a CompoundPath child repacks updated geometry:
    const beforeMinX = compound.children[0].bounds.left
    compound.children[0].translate([25, 0])
    const d4 = sync.sync(paper.project)
    equals(d4.kind, 'full', 'CompoundPath child edit triggers full sync')
    equals(d4.scene.atlasCanvas, null, 'atlas skipped on CompoundPath repack')
    equals(compound.children[0].bounds.left, beforeMinX + 25)
    let foundMovedSeg = false
    for (let i = 0; i < d4.scene.segs.length; i += 6) {
      if (Math.abs(d4.scene.segs[i] - (beforeMinX + 25)) < 0.5) {
        foundMovedSeg = true
      }
    }
    equals(foundMovedSeg, true, 'repacked CompoundPath has moved child coords')

    equals(!!shape, true)
  })

  test('SceneSync patches path geometry, nested group transforms, and symbol definition placements', () => {
    const sync = attachSync()
    const defaultPath = Path.rectangle({
      point: [10, 20],
      size: [40, 30],
      fillColor: 'navy'
    })
    const innerChild = Path.circle({
      center: [60, 40],
      radius: 15,
      fillColor: 'coral'
    })
    const innerGroup = new Group({
      applyMatrix: false,
      children: [innerChild]
    })
    const outerGroup = new Group({
      applyMatrix: false,
      children: [
        Path.rectangle({ point: [100, 10], size: [20, 20], fillColor: 'teal' }),
        innerGroup
      ]
    })
    const innerSymDef = new SymbolDefinition(
      Path.circle({ center: [0, 0], radius: 12, fillColor: 'crimson' })
    )
    const symA = new SymbolItem({
      definition: innerSymDef,
      position: [160, 40]
    })
    const symB = new SymbolItem({
      definition: innerSymDef,
      position: [210, 40]
    })
    const outerSymDef = new SymbolDefinition(
      new Group([
        new SymbolItem({ definition: innerSymDef, position: [25, 0] })
      ])
    )
    const outerSym = new SymbolItem({
      definition: outerSymDef,
      position: [260, 40]
    })
    const unusedDef = new SymbolDefinition(
      Path.circle({ center: [0, 0], radius: 5, fillColor: 'gray' })
    )
    new paper.PointText({
      point: [10, 120],
      content: 'StaticText',
      fillColor: 'black'
    })

    const d1 = sync.sync(paper.project, 1)
    equals(d1.kind, 'full')
    equals(!!d1.scene.atlasCanvas, true)

    // 1. Default Path (applyMatrix: true) translate & vertex edit patch segs
    // (plus 24-byte paints dot metrics for dot-eligible solid paths):
    defaultPath.translate([12, -4])
    const dGeom = sync.sync(paper.project, 1)
    equals(dGeom.kind, 'patch', 'default Path translate patches segs')
    equals(dGeom.patches.length, 2)
    equals(dGeom.patches[0].buf, 'segs')
    equals(dGeom.patches[1].buf, 'paints')
    equals(dGeom.patches[0].data[0], defaultPath.segments[0].point.x)
    equals(dGeom.patches[0].data[1], defaultPath.segments[0].point.y)

    defaultPath.segments[0].point.x += 5
    const dVert = sync.sync(paper.project, 1)
    equals(dVert.kind, 'patch', 'same-count segment edit patches segs')
    equals(dVert.patches[0].buf, 'segs')
    equals(dVert.patches[0].data[0], defaultPath.segments[0].point.x)

    // 2. Nested Group({ applyMatrix: false }) translate patches child slots:
    outerGroup.translate([20, -10])
    const dGrp = sync.sync(paper.project, 1)
    equals(dGrp.kind, 'patch', 'nested Group translate patches transforms')
    equals(
      dGrp.patches.map(({ buf }) => buf),
      ['transforms', 'transforms']
    )
    equals(dGrp.patches[0].data[2], 20)
    equals(dGrp.patches[1].data[6], -10)

    // 3. SymbolDefinition paint edit patches ONLY its 3 placements (incl.
    // nested symbol), with no full repack:
    innerSymDef.item.fillColor = 'purple'
    const dSymPaint = sync.sync(paper.project, 1)
    equals(
      dSymPaint.kind,
      'patch',
      'SymbolDefinition paint edit patches placements without full repack'
    )
    equals(
      dSymPaint.patches.filter(p => p.buf === 'paints').length,
      3,
      'patches symA, symB, and nested outerSym paint slots'
    )

    // 4. SymbolDefinition geometry edit repacks (SymbolDefinition#_changed
    // maps all non-PAINT definition changes to GEOMETRY on placements):
    innerSymDef.item.translate([8, 0])
    const dSymGeom = sync.sync(paper.project, 1)
    equals(
      dSymGeom.kind,
      'full',
      'SymbolDefinition geometry edit falls back to full sync'
    )

    // 5. Unused SymbolDefinition mutation does not trigger any sync:
    unusedDef.item.fillColor = 'black'
    equals(sync.sync(paper.project, 1).kind, 'none')

    // 6. Changing segment count or swapping symbol definition repacks:
    defaultPath.add([50, 50])
    equals(sync.sync(paper.project, 1).kind, 'full')
    symA.definition = unusedDef
    equals(sync.sync(paper.project, 1).kind, 'full')
    equals(!!(symB && outerSym), true)
  })

  function applyDeltaAndAssertMatchesFull(baseScene, delta, label) {
    let actual
    if (delta.kind === 'full') {
      actual = {
        itemCount: delta.scene.itemCount,
        cubicCount: delta.scene.cubicCount,
        segs: delta.scene.segs,
        transforms: delta.scene.transforms,
        paints: new Uint32Array(delta.scene.paints)
      }
    } else if (delta.kind === 'patch') {
      actual = {
        itemCount: baseScene.itemCount,
        cubicCount: baseScene.cubicCount,
        segs: new Float32Array(baseScene.segs),
        transforms: new Float32Array(baseScene.transforms),
        paints: new Uint32Array(baseScene.paints.slice(0))
      }
      for (const { buf, offsetBytes, data } of delta.patches) {
        actual[buf].set(data, offsetBytes / 4)
      }
    } else {
      actual = {
        itemCount: baseScene.itemCount,
        cubicCount: baseScene.cubicCount,
        segs: baseScene.segs,
        transforms: baseScene.transforms,
        paints: new Uint32Array(baseScene.paints)
      }
    }
    const fresh = new SceneSync().sync(paper.project, 1).scene
    const freshPaints = new Uint32Array(fresh.paints)
    equals(actual.itemCount, fresh.itemCount, `${label}: itemCount`)
    equals(actual.cubicCount, fresh.cubicCount, `${label}: cubicCount`)
    equals(Array.from(actual.segs), Array.from(fresh.segs), `${label}: segs`)
    equals(
      Array.from(actual.transforms),
      Array.from(fresh.transforms),
      `${label}: transforms`
    )
    equals(
      Array.from(actual.paints),
      Array.from(freshPaints),
      `${label}: paints`
    )
    return actual
  }

  test('SceneSync repacks children of isolated layers and groups so layer rects update', () => {
    const sync = attachSync()
    paper.project.activeLayer.opacity = 0.5
    const layerChild = Path.rectangle({
      point: [10, 10],
      size: [40, 30],
      fillColor: 'red'
    })
    const blendChild = Path.rectangle({
      point: [10, 80],
      size: [40, 30],
      fillColor: 'blue'
    })
    new Group({
      blendMode: 'multiply',
      children: [blendChild]
    })

    const d1 = sync.sync(paper.project, 1)
    equals(d1.kind, 'full')

    layerChild.translate([300, 0])
    const d2 = sync.sync(paper.project, 1)
    applyDeltaAndAssertMatchesFull(d1.scene, d2, 'isolated layer child move')
    equals(d2.kind, 'full', 'child of semi-transparent layer repacks')

    // Also test a non-isolated layer with a blendMode group child:
    paper.project.activeLayer.opacity = 1
    const d3 = sync.sync(paper.project, 1)
    equals(d3.kind, 'full')

    blendChild.translate([300, 0])
    const d4 = sync.sync(paper.project, 1)
    applyDeltaAndAssertMatchesFull(d3.scene, d4, 'blend group child move')
    equals(d4.kind, 'full', 'child of blendMode group repacks')
  })

  test('SceneSync repacks SymbolItem on definition visibility and composite changes', () => {
    const sync = attachSync()
    const visibleChild = Path.rectangle({
      point: [0, 0],
      size: [30, 30],
      fillColor: 'red'
    })
    const subChild = Path.circle({
      center: [40, 15],
      radius: 12,
      fillColor: 'green'
    })
    const subGroup = new Group([subChild])
    const def = new SymbolDefinition(new Group([visibleChild, subGroup]))
    new SymbolItem({ definition: def, position: [100, 100] })

    const d1 = sync.sync(paper.project, 1)
    equals(d1.kind, 'full')

    // Changing a subgroup's opacity inside a SymbolDefinition maps to GEOMETRY
    // on the placement and must repack rather than patch:
    subGroup.opacity = 0.5
    const d2 = sync.sync(paper.project, 1)
    const s2 = applyDeltaAndAssertMatchesFull(
      d1.scene,
      d2,
      'symbol subgroup opacity'
    )
    equals(d2.kind, 'full', 'symbol subgroup opacity change repacks')

    // Hiding a child inside a SymbolDefinition also maps to GEOMETRY:
    visibleChild.visible = false
    const d3 = sync.sync(paper.project, 1)
    applyDeltaAndAssertMatchesFull(s2, d3, 'symbol child hide')
    equals(d3.kind, 'full', 'symbol child visibility change repacks')
  })

  test('SceneSync repacks SymbolItem when an initially unpainted part receives paint', () => {
    const sync = attachSync()
    const paintedA = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      fillColor: 'red'
    })
    const unpaintedB = Path.rectangle({
      point: [30, 0],
      size: [20, 20]
    })
    const def1 = new SymbolDefinition(new Group([paintedA, unpaintedB]))
    new SymbolItem({ definition: def1, position: [60, 60] })

    const paintedC = Path.rectangle({
      point: [0, 0],
      size: [20, 20],
      fillColor: 'orange'
    })
    const unpaintedD = Path.rectangle({
      point: [30, 0],
      size: [20, 20]
    })
    const def2 = new SymbolDefinition(new Group([paintedC, unpaintedD]))
    const sym2 = new SymbolItem({ definition: def2, position: [160, 60] })

    const d1 = sync.sync(paper.project, 1)
    equals(d1.kind, 'full')
    equals(d1.scene.itemCount, 2, 'only initially painted parts have slots')

    unpaintedB.fillColor = 'blue'
    const d2 = sync.sync(paper.project, 1)
    const s2 = applyDeltaAndAssertMatchesFull(
      d1.scene,
      d2,
      'unpainted symbol child paint'
    )
    equals(d2.kind, 'full', 'painting skipped symbol child repacks')

    sym2.fillColor = 'green'
    const d3 = sync.sync(paper.project, 1)
    applyDeltaAndAssertMatchesFull(s2, d3, 'inherited symbol paint')
    equals(d3.kind, 'full', 'inherited symbol paint on skipped child repacks')
  })

  test('SceneSync repacks single-segment Path geometry edits without corrupting neighbors', () => {
    const sync = attachSync()
    const single = new Path({
      segments: [[10, 10]],
      strokeColor: 'black'
    })
    Path.rectangle({
      point: [100, 100],
      size: [40, 30],
      fillColor: 'red'
    })

    const d1 = sync.sync(paper.project, 1)
    equals(d1.kind, 'full')

    single.firstSegment.point = [50, 60]
    const d2 = sync.sync(paper.project, 1)
    applyDeltaAndAssertMatchesFull(d1.scene, d2, '1-segment Path edit')
    equals(d2.kind, 'full', '1-segment Path edit repacks instead of patching')
  })

  test('SceneSync encodes dashes, stroke alignment, isolated groups, text, and shadows', () => {
    const sync = attachSync()
    Path.rectangle({
      point: [10, 10],
      size: [60, 40],
      fillColor: 'red',
      strokeColor: 'black',
      strokeWidth: 4,
      dashArray: [8, 6],
      strokeAlignment: 'inside',
      shadowColor: 'rgba(0, 0, 0, 0.5)',
      shadowBlur: 6,
      shadowOffset: [4, 4]
    })
    new Group({
      opacity: 0.5,
      children: [
        Path.circle({ center: [100, 100], radius: 20, fillColor: 'blue' }),
        Path.circle({ center: [115, 100], radius: 20, fillColor: 'green' })
      ]
    })
    new paper.PointText({
      point: [20, 160],
      content: 'Hello',
      fillColor: 'black'
    })
    const delta = sync.sync(paper.project, 1)
    equals(delta.kind, 'full')
    equals(
      delta.scene.itemCount >= 6,
      true,
      'includes clip, shadow, layer push/pop, text'
    )
    equals(delta.scene.texCount >= 2, true, 'packs shadow + text into atlas')
    equals(!!delta.scene.atlasCanvas, true, 'atlas canvas generated')
  })

  // Returns the pattern, the segments with their start, end, run and joins,
  // and the offset that the scene holds for the dashes of its first item:
  const getDashes = ({ segs, paints }) => {
    const words = new Uint32Array(paints)
    const floats = new Float32Array(paints)
    const [start, count] = words.subarray(14, 16)
    const { project } = paper
    const records = start + count
    return {
      pattern: Array.from(segs.subarray(start, records)),
      segments: project.activeLayer.firstChild.segments.map((_, i) =>
        Array.from(segs.subarray(records + i * 4, records + i * 4 + 4))
      ),
      offset: floats[17],
      period: floats[18]
    }
  }

  test('SceneSync leaves cutting dashes to the shaders', () => {
    const sync = attachSync()
    const { project } = paper
    // 160 long in the project:
    const line = Path.line({
      from: [0, 0],
      to: [80, 0],
      strokeColor: 'black',
      dashArray: [4, 6],
      dashOffset: -1,
      strokeScaling: false
    })
    line.applyMatrix = false
    line.scale(2, [0, 0])
    const update = matrix => sync.sync(project, 1, null, matrix)
    const { scene } = update(new Matrix())
    equals(scene.cubicCount, 1, 'the line stays one curve')
    const dashes = getDashes(scene)
    equals(dashes.pattern, [0, 4])
    equals(dashes.segments[0], [0, 160, 160, 0], 'as long as in the project')
    equals([dashes.offset, dashes.period], [9, 10])
    equals(update(new Matrix().scale(4)).kind, 'view', 'zooming the view')
    equals(update(new Matrix().rotate(30)).kind, 'view', 'rotating the view')

    line.strokeScaling = true
    const scaling = getDashes(update(new Matrix()).scene)
    equals(scaling.segments[0], [0, 80, 80, 0], 'as long as in the item')
  })

  test('SceneSync measures dashes from corner to corner', () => {
    const sync = attachSync()
    new Path({
      segments: [[0, 0], [30, 0], [30, 40]],
      closed: true,
      strokeColor: 'black',
      dashArray: [4],
      dashAlignment: 'corners'
    })
    const { segments, pattern } = getDashes(sync.sync(paper.project, 1).scene)
    equals(pattern, [0, 4])
    equals(segments, [[0, 30, 30, 3], [0, 40, 40, 3], [0, 50, 50, 3]])
  })

  test('computeSceneBufferBounds makes room for the dashes in view', () => {
    const sync = attachSync()
    Path.line({
      from: [0, 100],
      to: [1000, 100],
      strokeColor: 'black',
      dashArray: [5, 5]
    })
    const { scene } = sync.sync(paper.project, 1)
    const getFlatSegs = zoom =>
      computeSceneBufferBounds(
        scene,
        new Matrix().scale(zoom)._values,
        1,
        1000,
        200
      ).flatSegs
    // Two sides and two caps for each of the 100 dashes:
    equals(getFlatSegs(1) >= 400, true, 'all dashes')
    equals(getFlatSegs(1) < 1000, true, 'not much more')
    equals(getFlatSegs(10) < 200, true, 'only the 10 dashes in view')
    equals(getFlatSegs(0.001) < 100, true, 'no finer than half a pixel')
  })

  test('computeSceneBufferBounds makes room for bends that the shader rounds', () => {
    const sync = attachSync()
    Path.circle({
      center: [50, 50],
      radius: 40,
      strokeColor: 'black',
      strokeWidth: 2
    })
    const { scene } = sync.sync(paper.project, 1)
    const [below, above] = [1 - 1e-8, 1 + 1e-8].map(
      zoom =>
        computeSceneBufferBounds(
          scene,
          new Matrix().scale(zoom)._values,
          1,
          100,
          100
        ).flatSegs
    )
    // The half width of both is 1 in the precision of the shader:
    equals(below, above)
  })

  test('computeSceneBufferBounds counts the shapes in each tile', () => {
    const sync = attachSync()
    // Shapes that cover the whole view, only its last tile, and one within:
    for (const rectangle of [
      [-100, -100, 300, 300],
      [70, 40, 100, 100],
      [18, 18, 28, 12]
    ]) {
      Path.rectangle({ rectangle, fillColor: 'black' })
    }
    const { scene } = sync.sync(paper.project, 1)
    const { tileOffsets, tileCmds, maxTileCmds } = computeSceneBufferBounds(
      scene,
      new Matrix()._values,
      1,
      80,
      48
    )
    const counts = Array.from(
      tileOffsets.subarray(1),
      (offset, i) => offset - tileOffsets[i]
    )
    equals(counts, [1, 1, 1, 1, 1, 1, 2, 2, 1, 1, 1, 1, 1, 1, 2])
    equals(tileCmds, 18)
    equals(maxTileCmds, 2)
  })

  test('SceneSync patches dashes', () => {
    const sync = attachSync()
    const { project } = paper
    const path = new Path({
      segments: [[0, 0], [30, 0], [30, 40]],
      strokeColor: 'black',
      dashArray: [4, 2]
    })
    path.applyMatrix = false
    let { scene } = sync.sync(project, 1)
    const check = (label, kind = 'patch') => {
      const delta = sync.sync(project, 1)
      equals(delta.kind, kind, label)
      scene = {
        ...scene,
        ...applyDeltaAndAssertMatchesFull(scene, delta, label)
      }
    }
    path.dashOffset = 3
    check('dashOffset')
    path.strokeColor = 'red'
    check('strokeColor')
    path.dashArray = [5, 1]
    check('dashArray')
    path.translate([10, 5])
    check('translate')
    path.strokeScaling = false
    sync.sync(project, 1)
    scene = new SceneSync().sync(project, 1).scene
    path.scale(2)
    check('scale without strokeScaling')
    path.dashArray = [5, 1, 2, 1]
    check('longer dashArray', 'full')
    path.dashArray = []
    check('no dashArray', 'full')
  })

  test('SceneSync reuses the bitmaps of shadows that move or change color', () => {
    const sync = attachSync()
    const items = [
      Path.star({ center: [60, 60], points: 5, radius1: 20, radius2: 10 }),
      new CompoundPath({
        children: [
          Path.circle({ center: [160, 60], radius: 20 }),
          Path.circle({ center: [160, 60], radius: 8 })
        ]
      }),
      Shape.rectangle({ point: [240, 40], size: [40, 30] })
    ]
    for (const item of items) {
      item.set({
        fillColor: 'red',
        shadowColor: new Color(0, 0, 1, 0.5),
        shadowBlur: 6,
        shadowOffset: [4, 4]
      })
    }
    const getAtlas = () => {
      const delta = sync.sync(paper.project, 1)
      return delta.kind === 'full' && delta.scene.atlasCanvas
    }
    equals(!!getAtlas(), true, 'draws the shadows')
    for (const item of items) {
      const reuse = (name, change) => {
        change()
        const { scene } = sync.sync(paper.project, 1)
        equals(scene.atlasCanvas, null, `${item.className}: ${name}`)
        return scene
      }
      const redraw = (name, change) => {
        change()
        equals(!!getAtlas(), true, `${item.className}: ${name}`)
      }
      reuse('moved', () => item.translate(10, 5))
      reuse('fill color', () => (item.fillColor = 'green'))
      const scene = reuse('shadow color', () => {
        item.shadowColor = new Color(1, 0, 0, 0.25)
      })
      const paints = new Float32Array(scene.paints)
      const off = items.indexOf(item) * 2 * PAINT_STRIDE
      equals(paints[off + 3], 0.25, 'the alpha of the shadow')
      equals(Array.from(paints.slice(off + 4, off + 7)), [1, 0, 0], 'its color')
      redraw('fill alpha', () => (item.fillColor.alpha = 0.5))
      redraw('blur', () => (item.shadowBlur = 8))
      redraw('stretched', () => item.scale(1.2, 1))
    }
    const [path, compound, shape] = items
    path.segments[0].point.x += 5
    equals(!!getAtlas(), true, 'moved segment')
    compound.children[1].translate(3, 0)
    equals(!!getAtlas(), true, 'moved child')
    shape.rotate(30)
    equals(getAtlas(), null, 'rotated shape')
    path.fillColor = 'red'
    equals(!!getAtlas(), true, 'opaque color')
    path.fillColor = new Color({
      gradient: { stops: ['red', 'rgba(255, 0, 0, 0)'] },
      origin: [40, 60],
      destination: [80, 60]
    })
    equals(!!getAtlas(), true, 'gradient in place of a color')
    shape.set({ strokeColor: 'black', strokeWidth: 4, strokeScaling: false })
    equals(!!getAtlas(), true, 'added stroke')
    shape.scale(1.2)
    equals(!!getAtlas(), true, 'scaled with a stroke that does not scale')
  })

  test('SceneSync draws the visible parts of large text only', () => {
    const sync = attachSync()
    sync.setMaxTextureDimension(8192)
    const text = new PointText({
      point: [0, 100],
      content: 'A long line of text that is wider than the view',
      fontSize: 100
    })
    const far = new PointText({ point: [0, 5000], content: 'Far away' })
    const view = { x: 200, y: 0, width: 200, height: 200 }
    const syncAt = (scale, x = view.x) =>
      sync.sync(
        paper.project,
        scale,
        new Rectangle({ ...view, x }),
        new Matrix(scale, 0, 0, scale, -x * scale, 0)
      )
    const getTiles = ({ texCount, texInfos, atlasWidth, atlasHeight }) =>
      Array.from({ length: texCount }, (_, i) => [
        Math.round(texInfos[i * 12 + 2] * atlasWidth),
        Math.round(texInfos[i * 12 + 3] * atlasHeight)
      ])
    const whole = syncAt(1).scene
    equals(whole.texCount, 2, 'small text is drawn whole')
    equals(getTiles(whole)[0][0], Math.ceil(text.strokeBounds.width + 4))
    const large = syncAt(16).scene
    // The view and a quarter of it on each side:
    equals(large.texCount, 1, 'text out of view is left out')
    equals(getTiles(large)[0][0], 300 * 16, 'width of the visible part')
    equals(
      large.atlasUsedWidth < 300 * 16 + 8 && large.atlasUsedHeight < 4096,
      true,
      'sends no more than this part'
    )
    equals(syncAt(16, 240).kind, 'view', 'moved within the drawn part')
    const moved = syncAt(16, 260)
    equals(moved.kind, 'full', 'moved out of it')
    equals(!!moved.scene.atlasCanvas, true, 'draws another part')
    equals(getTiles(moved.scene)[0][0], 300 * 16)
    view.width = 400
    equals(syncAt(16, 260).kind, 'full', 'larger view')
    far.position = [300, 50]
    equals(syncAt(16, 260).scene.texCount, 2, 'text moved into view')
    equals(getTiles(syncAt(1).scene)[0], getTiles(whole)[0], 'whole again')
  })

  test('SceneSync reuses the bitmaps of text that changes color', () => {
    const sync = attachSync()
    const text = new PointText({
      point: [20, 60],
      content: 'Text',
      fontSize: 40,
      fillColor: 'red'
    })
    sync.sync(paper.project, 1)
    text.fillColor = 'blue'
    const { scene } = sync.sync(paper.project, 1)
    equals(scene.atlasCanvas, null, 'color')
    const paints = new Float32Array(scene.paints)
    equals(Array.from(paints.slice(3, 7)), [1, 0, 0, 1], 'draws in blue')
    const redraw = (name, change) => {
      change()
      equals(!!sync.sync(paper.project, 1).scene.atlasCanvas, true, name)
    }
    redraw('alpha', () => (text.fillColor.alpha = 0.5))
    redraw('underline', () => (text.underline = true))
    redraw('stroke', () => (text.strokeColor = 'black'))
    redraw('color with a stroke', () => (text.fillColor = 'green'))
    redraw('content', () => (text.content = 'Other'))
  })

  test('SceneSync sends a large atlas in rows when only the view changes', () => {
    const sync = attachSync()
    sync.setMaxTextureDimension(8192)
    const text = new PointText({
      point: [0, 100],
      content: 'A long line of text that is wider than the view',
      fontSize: 140
    })
    const syncAt = (scale, x = 200) =>
      sync.sync(
        paper.project,
        scale,
        new Rectangle(x, 0, 200, 200),
        new Matrix(scale, 0, 0, scale, -x * scale, 0),
        null,
        true
      )
    const getPixels = (canvas, width, height) =>
      canvas.getContext('2d').getImageData(0, 0, width, height).data
    const sendAll = (delta, scale, x) => {
      const { scene } = delta.rows
      const width = scene.atlasUsedWidth
      const pixels = new Uint8ClampedArray(width * scene.atlasUsedHeight * 4)
      let count = 0
      for (; ; delta = syncAt(scale, x)) {
        equals(delta.kind, 'rows')
        const { canvas, y, height, isLast } = delta.rows
        equals(width * height <= 2 * 1024 * 1024, true, 'size of the rows')
        pixels.set(getPixels(canvas, width, height), y * width * 4)
        count++
        if (isLast) {
          return { scene, pixels, count }
        }
      }
    }
    equals(syncAt(1).kind, 'full', 'the first scene is complete at once')
    // Coarse text comes first where the present one is stretched too much:
    equals(syncAt(16).kind, 'full')
    const { scene, pixels, count } = sendAll(syncAt(16), 16)
    equals(count > 5, true, 'sent over several frames')
    equals(syncAt(16).kind, 'none', 'done')
    sync.reset()
    const whole = syncAt(16).scene
    equals(whole.atlasUsedWidth, scene.atlasUsedWidth)
    // Safari reads all of a canvas, even if only a part of it is sent:
    equals(whole.atlasCanvas.width, whole.atlasUsedWidth)
    equals(whole.atlasCanvas.height, whole.atlasUsedHeight)
    equals(whole.texInfos, scene.texInfos)
    const expected = getPixels(
      whole.atlasCanvas,
      whole.atlasUsedWidth,
      whole.atlasUsedHeight
    )
    // Edges are smoothed slightly differently on canvases of another size:
    const differing = expected.filter(
      (value, i) => Math.abs(value - pixels[i]) > 8
    )
    equals(
      differing.length < expected.length / 1000,
      true,
      'the rows make up the whole atlas'
    )
    // The view reaches the margin before it leaves the drawn part:
    equals(syncAt(16, 220).kind, 'view')
    const next = sendAll(syncAt(16, 230), 16, 230)
    equals(next.count > 5, true, 'starts before text is missing')
    equals(syncAt(16, 230).kind, 'none')
    // Drops the remaining rows when the view gets ahead of them:
    equals(syncAt(16, 270).kind, 'rows')
    const { kind, scene: coarse } = syncAt(16, 600)
    equals(kind, 'full', 'text is drawn at once where it is missing')
    equals(
      coarse.atlasUsedWidth * coarse.atlasUsedHeight <
      1.35 ** 2 * 2 * 1024 * 1024,
      true,
      'but coarser, to send no more than otherwise'
    )
    equals(syncAt(16, 600).kind, 'rows')
    text.fillColor = 'red'
    const changed = syncAt(16, 600)
    equals(changed.kind, 'full', 'a change shows at once')
    equals(!!changed.scene.atlasCanvas, true, 'with all of the text')
    equals(syncAt(16, 600).kind, 'none', 'and drops the remaining rows')
  })

  test('SceneSync draws large text coarser while zooming fast only', () => {
    const sync = attachSync()
    sync.setMaxTextureDimension(8192)
    new PointText({
      point: [0, 100],
      content: 'A long line of text that is wider than the view',
      fontSize: 100
    })
    const syncAt = (scale, sendRows = true) => {
      const size = 3200 / scale
      const [x, y] = [600 - size / 2, 60 - size / 2]
      return sync.sync(
        paper.project,
        scale,
        new Rectangle(x, y, size, size),
        new Matrix(scale, 0, 0, scale, -x * scale, -y * scale),
        null,
        sendRows
      )
    }
    // Returns the pixels per unit of the text that is sent, or null:
    const getSentScale = (scale, count = 1) => {
      let sent = null
      for (let i = 0; i < count; i++) {
        const { kind, rows, scene = rows?.scene } = syncAt(scale)
        if (kind === 'full' || rows?.isLast) {
          const { texInfos, atlasWidth } = scene
          // From the texture's width and the matrix that maps text to it:
          sent = texInfos[2] * atlasWidth * texInfos[4]
        }
      }
      return sent && Math.round(sent * 10) / 10
    }
    equals(getSentScale(16), 16)
    // Slow zooms start with sharp text before the view leaves the present one:
    const sent = []
    for (let scale = 16; scale > 10; scale /= 1.01) {
      sent.push(getSentScale(scale))
      equals(sync.isTextOutdated, false)
    }
    const sharp = sent.filter(scale => scale)
    equals(sharp.length > 0 && sharp.every(scale => scale > 10), true, sharp)
    equals(getSentScale(16, 20), 16)
    // Fast ones wait as long as the text can be stretched:
    equals(syncAt(24).kind, 'view')
    equals(sync.isTextOutdated, true)
    equals(getSentScale(24, 20), 24, 'sharp once the view rests')
    equals(sync.isTextOutdated, false)
    equals(syncAt(24).kind, 'none')
    // Then they draw it coarser:
    equals(getSentScale(8) < 8 * 0.74, true, 'coarser where it is missing')
    equals(sync.isTextOutdated, true)
    equals(getSentScale(8, 20), 8, 'sharp once the view rests')
    equals(sync.isTextOutdated, false)
    equals(getSentScale(4) < 4 * 0.74, true)
    equals(syncAt(4, false).kind, 'full')
    equals(sync.isTextOutdated, false, 'sharp for updates by hand')
  })

  test('SceneSync keeps text in place when it is drawn for another zoom', () => {
    const sync = attachSync()
    const text = new PointText({ content: 'HHH', fontSize: 40 })
    const height = text.strokeBounds.height + 8
    // Returns the middle of the letters from the top of the tile, in units:
    const getMiddle = scale => {
      const { atlasCanvas, atlasWidth, atlasHeight, texInfos } = sync.sync(
        paper.project,
        scale
      ).scene
      const [u, v, w, h] = texInfos
      const width = Math.round(w * atlasWidth)
      const { data } = atlasCanvas
        .getContext('2d')
        .getImageData(
          Math.round(u * atlasWidth),
          Math.round(v * atlasHeight),
          width,
          Math.round(h * atlasHeight)
        )
      let sum = 0
      let total = 0
      for (let i = 0; i < data.length / 4; i++) {
        const alpha = data[i * 4 + 3]
        sum += alpha * (Math.floor(i / width) + 0.5)
        total += alpha
      }
      return sum / total * height / (h * atlasHeight)
    }
    const reference = getMiddle(24)
    const shifts = Array.from({ length: 12 }, (_, i) => {
      sync.reset()
      const scale = 2 + i * 0.37
      return (getMiddle(scale) - reference) * scale
    })
    const range = Math.max(...shifts) - Math.min(...shifts)
    equals(range < 0.5, true, `shifts by ${range} pixels`)
  })

  test('SceneSync empties the atlas once nothing uses it', () => {
    const sync = attachSync()
    Path.circle({ center: [50, 50], radius: 20, fillColor: 'red' })
    const text = new PointText({ point: [20, 60], content: 'Text' })
    equals(sync.sync(paper.project, 1).scene.atlasWidth > 0, true)
    text.remove()
    const { scene } = sync.sync(paper.project, 1)
    equals([scene.atlasWidth, scene.atlasHeight], [0, 0])
    text.addTo(paper.project)
    equals(!!sync.sync(paper.project, 1).scene.atlasCanvas, true, 'used again')
  })

  test('Blurred shadows of large items fit into a texture', () => {
    const path = Path.rectangle({
      point: [0, 0],
      size: [1000, 500],
      fillColor: 'red',
      shadowColor: 'black',
      shadowBlur: 10
    })
    const { canvas, bounds, pixelW, pixelH } = rasterizeShadowBitmap(
      path,
      new Matrix(),
      10,
      0,
      0,
      2,
      512
    )
    equals([canvas.width, canvas.height], [pixelW, pixelH])
    equals(pixelW <= 508 && pixelW > 500, true, `${pixelW} pixels wide`)
    equals(
      Math.abs(pixelW / pixelH - bounds.width / bounds.height) < 0.01,
      true
    )
    const { data } = canvas.getContext('2d').getImageData(0, 0, pixelW, pixelH)
    const getAlpha = (x, y) => data[(y * pixelW + x) * 4 + 3]
    equals(getAlpha(pixelW >> 1, pixelH >> 1), 255, 'middle')
    equals(getAlpha(0, 0), 0, 'corner')
  })

  test('SceneSync draws text in its present color with the text of others', () => {
    const sync = attachSync()
    const [text, other] = [60, 160].map(
      y =>
        new PointText({
          point: [20, y],
          content: 'Text',
          fontSize: 40,
          fillColor: 'red'
        })
    )
    sync.sync(paper.project, 1)
    text.fillColor = 'blue'
    sync.sync(paper.project, 1)
    other.content = 'Other'
    const { atlasCanvas } = sync.sync(paper.project, 1).scene
    const ctx = atlasCanvas.getContext('2d')
    const drawImage = vi.spyOn(ctx, 'drawImage')
    onTestFinished(() => drawImage.mockRestore())
    // The atlas now holds blue text, which is no longer drawn as it is in red:
    text.fillColor = 'red'
    const { paints } = sync.sync(paper.project, 1).scene
    equals(Array.from(new Float32Array(paints).slice(3, 7)), [1, 1, 0, 0])
    other.content = 'Text'
    equals(!!sync.sync(paper.project, 1).scene.atlasCanvas, true)
    equals(drawImage.mock.calls.length, 0, 'text needs no canvas of its own')
  })

  test('SceneSync draws text in symbols with the styles of their placements', () => {
    const sync = attachSync()
    const text = new PointText({ content: 'Text', fontSize: 40 })
    // Take the color from the symbol items:
    text.fillColor = undefined
    const definition = new SymbolDefinition(text)
    const colors = ['red', 'blue']
    colors.forEach((fillColor, i) => {
      const item = new SymbolItem(definition, [100, 60 + i * 100])
      item.fillColor = fillColor
    })
    const { scene } = sync.sync(paper.project, 1)
    const { atlasCanvas, atlasWidth, atlasHeight, texInfos } = scene
    equals(scene.texCount, 2)
    colors.forEach((color, i) => {
      const [u, v, width, height] = texInfos.slice(i * 12, i * 12 + 4)
      const { data } = atlasCanvas
        .getContext('2d')
        .getImageData(
          u * atlasWidth,
          v * atlasHeight,
          width * atlasWidth,
          height * atlasHeight
        )
      const sums = [0, 0, 0, 0]
      data.forEach((value, j) => (sums[j % 4] += value))
      const [red, , blue, alpha] = sums
      equals(alpha > 0, true, `${color} text is drawn`)
      equals(red > 0, color === 'red', `red in ${color} text`)
      equals(blue > 0, color === 'blue', `blue in ${color} text`)
    })
  })

  test('SceneSync rasterizes sharp fill+stroke shadows as one silhouette', () => {
    const sync = attachSync()
    Path.rectangle({
      point: [10, 10],
      size: [50, 40],
      fillColor: 'red',
      strokeColor: 'black',
      strokeWidth: 8,
      shadowColor: 'rgba(0, 0, 0, 0.5)',
      shadowBlur: 0,
      shadowOffset: [5, 5]
    })
    const delta = sync.sync(paper.project, 1)
    equals(delta.kind, 'full')
    // Fill+stroke sharp shadow uses the unified silhouette path (1 atlas quad)
    // so translucent shadow alpha does not double where fill & stroke overlap:
    equals(delta.scene.texCount, 1, 'fill+stroke sharp shadow uses silhouette')
    equals(delta.scene.itemCount, 2, 'shadow quad + main path')
  })

  test('SceneSync supports all 33 blend modes, clearing Porter-Duff, and zoom resync', () => {
    const sync = attachSync()
    equals(BLEND_MODE_INDEX.hue, 17)
    equals(BLEND_MODE_INDEX.saturation, 18)
    equals(BLEND_MODE_INDEX.color, 19)
    equals(BLEND_MODE_INDEX.luminosity, 20)
    equals(BLEND_MODE_INDEX['destination-in'], 22)
    equals(BLEND_MODE_INDEX['source-in'], 25)
    equals(BLEND_MODE_INDEX['source-out'], 26)
    equals(BLEND_MODE_INDEX.copy, 30)
    equals(BLEND_MODE_INDEX.xor, 31)

    // Clearing Porter-Duff mode sets PAINT_FULL_RECT on items and group pops:
    new Group({
      isolated: true,
      children: [
        Path.rectangle({ point: [0, 0], size: [80, 80], fillColor: 'green' }),
        Path.circle({
          center: [40, 40],
          radius: 25,
          fillColor: 'black',
          blendMode: 'destination-in'
        }),
        Path.circle({
          center: [30, 30],
          radius: 15,
          fillColor: 'red',
          blendMode: 'source-out'
        }),
        new Group({
          blendMode: 'source-out',
          children: [
            Path.rectangle({
              point: [10, 10],
              size: [20, 20],
              fillColor: 'blue'
            })
          ]
        })
      ]
    })
    new paper.PointText({
      point: [10, 120],
      content: 'Zoom',
      fillColor: 'black'
    })
    const d1 = sync.sync(paper.project, 1)
    equals(d1.kind, 'full')
    const paintU = new Uint32Array(d1.scene.paints)
    let sawDestInFullRect = false
    let sawSourceOutItemFullRect = false
    let sawSourceOutPopFullRect = false
    let sawClearingPushFullRect = false
    for (let i = 0; i < d1.scene.itemCount; i++) {
      const flags = paintU[i * PAINT_STRIDE + 11]
      const blend = (flags >> PAINT_BLEND_SHIFT) & 31
      const isFull = !!(flags & PAINT_FULL_RECT)
      const isPop = !!(flags & PAINT_POP_LAYER)
      const isPush = !!(flags & PAINT_PUSH_LAYER)
      if (blend === BLEND_MODE_INDEX['destination-in'] && isFull) {
        sawDestInFullRect = true
      }
      if (
        blend === BLEND_MODE_INDEX['source-out'] &&
        !isPop &&
        !isPush &&
        isFull
      ) {
        sawSourceOutItemFullRect = true
      }
      if (blend === BLEND_MODE_INDEX['source-out'] && isPop && isFull) {
        sawSourceOutPopFullRect = true
      }
      if (isPush && isFull) {
        sawClearingPushFullRect = true
      }
    }
    equals(sawDestInFullRect, true, 'destination-in sets PAINT_FULL_RECT')
    equals(
      sawSourceOutItemFullRect,
      true,
      'source-out item sets PAINT_FULL_RECT'
    )
    equals(
      sawSourceOutPopFullRect,
      true,
      'source-out group pop sets PAINT_FULL_RECT'
    )
    equals(
      sawClearingPushFullRect,
      true,
      'clearing group push sets PAINT_FULL_RECT'
    )
    equals(isClearingBlend(BLEND_MODE_INDEX['source-out']), true)
    equals(sync.sync(paper.project, 1.1).kind, 'none')
    equals(sync.sync(paper.project, 2.0).kind, 'full', 'repacks on zoom')
  })

  test('SceneSync renders effect output with a single shadow and updates on view zoom', () => {
    const sync = attachSync()
    const path = Path.rectangle({
      point: [20, 20],
      size: [40, 40],
      fillColor: 'red',
      shadowColor: 'rgba(0, 0, 0, 0.5)',
      shadowBlur: 4,
      shadowOffset: [5, 5]
    })
    path.addEffect({
      type: 'offset',
      parameters: { distance: 10 }
    })

    const d1 = sync.sync(paper.project, 1, null, paper.view.matrix)
    equals(d1.kind, 'full')
    equals(
      d1.scene.texCount,
      1,
      'emits only one blurred shadow for effect item'
    )
    equals(d1.scene.itemCount, 2, 'shadow + effect output path only')

    // Verify effect output geometry expanded by distance=10 ([10..70]):
    const paintU = new Uint32Array(d1.scene.paints)
    let pathItemIdx = -1
    for (let i = 0; i < d1.scene.itemCount; i++) {
      if (!(paintU[i * PAINT_STRIDE + 11] & PAINT_FILL_TEX)) {
        pathItemIdx = i
      }
    }
    equals(pathItemIdx >= 0, true, 'found effect output vector item')
    let minX = Infinity
    let maxX = -Infinity
    for (let i = 0; i < d1.scene.cubicCount; i++) {
      const info = d1.scene.cubics[i * 4 + 3]
      if ((info & 0x0fffffff) === pathItemIdx) {
        const seg0 = d1.scene.cubics[i * 4]
        const x = d1.scene.segs[seg0 * 6]
        if (x < minX) {
          minX = x
        }
        if (x > maxX) {
          maxX = x
        }
      }
    }
    equals(minX <= 10.5 && maxX >= 69.5, true, 'packs expanded effect geometry')

    // Real style change to sharp shadow (blur = 0) still emits a single shadow:
    path.shadowBlur = 0
    const d2 = sync.sync(paper.project, 1, null, paper.view.matrix)
    equals(d2.kind, 'full')
    equals(d2.scene.itemCount, 2, 'sharp shadow + effect output path only')

    // View zoom invalidates effect output so viewMatrix
    // dependent effects (non-scaling stroke profiles) re-evaluate with a === 2:
    const seenMatrices = []
    const viewEffect = new Effect({
      type: 'test-view-effect',
      onApply(event) {
        seenMatrices.push(event.matrix?.a ?? null)
      }
    })
    onTestFinished(() => viewEffect.remove())
    const effectPath = new Path({
      segments: [
        [0, 0],
        [200, 0]
      ],
      strokeColor: 'black',
      strokeWidth: 10,
      strokeScaling: false,
      strokeProfile: [
        { offset: 0, width: 0.5, smooth: false },
        { offset: 200, width: 2, smooth: false }
      ]
    })
    effectPath.addEffect({ type: 'test-view-effect' })
    sync.sync(paper.project, 1, null, paper.view.matrix)
    equals(seenMatrices.at(-1), null, 'initial zoom 1 passes null identity')
    paper.view.zoom = 2
    const d3 = sync.sync(paper.project, 1, null, paper.view.matrix)
    equals(d3.kind, 'full', 'VIEW change repacks scene with live effects')
    equals(seenMatrices.at(-1), 2, 'effect re-ran with zoomed viewMatrix a===2')
  })

  test('SceneSync invalidates pattern, text, and symbol shadow caches on definition changes', () => {
    const sync = attachSync()
    const tile = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: 'blue'
    })
    const pattern = new PatternDefinition(tile, { size: [10, 10] })
    Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern }
    })
    // PointText filled with the same pattern (tests #textCache clearing):
    new paper.PointText({
      point: [0, 80],
      content: '███',
      fontSize: 32,
      fillColor: { pattern }
    })
    // SymbolItem with a blurred shadow (tests #shadowCache clearing):
    const symShape = Path.rectangle({
      point: [0, 0],
      size: [80, 10],
      fillColor: 'green'
    })
    const symbolDef = new SymbolDefinition(symShape)
    new SymbolItem({
      definition: symbolDef,
      position: [120, 120],
      shadowColor: 'rgba(0, 0, 0, 0.6)',
      shadowBlur: 4,
      shadowOffset: [0, 0]
    })

    const d1 = sync.sync(paper.project, 1)
    equals(d1.kind, 'full')
    equals(d1.scene.texCount, 3, 'pattern + text + symbol shadow')
    const patBefore = sampleTileCenter(d1.scene, 0)
    equals(patBefore[2] > 200 && patBefore[0] < 50, true, 'pattern starts blue')

    // Count blue vs red pixels in the PointText tile:
    const sumTileRB = (scene, texIdx) => {
      const off = texIdx * 12
      const x = Math.floor(scene.texInfos[off] * scene.atlasWidth)
      const y = Math.floor(scene.texInfos[off + 1] * scene.atlasHeight)
      const w = Math.max(
        1,
        Math.floor(scene.texInfos[off + 2] * scene.atlasWidth)
      )
      const h = Math.max(
        1,
        Math.floor(scene.texInfos[off + 3] * scene.atlasHeight)
      )
      const { data } = scene.atlasCanvas
        .getContext('2d')
        .getImageData(x, y, w, h)
      let rSum = 0
      let bSum = 0
      for (let i = 0; i < data.length; i += 4) {
        rSum += data[i]
        bSum += data[i + 2]
      }
      return { rSum, bSum }
    }
    const textBefore = sumTileRB(d1.scene, 1)
    equals(textBefore.bSum > textBefore.rSum, true, 'text starts blue')

    const symW1 = d1.scene.texInfos[24 + 2] * d1.scene.atlasWidth
    const symH1 = d1.scene.texInfos[24 + 3] * d1.scene.atlasHeight
    equals(symW1 > symH1 * 2, true, 'symbol shadow starts wide')

    // Real definition mutations (Definition._changed -> Project._changed ->
    // View._invalidate(undefined, flags)) must invalidate pattern, text, and
    // shadow caches:
    pattern.item.fillColor = 'red'
    const d2 = sync.sync(paper.project, 1)
    equals(d2.kind, 'full')
    const patAfter = sampleTileCenter(d2.scene, 0)
    equals(patAfter[0] > 200 && patAfter[2] < 50, true, 'pattern turns red')
    const textAfter = sumTileRB(d2.scene, 1)
    equals(textAfter.rSum > textAfter.bSum, true, 'text cache turns red')

    // Rotate the symbol's definition item so the shadow becomes tall:
    symbolDef.item.rotate(90)
    const d3 = sync.sync(paper.project, 1)
    equals(d3.kind, 'full')
    const symW2 = d3.scene.texInfos[24 + 2] * d3.scene.atlasWidth
    const symH2 = d3.scene.texInfos[24 + 3] * d3.scene.atlasHeight
    equals(
      symH2 > symW2 * 2,
      true,
      'symbol definition change clears shadowCache and re-rasterizes'
    )
  })

  test('SceneSync rotates blurred shadows along with their parent group', () => {
    const sync = attachSync()
    const bar = Path.rectangle({
      point: [60, 95],
      size: [80, 10],
      fillColor: 'red',
      shadowColor: 'rgba(0, 0, 0, 0.6)',
      shadowBlur: 4,
      shadowOffset: [0, 0]
    })
    const group = new Group({
      applyMatrix: false,
      children: [bar]
    })

    const d1 = sync.sync(paper.project, 1)
    equals(d1.kind, 'full')
    equals(d1.scene.texCount, 1)
    // The bounds that the shadow covers in the project:
    const getBounds = ({ texInfos: [, , , , a, c, tx, , b, d, ty] }) =>
      new Matrix(a, b, c, d, tx, ty)
        .invert()
        ._transformBounds(new Rectangle(0, 0, 1, 1))
    const wide = getBounds(d1.scene)
    equals(wide.width > wide.height * 2, true, 'wide shadow of the bar')

    // Real group rotation:
    group.rotate(90, [100, 100])
    const d2 = sync.sync(paper.project, 1)
    equals(d2.kind, 'full')
    equals(d2.scene.texCount, 1)
    const tall = getBounds(d2.scene)
    equals(tall.height > tall.width * 2, true, 'tall shadow after rotating')
    equals(tall.center, new Point(100, 100), 'in its place')
  })

  test('SceneSync leaves out prevented items and patches those with handlers', () => {
    const sync = attachSync()
    const [preventedRect, normalRect] = [10, 70].map(x =>
      Path.rectangle({ point: [x, 10], size: [40, 40], fillColor: 'orange' })
    )
    normalRect.onDraw = () => {}
    const prevented = new Set([preventedRect])
    const update = () => sync.sync(paper.project, 1, null, null, prevented)
    const delta = update()
    equals(delta.kind, 'full')
    equals(delta.scene.itemCount, 1, 'only the other item is packed')
    normalRect.translate(10, 0)
    equals(update().kind, 'patch', 'moving an item with a handler')
  })

  test('TextureAtlas keeps tiles inside maxDim and preserves earlier tiles on repack', () => {
    const makeSolid = (w, h, color) => {
      const c = paper.document.createElement('canvas')
      c.width = w
      c.height = h
      const ctx = c.getContext('2d')
      ctx.fillStyle = color
      ctx.fillRect(0, 0, w, h)
      return c
    }
    const assertInside = (atlas, region, maxDim, label) => {
      equals(
        region.u0 >= 1 &&
        region.v0 >= 1 &&
        region.u0 + region.uSpan + 1 <= atlas.width &&
        region.v0 + region.vSpan + 1 <= atlas.height &&
        atlas.width <= maxDim &&
        atlas.height <= maxDim,
        true,
        `${label} stays strictly inside [0, ${maxDim}]`
      )
    }

    // 1. Small tile followed by an oversized raster (> maxDim):
    const atlas = new TextureAtlas()
    atlas.setMaxDimension(512)
    const [rSmall, rHuge] = atlas.packAll([
      {
        source: makeSolid(40, 40, '#00ff00'),
        srcW: 40,
        srcH: 40,
        repeat: false
      },
      {
        source: makeSolid(600, 600, '#0000ff'),
        srcW: 600,
        srcH: 600,
        repeat: false
      }
    ])
    equals(!!rSmall && !!rHuge, true, 'both small and oversized tiles pack')
    assertInside(atlas, rSmall, 512, 'small tile')
    assertInside(atlas, rHuge, 512, 'oversized tile')
    const smallPx = atlas
      .draw()
      .getContext('2d')
      .getImageData(rSmall.u0 + 1, rSmall.v0 + 1, 1, 1).data
    equals(
      smallPx[1] > 200 && smallPx[2] < 50,
      true,
      'small tile pixel packed intact alongside oversized tile'
    )

    // 2. Tiles that fit tallest-first pack at full resolution in one pass:
    const fitAtlas = new TextureAtlas()
    fitAtlas.setMaxDimension(512)
    const [rTiny, rTall, rMed1, rMed2] = fitAtlas.packAll([
      {
        source: makeSolid(30, 30, '#ff0000'),
        srcW: 30,
        srcH: 30,
        repeat: false
      },
      {
        source: makeSolid(450, 300, '#00ff00'),
        srcW: 450,
        srcH: 300,
        repeat: false
      },
      {
        source: makeSolid(300, 180, '#0000ff'),
        srcW: 300,
        srcH: 180,
        repeat: false
      },
      {
        source: makeSolid(180, 180, '#ffff00'),
        srcW: 180,
        srcH: 180,
        repeat: false
      }
    ])
    for (const [r, name] of [
      [rTiny, 'tiny'],
      [rTall, 'tall'],
      [rMed1, 'med1'],
      [rMed2, 'med2']
    ]) {
      assertInside(fitAtlas, r, 512, name)
    }
    equals(
      rTiny.uSpan === 30 && rTiny.vSpan === 30,
      true,
      'earlier tile keeps full resolution when tallest-first fits'
    )
    const tinyPx = fitAtlas
      .draw()
      .getContext('2d')
      .getImageData(rTiny.u0 + 5, rTiny.v0 + 5, 1, 1).data
    equals(
      tinyPx[0] > 200 && tinyPx[1] < 50,
      true,
      'earlier tile color intact after lossless repack'
    )

    atlas.dispose()
    fitAtlas.dispose()
  })

  test('SceneSync respects hosted projects, failing rasters, and HostItem children', () => {
    const doc = new Project()
    const path = Path.rectangle({
      point: [10, 10],
      size: [40, 30],
      fillColor: 'tomato'
    })
    const raster = new Raster()
    const hostContainer = new HostedContainer()
    hostContainer.addChild(
      Path.rectangle({
        point: [100, 100],
        size: [50, 50],
        fillColor: 'crimson'
      })
    )

    const makeHost = (draw, failImage) => {
      const calls = []
      const getColumns = items => {
        const typeNames = []
        const columns = {
          keys: new Float64Array(items.length),
          types: new Uint8Array(items.length),
          typeNames,
          flags: new Uint16Array(items.length),
          boxes: new Float64Array(items.length * 12),
          names: {},
          matrices: {}
        }
        items.forEach((item, i) => {
          const type =
            item instanceof HostedContainer
              ? 'TestSceneSyncHostContainer'
              : item.className
          let index = typeNames.indexOf(type)
          if (index === -1) {
            index = typeNames.push(type) - 1
          }
          columns.keys[i] = item.id
          columns.types[i] = index
          columns.flags[i] = (item.visible ? 2 : 0) | 8
        })
        return columns
      }
      return {
        draw,
        calls,
        getChildren(key) {
          calls.push(['getChildren', key])
          return getColumns(
            key == null ? doc.layers : doc.getItem({ id: key }).children
          )
        },
        getContent(key) {
          calls.push(['getContent', key])
          const node = doc.getItem({ id: key })
          const json = node.exportJson({ asString: false })
          if (json[0] !== 'CompoundPath') {
            delete json[1].children
          }
          if (node instanceof Raster) {
            delete json[1].source
            delete json[1].crossOrigin
          }
          return json
        },
        getImage(key) {
          calls.push(['getImage', key])
          if (failImage) {
            throw new Error('host image unavailable')
          }
          return null
        }
      }
    }

    // 1. Host draws its own items (draw: false): SceneSync returns 'none'
    // without loading any child shells.
    const hostOwn = makeHost(false, false)
    const ownProject = new Project()
    ownProject.host = hostOwn
    const ownSync = new SceneSync()
    hostOwn.calls.length = 0
    const ownDelta = ownSync.sync(ownProject, 1)
    equals(ownDelta.kind, 'none', 'shouldDrawItems:false skips GPU sync')
    equals(hostOwn.calls.length, 0, 'shouldDrawItems:false loads no shells')
    ownProject.remove()

    // 2. Paper draws hosted items (draw: true): packs hosted Path, skips
    // failing hosted Raster cleanly, and does NOT pack HostItem children
    // (even after loading them from the host).
    const hostDraw = makeHost(true, true)
    const drawProject = new Project()
    drawProject.host = hostDraw
    const hostedContainer = drawProject.layers[0].children[2]
    equals(hostedContainer instanceof HostItem, true)
    equals(hostedContainer.children.length, 1, 'host served HostItem child')

    const drawSync = new SceneSync()
    const drawDelta = drawSync.sync(drawProject, 1)
    equals(drawDelta.kind, 'full', 'shouldDrawItems:true packs hosted scene')
    equals(
      drawDelta.scene.itemCount,
      1,
      'only hosted path is packed; failing raster and HostItem child skipped'
    )
    equals(
      drawDelta.scene.texCount,
      0,
      'failing hosted raster produces no texture quad'
    )
    equals(
      hostDraw.calls.some(
        ([fn, key]) => fn === 'getImage' && key === raster.id
      ),
      true,
      'host getImage was attempted for the hosted raster'
    )
    equals(!!path, true)
    drawProject.remove()
    doc.remove()
  })

  test('computeSceneBufferBounds bounds shader counts across overlapping draws, deep zoom, and huge compound path', () => {
    // Exact JS mirror of SHADER_FLATTEN + ALLOC_TILES + TILE_SEGS + COARSE:
    const simulateShaderCounts = (scene, viewMatrix, pixelRatio, w, h) => {
      const tilesX = Math.ceil(w / 16)
      const tilesY = Math.ceil(h / 16)
      const a = viewMatrix[0] * pixelRatio
      const b = viewMatrix[1] * pixelRatio
      const c = viewMatrix[2] * pixelRatio
      const d = viewMatrix[3] * pixelRatio
      const tx = viewMatrix[4] * pixelRatio
      const ty = viewMatrix[5] * pixelRatio
      const viewScale = Math.hypot(a, b)
      const { segs, cubics, transforms, paints, itemCount, cubicCount } = scene
      const paintF = new Float32Array(paints)
      const paintU = new Uint32Array(paints)
      const numDraws = Math.max(itemCount * 2, 1)
      const minTx = new Int32Array(numDraws).fill(0x7fffffff)
      const minTy = new Int32Array(numDraws).fill(0x7fffffff)
      const maxTx = new Int32Array(numDraws).fill(-0x7fffffff)
      const maxTy = new Int32Array(numDraws).fill(-0x7fffffff)

      // The curves of the items, then those of the instances, each with its
      // item and the matrix that places it:
      const curves = []
      for (let i = 0; i < cubicCount; i++) {
        const itemIdx = cubics[i * 4 + 3] & CUBIC_ITEM_MASK
        if (itemIdx !== CUBIC_ITEM_MASK) {
          const to = itemIdx * 8
          curves.push([i, itemIdx, transforms.subarray(to, to + 8)])
        }
      }
      const instF = new Float32Array(scene.instances)
      const instU = new Uint32Array(scene.instances)
      for (let i = 0; i < scene.instanceCount; i++) {
        const io = i * INSTANCE_STRIDE
        const [ia, ic, itx, ib, id, ity] = instF.subarray(io, io + 6)
        const [start, count, itemIdx] = instU.subarray(io + 6, io + 9)
        const t = transforms.subarray(itemIdx * 8, itemIdx * 8 + 8)
        const matrix = [
          t[0] * ia + t[1] * ib,
          t[0] * ic + t[1] * id,
          t[0] * itx + t[1] * ity + t[2],
          0,
          t[4] * ia + t[5] * ib,
          t[4] * ic + t[5] * id,
          t[4] * itx + t[5] * ity + t[6],
          0
        ]
        for (let j = 0; j < count; j++) {
          curves.push([start + j, itemIdx, matrix])
        }
      }

      const xform = (px, py, m) => {
        const wx = m[0] * px + m[1] * py + m[2]
        const wy = m[4] * px + m[5] * py + m[6]
        return [a * wx + c * wy + tx, b * wx + d * wy + ty]
      }
      const evalCubic = (p0, p1, p2, p3, t) => {
        const mt = 1 - t
        const w0 = mt * mt * mt
        const w1 = 3 * mt * mt * t
        const w2 = 3 * mt * t * t
        const w3 = t * t * t
        return [
          w0 * p0[0] + w1 * p1[0] + w2 * p2[0] + w3 * p3[0],
          w0 * p0[1] + w1 * p1[1] + w2 * p2[1] + w3 * p3[1]
        ]
      }
      const evalTan = (p0, p1, p2, p3, t) => {
        const mt = 1 - t
        let dx = (
          3 * mt * mt * (p1[0] - p0[0]) +
          6 * mt * t * (p2[0] - p1[0]) +
          3 * t * t * (p3[0] - p2[0])
        )
        let dy = (
          3 * mt * mt * (p1[1] - p0[1]) +
          6 * mt * t * (p2[1] - p1[1]) +
          3 * t * t * (p3[1] - p2[1])
        )
        let len = Math.hypot(dx, dy)
        if (len < 1e-6) {
          dx = p3[0] - p0[0]
          dy = p3[1] - p0[1]
          len = Math.hypot(dx, dy)
        }
        return len > 1e-6 ? [dx / len, dy / len] : [1, 0]
      }
      const updateBbox = (drawId, x0, y0, x1, y1) => {
        const t0x = Math.floor(x0 / 16)
        const t0y = Math.floor(y0 / 16)
        const t1x = Math.floor(x1 / 16)
        const t1y = Math.floor(y1 / 16)
        if (t0x < minTx[drawId]) {
          minTx[drawId] = t0x
        }
        if (t0y < minTy[drawId]) {
          minTy[drawId] = t0y
        }
        if (t1x > maxTx[drawId]) {
          maxTx[drawId] = t1x
        }
        if (t1y > maxTy[drawId]) {
          maxTy[drawId] = t1y
        }
      }

      const flatSegs = []
      for (const [i, itemIdx, matrix] of curves) {
        const seg0 = cubics[i * 4]
        const seg1 = cubics[i * 4 + 1]
        const nextSeg = cubics[i * 4 + 2]
        const info = cubics[i * 4 + 3]
        const to = itemIdx * 8
        const po = itemIdx * PAINT_STRIDE
        const flags = paintU[po + 11]
        const fillOnly = (info & CUBIC_FILL_ONLY) !== 0
        const hasFill = (flags & 2) !== 0
        const strokeW = paintF[po + 8]
        const hasStroke = !fillOnly && (flags & 4) !== 0 && strokeW > 0
        const o1 = seg0 * 6
        const o2 = seg1 * 6
        const hOutX = segs[o1 + 4]
        const hOutY = segs[o1 + 5]
        const hInX = segs[o2 + 2]
        const hInY = segs[o2 + 3]
        const isLine = (
          /\bisLine\b/.test(SHADER_FLATTEN) &&
          hOutX === 0 &&
          hOutY === 0 &&
          hInX === 0 &&
          hInY === 0
        )
        const p0 = xform(segs[o1], segs[o1 + 1], matrix)
        const p3 = xform(segs[o2], segs[o2 + 1], matrix)
        const p1 = isLine
          ? p0
          : xform(segs[o1] + hOutX, segs[o1 + 1] + hOutY, matrix)
        const p2 = isLine
          ? p3
          : xform(segs[o2] + hInX, segs[o2 + 1] + hInY, matrix)

        const itemScale = Math.sqrt(
          Math.max(
            Math.abs(
              transforms[to] * transforms[to + 5] -
              transforms[to + 1] * transforms[to + 4]
            ),
            1e-8
          )
        )
        const strokeScale = flags & 8 ? viewScale * itemScale : pixelRatio
        const halfW = hasStroke ? strokeW * 0.5 * strokeScale : 0
        const padMax = halfW * Math.max(paintF[po + 9], 2) + 1.5
        if (
          Math.max(p0[1], p1[1], p2[1], p3[1]) + padMax < 0 ||
          Math.min(p0[1], p1[1], p2[1], p3[1]) - padMax > h
        ) {
          continue
        }
        const strokeFirst = (flags & 16) !== 0
        const fillDrawId = strokeFirst ? itemIdx * 2 + 1 : itemIdx * 2
        const strokeDrawId = strokeFirst ? itemIdx * 2 : itemIdx * 2 + 1
        if (Math.min(p0[0], p1[0], p2[0], p3[0]) - padMax > w) {
          if (hasFill) {
            updateBbox(
              fillDrawId,
              Math.min(p0[0], p1[0], p2[0], p3[0]),
              Math.min(p0[1], p1[1], p2[1], p3[1]),
              Math.max(p0[0], p1[0], p2[0], p3[0]),
              Math.max(p0[1], p1[1], p2[1], p3[1])
            )
          }
          continue
        }
        const maxErr = isLine
          ? 0
          : Math.max(
              Math.hypot(p0[0] - 2 * p1[0] + p2[0], p0[1] - 2 * p1[1] + p2[1]),
              Math.hypot(p1[0] - 2 * p2[0] + p3[0], p1[1] - 2 * p2[1] + p3[1])
            )
        const n = isLine
          ? 1
          : Math.min(
              512,
              Math.max(1, Math.ceil(Math.sqrt(0.75 * maxErr / 0.25)))
            )
        const capType = (flags >> 5) & 3
        const joinType = (flags >> 7) & 3
        // The steps per radian that arcs take:
        const arcScale = Math.sqrt(halfW / 2)
        const roundSegs = Math.max(Math.ceil(Math.PI * arcScale), 4)
        const capSegs = capType === 1 ? roundSegs : 3
        if (hasStroke && !isLine && halfW > 1) {
          const getTurn = (t0, t1) =>
            Math.acos(
              Math.max(-1, Math.min(t0[0] * t1[0] + t0[1] * t1[1], 1))
            )
          const t0 = evalTan(p0, p1, p2, p3, 0)
          const t3 = evalTan(p0, p1, p2, p3, 1)
          const size = Math.hypot(p2[0] - p1[0], p2[1] - p1[1])
          const t1 =
            size > 1e-5 ? [(p2[0] - p1[0]) / size, (p2[1] - p1[1]) / size] : t3
          const arcs = Math.floor(
            (getTurn(t0, t1) + getTurn(t1, t3)) * arcScale
          )
          for (let k = 0; k < arcs; k++) {
            flatSegs.push([p0[0], p0[1], p0[0], p0[1] + 1e-3, strokeDrawId])
          }
        }
        let prev = p0
        const prevT = hasStroke ? evalTan(p0, p1, p2, p3, 0) : [1, 0]
        let prevN = hasStroke ? [-prevT[1] * halfW, prevT[0] * halfW] : [0, 0]
        let sMinX = p0[0]
        let sMinY = p0[1]
        let sMaxX = p0[0]
        let sMaxY = p0[1]

        if (hasStroke && (info & CUBIC_START_CAP)) {
          if (capType === 0) {
            flatSegs.push([
              p0[0] + prevN[0],
              p0[1] + prevN[1],
              p0[0] - prevN[0],
              p0[1] - prevN[1],
              strokeDrawId
            ])
          } else {
            for (let k = 0; k < capSegs; k++) {
              flatSegs.push([p0[0], p0[1], p0[0], p0[1] + 1e-3, strokeDrawId])
            }
          }
        }
        for (let k = 1; k <= n; k++) {
          const t = k / n
          const cur = k === n ? p3 : evalCubic(p0, p1, p2, p3, t)
          sMinX = Math.min(sMinX, cur[0])
          sMinY = Math.min(sMinY, cur[1])
          sMaxX = Math.max(sMaxX, cur[0])
          sMaxY = Math.max(sMaxY, cur[1])
          if (hasFill) {
            flatSegs.push([prev[0], prev[1], cur[0], cur[1], fillDrawId])
          }
          if (hasStroke) {
            const ct = evalTan(p0, p1, p2, p3, k === n ? 1 : t)
            const curN = [-ct[1] * halfW, ct[0] * halfW]
            flatSegs.push([
              prev[0] + prevN[0],
              prev[1] + prevN[1],
              cur[0] + curN[0],
              cur[1] + curN[1],
              strokeDrawId
            ])
            flatSegs.push([
              cur[0] - curN[0],
              cur[1] - curN[1],
              prev[0] - prevN[0],
              prev[1] - prevN[1],
              strokeDrawId
            ])
            prevN = curN
          }
          prev = cur
        }
        if (hasStroke && (info & CUBIC_END_CAP)) {
          if (capType === 0) {
            const endT = evalTan(p0, p1, p2, p3, 1)
            const endN = [-endT[1] * halfW, endT[0] * halfW]
            flatSegs.push([
              p3[0] - endN[0],
              p3[1] - endN[1],
              p3[0] + endN[0],
              p3[1] + endN[1],
              strokeDrawId
            ])
          } else {
            for (let k = 0; k < capSegs; k++) {
              flatSegs.push([p3[0], p3[1], p3[0], p3[1] + 1e-3, strokeDrawId])
            }
          }
        }
        if (hasStroke && nextSeg !== INVALID_U32) {
          const o3 = nextSeg * 6
          const np1 = xform(
            segs[o2] + segs[o2 + 4],
            segs[o2 + 1] + segs[o2 + 5],
            matrix
          )
          const np2 = xform(
            segs[o3] + segs[o3 + 2],
            segs[o3 + 1] + segs[o3 + 3],
            matrix
          )
          const np3 = xform(segs[o3], segs[o3 + 1], matrix)
          const nextT0 = evalTan(p3, np1, np2, np3, 0)
          const nextN = [-nextT0[1] * halfW, nextT0[0] * halfW]
          const endT = evalTan(p0, p1, p2, p3, 1)
          const endN = [-endT[1] * halfW, endT[0] * halfW]
          if (nextN[0] !== endN[0] || nextN[1] !== endN[1]) {
            const cos = endT[0] * nextT0[0] + endT[1] * nextT0[1]
            const angle = Math.acos(Math.max(-1, Math.min(cos, 1)))
            const steps = Math.ceil(angle * Math.sqrt(halfW / 2))
            const jSegs =
              joinType === 1 ? Math.max(steps, 1) + 1 : joinType === 0 ? 3 : 2
            for (let k = 0; k < jSegs; k++) {
              flatSegs.push([p3[0], p3[1], p3[0], p3[1] + 1e-3, strokeDrawId])
            }
          }
        }
        if (hasFill) {
          updateBbox(fillDrawId, sMinX, sMinY, sMaxX, sMaxY)
        }
        if (hasStroke) {
          updateBbox(
            strokeDrawId,
            sMinX - halfW - 0.5,
            sMinY - halfW - 0.5,
            sMaxX + halfW + 0.5,
            sMaxY + halfW + 0.5
          )
        }
      }

      let pathTiles = 0
      const drawMeta = new Array(numDraws)
      for (let dId = 0; dId < numDraws; dId++) {
        const mnX = Math.max(minTx[dId], 0)
        const mnY = Math.max(minTy[dId], 0)
        const mxX = Math.min(maxTx[dId], tilesX - 1)
        const mxY = Math.min(maxTy[dId], tilesY - 1)
        if (mnX <= mxX && mnY <= mxY) {
          drawMeta[dId] = { minTx: mnX, minTy: mnY, maxTx: mxX, maxTy: mxY }
          pathTiles += (mxX - mnX + 1) * (mxY - mnY + 1)
        }
      }

      let tiledSegs = 0
      for (const [x0, y0, x1, y1, drawId] of flatSegs) {
        const dm = drawMeta[drawId]
        if (!dm) {
          continue
        }
        if (Math.abs(y0 - y1) < 1e-6) {
          if (Math.abs(x1 - x0) < 1e-6) {
            continue
          }
          const ty = Math.floor(y0 / 16)
          if (ty < dm.minTy || ty > dm.maxTy) {
            continue
          }
          const firstTx = Math.max(
            Math.floor(Math.min(x0, x1) / 16) + 1,
            dm.minTx
          )
          const lastTx = Math.min(Math.floor(Math.max(x0, x1) / 16), dm.maxTx)
          if (lastTx >= firstTx) {
            tiledSegs += lastTx - firstTx + 1
          }
          continue
        }
        const isDown = y0 < y1
        const s0x = isDown ? x0 : x1
        const s0y = isDown ? y0 : y1
        const s1x = isDown ? x1 : x0
        const s1y = isDown ? y1 : y0
        const yStart = Math.max(Math.floor(s0y / 16), dm.minTy)
        const yEnd = Math.min(Math.floor((s1y - 1e-6) / 16), dm.maxTy)
        if (yStart > yEnd) {
          continue
        }
        const dx = s1x - s0x
        const invDy = 1 / (s1y - s0y)
        for (let ty = yStart; ty <= yEnd; ty++) {
          const rowTop = ty * 16
          const cy0 = Math.max(s0y, rowTop)
          const cy1 = Math.min(s1y, rowTop + 16)
          if (cy1 - cy0 <= 1e-7) {
            continue
          }
          const cx0 = s0x + (cy0 - s0y) * dx * invDy
          const cx1 = s0x + (cy1 - s0y) * dx * invDy
          const cStart = Math.max(
            Math.floor(Math.min(cx0, cx1) / 16),
            dm.minTx
          )
          const cEnd = Math.min(Math.floor(Math.max(cx0, cx1) / 16), dm.maxTx)
          if (cEnd >= cStart) {
            tiledSegs += cEnd - cStart + 1
          }
        }
      }
      return {
        flatSegs: flatSegs.length,
        pathTiles,
        tiledSegs,
        tileCmds: pathTiles
      }
    }

    const verifyScene = (label, viewMatrix) => {
      const sync = new SceneSync()
      const delta = sync.sync(paper.project, 1)
      equals(delta.kind, 'full')
      const exact = simulateShaderCounts(delta.scene, viewMatrix, 1, 512, 512)
      const bound = computeSceneBufferBounds(
        delta.scene,
        viewMatrix,
        1,
        512,
        512
      )
      equals(
        bound.flatSegs >= exact.flatSegs,
        true,
        `${label}: flatSegs >= exact`
      )
      equals(
        bound.pathTiles >= exact.pathTiles,
        true,
        `${label}: pathTiles >= exact`
      )
      equals(
        bound.tiledSegs >= exact.tiledSegs,
        true,
        `${label}: tiledSegs >= exact`
      )
      equals(
        bound.tileCmds >= exact.tileCmds,
        true,
        `${label}: tileCmds >= exact`
      )
      equals(
        bound.flatSegs <= exact.flatSegs * 2 + 16,
        true,
        `${label}: flatSegs bound stays tight`
      )
      return { exact, bound }
    }

    // 1. Many overlapping filled + stroked draws at 1x and 100x deep zoom:
    for (let i = 0; i < 80; i++) {
      Path.circle({
        center: [60 + (i * 37) % 390, 60 + (i * 53) % 390],
        radius: 18 + (i % 30),
        fillColor: 'red',
        strokeColor: 'black',
        strokeWidth: 3
      })
    }
    verifyScene('overlapping circles @ 1x', [1, 0, 0, 1, 0, 0])
    verifyScene('overlapping circles @ 100x', [100, 0, 0, 100, -20000, -20000])

    // 2. Huge CompoundPath at 1x and 50x zoom:
    paper.project.clear()
    const subpaths = []
    for (let i = 0; i < 400; i++) {
      subpaths.push(
        Path.circle({
          center: [(i % 20) * 24 + 16, Math.floor(i / 20) * 24 + 16],
          radius: 9
        })
      )
    }
    new CompoundPath({
      children: subpaths,
      fillColor: 'navy',
      strokeColor: 'orange',
      strokeWidth: 1.5
    })
    verifyScene('huge CompoundPath @ 1x', [1, 0, 0, 1, 0, 0])
    verifyScene('huge CompoundPath @ 50x', [50, 0, 0, 50, -10000, -10000])

    // 3. Rectangles, rasters, and isolated layers (zero-handle straight edges):
    paper.project.clear()
    const baseLayer = new Layer()
    for (let i = 0; i < 40; i++) {
      Path.rectangle({
        point: [(i % 8) * 60 + 8, Math.floor(i / 8) * 90 + 8],
        size: [52, 76],
        fillColor: 'steelblue',
        strokeColor: 'navy',
        strokeWidth: 2
      })
    }
    const imgCanvas = paper.document.createElement('canvas')
    imgCanvas.width = 64
    imgCanvas.height = 48
    const imgCtx = imgCanvas.getContext('2d')
    imgCtx.fillStyle = '#cc3300'
    imgCtx.fillRect(0, 0, 64, 48)
    new Raster(imgCanvas, [180, 140])
    new Layer({
      opacity: 0.6,
      children: [
        Path.rectangle({
          point: [40, 40],
          size: [360, 280],
          fillColor: 'gold'
        })
      ]
    })
    equals(!!baseLayer, true)
    verifyScene('rectangles + raster + isolated layer @ 1x', [1, 0, 0, 1, 0, 0])
    verifyScene(
      'rectangles + raster + isolated layer @ 20x',
      [20, 0, 0, 20, -1000, -1000]
    )

    // 4. Thick 45-degree butt-capped strokes (L1 cap span is 2*sqrt(2)*halfW):
    paper.project.clear()
    new Path({
      segments: [
        [100, 100],
        [300, 300]
      ],
      strokeColor: 'black',
      strokeWidth: 80,
      strokeCap: 'butt'
    })
    verifyScene('thick 45deg butt cap @ 1x', [1, 0, 0, 1, 0, 0])
    verifyScene('thick 45deg butt cap @ 4x', [4, 0, 0, 4, -200, -200])

    // 5. Sharp round joins, whose arcs take more steps the wider they are:
    paper.project.clear()
    new Path({
      segments: Array.from({ length: 40 }, (_, i) => [
        100 + i * 8,
        i % 2 ? 100 : 400
      ]),
      strokeColor: 'black',
      strokeWidth: 20,
      strokeJoin: 'round'
    })
    verifyScene('sharp round joins @ 1x', [1, 0, 0, 1, 0, 0])
    verifyScene('sharp round joins @ 20x', [20, 0, 0, 20, -2000, -2000])

    // 6. Round caps and bends, whose arcs do the same:
    paper.project.clear()
    for (let i = 0; i < 8; i++) {
      const y = 60 + i * 50
      new Path({
        segments: [
          [[60, y], null, [120, 40]],
          [[256, y], [-2, 0], [2, 0]],
          [[450, y], [-120, 40], null]
        ],
        strokeColor: 'black',
        strokeWidth: 4 + i * 10,
        strokeCap: 'round'
      })
    }
    verifyScene('round caps and bends @ 1x', [1, 0, 0, 1, 0, 0])
    verifyScene('round caps and bends @ 20x', [20, 0, 0, 20, -4000, -2000])

    // 7. Stretched, sheared and rotated items inside the view, bounded per item
    // through the largest stretch of their matrices:
    paper.project.clear()
    for (let i = 0; i < 6; i++) {
      const path = Path.ellipse({
        center: [256, 60 + i * 75],
        size: [40, 12],
        fillColor: 'red',
        strokeColor: 'black',
        strokeWidth: 1 + i,
        applyMatrix: false
      })
      path.scale(8, 1)
      path.shear(0.1 * i, 0)
      path.rotate(i * 3)
    }
    verifyScene('stretched items @ 1x', [1, 0, 0, 1, 0, 0])
    verifyScene(
      'stretched items rotated @ 0.6x',
      [0.4, 0.45, -0.45, 0.4, 250, 0]
    )

    // 8. Placed symbols, which share the curves of their definition:
    paper.project.clear()
    const definition = new SymbolDefinition(
      Path.star({
        center: [0, 0],
        points: 40,
        radius1: 20,
        radius2: 10,
        fillColor: 'red',
        strokeColor: 'black',
        strokeWidth: 2
      })
    )
    for (let i = 0; i < 20; i++) {
      const symbol = definition.place([60 + (i * 97) % 400, 40 + i * 22])
      symbol.scale(1 + i * 0.2, 1)
      symbol.rotate(i * 20)
    }
    verifyScene('symbols @ 1x', [1, 0, 0, 1, 0, 0])
    verifyScene('symbols @ 30x', [30, 0, 0, 30, -6000, -6000])

    // 7. Fills that are larger than the view, with their edges outside of it,
    // cover all of its 32 x 32 tiles:
    paper.project.clear()
    Path.rectangle({ point: [0, 0], size: [200, 100], fillColor: 'red' })
    for (const [label, tx] of [
      ['left edge in view', 8],
      ['all edges out of view', -500]
    ]) {
      const { exact, bound } = verifyScene(
        `larger than the view, ${label}`,
        [20, 0, 0, 20, tx, -500]
      )
      equals(exact.pathTiles, 32 * 32, `${label}: exact tiles`)
      equals(bound.pathTiles, 32 * 32, `${label}: bound tiles`)
    }
  })

  test('SceneSync packs the curves of a symbol definition once', () => {
    const definition = new SymbolDefinition(
      Path.circle({ center: [0, 0], radius: 10, fillColor: 'red' })
    )
    const getScene = () => new SceneSync().sync(paper.project, 1).scene
    definition.place([20, 20])
    const single = getScene()
    definition.place([60, 20])
    definition.place([100, 20])
    const repeated = getScene()
    equals(repeated.itemCount, 3, 'items')
    equals(repeated.instanceCount, 3, 'instances')
    equals(repeated.cubicCount, single.cubicCount, 'curves')
    equals(repeated.segs.length, single.segs.length, 'segments')
  })

  test('SceneSync never waits for sharp text without any text', () => {
    const sync = attachSync()
    const tile = Path.rectangle({
      point: [0, 0],
      size: [200, 200],
      fillColor: 'blue'
    })
    Path.rectangle({
      point: [0, 0],
      size: [400, 400],
      fillColor: { pattern: new PatternDefinition(tile, { size: [200, 200] }) }
    })
    const syncAt = scale => {
      const view = new Rectangle(0, 0, 400 / scale, 400 / scale)
      const matrix = new Matrix(scale, 0, 0, scale, 0, 0)
      return sync.sync(paper.project, scale, view, matrix, null, true)
    }
    syncAt(1)
    const { kind, scene } = syncAt(16)
    equals(kind, 'full')
    equals(scene.atlasUsedWidth * scene.atlasUsedHeight > 4e6, true)
    equals(sync.isTextOutdated, false)
    equals(syncAt(16).kind, 'none')
  })

  test('SceneSync draws text as small as it is shown, but not patterns', () => {
    const sync = attachSync()
    const tile = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: 'blue'
    })
    const rect = Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern: new PatternDefinition(tile, { size: [10, 10] }) },
      applyMatrix: false
    })
    rect.scale(4)
    new PointText({ point: [10, 80], content: 'Small', fontSize: 64 })
    const getWidths = scale => {
      const { texInfos, atlasWidth } = sync.sync(paper.project, scale).scene
      return [2, 14].map(i => Math.round(texInfos[i] * atlasWidth))
    }
    const [pattern, text] = getWidths(1)
    const [smallPattern, smallText] = getWidths(0.25)
    equals(Math.abs(smallText - text / 4) <= 1, true, 'text')
    // Otherwise it would stay blurry when zooming in again:
    equals(smallPattern, pattern, 'pattern')
  })

  test('SceneSync invalidates clearing blends on pan, zooms text past the 16x cap of patterns, and caches symbol text', () => {
    // 1. Clearing blend on top-level item must invalidate on pan:
    const sync1 = attachSync()
    const syncView = () =>
      sync1.sync(paper.project, 1, null, paper.view._matrix).kind
    Path.rectangle({ point: [0, 0], size: [120, 120], fillColor: 'green' })
    Path.circle({
      center: [60, 60],
      radius: 30,
      fillColor: 'black',
      blendMode: 'destination-in'
    })
    equals(syncView(), 'full')
    equals(syncView(), 'none')
    paper.view.translate([40, 15])
    equals(
      syncView(),
      'full',
      'panning viewport invalidates viewport-sized clearing blend'
    )

    // 2. Text & pattern zoom crisply past 4x and stop repacking past cap (16x):
    paper.project.clear()
    const sync2 = attachSync()
    const patTile = Path.rectangle({
      point: [0, 0],
      size: [10, 10],
      fillColor: 'blue'
    })
    const pattern = new PatternDefinition(patTile, { size: [10, 10] })
    Path.rectangle({
      point: [0, 0],
      size: [40, 40],
      fillColor: { pattern }
    })
    new paper.PointText({
      point: [10, 80],
      content: 'Crisp',
      fontSize: 16,
      fillColor: 'black'
    })
    const z1 = sync2.sync(paper.project, 1)
    equals(z1.kind, 'full')
    const patW1 = z1.scene.texInfos[2] * z1.scene.atlasWidth
    const txtW1 = z1.scene.texInfos[12 + 2] * z1.scene.atlasWidth
    const z8 = sync2.sync(paper.project, 8)
    equals(z8.kind, 'full', 'repacks when zooming from 1x to 8x')
    const patW8 = z8.scene.texInfos[2] * z8.scene.atlasWidth
    const txtW8 = z8.scene.texInfos[12 + 2] * z8.scene.atlasWidth
    equals(patW8 > patW1 * 5, true, 'pattern scales past 4x cap')
    equals(txtW8 > txtW1 * 5, true, 'text scales past 4x cap')
    equals(sync2.sync(paper.project, 16).kind, 'full', 'repacks up to 16x cap')
    const z32 = sync2.sync(paper.project, 32)
    equals(z32.kind, 'full', 'text has no cap')
    const txtW32 = z32.scene.texInfos[12 + 2] * z32.scene.atlasWidth
    equals(txtW32 > txtW8 * 3.9, true, 'text stays sharp past 16x')
    paper.project.activeLayer.lastChild.remove()
    sync2.sync(paper.project, 16)
    equals(
      sync2.sync(paper.project, 32).kind,
      'none',
      'no pointless repack when zooming past 16x cap'
    )

    // 3. Symbol text is cached across full repacks and atlas skips upload when
    // unchanged:
    paper.project.clear()
    const sync3 = attachSync()
    const symDef = new SymbolDefinition(
      new paper.PointText({
        point: [0, 20],
        content: 'SymText',
        fontSize: 16,
        fillColor: 'black'
      })
    )
    const symItem = new SymbolItem({ definition: symDef, position: [60, 60] })
    const plain = Path.rectangle({
      point: [10, 10],
      size: [20, 20],
      fillColor: 'red'
    })
    const s1 = sync3.sync(paper.project, 1)
    equals(s1.kind, 'full')
    equals(s1.scene.texCount, 1)
    equals(!!s1.scene.atlasCanvas, true, 'initial sync produces atlas canvas')

    // Moving a SymbolItem must NOT wipe text caches or rebuild the atlas:
    symItem.position = [90, 80]
    const sMove = sync3.sync(paper.project, 1)
    equals(sMove.kind, 'full')
    equals(
      sMove.scene.atlasCanvas,
      null,
      'moving SymbolItem preserves cached text bitmaps and skips atlas upload'
    )

    // Trigger a full repack without changing the symbol text:
    plain.closed = false
    const s2 = sync3.sync(paper.project, 1)
    equals(s2.kind, 'full')
    equals(s2.scene.texCount, 1)
    equals(
      s2.scene.atlasCanvas,
      null,
      'cached symbol text keeps atlas unchanged so upload is skipped'
    )

    // Mutating the symbol definition invalidates the symbol text cache:
    symDef.item.content = 'Updated'
    const s3 = sync3.sync(paper.project, 1)
    equals(s3.kind, 'full')
    equals(
      !!s3.scene.atlasCanvas,
      true,
      'mutating symbol text invalidates cache and uploads fresh atlas'
    )
    // Nested symbol with two inner placements at different scales does not
    // thrash the text cache across repacks:
    const outerDef = new SymbolDefinition(
      new Group([
        new SymbolItem({ definition: symDef, position: [0, 0] }),
        new SymbolItem({ definition: symDef, position: [80, 0] }).scale(3)
      ])
    )
    new SymbolItem({ definition: outerDef, position: [120, 120] })
    const n1 = sync3.sync(paper.project, 1)
    equals(n1.kind, 'full')
    equals(!!n1.scene.atlasCanvas, true)
    plain.closed = true
    const n2 = sync3.sync(paper.project, 1)
    equals(n2.kind, 'full')
    equals(
      n2.scene.atlasCanvas,
      null,
      'nested inner symbol text placements at different scales do not thrash'
    )
  })

  test('WebGpuPipeline has no readback path, falls back above device limits, and WebGpuRenderer draws overlay in same update', async () => {
    const createMockGpu = (
      maxBindBytes,
      log,
      hasBgraStorage = true,
      validationError = null
    ) => {
      let deviceDestroyed = false
      let copyExternalImageCalls = 0
      const buffers = []
      const writes = []
      const configs = []
      const device = {
        queue: {
          writeBuffer(...args) {
            writes.push(args)
          },
          submit() {
            log.push('submit')
          },
          copyExternalImageToTexture() {
            copyExternalImageCalls++
          },
          onSubmittedWorkDone: () => Promise.resolve()
        },
        lost: new Promise(() => {}),
        pushErrorScope() {},
        popErrorScope: async () => validationError,
        createBuffer(desc) {
          buffers.push(desc)
          // Deliberately no mapAsync / getMappedRange / unmap:
          return { destroy() {} }
        },
        createTexture: () => ({ createView: () => ({}), destroy() {} }),
        createSampler: () => ({}),
        createShaderModule: () => ({}),
        createComputePipeline: () => ({ getBindGroupLayout: () => ({}) }),
        createBindGroup: () => ({}),
        createCommandEncoder: () => ({
          // Deliberately no copyBufferToBuffer or render blit pass:
          clearBuffer() {},
          beginComputePass: () => ({
            setPipeline() {},
            setBindGroup() {},
            dispatchWorkgroups() {},
            end() {}
          }),
          beginRenderPass: () => ({
            end() {}
          }),
          finish: () => ({})
        }),
        destroy() {
          deviceDestroyed = true
        }
      }
      const gpu = {
        getPreferredCanvasFormat: () => 'bgra8unorm',
        requestAdapter: async () => ({
          features: new Set(hasBgraStorage ? ['bgra8unorm-storage'] : []),
          limits: {
            maxStorageBufferBindingSize: maxBindBytes,
            maxBufferSize: maxBindBytes,
            maxTextureDimension2D: 4096
          },
          requestDevice: async () => device
        })
      }
      const makeCanvas = () => ({
        width: 256,
        height: 256,
        getContext(id) {
          return id === 'webgpu'
            ? {
                configure(cfg) {
                  configs.push(cfg)
                },
                getCurrentTexture: () => ({ createView: () => ({}) })
              }
            : null
        }
      })
      return {
        gpu,
        buffers,
        writes,
        configs,
        makeCanvas,
        getCopyExternalImageCalls: () => copyExternalImageCalls,
        isDestroyed: () => deviceDestroyed
      }
    }

    const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    const origBufUsage = Object.getOwnPropertyDescriptor(
      globalThis,
      'GPUBufferUsage'
    )
    const origTexUsage = Object.getOwnPropertyDescriptor(
      globalThis,
      'GPUTextureUsage'
    )
    if (!globalThis.GPUBufferUsage) {
      globalThis.GPUBufferUsage = {
        MAP_READ: 0x01,
        COPY_DST: 0x08,
        UNIFORM: 0x40,
        STORAGE: 0x80
      }
    }
    if (!globalThis.GPUTextureUsage) {
      globalThis.GPUTextureUsage = {
        COPY_DST: 0x02,
        TEXTURE_BINDING: 0x04,
        STORAGE_BINDING: 0x08,
        RENDER_ATTACHMENT: 0x10
      }
    }
    const setMockGpu = gpu => {
      Object.defineProperty(globalThis, 'navigator', {
        value: { gpu },
        configurable: true
      })
    }
    onTestFinished(() => {
      if (origNav) {
        Object.defineProperty(globalThis, 'navigator', origNav)
      } else {
        delete globalThis.navigator
      }
      if (origBufUsage) {
        Object.defineProperty(globalThis, 'GPUBufferUsage', origBufUsage)
      } else {
        delete globalThis.GPUBufferUsage
      }
      if (origTexUsage) {
        Object.defineProperty(globalThis, 'GPUTextureUsage', origTexUsage)
      } else {
        delete globalThis.GPUTextureUsage
      }
    })

    // 1. Normal limits: submits immediately with zero MAP_READ buffers and
    // writes directly to swapchain with bgra8unorm-storage:
    const log1 = []
    const mock1 = createMockGpu(64 * 1024 * 1024, log1, true)
    setMockGpu(mock1.gpu)
    Path.circle({ center: [100, 100], radius: 40, fillColor: 'red' })
    const sync = new SceneSync()
    const delta = sync.sync(paper.project, 1)
    const renderer1 = new WebGpuPipeline()
    let lost1 = 0
    await renderer1.init(mock1.makeCanvas(), 256, 256, () => {
      lost1++
    })
    equals(
      mock1.configs[0].format,
      'bgra8unorm',
      'uses bgra8unorm when supported'
    )
    equals(
      !!(mock1.configs[0].usage & globalThis.GPUTextureUsage.STORAGE_BINDING),
      true,
      'configures swapchain for direct storage writes'
    )
    renderer1.uploadScene(delta.scene)
    const bufCountAfterFirst = mock1.buffers.length
    const copiesAfterFirst = mock1.getCopyExternalImageCalls()
    renderer1.uploadScene(delta.scene)
    equals(
      mock1.buffers.length,
      bufCountAfterFirst,
      'uploadScene reuses scene GPU buffers without recreating them'
    )
    renderer1.uploadScene({ ...delta.scene, atlasCanvas: null })
    equals(
      mock1.getCopyExternalImageCalls(),
      copiesAfterFirst,
      'uploadScene skips atlas GPU upload when atlasCanvas is null'
    )
    renderer1.render([1, 0, 0, 1, 0, 0], 1)
    equals(log1.length, 1, 'presents immediately in one submit')
    equals(lost1, 0)
    equals(
      mock1.buffers.some(b => (b.usage & 0x01) !== 0),
      false,
      'no MAP_READ buffer created'
    )
    await renderer1.waitIdle()

    // Changes of many items are sent together, but without what lies between
    // those far apart:
    paper.project.clear()
    const paths = Array.from({ length: 1000 }, (_, i) =>
      Path.circle({ center: [i, i], radius: 40, fillColor: 'red' })
    )
    const patchSync = attachSync()
    const { scene } = patchSync.sync(paper.project, 1)
    renderer1.uploadScene(scene)
    const sent = cloneSceneBuffers(scene)
    const patchItems = items => {
      for (const item of items) {
        item.fillColor = 'green'
        item.translate([5, 0])
      }
      const { patches } = patchSync.sync(paper.project, 1)
      mock1.writes.length = 0
      renderer1.patchScene(patches)
      applyScenePatches(sent, patches)
      // Each write has the current values of its part of one of the buffers:
      for (const [, offset, words, start, length] of mock1.writes) {
        equals(offset, start * 4, 'offset')
        const values = String(words.slice(start, start + length))
        equals(
          Object.values(sent).some(
            buffer => String(buffer.slice(start, start + length)) === values
          ),
          true,
          'sends the changed values'
        )
      }
      const buffers = new Set(mock1.writes.map(([buffer]) => buffer)).size
      return { patches: patches.length, buffers, writes: mock1.writes.length }
    }
    const all = patchItems(paths)
    equals(all.patches > 1000, true, 'every item changes by itself')
    equals(all.writes, all.buffers, 'sends each buffer once')
    const ends = patchItems([paths.at(-1), paths[0]])
    equals(ends.writes, ends.buffers * 2, 'sends both ends by themselves')
    renderer1.destroy()

    // 1b. Without bgra8unorm-storage: falls back to rgba8unorm swapchain:
    const mockFallbackFmt = createMockGpu(64 * 1024 * 1024, [], false)
    setMockGpu(mockFallbackFmt.gpu)
    const rendererFmt = new WebGpuPipeline()
    await rendererFmt.init(mockFallbackFmt.makeCanvas(), 256, 256)
    equals(
      mockFallbackFmt.configs[0].format,
      'rgba8unorm',
      'configures rgba8unorm when bgra8unorm-storage is unavailable'
    )
    rendererFmt.destroy()

    // 1c. Storage swapchain validation error rejects init() and destroys
    // device:
    const mockValErr = createMockGpu(64 * 1024 * 1024, [], true, {
      message: 'STORAGE_BINDING unsupported'
    })
    setMockGpu(mockValErr.gpu)
    const rendererValErr = new WebGpuPipeline()
    let valRejected = false
    try {
      await rendererValErr.init(mockValErr.makeCanvas(), 256, 256)
    } catch {
      valRejected = true
    }
    equals(
      valRejected,
      true,
      'storage swapchain validation error rejects init() for Canvas 2D fallback'
    )
    equals(
      mockValErr.isDestroyed(),
      true,
      'destroys device on storage swapchain validation error'
    )

    // 2. Tiny device limit: falls back before submitting any partial frame:
    const log2 = []
    const mock2 = createMockGpu(256, log2)
    setMockGpu(mock2.gpu)
    const renderer2 = new WebGpuPipeline()
    let lost2 = 0
    await renderer2.init(mock2.makeCanvas(), 256, 256, () => {
      lost2++
    })
    renderer2.uploadScene(delta.scene)
    renderer2.render([1, 0, 0, 1, 0, 0], 1)
    equals(log2.length, 0, 'no partial frame submitted above device limit')
    equals(lost2, 1, 'triggers fallback callback above device limit')
    equals(mock2.isDestroyed(), true, 'destroys device on fallback')

    // 3. WebGpuRenderer draws overlay synchronously in same update as submit:
    const log3 = []
    const mock3 = createMockGpu(64 * 1024 * 1024, log3)
    setMockGpu(mock3.gpu)
    const canvasEl = paper.document.createElement('canvas')
    canvasEl.width = 256
    canvasEl.height = 256
    const origGetContext = canvasEl.getContext.bind(canvasEl)
    canvasEl.getContext = (id, opts) =>
      id === 'webgpu'
        ? {
            configure() {},
            getCurrentTexture: () => ({ createView: () => ({}) })
          }
        : origGetContext(id, opts)
    const renderer = new WebGpuRenderer(paper.view, canvasEl)
    await renderer.ready
    paper.project.clear()
    const item = Path.rectangle({
      point: [10, 10],
      size: [50, 50],
      fillColor: 'blue'
    })
    const other = Path.circle({ center: [90, 90], radius: 9, fillColor: 'red' })
    item.onDraw = event => {
      log3.push('onDraw')
      // What handlers change shows in the same frame:
      other.fillColor = 'green'
      event.preventDefault()
    }
    // The only way to tell how often the scene is packed:
    const packed = []
    const upload = WebGpuPipeline.prototype.uploadScene
    WebGpuPipeline.prototype.uploadScene = function (scene) {
      packed.push(scene.itemCount)
      return upload.call(this, scene)
    }
    onTestFinished(() => {
      WebGpuPipeline.prototype.uploadScene = upload
    })
    const syncScene = SceneSync.prototype.sync
    let syncs = 0
    SceneSync.prototype.sync = function (...args) {
      syncs++
      return syncScene.apply(this, args)
    }
    onTestFinished(() => {
      SceneSync.prototype.sync = syncScene
    })
    log3.length = 0
    renderer.update(paper.project, true)
    equals(
      log3,
      ['onDraw', 'submit'],
      'overlay onDraw runs synchronously in the same update() as GPU submit'
    )
    equals(packed, [1], 'packed once, without the replaced item')
    equals(syncs, 1, 'synced once')
    await renderer.flush()
    // Selection-only update redraws overlay without re-rendering GPU:
    log3.length = 0
    item.selected = true
    renderer.update(paper.project, false)
    equals(
      log3,
      ['onDraw'],
      'selection-only update skips GPU render when scene and view are unchanged'
    )
    // View pan triggers GPU render even though SceneSync delta is 'none':
    log3.length = 0
    paper.view.translate([20, 0])
    renderer.update(paper.project, false)
    equals(
      log3,
      ['onDraw', 'submit'],
      'view pan triggers GPU submit via SceneSync.viewChanged'
    )
    await renderer.flush()
    renderer.remove()
  })

  test('WebGpuRenderer paces in-flight frames and defers rendering until init finishes at the view size', async () => {
    const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    const origBufUsage = Object.getOwnPropertyDescriptor(
      globalThis,
      'GPUBufferUsage'
    )
    const origTexUsage = Object.getOwnPropertyDescriptor(
      globalThis,
      'GPUTextureUsage'
    )
    if (!globalThis.GPUBufferUsage) {
      globalThis.GPUBufferUsage = {
        MAP_READ: 0x01,
        COPY_DST: 0x08,
        UNIFORM: 0x40,
        STORAGE: 0x80
      }
    }
    if (!globalThis.GPUTextureUsage) {
      globalThis.GPUTextureUsage = {
        COPY_DST: 0x02,
        TEXTURE_BINDING: 0x04,
        STORAGE_BINDING: 0x08,
        RENDER_ATTACHMENT: 0x10
      }
    }
    onTestFinished(() => {
      if (origNav) {
        Object.defineProperty(globalThis, 'navigator', origNav)
      } else {
        delete globalThis.navigator
      }
      if (origBufUsage) {
        Object.defineProperty(globalThis, 'GPUBufferUsage', origBufUsage)
      } else {
        delete globalThis.GPUBufferUsage
      }
      if (origTexUsage) {
        Object.defineProperty(globalThis, 'GPUTextureUsage', origTexUsage)
      } else {
        delete globalThis.GPUTextureUsage
      }
    })

    let resolveProbe
    let probeStarted
    const probeReady = new Promise(resolve => {
      probeStarted = resolve
    })
    const workDoneQueue = []
    let checks = 0
    let submits = 0
    const fineDispatches = []
    const copiedRows = []
    const flushMicrotasks = async () => {
      for (let i = 0; i < 6; i++) {
        await Promise.resolve()
      }
    }

    const mockDevice = {
      queue: {
        writeBuffer() {},
        submit({ length }) {
          if (length) {
            submits++
          } else {
            checks++
          }
        },
        copyExternalImageToTexture(source, destination, [, height]) {
          copiedRows.push([destination.origin?.[1] ?? 0, height])
        },
        onSubmittedWorkDone() {
          return new Promise(resolve => {
            workDoneQueue.push(resolve)
          })
        }
      },
      lost: new Promise(() => {}),
      pushErrorScope() {},
      popErrorScope() {
        probeStarted()
        return new Promise(resolve => {
          resolveProbe = () => resolve(null)
        })
      },
      createBuffer: () => ({ destroy() {} }),
      createTexture: () => ({ createView: () => ({}), destroy() {} }),
      createSampler: () => ({}),
      createShaderModule: () => ({}),
      createComputePipeline: () => ({ getBindGroupLayout: () => ({}) }),
      createBindGroup: () => ({}),
      createCommandEncoder: () => ({
        clearBuffer() {},
        beginComputePass: () => ({
          setPipeline() {},
          setBindGroup() {},
          dispatchWorkgroups(x, y) {
            if (y !== undefined) {
              fineDispatches.push([x, y])
            }
          },
          end() {}
        }),
        beginRenderPass: () => ({ end() {} }),
        finish: () => ({})
      }),
      destroy() {}
    }

    Object.defineProperty(globalThis, 'navigator', {
      value: {
        gpu: {
          getPreferredCanvasFormat: () => 'bgra8unorm',
          requestAdapter: async () => ({
            features: new Set(['bgra8unorm-storage']),
            limits: {
              maxStorageBufferBindingSize: 64 * 1024 * 1024,
              maxBufferSize: 64 * 1024 * 1024,
              maxTextureDimension2D: 4096
            },
            requestDevice: async () => mockDevice
          })
        }
      },
      configurable: true
    })

    paper.project.clear()
    Path.rectangle({
      point: [10, 10],
      size: [50, 50],
      fillColor: 'red'
    })

    // Start with default 300x150 canvas before view sizing, then resize while
    // init() awaits popErrorScope():
    const canvasEl = paper.document.createElement('canvas')
    canvasEl.width = 300
    canvasEl.height = 150
    const origGetContext = canvasEl.getContext.bind(canvasEl)
    canvasEl.getContext = (id, opts) =>
      id === 'webgpu'
        ? {
            configure() {},
            getCurrentTexture: () => ({ createView: () => ({}) })
          }
        : origGetContext(id, opts)

    const renderer = new WebGpuRenderer(paper.view, canvasEl)
    onTestFinished(() => renderer.remove())

    // Simulate View sizing the canvas before the swapchain probe resolves:
    paper.view._viewSize = new paper.Size(800, 600)
    paper.view._pixelRatio = 1
    renderer.resize(800, 600, 1)

    await probeReady
    equals(
      renderer.update(paper.project, true),
      false,
      'update() while init awaits popErrorScope() does not render'
    )
    equals(submits, 0, 'no GPU submit before init finishes')

    // Finish init(): first frame renders at the resized 800x600 tile grid:
    resolveProbe()
    await renderer.ready
    equals(submits, 1, 'initial frame submits once after init finishes')
    equals(
      fineDispatches.at(-1),
      [Math.ceil(800 / 16), Math.ceil(600 / 16)],
      'first render uses the view size rather than the 300x150 default'
    )

    // Keep browsers from requesting refreshes, so that finished frames draw
    // what came in the meantime:
    paper.view.autoUpdate = false

    // Frame pacing: a second frame submits while frame 1 is in flight, so slow
    // frames don't skip refreshes, but further updates wait:
    paper.view.translate([10, 0])
    equals(
      renderer.update(paper.project, false),
      true,
      'second update submits while one frame is in flight'
    )
    for (const name of ['third', 'fourth']) {
      paper.view.translate([10, 0])
      equals(
        renderer.update(paper.project, false),
        false,
        `${name} update waits while two frames are in flight`
      )
    }
    equals(submits, 2, 'at most two frames are in flight')
    equals(checks, 2, 'waiting updates make the browser look for finished ones')
    equals(paper.view._needsUpdate, true, 'view stays dirty while deferred')

    // Completing frame 1 submits exactly one catch-up frame:
    workDoneQueue.shift()()
    await flushMicrotasks()
    equals(
      submits,
      3,
      'renders once automatically after onSubmittedWorkDone resolves'
    )
    equals(paper.view._needsUpdate, false, 'view is clean after catch-up frame')

    // Completing the others with no new changes submits nothing more:
    workDoneQueue.shift()()
    workDoneQueue.shift()()
    await flushMicrotasks()
    equals(submits, 3, 'no extra submit once idle')

    // Finished frames leave changes to the next refresh if it is requested:
    for (let i = 0; i < 3; i++) {
      paper.view.translate([10, 0])
      renderer.update(paper.project, false)
    }
    equals(submits, 5, 'two more frames are in flight')
    // Node.js has no display, so simulate the request:
    Object.assign(paper.view, { _autoUpdate: true, _requested: true })
    workDoneQueue.shift()()
    await flushMicrotasks()
    equals(submits, 5, 'finished frame draws nothing by itself')
    equals(renderer.update(paper.project, false), true, 'refresh draws')

    // Text that is drawn again for a new zoom is sent with one refresh at a
    // time, and not by finished frames as well:
    const finishFrames = async () => {
      while (workDoneQueue.length) {
        workDoneQueue.shift()()
        await flushMicrotasks()
      }
    }
    const { view } = paper
    const requestUpdate = vi
      .spyOn(view, 'requestUpdate')
      .mockImplementation(() => {
        view._requested = true
      })
    const refresh = () => {
      view._requested = false
      renderer.update(paper.project, false)
    }
    const zoomTo = async zoom => {
      view.zoom = zoom
      copiedRows.length = submits = 0
      refresh()
      await finishFrames()
    }
    for (const y of [-200, 0, 200]) {
      new PointText({
        point: view.center.add(-200, y),
        content: 'A line of text',
        fontSize: 200
      })
    }
    renderer.invalidate()
    refresh()
    await finishFrames()
    await zoomTo(3)
    equals(copiedRows.length, 1, 'coarse text is sent')
    equals(submits, 1, 'finished frame sends and draws nothing by itself')
    copiedRows.length = submits = 0
    equals(view._requested, true, 'the next refresh is requested')
    while (view._needsUpdate && copiedRows.length < 100) {
      refresh()
      await finishFrames()
    }
    equals(copiedRows.length > 2, true, 'sent over several refreshes')
    equals(submits, copiedRows.length, 'one drawing for each')
    equals(
      copiedRows.every(
        ([y], i) => !i || y === copiedRows[i - 1][0] + copiedRows[i - 1][1]
      ),
      true,
      'without gaps'
    )

    // Zooming on while the text is sent and then stopping draws it once more:
    await zoomTo(4.5)
    equals(copiedRows.length, 0, 'nothing is sent while zooming fast')
    equals(view._needsUpdate, true, 'but once the view rests')
    refresh()
    await finishFrames()
    equals(copiedRows.length, 1)
    view.zoom = 12
    while (view._needsUpdate && copiedRows.length < 100) {
      refresh()
      await finishFrames()
    }
    equals(
      copiedRows.filter(([y]) => !y).length,
      2,
      'text is sent again for the last zoom'
    )

    // Coarse text gets sharp without any further change of the view:
    await zoomTo(3)
    copiedRows.length = submits = 0
    let refreshes = 0
    while (view._needsUpdate && refreshes++ < 100) {
      refresh()
      await finishFrames()
    }
    equals(copiedRows.filter(([y]) => !y).length, 1, 'text is sent once more')
    equals(refreshes < 100, true, 'then the view rests')
    equals(submits, copiedRows.length, 'waiting draws nothing')

    // Views that stop updating by themselves get the rest at once:
    await zoomTo(1)
    await zoomTo(3)
    equals(view._needsUpdate, true)
    view.autoUpdate = false
    renderer.update(paper.project, false)
    equals(copiedRows.at(-1)[0], 0, 'all of the text is sent')
    equals(view._needsUpdate, false)
    await finishFrames()
    await zoomTo(4.5)
    equals(copiedRows.length, 1, 'updates by hand send all text at once')
    equals(view._needsUpdate, false)
    requestUpdate.mockRestore()
  })

  test('SceneSync encodes sub-pixel dot metrics, excludes non-solid draws, and caps crowded tiles without fallback', async () => {
    const sync = attachSync()
    // 1. Plain solid Path (fill + stroke), Shape, and CompoundPath are
    // dot-eligible; non-solid / clipped / isolated / shadowed / dashed /
    // effect / text draws stay on the normal path:
    const solidRect = Path.rectangle({
      point: [10, 20],
      size: [20, 10],
      fillColor: 'red',
      strokeColor: 'blue',
      strokeWidth: 2
    })
    const nonScalingStroke = Path.rectangle({
      point: [50, 20],
      size: [10, 10],
      strokeColor: 'black',
      strokeWidth: 2,
      strokeScaling: false
    })
    const thinNonScaling = Path.rectangle({
      point: [80, 20],
      size: [10, 10],
      strokeColor: 'black',
      strokeWidth: 0.25,
      strokeScaling: false
    })
    const circleShape = Shape.circle({
      center: [120, 30],
      radius: 5,
      fillColor: 'green',
      opacity: 0.5
    })
    const gradPath = Path.circle({
      center: [160, 30],
      radius: 5,
      fillColor: {
        gradient: { stops: ['red', 'yellow'] },
        origin: [155, 25],
        destination: [165, 35]
      }
    })
    const shadowPath = Path.circle({
      center: [180, 30],
      radius: 5,
      fillColor: 'orange',
      shadowColor: 'black',
      shadowBlur: 2,
      shadowOffset: [1, 1]
    })
    const dashedPath = Path.circle({
      center: [200, 30],
      radius: 5,
      strokeColor: 'black',
      strokeWidth: 1,
      dashArray: [2, 2]
    })
    const blendPath = Path.circle({
      center: [220, 30],
      radius: 5,
      fillColor: 'purple',
      blendMode: 'multiply'
    })
    const isolatedGroup = new Group({
      opacity: 0.5,
      children: [
        Path.circle({ center: [240, 30], radius: 5, fillColor: 'cyan' })
      ]
    })
    const clippedGroup = new Group([
      Path.circle({ center: [260, 30], radius: 6, clipMask: true }),
      Path.rectangle({ point: [255, 25], size: [10, 10], fillColor: 'pink' })
    ])
    const effectPath = Path.circle({
      center: [280, 30],
      radius: 5,
      fillColor: 'navy'
    })
    effectPath.addEffect({ type: 'offset', parameters: { distance: 2 } })
    const textItem = new paper.PointText({
      point: [10, 80],
      content: 'Hi',
      fillColor: 'black'
    })

    const d1 = sync.sync(paper.project, 1, null, paper.view.matrix)
    equals(d1.kind, 'full')
    const paintU = new Uint32Array(d1.scene.paints)
    const paintF = new Float32Array(d1.scene.paints)

    // First 4 items are solidRect, nonScalingStroke, thinNonScaling,
    // circleShape -> all must have PAINT_AS_DOT:
    for (let i = 0; i < 4; i++) {
      equals(
        !!(paintU[i * PAINT_STRIDE + 11] & PAINT_AS_DOT),
        true,
        `item ${i} is dot-eligible`
      )
    }
    // Check encoded local fill area, path length, and bounds for solidRect:
    equals(paintF[14], 200, 'solidRect local fillArea = 20 * 10')
    equals(paintF[15], 60, 'solidRect local pathLength = 2 * (20 + 10)')
    equals(paintF[16], 20, 'solidRect local cx')
    equals(paintF[17], 25, 'solidRect local cy')
    equals(paintF[18], 10, 'solidRect local hx')
    equals(paintF[19], 5, 'solidRect local hy')

    // All remaining items (gradient, shadow, dashed, multiply blend, isolated
    // group, clip + clipped child, effect, text) must NOT have PAINT_AS_DOT:
    for (let i = 4; i < d1.scene.itemCount; i++) {
      equals(
        !!(paintU[i * PAINT_STRIDE + 11] & PAINT_AS_DOT),
        false,
        `non-solid/special item ${i} stays on normal path`
      )
    }

    // Evaluate dot threshold and coverage at zoom 1 vs zoom 0.02 (dpr 2):
    const atOne = evaluateDotItem(d1.scene, 0, [1, 0, 0, 1, 0, 0], 1)
    equals(atOne.isDot, false, '20x10 rect is not a dot at zoom 1')

    // At zoom = 0.02, pixelRatio = 2 -> viewScale = 0.04:
    // devW = (20 + 2) * 0.04 = 0.88 <= 1.0 -> dot!
    // fillArea = 200 * 0.0016 = 0.32, strokeArea = 60 * 2 * 0.0016 = 0.192
    // totalArea = 0.512, wFill = 200/320 = 0.625, wStroke = 120/320 = 0.375
    const farView = [0.02, 0, 0, 0.02, 40, 40]
    const dot0 = evaluateDotItem(d1.scene, 0, farView, 2)
    equals(dot0.isDot, true, 'solidRect becomes a dot at zoom 0.02 dpr 2')
    equals(Math.abs(dot0.coverage - 0.512) < 1e-4, true, 'dot coverage exact')
    equals(Math.abs(dot0.alpha - 0.512) < 1e-4, true, 'dot alpha exact')
    equals(
      Math.abs(dot0.rgb[0] - 0.625) < 1e-3 &&
      Math.abs(dot0.rgb[2] - 0.375) < 1e-3,
      true,
      'fill/stroke colors weighted by area share'
    )

    // Non-scaling 2px stroke at dpr 2 has 4px width > 2px -> NOT a dot:
    const dotNS = evaluateDotItem(d1.scene, 1, farView, 2)
    equals(
      dotNS.isDot,
      false,
      'non-scaling 2px stroke stays on normal path even at far zoom'
    )
    // A 2x2 solid square has area 4 > 1.5 -> stays on normal path despite
    // maxDim === 2:
    const atTwoPx = evaluateDotItem(d1.scene, 0, [0.1, 0, 0, 0.1, 0, 0], 1)
    equals(
      atTwoPx.isDot,
      false,
      'path with device area > 1.5 stays on normal path'
    )
    // Non-scaling 0.25px stroke at dpr 1 (0.25px + 10*0.02 = 0.45px <= 2px):
    // strokeArea = length(40) * scale1D(0.02) * strokeW(0.25) * dpr(1) = 0.2
    const dotThinNS = evaluateDotItem(d1.scene, 2, farView, 1)
    equals(dotThinNS.isDot, true, 'thin non-scaling stroke becomes a dot')
    equals(
      Math.abs(dotThinNS.coverage - 0.2) < 1e-4,
      true,
      'non-scaling stroke dot area scales length by zoom and width by dpr'
    )

    // Circle shape with opacity 0.5: area = PI*25 * 0.0016 = 0.12566
    const dotShape = evaluateDotItem(d1.scene, 3, farView, 2)
    equals(dotShape.isDot, true, 'Shape.circle becomes a dot')
    equals(
      Math.abs(dotShape.coverage - Math.PI * 25 * 0.0016) < 1e-4,
      true,
      'Shape.circle dot coverage exact'
    )
    equals(
      Math.abs(dotShape.alpha - dotShape.coverage * 0.5) < 1e-4,
      true,
      'Shape.circle opacity scales dot alpha'
    )

    // Patching geometry on solidRect updates its dot localBounds cleanly:
    solidRect.translate([50, 0])
    const dPatch = sync.sync(paper.project, 1, null, paper.view.matrix)
    applyDeltaAndAssertMatchesFull(
      d1.scene,
      dPatch,
      'GEOMETRY patch updates dot metrics in paints'
    )

    // Zooming 3000 tiny solid paths into one tile stays well under the work
    // budget (1 op/dot -> 3000 ops << MAX_WORK_PER_TILE) with NO repack:
    paper.project.clear()
    for (let i = 0; i < 3000; i++) {
      Path.circle({
        center: [20 + (i % 40) * 8, 20 + Math.floor(i / 40) * 8],
        radius: 4,
        fillColor: 'red',
        strokeColor: 'black',
        strokeWidth: 0.5,
        applyMatrix: false
      })
    }
    const dotSync = attachSync()
    const dDots = dotSync.sync(paper.project, 1, null, paper.view.matrix)
    equals(dDots.kind, 'full')
    paper.view.zoom = 0.005
    const dZoom = dotSync.sync(paper.project, 1, null, paper.view.matrix)
    equals(dZoom.kind, 'view', 'zooming to dot scale needs no scene repack')

    const dotBounds = computeSceneBufferBounds(
      dDots.scene,
      [0.005, 0, 0, 0.005, 20, 20],
      1,
      256,
      256
    )
    equals(dotBounds.dotCount, 3000, 'all 3000 paths become dots')
    equals(dotBounds.flatSegs, 0, 'dots skip flattening')
    equals(dotBounds.pathTiles, 0, 'dots allocate zero path tiles')
    equals(dotBounds.tiledSegs, 0, 'dots emit zero tiled segments')
    equals(dotBounds.maxTileWork, 3000, 'each dot costs 1 work unit')
    equals(dotBounds.tileCapped, false, '3000 dots stay under work budget')

    // Crowding non-dot paths into one tile past MAX_WORK_PER_TILE trips the
    // work safety cap, warns ONCE, and keeps the device alive:
    paper.project.clear()
    const starGrad = {
      gradient: { stops: ['red', 'blue'] },
      origin: [0, 0],
      destination: [10, 10]
    }
    for (let i = 0; i < 1400; i++) {
      Path.star({
        center: [8, 8],
        points: 5,
        radius1: 1,
        radius2: 2,
        fillColor: starGrad,
        strokeColor: 'black',
        strokeWidth: 0.5,
        applyMatrix: false
      })
    }
    const crowdSync = attachSync()
    const dCrowd = crowdSync.sync(paper.project, 1, null, paper.view.matrix)
    const bounds = computeSceneBufferBounds(
      dCrowd.scene,
      [1, 0, 0, 1, 0, 0],
      1,
      256,
      256
    )
    equals(bounds.dotCount, 0, 'gradient paths stay on normal path')
    equals(
      bounds.maxTileWork > MAX_WORK_PER_TILE,
      true,
      'crowded normal paths exceed MAX_WORK_PER_TILE'
    )
    equals(bounds.tileCapped, true, 'work cap reports tileCapped')

    // Mock WebGpuPipeline warns ONCE when tile cap trips and keeps the device
    // alive (never destroys or falls back for good):
    const submits = []
    let destroyed = false
    const mockDevice = {
      queue: {
        writeBuffer() {},
        submit() {
          submits.push('submit')
        },
        copyExternalImageToTexture() {},
        onSubmittedWorkDone: () => Promise.resolve()
      },
      lost: new Promise(() => {}),
      pushErrorScope() {},
      popErrorScope: async () => null,
      createBuffer: () => ({ destroy() {} }),
      createTexture: () => ({ createView: () => ({}), destroy() {} }),
      createSampler: () => ({}),
      createShaderModule: () => ({}),
      createComputePipeline: () => ({ getBindGroupLayout: () => ({}) }),
      createBindGroup: () => ({}),
      createCommandEncoder: () => ({
        clearBuffer() {},
        beginComputePass: () => ({
          setPipeline() {},
          setBindGroup() {},
          dispatchWorkgroups() {},
          end() {}
        }),
        beginRenderPass: () => ({ end() {} }),
        finish: () => ({})
      }),
      destroy() {
        destroyed = true
      }
    }
    const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    const origBufUsage = Object.getOwnPropertyDescriptor(
      globalThis,
      'GPUBufferUsage'
    )
    const origTexUsage = Object.getOwnPropertyDescriptor(
      globalThis,
      'GPUTextureUsage'
    )
    if (!globalThis.GPUBufferUsage) {
      globalThis.GPUBufferUsage = {
        MAP_READ: 0x01,
        COPY_DST: 0x08,
        UNIFORM: 0x40,
        STORAGE: 0x80
      }
    }
    if (!globalThis.GPUTextureUsage) {
      globalThis.GPUTextureUsage = {
        COPY_DST: 0x02,
        TEXTURE_BINDING: 0x04,
        STORAGE_BINDING: 0x08,
        RENDER_ATTACHMENT: 0x10
      }
    }
    const origWarn = console.warn
    const warnings = []
    console.warn = (...args) => warnings.push(args.join(' '))
    Object.defineProperty(globalThis, 'navigator', {
      value: {
        gpu: {
          getPreferredCanvasFormat: () => 'bgra8unorm',
          requestAdapter: async () => ({
            features: new Set(['bgra8unorm-storage']),
            limits: {
              maxStorageBufferBindingSize: 64 * 1024 * 1024,
              maxBufferSize: 64 * 1024 * 1024,
              maxTextureDimension2D: 4096
            },
            requestDevice: async () => mockDevice
          })
        }
      },
      configurable: true
    })
    onTestFinished(() => {
      console.warn = origWarn
      if (origNav) {
        Object.defineProperty(globalThis, 'navigator', origNav)
      } else {
        delete globalThis.navigator
      }
      if (origBufUsage) {
        Object.defineProperty(globalThis, 'GPUBufferUsage', origBufUsage)
      } else {
        delete globalThis.GPUBufferUsage
      }
      if (origTexUsage) {
        Object.defineProperty(globalThis, 'GPUTextureUsage', origTexUsage)
      } else {
        delete globalThis.GPUTextureUsage
      }
    })
    const renderer = new WebGpuPipeline()
    let lost = 0
    await renderer.init(
      {
        width: 256,
        height: 256,
        getContext: id =>
          id === 'webgpu'
            ? {
                configure() {},
                getCurrentTexture: () => ({ createView: () => ({}) })
              }
            : null
      },
      256,
      256,
      () => {
        lost++
      }
    )
    renderer.uploadScene(dCrowd.scene)
    renderer.render([1, 0, 0, 1, 0, 0], 1)
    renderer.render([1, 0, 0, 1, 0, 0], 1)
    equals(warnings.length, 1, 'logs per-tile cap warning exactly once')
    equals(submits.length, 2, 'submits both frames past tile cap')
    equals(lost, 0, 'does not trigger fallback callback')
    equals(destroyed, false, 'does not destroy GPU device')
    equals(renderer.isReady, true, 'renderer remains ready after tile cap')
    renderer.destroy()

    equals(
      !!(
        nonScalingStroke &&
        thinNonScaling &&
        circleShape &&
        gradPath &&
        shadowPath &&
        dashedPath &&
        blendPath &&
        isolatedGroup &&
        clippedGroup &&
        textItem
      ),
      true
    )
  })

  vitestTest('WebGPU outlines and round joins match Canvas 2D', async ctx => {
    const adapter = await globalThis.navigator?.gpu?.requestAdapter()
    if (!adapter) {
      ctx.skip('No WebGPU adapter available')
      return
    }
    use(webGpuRenderer)

    const size = 256
    const createProject = async renderer => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const project = new Project(canvas, { renderer })
      onTestFinished(() => project.remove())
      await project.view._renderer.ready
      equals(project.view.renderer, renderer)
      return project
    }
    const projects = [
      await createProject('canvas'),
      await createProject('webgpu')
    ]
    const render = async (project, paths, scale) => {
      const { view } = project
      await view._renderer.flush?.()
      project.activate()
      project.clear()
      for (const props of paths) {
        new Path(props)
      }
      view.matrix = new paper.Matrix(scale, 0, 0, scale, 0, 0)
      view.update(true)
      const copy = document.createElement('canvas')
      copy.width = copy.height = size
      const context = copy.getContext('2d')
      context.drawImage(view.element, 0, 0, size, size)
      return context.getImageData(0, 0, size, size).data
    }
    const compare = async (message, paths, scale = 1) => {
      const [expected, actual] = [
        await render(projects[0], paths, scale),
        await render(projects[1], paths, scale)
      ]
      let count = 0
      for (let i = 3; i < expected.length; i += 4) {
        if (Math.abs(expected[i] - actual[i]) > 100) {
          count++
        }
      }
      equals(
        expected.some(value => value > 0),
        true,
        `${message} are visible`
      )
      // Single antialiased pixels may differ:
      equals(count < 16, true, `${message} (${count} pixels differ)`)
    }

    const stroke = { strokeColor: 'black', strokeWidth: 2 }
    const corners = [
      [4, 4],
      [16, 4],
      [16, 16],
      [4, 16]
    ]
    for (const segments of [corners, corners.toReversed()]) {
      await compare(
        'round joins of axis-aligned lines',
        [{ ...stroke, segments, closed: true, strokeJoin: 'round' }],
        12
      )
    }
    await compare(
      'wide round joins of sharp corners',
      [
        {
          ...stroke,
          segments: [
            [4, 6],
            [12, 10],
            [4, 14]
          ],
          strokeWidth: 6,
          strokeJoin: 'round'
        }
      ],
      12
    )

    const thick = { strokeColor: 'black', strokeWidth: 90 }
    for (const dashArray of [[], [70, 110]]) {
      const kind = dashArray.length ? 'dashed' : 'solid'
      await compare(`round caps of thick ${kind} strokes`, [
        {
          ...thick,
          segments: [
            [70, 128],
            [186, 128]
          ],
          strokeCap: 'round',
          dashArray
        }
      ])
    }
    for (const dashArray of [[], [2000, 10]]) {
      const kind = dashArray.length ? 'dashed' : 'solid'
      // Bent to either side, as only the outer one is round:
      for (const [name, y, sign] of [
        ['up', 220, -1],
        ['down', 36, 1]
      ]) {
        await compare(`thick ${kind} strokes on tight bends ${name}`, [
          {
            ...thick,
            strokeWidth: 60,
            segments: [
              [[40, y], null, [30, sign * 44]],
              [[128, y + sign * 130], [-4, 0], [4, 0]],
              [[216, y], [-30, sign * 44], null]
            ],
            dashArray
          }
        ])
      }
    }

    // Tiles measure 16 px, and errors on their edges fill them to the right:
    for (const strokeJoin of ['miter', 'round', 'bevel']) {
      await compare(`almost smooth ${strokeJoin} joins on the edge of a tile`, [
        {
          ...stroke,
          segments: [
            [20, 24],
            [20, 64],
            [20.02, 104],
            [100, 104]
          ],
          strokeJoin
        }
      ])
    }
    let seed = 5
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const triangles = []
    for (let x = 16; x < size; x += 16) {
      for (let y = 0; y < size; y += 16) {
        triangles.push({
          segments: [
            [x - 3 - random() * 8, y + random() * 4],
            [x, y + 5 + random() * 4],
            [x - 3 - random() * 8, y + 10 + random() * 4]
          ],
          closed: true,
          fillColor: 'black'
        })
      }
    }
    await compare('fills with points on the edges of tiles', triangles)
  })

  vitestTest(
    'WebGPU far-zoom sub-pixel dots match Canvas 2D within tolerance',
    async ctx => {
      if (typeof navigator === 'undefined' || !navigator.gpu) {
        ctx.skip('WebGPU unavailable in this environment')
        return
      }
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) {
        ctx.skip('No WebGPU adapter available')
        return
      }
      use(webGpuRenderer)

      const size = 128
      const buildScene = project => {
        project.activate()
        let seed = 7
        const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
        for (let i = 0; i < 120; i++) {
          const cx = 400 + rand() * 3200
          const cy = 400 + rand() * 3200
          const r = 6 + rand() * 14
          const path =
            i % 2 === 0
              ? Path.circle({ center: [cx, cy], radius: r })
              : Path.star({
                  center: [cx, cy],
                  points: 5,
                  radius1: r * 0.5,
                  radius2: r
                })
          path.fillColor = new Color({
            hue: (i * 29) % 360,
            saturation: 0.8,
            brightness: 0.9
          })
          path.strokeColor = 'black'
          path.strokeWidth = 0.5
          path.applyMatrix = false
        }
        project.view.matrix = new paper.Matrix(0.025, 0, 0, 0.025, 16, 16)
      }

      const canvas2d = document.createElement('canvas')
      canvas2d.width = size
      canvas2d.height = size
      // Rasterize in software, as Chrome's accelerated canvas covers sub-pixel
      // paths too coarsely to compare with:
      canvas2d.getContext('2d', { willReadFrequently: true })
      const canvasGpu = document.createElement('canvas')
      canvasGpu.width = size
      canvasGpu.height = size

      const proj2d = new Project(canvas2d, { renderer: 'canvas' })
      const projGpu = new Project(canvasGpu, { renderer: 'webgpu' })
      onTestFinished(() => {
        proj2d.remove()
        projGpu.remove()
      })

      await projGpu.view._renderer.ready
      equals(projGpu.view.renderer, 'webgpu', 'uses WebGPU renderer')

      buildScene(proj2d)
      buildScene(projGpu)
      proj2d.view.update(true)
      projGpu.view.update(true)
      await projGpu.view._renderer.flush()
      equals(
        projGpu.view.renderer,
        'webgpu',
        'stays on WebGPU after far-zoom draw'
      )

      const w = canvas2d.width
      const h = canvas2d.height
      const readCanvas = src => {
        const tmp = document.createElement('canvas')
        tmp.width = w
        tmp.height = h
        const ctx2d = tmp.getContext('2d')
        ctx2d.drawImage(src, 0, 0, w, h)
        return ctx2d.getImageData(0, 0, w, h).data
      }

      const d2d = readCanvas(canvas2d)
      const dgpu = readCanvas(canvasGpu)

      // Compare total color/alpha energy and blurred 3x3 neighborhood error
      // (sub-pixel centers can shift by 0..1 px between analytic AA and dot
      // snapping, while total energy and local color must agree closely):
      let sumA2d = 0
      let sumAGpu = 0
      let sumR2d = 0
      let sumRGpu = 0
      let sumG2d = 0
      let sumGGpu = 0
      let sumB2d = 0
      let sumBGpu = 0
      for (let i = 0; i < d2d.length; i += 4) {
        const a1 = d2d[i + 3] / 255
        const a2 = dgpu[i + 3] / 255
        sumA2d += a1
        sumAGpu += a2
        sumR2d += d2d[i] / 255 * a1
        sumRGpu += dgpu[i] / 255 * a2
        sumG2d += d2d[i + 1] / 255 * a1
        sumGGpu += dgpu[i + 1] / 255 * a2
        sumB2d += d2d[i + 2] / 255 * a1
        sumBGpu += dgpu[i + 2] / 255 * a2
      }
      equals(sumA2d > 5, true, 'Canvas 2D rendered visible far-zoom scene')
      equals(sumAGpu > 5, true, 'WebGPU rendered visible far-zoom dots')
      const relErr = (a, b) => Math.abs(a - b) / Math.max(a, b, 1)
      equals(
        relErr(sumA2d, sumAGpu) < 0.2,
        true,
        `alpha energy matches within 20% (2D=${sumA2d.toFixed(1)}, GPU=${
          sumAGpu.toFixed(1)
        })`
      )
      equals(
        relErr(sumR2d, sumRGpu) < 0.25 &&
        relErr(sumG2d, sumGGpu) < 0.25 &&
        relErr(sumB2d, sumBGpu) < 0.25,
        true,
        'RGB color energy matches within 25%'
      )

      // 3x3 box-filtered RMSE across all pixels:
      const box3 = (data, x, y, c) => {
        let s = 0
        let n = 0
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy
          if (yy < 0 || yy >= h) {
            continue
          }
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx
            if (xx < 0 || xx >= w) {
              continue
            }
            const o = (yy * w + xx) * 4
            s +=
              c === 3
                ? data[o + 3] / 255
                : data[o + c] / 255 * (data[o + 3] / 255)
            n++
          }
        }
        return s / n
      }
      let sqErr = 0
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          for (let c = 0; c < 4; c++) {
            const diff = box3(d2d, x, y, c) - box3(dgpu, x, y, c)
            sqErr += diff * diff
          }
        }
      }
      const rmse = Math.sqrt(sqErr / (w * h * 4))
      equals(
        rmse < 0.04,
        true,
        `3x3 filtered RMSE < 0.04 (got ${rmse.toFixed(4)})`
      )
    }
  )

  vitestTest('WebGPU renders a first item outside the view', async ctx => {
    const adapter = await globalThis.navigator?.gpu?.requestAdapter()
    if (!adapter) {
      ctx.skip('No WebGPU adapter available')
      return
    }
    use(webGpuRenderer)

    const canvas = document.createElement('canvas')
    const project = new Project(canvas, { renderer: 'webgpu' })
    onTestFinished(() => project.remove())
    const { view } = project
    // Wait for the empty first frame, so that update() renders right away:
    await view._renderer.flush()
    Path.circle({ center: [5000, 5000], radius: 50, fillColor: 'red' })
    equals(view.update(true), true)
    equals(view.renderer, 'webgpu')
  })

  vitestTest('WebGPU frees what a heavy scene needed', async ctx => {
    const adapter = await globalThis.navigator?.gpu?.requestAdapter()
    if (!adapter) {
      ctx.skip('No WebGPU adapter available')
      return
    }
    use(webGpuRenderer)

    const createTexture = vi.spyOn(GPUDevice.prototype, 'createTexture')
    const dispatch = vi.spyOn(
      GPUComputePassEncoder.prototype,
      'dispatchWorkgroups'
    )
    onTestFinished(() => {
      createTexture.mockRestore()
      dispatch.mockRestore()
    })
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const project = new Project(canvas, { renderer: 'webgpu' })
    onTestFinished(() => project.remove())
    const { view } = project
    await view._renderer.flush()
    // Returns the most workgroups of a pass, and the size of the last atlas:
    const draw = async () => {
      dispatch.mockClear()
      view.update(true)
      await view._renderer.flush()
      return {
        groups: Math.max(...dispatch.mock.calls.map(([count]) => count)),
        width: createTexture.mock.calls.at(-1)[0].size[0]
      }
    }
    new PointText({ point: [10, 40], content: 'Text' })
    for (let i = 0; i < 2000; i++) {
      Path.circle({ center: [32, 32], radius: 5 + i % 20, strokeColor: 'red' })
    }
    const heavy = await draw()
    equals(heavy.groups > 50, true, `heavy scene, ${heavy.groups} groups`)
    equals(heavy.width > 1, true, 'atlas in use')
    project.clear()
    Path.circle({ center: [32, 32], radius: 20, fillColor: 'red' })
    const light = await draw()
    equals(light.groups < 20, true, `light scene, ${light.groups} groups`)
    equals(light.width, 1, 'atlas freed')
  })

  describe('outlined text updates', () => {
    beforeAll(async () => {
      use(fontkit)
      await fonts.add(textFontFamily, textFontUrl)
    })

    const createOutlinedText = props =>
      new PointText({
        point: [20, 60],
        fontFamily: textFontFamily,
        fontSize: 36,
        ...(
          props?.runs ? null : { content: 'Typo Avatar', fillColor: 'black' }
        ),
        ...props
      })

    const settleSync = sync => {
      let delta = sync.sync(paper.project, 1)
      for (
        let next = sync.sync(paper.project, 1);
        next.kind !== 'none';
        next = sync.sync(paper.project, 1)
      ) {
        delta = next
      }
      return delta
    }

    test('patches recolored solid text, multi-run text, and equal neighboring runs', () => {
      const sync = attachSync()
      const single = createOutlinedText({
        underline: true,
        strokeColor: 'navy'
      })
      const multi = createOutlinedText({
        point: [20, 120],
        runs: [
          { content: 'Hello ', fillColor: 'red' },
          { content: 'World', fillColor: 'blue' }
        ]
      })
      const equalRuns = createOutlinedText({
        point: [20, 180],
        runs: [
          { content: 'Typo ', fillColor: 'black' },
          { content: 'Avatar', fillColor: 'black' }
        ]
      })

      const init = sync.sync(paper.project, 1)
      equals(init.kind, 'full', 'initial pack')
      const buffers = cloneSceneBuffers(init.scene)

      single.fillColor = 'crimson'
      const dSingle = sync.sync(paper.project, 1)
      equals(dSingle.kind, 'patch', 'recoloring single-run text patches')
      applyScenePatches(buffers, dSingle.patches)
      assertBuffersMatchFull(buffers, 'single-run recolor')

      multi.runs[1].fillColor = 'green'
      const dMulti = sync.sync(paper.project, 1)
      equals(
        dMulti.kind,
        'patch',
        'recoloring one run of multi-run text patches'
      )
      applyScenePatches(buffers, dMulti.patches)
      assertBuffersMatchFull(buffers, 'multi-run recolor')

      equalRuns.getRange(0, 5).fillColor = 'orange'
      const dEqual = sync.sync(paper.project, 1)
      equals(dEqual.kind, 'patch', 'recoloring one of two equal runs patches')
      applyScenePatches(buffers, dEqual.patches)
      assertBuffersMatchFull(buffers, 'equal neighboring runs recolor')
    })

    test('falls back to full pack on split runs, decorations, and toggled fill', () => {
      const sync = attachSync()
      const text = createOutlinedText()
      equals(sync.sync(paper.project, 1).kind, 'full', 'initial')

      // Splitting a single run via getRange().fillColor must repack, both
      // through project invalidation and via the runCount guard on pure PAINT:
      text.getRange(0, 4).fillColor = 'red'
      equals(sync.sync(paper.project, 1).kind, 'full', 'split run repacks')
      const paintSync = new SceneSync()
      equals(paintSync.sync(paper.project, 1).kind, 'full', 'paintSync init')
      text.getRange(0, 2).fillColor = 'blue'
      paintSync.invalidate(text, ChangeFlag.PAINT)
      equals(
        paintSync.sync(paper.project, 1).kind,
        'full',
        'runCount guard catches PAINT-only split'
      )

      // Toggling underline on and off must repack:
      text.underline = true
      equals(sync.sync(paper.project, 1).kind, 'full', 'underline on repacks')
      text.underline = false
      equals(sync.sync(paper.project, 1).kind, 'full', 'underline off repacks')

      // Toggling strikethrough on and off must repack:
      text.strikethrough = true
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'strikethrough on repacks'
      )
      text.strikethrough = false
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'strikethrough off repacks'
      )

      // Toggling fill to null and back must repack:
      text.fillColor = null
      equals(sync.sync(paper.project, 1).kind, 'full', 'fill to null repacks')
      text.fillColor = 'teal'
      equals(sync.sync(paper.project, 1).kind, 'full', 'fill back repacks')
    })

    test('shares glyph curves for gradient text and matches path gradients', () => {
      const gradient = {
        gradient: { stops: ['red', 'blue'] },
        origin: [20, 40],
        destination: [180, 40]
      }
      const text = createOutlinedText({ content: 'a', fillColor: gradient })
      const single = new SceneSync().sync(paper.project, 1).scene
      equals(single.instanceCount > 0, true, 'uses glyph instances')
      equals(single.texCount, 0, 'no bitmap fallback')

      text.content = 'aaaaa'
      const repeated = new SceneSync().sync(paper.project, 1).scene
      equals(repeated.segs.length, single.segs.length, 'shared glyph segments')
      equals(repeated.cubicCount, single.cubicCount, 'shared glyph cubics')
      equals(
        repeated.instanceCount,
        single.instanceCount * 5,
        '5x glyph instances'
      )

      const textGrads = Array.from(new Float32Array(repeated.gradients))
      const textStops = Array.from(repeated.gradStops)
      text.remove()
      Path.rectangle({
        point: [20, 20],
        size: [160, 40],
        fillColor: gradient
      })
      const pathScene = new SceneSync().sync(paper.project, 1).scene
      equals(
        textGrads,
        Array.from(new Float32Array(pathScene.gradients)),
        'gradient matches path'
      )
      equals(
        textStops,
        Array.from(pathScene.gradStops),
        'gradient stops match path'
      )
    })

    test('patches outlined text inside a placed symbol when moved and recolored', () => {
      const sync = attachSync()
      const text = createOutlinedText({
        point: [0, 0],
        fillColor: undefined
      })
      const def = new SymbolDefinition(text)
      const placed = def.place([60, 80])
      placed.fillColor = 'red'
      const fixed = def.place([220, 80])
      fixed.fillColor = 'navy'

      const init = sync.sync(paper.project, 1)
      equals(init.kind, 'full', 'initial')
      const buffers = cloneSceneBuffers(init.scene)

      placed.translate([25, -10])
      const dMove = sync.sync(paper.project, 1)
      equals(dMove.kind, 'patch', 'moving symbol with text patches')
      applyScenePatches(buffers, dMove.patches)
      assertBuffersMatchFull(buffers, 'symbol text move')

      placed.fillColor = 'purple'
      const dColor = sync.sync(paper.project, 1)
      equals(dColor.kind, 'patch', 'recoloring symbol with text patches')
      applyScenePatches(buffers, dColor.patches)
      assertBuffersMatchFull(buffers, 'symbol text recolor')
    })

    test('repacks path-outlined text, empty AreaText gaining text, and patches underlined stroked text moves', () => {
      // 1. Aligned-stroke text without stroke uses createOutlinePath() and
      // must repack on recolor and underline toggle (also inside symbols):
      const sync1 = attachSync()
      const aligned = createOutlinedText({
        strokeAlignment: 'outside',
        underline: true
      })
      const symAligned = new SymbolDefinition(
        createOutlinedText({
          point: [0, 0],
          strokeAlignment: 'outside',
          fillColor: undefined
        })
      ).place([20, 140])
      symAligned.fillColor = 'green'
      settleSync(sync1)

      aligned.fillColor = 'red'
      equals(
        sync1.sync(paper.project, 1).kind,
        'full',
        'path-outlined text recolor repacks'
      )
      settleSync(sync1)
      aligned.underline = false
      equals(
        sync1.sync(paper.project, 1).kind,
        'full',
        'path-outlined text underline toggle repacks'
      )
      settleSync(sync1)
      symAligned.fillColor = 'blue'
      equals(
        sync1.sync(paper.project, 1).kind,
        'full',
        'path-outlined symbol text recolor repacks'
      )
      aligned.remove()
      symAligned.remove()

      // 2. Empty AreaText whose text appears after reducing inset must repack:
      const sync2 = attachSync()
      const area = new AreaText({
        textPath: Path.rectangle({ point: [20, 20], size: [120, 60] }),
        content: 'Hi',
        fontFamily: textFontFamily,
        fontSize: 24,
        fillColor: 'black',
        inset: 40
      })
      equals(area._getOutlines().length, 0, 'initially empty')
      const emptyInit = settleSync(sync2)
      equals(emptyInit.scene.itemCount, 0, 'no items packed while empty')
      area.inset = 0
      equals(
        area._getOutlines().length > 0,
        true,
        'outlines appear after inset'
      )
      const afterInset = sync2.sync(paper.project, 1)
      equals(afterInset.kind, 'full', 'AreaText inset edit repacks')
      equals(afterInset.scene.itemCount > 0, true, 'text items now packed')
      area.remove()

      // 3. Underlined stroked text without fill patches on move, repacks when
      // a fill is added:
      const sync3 = attachSync()
      const stroked = createOutlinedText({
        fillColor: null,
        strokeColor: 'red',
        underline: true
      })
      const init = sync3.sync(paper.project, 1)
      equals(init.kind, 'full', 'initial stroked underlined')
      const buffers = cloneSceneBuffers(init.scene)
      stroked.translate([15, 5])
      const moved = sync3.sync(paper.project, 1)
      equals(moved.kind, 'patch', 'moving stroked underlined text patches')
      applyScenePatches(buffers, moved.patches)
      assertBuffersMatchFull(buffers, 'stroked underlined text move')
      stroked.fillColor = 'blue'
      equals(
        sync3.sync(paper.project, 1).kind,
        'full',
        'adding fill to stroked underlined text repacks'
      )
    })
  })

  describe('gradient and pattern updates', () => {
    beforeAll(async () => {
      use(fontkit)
      await fonts.add(textFontFamily, textFontUrl)
    })

    const settleSync = sync => {
      let delta = sync.sync(paper.project, 1)
      for (
        let next = sync.sync(paper.project, 1);
        next.kind !== 'none';
        next = sync.sync(paper.project, 1)
      ) {
        delta = next
      }
      return delta
    }

    const createPattern = (fillColor = 'crimson') =>
      new PatternDefinition(
        Path.rectangle({
          point: [0, 0],
          size: [12, 12],
          fillColor,
          insert: false
        })
      )

    const createLinear = (x = 0, y = 0) => ({
      gradient: { stops: ['red', 'blue'] },
      origin: [x, y],
      destination: [x + 80, y + 40]
    })

    const createRadial = (x = 40, y = 40) => ({
      gradient: { stops: ['yellow', 'purple'], radial: true },
      origin: [x, y],
      destination: [x + 40, y],
      highlight: [x + 10, y - 5]
    })

    const createGradText = props =>
      new PointText({
        point: [20, 60],
        content: 'Typo',
        fontFamily: textFontFamily,
        fontSize: 32,
        ...props
      })

    const expectPatchMatches = (sync, buffers, label) => {
      const delta = sync.sync(paper.project, 1)
      equals(delta.kind, 'patch', `${label}: patches`)
      applyScenePatches(buffers, delta.patches)
      assertBuffersMatchFull(buffers, label)
      return delta
    }

    test('patches gradients that fit their item as it changes', () => {
      const sync = attachSync()
      const gradient = { stops: ['red', 'blue'] }
      const [applied, path] = [true, false].map(applyMatrix =>
        Path.rectangle({
          point: [10, 10],
          size: [60, 40],
          applyMatrix,
          fillColor: { gradient, angle: 30 },
          strokeColor: { gradient },
          strokeWidth: 4
        })
      )
      const buffers = cloneSceneBuffers(settleSync(sync).scene)
      for (const [label, change] of Object.entries({
        segment: item => {
          item.segments[2].point = item.segments[2].point.add([40, 30])
        },
        move: item => item.translate(20, 5),
        scale: item => item.scale(2, 1),
        angle: item => {
          item.fillColor.angle = 90
        },
        rotate: item => item.rotate(30)
      })) {
        change(applied)
        change(path)
        expectPatchMatches(sync, buffers, label)
      }
    })

    test('patches freeform gradients, which need no image', () => {
      const sync = attachSync()
      const path = Path.rectangle({
        point: [10, 10],
        size: [60, 40],
        fillColor: {
          points: [
            { point: [20, 20], color: 'red', spread: 0.2 },
            { point: [60, 40], color: 'blue' }
          ],
          alpha: 0.5
        }
      })
      const { scene } = settleSync(sync)
      equals(scene.texCount ?? scene.texInfos.length / 12, 0, 'no image')
      const buffers = cloneSceneBuffers(scene)
      path.translate(20, 5)
      expectPatchMatches(sync, buffers, 'move')
      path.rotate(30)
      expectPatchMatches(sync, buffers, 'rotate')
      path.fillColor.points[0].color.green = 1
      expectPatchMatches(sync, buffers, 'recolor')
      path.fillColor = {
        points: [
          { point: [30, 20], color: 'lime' },
          { point: [50, 40], color: 'blue', spread: 0.1 }
        ]
      }
      expectPatchMatches(sync, buffers, 'new gradient')
      path.fillColor.lines = [[0, 1]]
      equals(sync.sync(paper.project, 1).kind, 'full', 'more to mix')
    })

    test('patches move, rotate, scale, and recolor for paths, compound paths, shapes, and text with gradients and patterns on fills and strokes', () => {
      const sync = attachSync()
      const patFill = createPattern('teal')
      const patStroke = createPattern('orange')

      const linearPath = Path.rectangle({
        point: [10, 10],
        size: [60, 40],
        applyMatrix: false,
        fillColor: createLinear(10, 10),
        strokeColor: createRadial(40, 30),
        strokeWidth: 4
      })
      const appliedPath = Path.rectangle({
        point: [90, 10],
        size: [60, 40],
        fillColor: createLinear(90, 10),
        strokeColor: patStroke,
        strokeWidth: 3
      })
      const radialCompound = new CompoundPath({
        children: [
          Path.circle({ center: [40, 100], radius: 30 }),
          Path.circle({ center: [40, 100], radius: 12 })
        ],
        applyMatrix: false,
        fillColor: createRadial(40, 100),
        strokeColor: createLinear(10, 80),
        strokeWidth: 3
      })
      const patShape = Shape.rectangle({
        point: [100, 80],
        size: [60, 40],
        fillColor: patFill,
        strokeColor: createLinear(100, 80),
        strokeWidth: 4
      })
      const gradText = createGradText({
        point: [20, 180],
        fillColor: createLinear(20, 150),
        strokeColor: patStroke,
        strokeWidth: 2
      })
      const textStrokeGrad = new Gradient(['yellow', 'purple'], true)
      const patText = createGradText({
        point: [160, 180],
        fillColor: patFill,
        strokeColor: {
          gradient: textStrokeGrad,
          origin: [180, 165],
          destination: [220, 165],
          highlight: [190, 160]
        },
        strokeWidth: 2
      })

      const init = settleSync(sync)
      const buffers = cloneSceneBuffers(init.scene)

      for (const [name, item, factor] of [
        ['linearPath', linearPath, 1.25],
        ['appliedPath', appliedPath, 0.9],
        ['radialCompound', radialCompound, 1.25],
        ['patShape', patShape, 0.9],
        ['gradText', gradText, 0.9],
        ['patText', patText, 0.9]
      ]) {
        item.translate([12, -6])
        expectPatchMatches(sync, buffers, `${name} move`)
        item.rotate(15)
        expectPatchMatches(sync, buffers, `${name} rotate`)
        item.scale(factor)
        expectPatchMatches(sync, buffers, `${name} scale`)
      }

      // Recolor fills and strokes in place (origin, destination, highlight,
      // stops, pattern matrix, alpha):
      linearPath.fillColor.origin = linearPath.fillColor.origin.add([15, 5])
      expectPatchMatches(sync, buffers, 'linear fill origin')
      linearPath.fillColor.destination = linearPath.fillColor.destination.add([
        0, 20
      ])
      expectPatchMatches(sync, buffers, 'linear fill destination')
      linearPath.fillColor.gradient.stops[0].color = 'lime'
      expectPatchMatches(sync, buffers, 'linear fill stop color')
      linearPath.fillColor.gradient.stops[1].offset = 0.75
      expectPatchMatches(sync, buffers, 'linear fill stop offset')
      linearPath.strokeColor.highlight = linearPath.strokeColor.highlight.add([
        5, 5
      ])
      expectPatchMatches(sync, buffers, 'radial stroke highlight')
      radialCompound.fillColor.gradient.stops[1].color = 'cyan'
      expectPatchMatches(sync, buffers, 'compound radial stop color')
      patShape.fillColor.matrix = new Matrix().translate(4, 3).rotate(20)
      expectPatchMatches(sync, buffers, 'shape pattern matrix')
      patShape.fillColor.alpha = 0.5
      expectPatchMatches(sync, buffers, 'shape pattern alpha')
      gradText.fillColor.gradient.stops[0].color = 'magenta'
      expectPatchMatches(sync, buffers, 'text gradient stop color')
      patText.fillColor.matrix = new Matrix().translate(6, 2)
      expectPatchMatches(sync, buffers, 'text pattern matrix')
      textStrokeGrad.stops[0].color = 'gold'
      expectPatchMatches(sync, buffers, 'text radial stroke stop color')
    })

    test('patches gradients and patterns inside placed symbols and moved groups, and keeps gradients fixed with gradients: false', () => {
      const sync = attachSync()
      const pat = createPattern('navy')
      const symGroup = new Group({
        insert: false,
        children: [
          Path.rectangle({
            point: [0, 0],
            size: [50, 30],
            fillColor: createLinear(0, 0),
            insert: false
          }),
          Shape.circle({
            center: [25, 55],
            radius: 16,
            fillColor: pat,
            insert: false
          }),
          createGradText({
            point: [0, 95],
            fillColor: createRadial(20, 85),
            insert: false
          })
        ]
      })
      const def = new SymbolDefinition(symGroup)
      const symA = def.place([60, 60])
      def.place([200, 60])

      const movingGroup = new Group({
        applyMatrix: false,
        children: [
          Path.rectangle({
            point: [20, 160],
            size: [60, 30],
            fillColor: createLinear(20, 160)
          }),
          Path.rectangle({
            point: [100, 160],
            size: [60, 30],
            applyMatrix: false,
            fillColor: pat
          }),
          createGradText({
            point: [180, 185],
            fillColor: createLinear(180, 160)
          })
        ]
      })
      const fixedPath = Path.rectangle({
        point: [20, 220],
        size: [60, 30],
        applyMatrix: false,
        fillColor: createLinear(20, 220)
      })
      const fixedText = createGradText({
        point: [120, 245],
        fillColor: createLinear(120, 220)
      })

      const init = settleSync(sync)
      const buffers = cloneSceneBuffers(init.scene)

      // Move, rotate, and scale only symA; symB must stay untouched:
      symA.translate([20, 15])
      expectPatchMatches(sync, buffers, 'symbol move')
      symA.rotate(25)
      expectPatchMatches(sync, buffers, 'symbol rotate')
      symA.scale(0.9)
      expectPatchMatches(sync, buffers, 'symbol scale')

      // Editing the definition's gradient updates both placements in place:
      def.item.children[0].fillColor.gradient.stops[0].color = 'lime'
      expectPatchMatches(sync, buffers, 'symbol definition gradient edit')

      // Moving/rotating a Group({ applyMatrix: false }) patches its children:
      movingGroup.translate([30, -10])
      expectPatchMatches(sync, buffers, 'group translate')
      movingGroup.rotate(10)
      expectPatchMatches(sync, buffers, 'group rotate')

      // transform(..., { gradients: false }) moves geometry while keeping
      // the gradient fixed in place:
      const beforePathGrads = Array.from(buffers.gradients)
      fixedPath.transform(new Matrix().translate(25, 10), { gradients: false })
      expectPatchMatches(sync, buffers, 'path gradients: false')
      equals(
        Array.from(buffers.gradients),
        beforePathGrads,
        'path gradient buffer unchanged'
      )

      fixedText.transform(new Matrix().translate(25, 10), { gradients: false })
      expectPatchMatches(sync, buffers, 'text gradients: false')
      equals(
        Array.from(buffers.gradients),
        beforePathGrads,
        'text gradient buffer unchanged'
      )
    })

    test('patches shared gradients on both items and repacks on every guard violation', () => {
      const sync = attachSync()
      const sharedGrad = new Gradient(['red', 'blue'])
      const sharedPat = createPattern('crimson')
      const otherPat = createPattern('green')

      const p1 = Path.rectangle({
        point: [10, 10],
        size: [50, 40],
        applyMatrix: false,
        fillColor: {
          gradient: sharedGrad,
          origin: [10, 10],
          destination: [60, 50]
        }
      })
      Path.rectangle({
        point: [80, 10],
        size: [50, 40],
        applyMatrix: false,
        fillColor: {
          gradient: sharedGrad,
          origin: [80, 10],
          destination: [130, 50]
        }
      })
      const pat1 = Path.rectangle({
        point: [10, 70],
        size: [50, 40],
        applyMatrix: false,
        fillColor: sharedPat
      })
      const pat2 = Path.rectangle({
        point: [80, 70],
        size: [50, 40],
        applyMatrix: false,
        fillColor: sharedPat
      })
      const solid = Path.rectangle({
        point: [150, 10],
        size: [40, 40],
        applyMatrix: false,
        fillColor: 'black'
      })
      const symDef = new SymbolDefinition(
        Path.rectangle({
          point: [0, 0],
          size: [30, 30],
          insert: false
        })
      )
      const gradSym = symDef.place([220, 30])
      gradSym.fillColor = createLinear(0, 0)
      const patSym = symDef.place([220, 90])
      patSym.fillColor = sharedPat

      const init = settleSync(sync)
      const buffers = cloneSceneBuffers(init.scene)

      // Mutating a shared Gradient patches both items:
      sharedGrad.stops[0].color = 'lime'
      const dShared = expectPatchMatches(sync, buffers, 'shared gradient stop')
      equals(
        dShared.patches
          .filter(p => p.buf === 'gradStops')
          .reduce((sum, p) => sum + p.data.length, 0),
        32,
        'patches gradStops for both items'
      )

      // 1. Changing number of stops repacks:
      sharedGrad.stops = ['red', 'blue', 'yellow']
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'added gradient stop repacks'
      )
      settleSync(sync)

      // 2. Switching solid <-> gradient <-> pattern repacks:
      solid.fillColor = createLinear(150, 10)
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'solid to gradient repacks'
      )
      settleSync(sync)
      solid.fillColor = sharedPat
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'gradient to pattern repacks'
      )
      settleSync(sync)
      solid.fillColor = 'black'
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'pattern to solid repacks'
      )
      settleSync(sync)
      p1.fillColor = 'navy'
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'gradient to solid repacks'
      )
      settleSync(sync)

      // 3. Scaling a pattern item past isScaleFresh repacks:
      pat1.scale(3)
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'pattern scaled past freshness repacks'
      )
      settleSync(sync)

      // 4. Mutating a shared PatternDefinition repacks:
      sharedPat.spacing = 8
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'mutated PatternDefinition repacks'
      )
      settleSync(sync)

      // 5. Swapping to another PatternDefinition repacks:
      pat2.fillColor = otherPat
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'swapped PatternDefinition repacks'
      )
      settleSync(sync)

      // 6. Gradient or pattern set directly on a placed SymbolItem repacks:
      gradSym.translate([10, 0])
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'moving symbol with own gradient repacks'
      )
      settleSync(sync)
      patSym.translate([10, 0])
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'moving symbol with own pattern repacks'
      )
    })

    test('patches moving a later linked text item and a group of linked text with gradients', () => {
      const sync = attachSync()
      const makeArea = x =>
        new AreaText({
          textPath: Path.rectangle({ point: [x, 20], size: [60, 40] }),
          content: 'Hello World',
          fontFamily: textFontFamily,
          fontSize: 20,
          fillColor: createLinear(x, 20)
        })
      const first = makeArea(20)
      const second = makeArea(100)
      first.link(second)
      const group = new Group({ applyMatrix: false, children: [first, second] })

      const init = settleSync(sync)
      const buffers = cloneSceneBuffers(init.scene)

      second.translate([15, 5])
      expectPatchMatches(sync, buffers, 'linked second text move')

      group.translate([10, 10])
      expectPatchMatches(sync, buffers, 'linked text group move')
    })

    test('patches moved groups and repacks when many gradient items change separately', () => {
      const sync = attachSync()
      const pat = createPattern('teal')
      const solidGroup = new Group({ applyMatrix: false })
      const gradGroup = new Group({ applyMatrix: false })
      const patGroup = new Group({ applyMatrix: false })
      const gradItems = []
      for (let i = 0; i < 20; i++) {
        solidGroup.addChild(
          Path.rectangle({
            point: [i * 12, 0],
            size: [10, 10],
            applyMatrix: false,
            fillColor: 'navy'
          })
        )
        patGroup.addChild(
          Path.rectangle({
            point: [i * 12, 40],
            size: [10, 10],
            applyMatrix: false,
            fillColor: pat
          })
        )
      }
      for (let i = 0; i < 400; i++) {
        const p = Path.rectangle({
          point: [(i % 20) * 12, 80 + Math.floor(i / 20) * 12],
          size: [10, 10],
          applyMatrix: false,
          fillColor: createLinear((i % 20) * 12, 80)
        })
        gradGroup.addChild(p)
        gradItems.push(p)
      }

      const init = settleSync(sync)
      const buffers = cloneSceneBuffers(init.scene)

      for (const [group, label] of [
        [solidGroup, 'solid group'],
        [patGroup, 'pattern group'],
        [gradGroup, 'gradient group']
      ]) {
        group.translate([6, 4])
        expectPatchMatches(sync, buffers, label)
      }
      for (const idx of [0, 1, 2, 10, 11, 12]) {
        gradItems[idx].translate([3, 1])
      }
      expectPatchMatches(sync, buffers, 'few gradient items')

      // Many separately moved gradient items (> 1/5 of slots) fall back to
      // a full pack:
      for (let i = 0; i < 100; i++) {
        gradItems[i].translate([1, 0])
      }
      equals(
        sync.sync(paper.project, 1).kind,
        'full',
        'many separately changed gradient items repack'
      )
    })
  })
})
