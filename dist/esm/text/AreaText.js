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
import { Path, PathItem, Rectangle, TextItem, defineLayoutFields, isPlainObject, layOutArea, registerClasses } from "../internal.js";
// The fields that change the layout, with their defaults:
const fields = {
    columns: 1,
    rows: 1,
    gutter: 18,
    inset: 0,
    verticalAlign: 'top'
};
// How often fitHeight() doubles the height at most, and the precision that
// it finds the height to:
const maxDoublings = 32;
const heightPrecision = 0.01;
/**
 * An AreaText item represents text that flows inside an area, its
 * {@link #textPath}: any path, with holes too, divided into {@link #columns}
 * and {@link #rows}. Its lines break between words to fit the area's width
 * where they sit. What doesn't fit flows on into the next linked text item.
 */
export class AreaText extends TextItem {
    constructor(area, orientation) {
        // An object literal with the properties, or the area, but not a rectangle
        // given as an object literal:
        super(isPlainObject(area) && area.width === undefined
            ? area
            : {
                textPath: area instanceof PathItem
                    ? area
                    : Path.rectangle({
                        rectangle: Rectangle.from(area),
                        insert: false
                    }),
                orientation
            });
    }
    _initializeContent(project) {
        super._initializeContent(project);
        this._children = [];
    }
    // Its place among its layer's text wraps changes when it moves:
    _installEvents(install) {
        super._installEvents(install);
        this._layout = null;
    }
    /**
     * Sets the area's height to the smallest that holds all of its text,
     * scaling its {@link #textPath} vertically from its top. An area without
     * a height, which holds nothing, becomes a rectangle as wide as it.
     *
     * @return this area text
     *
     * @example {@paperscript}
     * var text = new AreaText(new Rectangle(20, 20, 160, 0));
     * text.content = 'The area grows to hold all of its text.';
     * text.fitHeight();
     */
    fitHeight() {
        const { textPath } = this;
        if (textPath) {
            const { bounds } = textPath;
            const path = bounds.height
                ? textPath
                : Path.rectangle({
                    rectangle: new Rectangle(bounds.x, bounds.y, bounds.width, 1),
                    insert: false
                });
            if (path !== textPath) {
                this.textPath = path;
            }
            const top = bounds.topCenter;
            const fits = (height) => {
                path.scale(1, height / path.bounds.height, top);
                return this._getVisibleRange()[1] === this._story._content.length;
            };
            let low = 0;
            let high = path.bounds.height;
            let count = 0;
            // Double the height until all fits, then search between:
            while (!fits(high) && count++ < maxDoublings) {
                low = high;
                high *= 2;
            }
            if (count <= maxDoublings) {
                while (high - low > heightPrecision) {
                    const height = (low + high) / 2;
                    if (fits(height)) {
                        high = height;
                    }
                    else {
                        low = height;
                    }
                }
                fits(high);
            }
            else {
                // It never fits, as an area without a width:
                fits(bounds.height || 1);
            }
        }
        return this;
    }
    // Lays out again when the layer's text wraps change:
    // @override
    _getLayout() {
        const { layer } = this;
        const version = layer?._textWrapVersion;
        if (this._textWrapVersion !== version) {
            this._textWrapVersion = version;
            this._layout = null;
        }
        return super._getLayout();
    }
    // @override
    _layOut() {
        return layOutArea(this);
    }
    /**
     * The number of columns that the area is divided into, from left to
     * right, which the text fills one after the other.
     *
     * @default 1
     */
    get columns() {
        return this._columns;
    }
    set columns(columns) {
        this._setLayoutField('_columns', columns);
    }
    /**
     * The number of rows that the area is divided into, from top to bottom,
     * each with its columns.
     *
     * @default 1
     */
    get rows() {
        return this._rows;
    }
    set rows(rows) {
        this._setLayoutField('_rows', rows);
    }
    /**
     * The space between the columns and between the rows.
     *
     * @default 18
     */
    get gutter() {
        return this._gutter;
    }
    set gutter(gutter) {
        this._setLayoutField('_gutter', gutter);
    }
    /**
     * The space between the area's edges and the text.
     *
     * @default 0
     */
    get inset() {
        return this._inset;
    }
    set inset(inset) {
        this._setLayoutField('_inset', inset);
    }
    /**
     * Where the lines sit in each column, from top to bottom.
     *
     * @values 'top', 'center', 'bottom'
     * @default 'top'
     */
    get verticalAlign() {
        return this._verticalAlign;
    }
    set verticalAlign(verticalAlign) {
        this._setLayoutField('_verticalAlign', verticalAlign);
    }
    static {
        registerClasses({ AreaText: this });
        defineLayoutFields(this, fields);
    }
}
