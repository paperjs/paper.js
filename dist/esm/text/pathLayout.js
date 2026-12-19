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
import { PathFlattener, clamp, getJustificationSide, getJustifiedOffset, measureLine, mirrorPieces } from "../internal.js";
// Returns the layout of the story's part that fits along the path, see
// measureLine(): one line of letters, each turned to the path where its
// middle sits, found by flatteners that walk the paths one after the
// other:
export function layOutPath(pathText) {
    const path = pathText.textPath;
    const story = pathText._story;
    const start = pathText._getStart();
    // Paths without length hold no letters, not even those without width:
    const flatteners = (path?._getPaths() ?? [])
        .map(child => 
    // In the text's coordinates, through the compound path's matrix too:
    new PathFlattener(child, {
        matrix: child === path
            ? path._matrix
            : path._matrix.appended(child._matrix)
    }))
        .filter(flattener => flattener.length);
    const lengths = flatteners.map(flattener => flattener.length);
    const length = lengths.reduce((sum, length) => sum + length, 0);
    const from = clamp(pathText._startOffset, 0, length);
    const to = pathText._endOffset == null
        ? length
        : clamp(pathText._endOffset, from, length);
    const spacing = pathText._spacing;
    const paragraph = story._getParagraph(start).style;
    const measured = measureLine(pathText, start, story._content.length, paragraph.direction, { byLetter: true });
    const letters = flatteners.length ? measured.pieces : [];
    const pieces = [];
    let width = 0;
    // 1. The letters that fit, each spaced on from the one before, from the
    // right in a right-to-left first paragraph:
    for (const piece of letters) {
        if (width + piece.width > to - from)
            break;
        piece.x = width;
        pieces.push(piece);
        width += piece.width + spacing;
    }
    width -= pieces.length ? spacing : 0;
    if (paragraph.direction === 'rtl') {
        mirrorPieces(pieces, width);
    }
    // 2. Placed along the paths by the first paragraph's justification, with
    // the part of the letters that sits on them:
    const side = getJustificationSide(paragraph.justification, paragraph.direction);
    const offset = getJustifiedOffset(side, from, to, width);
    const alignment = pathText._alignment;
    const below = alignment === 'ascender'
        ? measured.ascent
        : alignment === 'descender'
            ? -measured.descent
            : alignment === 'center'
                ? (measured.ascent - measured.descent) / 2
                : 0;
    for (const piece of pieces) {
        let middle = offset + piece.x + piece.width / 2;
        let index = 0;
        while (index < lengths.length - 1 && middle > lengths[index]) {
            middle -= lengths[index];
            index++;
        }
        const flattener = flatteners[index];
        const tangent = flattener.getTangentAt(middle)?.normalize();
        const point = (tangent &&
            flattener
                .getPointAt(middle)
                ?.add(tangent.rotate(90).multiply(below + piece.y)));
        if (!tangent || !point) {
            continue;
        }
        piece.x = point.x;
        piece.y = point.y;
        piece.dx = -piece.width / 2;
        piece.rotation += tangent.angle;
    }
    const last = pieces.at(-1);
    pathText._visibleEnd = last?.end ?? start;
    return [
        Object.assign(measured, {
            pieces,
            end: pathText._visibleEnd,
            width
        })
    ];
}
