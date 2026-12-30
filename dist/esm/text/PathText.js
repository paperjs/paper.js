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
import { Matrix, Rectangle, TextItem, defineLayoutFields, getTextBox, isPlainObject, layOutPath, registerClasses } from "../internal.js";
// The fields that change the layout, with their defaults:
const fields = {
    startOffset: 0,
    endOffset: null,
    alignment: 'baseline',
    spacing: 0
};
/**
 * A PathText item represents text that runs along a path, its
 * {@link #textPath}, each letter turned to the path's direction where it
 * sits. On a compound path, the text runs along one of its paths after the
 * other. What doesn't fit between {@link #startOffset} and
 * {@link #endOffset} flows on into the next linked text item. When its first
 * paragraph runs right to left, its letters follow each other backwards
 * along the path. Each letter is drawn on its own, so scripts that join their
 * letters, as Arabic, lose their joined forms.
 */
export class PathText extends TextItem {
    constructor(path, orientation) {
        super(isPlainObject(path) ? path : { textPath: path, orientation });
    }
    _initializeContent(project) {
        super._initializeContent(project);
        this._children = [];
    }
    // @override
    _layOut() {
        return layOutPath(this);
    }
    // Returns the letters' boxes, turned with them:
    _getBounds(matrix, options) {
        const pieces = this._getLayout()[0]?.pieces ?? [];
        const strokeWidth = this._getStrokeWidth(options);
        let bounds = new Rectangle();
        for (const [i, piece] of pieces.entries()) {
            let rect = getTextBox(piece, piece.dx, 0).expand(strokeWidth);
            const local = new Matrix()
                .translate(piece.x, piece.y)
                .rotate(piece.rotation);
            if (matrix) {
                local.prepend(matrix);
            }
            rect = local._transformBounds(rect, rect);
            bounds = i ? bounds.unite(rect) : rect;
        }
        return bounds;
    }
    static {
        registerClasses({ PathText: this });
        defineLayoutFields(this, fields);
    }
}
