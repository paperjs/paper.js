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
import { PathItem, Shape, TextItem } from "../internal.js";
// The entries: [attribute, type, lookup, exportFilter]
const entries = {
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
        (item, value) => (!value && (item instanceof PathItem ||
            item instanceof Shape ||
            item instanceof TextItem))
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
};
/**
 * The style properties that SVG import and export convert, by their names.
 *
 * @private
 */
export const svgStyles = {};
for (const [property, entry] of Object.entries(entries)) {
    const [attribute, type, lookup, exportFilter] = entry;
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
            ]))
            : null,
        exportFilter: exportFilter ?? null
    };
}
