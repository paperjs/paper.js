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
import { LinkedPoint, Point, Rectangle, TextItem, TextRange, getTextBox, indentRoom, isPlainObject, measureLine, placeLine, registerClasses } from "../internal.js";
/**
 * A PointText item represents a piece of typography in your Paper.js project
 * which starts from a certain point and extends by the amount of characters
 * contained in it.
 */
export class PointText extends TextItem {
    static {
        registerClasses({ PointText: this });
    }
    constructor(arg) {
        // An object literal with the properties, or the point where the text is
        // placed:
        const hasProps = (isPlainObject(arg) &&
            arg.x === undefined &&
            arg.y === undefined);
        super(hasProps ? arg : undefined, hasProps ? undefined : Point.from(arg));
    }
    /**
     * The PointText's anchor point.
     */
    get point() {
        // Se Item#position for an explanation why we create new LinkedPoint
        // objects each time.
        const { x, y } = this._matrix.translation;
        return new LinkedPoint(x, y, this, 'point');
    }
    set point(point) {
        this.translate(Point.from(point).subtract(this._matrix.translation));
    }
    // The lines of the text as canvas lays them out, see measureLine(): one per
    // paragraph, each moving down by its own line height from the first
    // baseline at 0, and by the space between its paragraph and the one
    // before, aligned by its paragraph's justification and indents:
    // @override
    _layOut() {
        const story = this._story;
        const { length } = story._content;
        const { paragraphs } = new TextRange(story, this._getStart(), length);
        const lines = [];
        let y = 0;
        let spaceAfter = 0;
        for (let i = 0, l = paragraphs.length; i < l; i++) {
            const range = paragraphs[i];
            const paragraph = story._getParagraph(range._start).style;
            const line = measureLine(this, range._start, range._end, paragraph.direction);
            if (i > 0) {
                y += line.lineHeight + Math.max(spaceAfter, paragraph.spaceBefore);
            }
            spaceAfter = paragraph.spaceAfter;
            line.y = y;
            placeLine(this, line, paragraph, true, indentRoom(paragraph, true, 0, 0));
            lines.push(line);
        }
        this._visibleEnd = length;
        return lines;
    }
    _getBounds(matrix, options) {
        const lines = this._getLayout();
        let rect = new Rectangle();
        let strokeWidth = 0;
        for (let i = 0, l = lines.length; i < l; i++) {
            const line = lines[i];
            const box = getTextBox(line, line.x, line.y);
            rect = i ? rect.unite(box) : box;
            for (let j = 0, m = line.pieces.length; j < m; j++) {
                const { style } = line.pieces[j];
                if (style.hasStroke()) {
                    strokeWidth = Math.max(strokeWidth, style.strokeWidth);
                }
            }
        }
        // The glyph outlines aren't known, so add half the stroke width all
        // around, before transforming as strokes of text always scale. Sharp
        // miter joins can stick out further.
        if (options.stroke && strokeWidth) {
            rect = rect.expand(strokeWidth);
        }
        return matrix?._transformBounds(rect, rect) ?? rect;
    }
}
