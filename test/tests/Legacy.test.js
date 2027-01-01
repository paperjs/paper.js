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
import paper, { Gradient, Group, Point, exportJson, importJson } from 'paper'
import { convertJson } from 'paper/legacy'
import { equals, test } from '../helpers.js'

describe('paper/legacy', () => {
  // As version 0.17.1 exports it:
  const json = `[["dictionary",{
    "#1":["Gradient",[[[1,0,0]],[[0,0,1],1]],false],
    "#5":["SymbolDefinition",["Path",{
      "applyMatrix":true,
      "segments":[[-2,2],[-2,-2],[2,-2],[2,2]],
      "closed":true,
      "fillColor":["gradient",["#1"],[-2,-2],[2,-2]]
    }]]
  }],[["Layer",{"applyMatrix":true,"children":[
    ["Path",{
      "name":"a",
      "applyMatrix":true,
      "data":{
        "point":["Point",1,2],
        "$price":5,
        "tags":["@home"],
        "colors":["#ff0000"]
      },
      "segments":[[0,0],[10,0],[10,10]],
      "closed":true,
      "fillColor":["gradient",["#1"],[0,0],[10,0]]
    }],
    ["SymbolItem",{
      "applyMatrix":false,
      "matrix":[1,0,0,1,20,20],
      "definition":["#5"]
    }]
  ]}]]]`

  test('convertJson() of projects', () => {
    const { project } = paper
    const converted = convertJson(json)
    equals(
      converted.$definitions.map(definition => Object.keys(definition)[0]),
      ['$Gradient', '$SymbolDefinition']
    )
    project.importJson(converted)
    const [path, symbol] = project.activeLayer.children
    equals(path.data, {
      point: new Point(1, 2),
      $price: 5,
      tags: ['@home'],
      colors: ['#ff0000']
    })
    const { gradient } = path.fillColor
    equals(gradient.equals(new Gradient(['red', ['blue', 1]])), true)
    equals(symbol.position, new Point(20, 20))
    equals(
      symbol.definition.item.fillColor.gradient === gradient,
      true,
      'shared'
    )
    // The same as the current version exports it:
    equals(JSON.parse(project.exportJson()), converted)
  })

  test('convertJson() of items and values', () => {
    const group = new Group().importJson(
      convertJson(['Group', { children: [['Path', { closed: true }]] }])
    )
    equals(group.firstChild.closed, true)
    const values = { point: new Point(1, 2), list: ['a', 'b'], empty: [] }
    const old = { point: ['Point', 1, 2], list: ['a', 'b'], empty: [] }
    equals(importJson(convertJson(old)), values)
    equals(convertJson(old), exportJson(values, { asString: false }))
  })

  test('convertJson() of references to the definitions of a host', () => {
    const converted = convertJson([
      [
        'dictionary',
        { '#1': ['Gradient', [[['swatch', ['@swatch/Ink']], 0]]] }
      ],
      [
        'Group',
        {
          data: {
            tags: ['@home'],
            color: ['Color', 'swatch', ['@swatch/Ink'], 0.5]
          },
          children: [
            ['SymbolItem', { definition: ['@symbol/Star'] }],
            [
              'Path',
              {
                fillColor: ['pattern', ['@pattern/Dots']],
                strokeColor: ['gradient', ['#1']]
              }
            ]
          ]
        }
      ]
    ])
    equals(converted, {
      $definitions: [{ $Gradient: [[[['swatch', { $: 'swatch/Ink' }], 0]]] }],
      $root: {
        $Group: {
          data: {
            tags: ['@home'],
            color: { $Color: ['swatch', { $: 'swatch/Ink' }, 0.5] }
          },
          children: [
            { $SymbolItem: { definition: { $: 'symbol/Star' } } },
            {
              $Path: {
                fillColor: ['pattern', { $: 'pattern/Dots' }],
                strokeColor: ['gradient', { $: 0 }]
              }
            }
          ]
        }
      }
    })
  })
})
