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
import { LinkedPoint, Point, Rectangle, TextItem, TextRange, getIndentRoom, getTextBox, isPlainObject, measureLine, placeLine, registerClasses } from "../internal.js";
const { max } = Math;
/**
 * A PointText item represents a piece of typography in your Paper.js project
 * which starts from a certain point and extends by the amount of characters
 * contained in it.
 */
export class PointText extends TextItem {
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
        // See Item#position for an explanation why we create new LinkedPoint
        // objects each time.
        const { x, y } = this._matrix.translation;
        return new LinkedPoint(x, y, this, 'point');
    }
    set point(point) {
        this.translate(Point.from(point).subtract(this._matrix.translation));
    }
    // Returns the lines of the text as canvas lays them out, see measureLine():
    // one per paragraph, each moving down by its own line height from the first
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
        for (const [i, range] of paragraphs.entries()) {
            const paragraph = story._getParagraph(range._start).style;
            const line = measureLine(this, range._start, range._end, paragraph.direction);
            if (i > 0) {
                y += line.lineHeight + max(spaceAfter, paragraph.spaceBefore);
            }
            spaceAfter = paragraph.spaceAfter;
            line.y = y;
            const room = getIndentRoom(paragraph, 0, 0, { isFirst: true });
            placeLine(this, line, paragraph, room, { isLast: true });
            lines.push(line);
        }
        this._visibleEnd = length;
        return lines;
    }
    _getBounds(matrix, options) {
        const lines = this._getLayout();
        let rect = new Rectangle();
        for (const [i, line] of lines.entries()) {
            const box = getTextBox(line, line.x, line.y);
            rect = i ? rect.unite(box) : box;
        }
        rect = rect.expand(this._getStrokeWidth(options));
        return matrix?._transformBounds(rect, rect) ?? rect;
    }
    static {
        registerClasses({ PointText: this });
    }
}
