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
import paper, { PaperScope } from 'paper'
import { equals, test } from '../helpers.js'

describe('PaperScope', () => {
  test('paper.PaperScope', () => {
    // Scripts create scopes of their own through the current one:
    equals(paper.PaperScope === PaperScope, true)
  })

  test('paper.className', () => {
    equals(paper.className, 'PaperScope')
  })

  test('paper.agent', () => {
    const { agent } = paper
    equals(agent[agent.name], true)
    equals(agent.versionNumber > 0, true)
  })

  test('paper.install()', () => {
    const scope = {}
    paper.install(scope)
    equals(scope.Path === paper.Path, true)
    equals(scope.settings === paper.settings, true)
    equals(scope.project === paper.project, true)
    // What scripts don't use as globals isn't installed either:
    for (const key of ['agent', 'support', 'className', 'Base']) {
      equals(key in scope, false, key)
    }
  })
})
