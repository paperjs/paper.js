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

import { PathItem, Shape, TextItem } from '../internal.ts'
import type { Item } from '../item/Item.ts'

export type SvgStyleType =
  | 'string'
  | 'number'
  | 'color'
  | 'array'
  | 'lookup'
  | 'order'
  | 'tracking'
  | 'style'

/**
 * How a style property of Paper.js maps to an SVG attribute.
 *
 * @private
 */
export interface SvgStyle {
  // The type of the value, which says how it's converted:
  type: SvgStyleType
  property: string
  attribute: string
  // The SVG values of a 'lookup' type by the Paper.js values, and back:
  toSvg: Record<string, string> | null
  fromSvg: Record<string, string | boolean> | null
  // Whether the value is exported, for properties that aren't inherited:
  exportFilter: ((item: Item, value: any) => boolean) | null
}

// The entries: [attribute, type, lookup, exportFilter]
const entries: Record<
  string,
  [
    string,
    SvgStyleType,
    (Record<string, string> | null)?,
    SvgStyle['exportFilter']?
  ]
> = {
  // Fill
  fillColor: ['fill', 'color'],
  fillRule: ['fill-rule', 'string'],
  // Stroke
  strokeColor: ['stroke', 'color'],
  strokeWidth: ['stroke-width', 'number'],
  strokeCap: ['stroke-linecap', 'string'],
  strokeJoin: ['stroke-linejoin', 'string'],
  strokeScaling: [
    'vector-effect',
    'lookup',
    {
      true: 'none',
      false: 'non-scaling-stroke'
    },
    // Not inherited, so only on graphical elements, if non-scaling:
    (item, value) => (
      !value && (
        item instanceof PathItem ||
        item instanceof Shape ||
        item instanceof TextItem
      )
    )
  ],
  miterLimit: ['stroke-miterlimit', 'number'],
  dashArray: ['stroke-dasharray', 'array'],
  dashOffset: ['stroke-dashoffset', 'number'],
  paintOrder: ['paint-order', 'order'],
  // Text
  fontFamily: ['font-family', 'string'],
  fontStyle: ['font-style', 'string'],
  fontWeight: ['font-weight', 'string'],
  fontSize: ['font-size', 'number'],
  letterTracking: ['letter-spacing', 'tracking'],
  // Exported by the side they resolve to, see setAttributes(), and the later
  // of the justifications that share an anchor are imported:
  justification: [
    'text-anchor',
    'lookup',
    {
      justify: 'start',
      left: 'start',
      center: 'middle',
      right: 'end'
    }
  ],
  // Item, not inherited, so export them where they differ from the default:
  opacity: [
    'opacity',
    'number',
    null,
    (item, value) => value !== 1
  ],
  blendMode: [
    'mix-blend-mode',
    'style',
    null,
    (item, value) => value !== 'normal'
  ]
}

/**
 * The style properties that SVG import and export convert, by their names.
 *
 * @private
 */
export const svgStyles: Record<string, SvgStyle> = {}

for (const [property, entry] of Object.entries(entries)) {
  const [attribute, type, lookup, exportFilter] = entry
  svgStyles[property] = {
    type,
    property,
    attribute,
    toSvg: lookup ?? null,
    fromSvg: lookup
      ? Object.fromEntries(
          // Object keys are strings, so turn those of booleans back:
          Object.entries(lookup).map(([name, value]) => [
            value,
            name === 'true' ? true : name === 'false' ? false : name
          ])
        )
      : null,
    exportFilter: exportFilter ?? null
  }
}
