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
// The layout fields with their defaults, which the prototype,
// copyContent() and serialization share:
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
        const { pieces } = this._getLayout()[0];
        const strokeWidth = this._getStrokeWidth(options);
        let bounds = null;
        for (const piece of pieces) {
            let rect = getTextBox(piece, piece.dx ?? 0, 0).expand(strokeWidth);
            const local = new Matrix()
                .translate(piece.x, piece.y)
                .rotate(piece.rotation);
            if (matrix) {
                local.prepend(matrix);
            }
            rect = local._transformBounds(rect, rect);
            bounds = bounds ? bounds.unite(rect) : rect;
        }
        return bounds ?? new Rectangle();
    }
    /**
     * The length along the path where the text starts.
     *
     * @default 0
     */
    get startOffset() {
        return this._startOffset;
    }
    set startOffset(startOffset) {
        this._setLayoutField('_startOffset', startOffset);
    }
    /**
     * The length along the path where the text ends, or `null` for its end.
     *
     * @default null
     */
    get endOffset() {
        return this._endOffset;
    }
    set endOffset(endOffset) {
        this._setLayoutField('_endOffset', endOffset);
    }
    /**
     * Which part of the letters sits on the path.
     *
     * @values 'baseline', 'ascender', 'descender', 'center'
     * @default 'baseline'
     */
    get alignment() {
        return this._alignment;
    }
    set alignment(alignment) {
        this._setLayoutField('_alignment', alignment);
    }
    /**
     * The space added between the letters, which keeps them apart where the
     * path bends tightly.
     *
     * @default 0
     */
    get spacing() {
        return this._spacing;
    }
    set spacing(spacing) {
        this._setLayoutField('_spacing', spacing);
    }
    static {
        registerClasses({ PathText: this });
        defineLayoutFields(this, fields);
    }
}
