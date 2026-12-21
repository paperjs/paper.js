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

import { describe, expect } from 'vitest'
import paper, { Project, Size, use } from 'paper'
import { equals, test } from '../helpers.js'

describe('Renderers', () => {
  function createMockFactory(name, log = []) {
    return {
      name,
      isSupported() {
        return true
      },
      create(view, target) {
        const element =
          target && typeof target === 'object' && 'tagName' in target
            ? target
            : paper.document.createElement('canvas')
        log.push(['create', name])
        return {
          name,
          element,
          context: null,
          resize(w, h, r) {
            log.push(['resize', name, w, h, r])
          },
          invalidate(item, flags) {
            log.push(['invalidate', name, !!item, flags ?? 0])
          },
          update(project, force) {
            log.push(['update', name, !!force])
            view._needsUpdate = false
            return true
          },
          remove() {
            log.push(['remove', name])
          }
        }
      }
    }
  }

  test('View uses canvas renderer by default', () => {
    equals(paper.view.renderer, 'canvas')
    equals(!!paper.view.context, true)
  })

  test('Project and PaperScope accept a custom renderer factory', () => {
    const log = []
    const factory = createMockFactory('mock', log)
    const canvas = paper.document.createElement('canvas')
    canvas.width = 200
    canvas.height = 100
    const project = new Project(canvas, { renderer: factory })
    const { view } = project
    equals(view.renderer, 'mock')
    equals(view.context, null)
    equals(view.viewSize, new Size(200, 100))
    view.update()
    equals(
      log.some(([op, name]) => op === 'update' && name === 'mock'),
      true
    )
    project.remove()
    equals(
      log.some(([op, name]) => op === 'remove' && name === 'mock'),
      true
    )
  })

  test('Fallback lists pick the first supported renderer', () => {
    const unsupported = {
      name: 'test-unsupported',
      isSupported: () => false,
      create() {
        throw new Error('Unsupported renderers are never created.')
      }
    }
    const supported = createMockFactory('test-supported')
    use(
      { feature: { name: unsupported.name, renderer: unsupported } },
      { feature: { name: supported.name, renderer: supported } }
    )
    const project1 = new Project(new Size(120, 80), {
      renderer: 'test-unsupported, test-supported, canvas'
    })
    equals(project1.view.renderer, 'test-supported')
    project1.remove()
    const project2 = new Project(new Size(120, 80), {
      renderer: [unsupported, supported]
    })
    equals(project2.view.renderer, 'test-supported')
    project2.remove()
    expect(
      () => new Project(new Size(100, 100), { renderer: unsupported })
    ).toThrow(`Unsupported renderer: 'test-unsupported'.`)
  })

  test('Renderers that are not added through use() throw', () => {
    expect(
      () => new Project(new Size(100, 100), { renderer: 'webgpu' })
    ).toThrow(
      `Unable to use the webgpu renderer without use() of 'paper/renderers/webgpu'.`
    )
  })

  test('The renderer attribute of the canvas picks the renderer', () => {
    const supported = createMockFactory('test-attribute')
    use({ feature: { name: supported.name, renderer: supported } })
    const canvas = paper.document.createElement('canvas')
    canvas.setAttribute('data-paper-renderer', 'test-attribute')
    const project = new Project(canvas)
    equals(project.view.renderer, 'test-attribute')
    project.remove()
  })
})
