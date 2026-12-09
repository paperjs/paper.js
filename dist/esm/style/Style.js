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
import { Base, Change, Color, Point, equals, getPixelSize, getScope, inject, registerClasses } from "../internal.js";
// Defaults for items without text-styles (PathItem, Shape, Raster, ...):
export const itemStyleDefaults = {
    // Paths
    fillColor: null,
    fillRule: 'nonzero',
    strokeColor: null,
    strokeWidth: 1,
    strokeCap: 'butt',
    strokeJoin: 'miter',
    strokeScaling: true,
    miterLimit: 10,
    dashOffset: 0,
    dashArray: [],
    paintOrder: 'fill',
    // Shadows
    shadowColor: null,
    shadowBlur: 0,
    shadowOffset: new Point(),
    // Selection
    selectedColor: null
};
// Defaults for Group, Layer and Project (any item that allows nesting
// needs to be able to pass down text styles as well):
export const groupStyleDefaults = {
    ...itemStyleDefaults,
    // Characters
    fontFamily: 'sans-serif',
    fontWeight: 'normal',
    fontStyle: 'normal',
    fontSize: 12,
    fontVariations: null,
    lineHeight: 'auto',
    letterTracking: 0,
    letterKerning: null,
    baselineShift: 0,
    baselinePosition: 'normal',
    letterScaling: 1,
    letterRotation: 0,
    letterCase: 'normal',
    underline: false,
    strikethrough: false,
    fontFeatures: null,
    // Paragraphs
    justification: 'start',
    justificationLast: 'start',
    justificationRanges: null,
    indentStart: 0,
    indentEnd: 0,
    indentFirstLine: 0,
    spaceBefore: 0,
    spaceAfter: 0,
    hyphenation: 'manual',
    lineWrap: 'normal',
    tabStops: null,
    direction: 'ltr'
};
// Defaults for TextItem (override default fillColor to black):
export const textStyleDefaults = {
    ...groupStyleDefaults,
    fillColor: new Color() // black
};
// The size of the letters in each baseline position, and how far they move up
// or down, of the font size, with Illustrator's and InDesign's defaults:
export const baselinePositions = {
    normal: { size: 1, position: 0 },
    superscript: { size: 0.583, position: 0.333 },
    subscript: { size: 0.583, position: 0.333 }
};
// The automatic line height, of the font size:
const autoLineHeight = 1.2;
const flags = {
    strokeWidth: Change.STROKE,
    strokeCap: Change.STROKE,
    strokeJoin: Change.STROKE,
    // The dashes of strokes are their geometry too, see PathItem#dash():
    dashArray: Change.STROKE,
    dashOffset: Change.STROKE,
    // strokeScaling can change the coordinates of cached path items
    strokeScaling: Change.STROKE | Change.GEOMETRY,
    miterLimit: Change.STROKE,
    // Shadows change the bounds as strokes do, see Item#previewBounds:
    shadowColor: Change.STROKE,
    shadowBlur: Change.STROKE,
    shadowOffset: Change.STROKE
};
const styleKeys = Object.keys(groupStyleDefaults);
// The keys of the color properties, which _getOwn() converts to colors:
const colorKeys = new Set(styleKeys.filter(key => key.endsWith('Color')));
for (const key of styleKeys) {
    // All text properties but the decorations change the layout:
    if (!(key in itemStyleDefaults) &&
        key !== 'underline' &&
        key !== 'strikethrough') {
        flags[key] = Change.GEOMETRY;
    }
}
// Injects style getters and setters into the Item class, which redirect calls
// to the linked style object.
export function defineStyleAccessors(ctor) {
    for (const key of Style.keys) {
        inject(ctor.prototype, {
            get [key]() {
                return this._style._get(key);
            },
            set [key](value) {
                this._style._set(key, value);
            }
        });
    }
}
// The styles of the symbol items that are being drawn, measured or hit-tested,
// the innermost last. They provide the values that the content of their
// definitions leaves unset, as the <use> elements of SVG do, see SymbolItem:
const inheritedStyles = [];
/**
 * Calls the callback with the style providing the values that the styles read
 * meanwhile leave unset, and returns its result.
 *
 * @private
 */
export function withInheritedStyle(style, callback) {
    inheritedStyles.push(style);
    try {
        return callback();
    }
    finally {
        inheritedStyles.pop();
    }
}
/**
 * Returns whether styles read now take unset values from a symbol item, see
 * {@link withInheritedStyle()}.
 *
 * @private
 */
export function isInheritingStyle() {
    return inheritedStyles.length > 0;
}
/**
 * Style is used for changing the visual styles of items
 * contained within a Paper.js project and is returned by
 * {@link Item#style} and {@link Project#currentStyle}.
 *
 * All properties of Style are also reflected directly in {@link Item},
 * i.e.: {@link Item#fillColor}.
 *
 * Styles set on a {@link Group} or {@link Layer} are applied to the children
 * that it contains at that moment. Items added to it later do not receive them.
 *
 * To set multiple style properties in one go, you can pass an object to
 * {@link Item#style}. This is a convenient way to define a style once and
 * apply it to a series of items:
 *
 * @classexample {@paperscript} // Styling paths
 *
 * var path = Path.circle(new Point(80, 50), 30);
 * path.style = {
 *     fillColor: new Color(1, 0, 0),
 *     strokeColor: 'black',
 *     strokeWidth: 5
 * };
 *
 * @classexample {@paperscript} // Styling text items
 * var text = new PointText(view.center);
 * text.content = 'Hello world.';
 * text.style = {
 *     fontFamily: 'Courier New',
 *     fontWeight: 'bold',
 *     fontSize: 20,
 *     fillColor: 'red',
 *     justification: 'center'
 * };
 *
 * @classexample {@paperscript} // Styling groups
 * var path1 = Path.circle({
 *     center: [100, 50],
 *     radius: 30
 * });
 *
 * var path2 = Path.rectangle({
 *     from: [170, 20],
 *     to: [230, 80]
 * });
 *
 * var group = new Group(path1, path2);
 *
 * // All styles set on a group are automatically
 * // set on the current children of the group:
 * group.style = {
 *     strokeColor: 'black',
 *     dashArray: [4, 10],
 *     strokeWidth: 4,
 *     strokeCap: 'round'
 * };
 */
export class Style extends Base {
    /**
     * The names of all style properties.
     *
     * @private
     */
    static keys = styleKeys;
    // We keep values in a separate object that we can iterate over.
    _values = {};
    _defaults = groupStyleDefaults;
    #owner = null;
    #project;
    /**
     * Style objects don't need to be created directly. Just pass an object to
     * {@link Item#style} or {@link Project#currentStyle}, it will be converted
     * to a Style object internally.
     *
     * @param style
     */
    constructor(style) {
        super();
        this.#project = getScope().project;
        if (style) {
            this.set(style);
        }
    }
    // Creates the style of an item, a text story or range, or the current style
    // of a project:
    static _create(style, owner, project) {
        const created = new Style();
        created.#owner = owner;
        created.#project = owner?._project ?? project ?? created.#project;
        // The owner knows its defaults, and styles without one can be applied
        // to groups, e.g. a project's current style:
        created._defaults = owner?._getStyleDefaults() ?? groupStyleDefaults;
        return style ? created.set(style) : created;
    }
    // Returns the value that all styles share for key, or undefined if they
    // differ:
    static merge(styles, key) {
        const value = styles[0]?._get(key);
        return styles.slice(1).every(style => equals(style._get(key), value))
            ? value
            : undefined;
    }
    set(style) {
        // If the passed style object is also a Style, clone its cloneable fields
        // rather than copying them.
        const isStyle = style instanceof Style;
        // Use the other style's _values object for iteration
        const values = isStyle ? style._values : style;
        if (values) {
            for (const key in values) {
                if (key in this._defaults) {
                    const value = values[key];
                    this[key] =
                        value && isStyle && value.clone ? value.clone() : value;
                }
            }
        }
        return this;
    }
    // Style values are handled like this:
    // - They are all stored in _values, which starts empty, with a fallback on
    //   _defaults in _get().
    // - Only the styles that are explicitly set on the object get defined in
    //   _values.
    // - Color values are not stored as converted colors immediately. The raw
    //   value is stored, and conversion only happens in _get().
    _set(key, value) {
        const owner = this.#owner;
        // The styles the owner stands for, as a Group its children's:
        const styles = owner?._getStyles(this, key, true);
        if (styles) {
            for (const style of styles) {
                style._set(key, value);
            }
        }
        // Always store selectedColor in item _values to make sure that group
        // selected bounds and position color is coherent whether it has children
        // or not when the value is set.
        if ((key === 'selectedColor' || !styles) && key in this._defaults) {
            const old = this._values[key];
            if (old !== value) {
                if (colorKeys.has(key)) {
                    // The old value may be a native string or other color description
                    // that wasn't coerced to a color object yet
                    if (old instanceof Color) {
                        Color._setOwner(old, null);
                        old._canvasStyle = null;
                    }
                    if (value instanceof Color) {
                        value = Color._setOwner(value, owner, 
                        // Only provide a key for the owner to set the color again if the
                        // style is to be applied to the children:
                        styles && key);
                    }
                }
                // NOTE: We do not convert the values to Colors here. This only happens
                // once _get() is called.
                this._values[key] = value;
                // Notify the owner of the style change. STYLE is always set,
                // additional flags come from flags, as used for STROKE:
                owner?._changed(flags[key] || Change.STYLE);
            }
        }
    }
    _get(key) {
        const owner = this.#owner;
        const styles = owner?._getStyles(this, key);
        if (styles) {
            const value = Style.merge(styles, key);
            // Color._setOwner() may clone the color if it already has a different
            // owner. Provide the key for the owner to set the color again on the
            // children:
            return value && colorKeys.has(key)
                ? Color._setOwner(value, owner, key)
                : value;
        }
        else {
            return this._getOwn(key);
        }
    }
    _getOwn(key) {
        let value;
        const owner = this.#owner;
        const isColor = colorKeys.has(key);
        if (key in this._defaults) {
            value = this._values[key];
            if (value === undefined) {
                // An unset value comes from the symbol items around the style, if
                // one of them sets it, as their own:
                for (let i = inheritedStyles.length - 1; i >= 0; i--) {
                    const style = inheritedStyles[i];
                    if (style._values[key] !== undefined) {
                        return style._get(key);
                    }
                }
                value = this._defaults[key];
                // Clone defaults if available:
                if (value && value.clone) {
                    value = value.clone();
                }
            }
            else {
                const ctor = isColor ? Color : key === 'shadowOffset' ? Point : null;
                if (ctor && value != null && value.constructor !== ctor) {
                    // Convert to a Color / Point, and store the result of the conversion.
                    this._values[key] = value = new ctor(value);
                }
            }
        }
        // Color._setOwner() may clone the color if it already has a different
        // owner:
        return value && isColor ? Color._setOwner(value, owner) : value;
    }
    // Transforms the gradients and patterns among the style's own fill and
    // stroke colors, see Item#transform():
    _transformColors(matrix, options) {
        for (const key of ['fillColor', 'strokeColor']) {
            const value = this._values[key];
            // Colors are stored as they are set, owned by the style's item, and
            // descriptions of them become colors in _get():
            const color = value instanceof Color ? value : value && this._getOwn(key);
            const type = color?.type;
            if (type === 'gradient' && options?.gradients !== false ||
                type === 'pattern' && options?.patterns !== false) {
                color.transform(matrix);
            }
        }
    }
    equals(style) {
        // Since we're dealing with defaults, loop through style values in both
        // objects and compare with default fall-back. But in the secondary pass
        // only check against keys that weren't already in the first object:
        function compare(style1, style2, secondary) {
            const values1 = style1._values;
            const values2 = style2._values;
            const defaults2 = style2._defaults;
            for (const key of Object.keys(values1)) {
                const value1 = values1[key];
                const value2 = values2[key];
                if (!(secondary && key in values2) &&
                    !equals(value1, value2 === undefined ? defaults2[key] : value2)) {
                    return false;
                }
            }
            return true;
        }
        return (style === this || (style instanceof Style &&
            compare(this, style) &&
            compare(style, this, true)));
    }
    _dispose() {
        for (const color of [this.fillColor, this.strokeColor, this.shadowColor]) {
            if (color) {
                color._canvasStyle = null;
            }
        }
    }
    /**
     * Checks whether the style has a visible fill: a fill color that isn't
     * fully transparent.
     *
     * @return {@true if the style has a visible fill}
     */
    hasFill() {
        const color = this.fillColor;
        return !!color && color.alpha > 0;
    }
    /**
     * Checks whether the style has a visible stroke: a stroke color that isn't
     * fully transparent, and a stroke width above 0.
     *
     * @return {@true if the style has a visible stroke}
     */
    hasStroke() {
        const color = this.strokeColor;
        return !!color && color.alpha > 0 && this.strokeWidth > 0;
    }
    /**
     * Checks whether the style has a visible shadow: a shadow color that isn't
     * fully transparent, with a blur or an offset.
     *
     * @return {@true if the style has a visible shadow}
     */
    hasShadow() {
        const color = this.shadowColor;
        return (!!color &&
            color.alpha > 0 &&
            (this.shadowBlur > 0 || !this.shadowOffset.isZero()));
    }
    /**
     * The view that this style belongs to.
     */
    get view() {
        return this.#project.view;
    }
    // Returns the font as canvas takes it:
    _getCanvasFont() {
        const { fontSize, fontStyle } = this;
        // CSS reads unquoted families only as identifiers, which can't start with
        // digits, so quote all but single words and the ones that are quoted
        // already:
        const families = this.fontFamily.split(',').map((family) => {
            family = family.trim();
            return /^(["'].*|[a-z-]+)$/i.test(family)
                ? family
                : `"${family.replace(/["\\]/g, '\\$&')}"`;
        });
        // Superscripts and subscripts are set smaller, unless the size has a unit:
        const size = hasUnit(fontSize)
            ? fontSize
            : `${+fontSize * baselinePositions[this.baselinePosition].size}px`;
        return ((fontStyle !== 'normal' ? fontStyle + ' ' : '') +
            (this.letterCase === 'small-caps' ? 'small-caps ' : '') +
            `${this.fontWeight} ${size} ${families.join(', ')}`);
    }
    // Returns the letter tracking as canvas takes it: in thousandths of an em,
    // which canvas resolves through the font of the context:
    _getCanvasLetterSpacing() {
        return `${this.letterTracking / 1000}em`;
    }
    // Returns the font size in pixels, which it can be given in other units:
    _getFontSize() {
        const { fontSize } = this;
        return hasUnit(fontSize) ? getPixelSize(this.view, fontSize) : +fontSize;
    }
    // Returns the line height in pixels: automatic ('auto', 1.2, or another
    // factor) of the font size, or fixed, with units as the font size takes them:
    _getLineHeight() {
        const { lineHeight } = this;
        return lineHeight === 'auto'
            ? autoLineHeight * this._getFontSize()
            : typeof lineHeight === 'string'
                ? getPixelSize(this.view, lineHeight)
                : lineHeight * this._getFontSize();
    }
    static {
        registerClasses({ Style: this });
        // Iterate over all style properties to inject their getters and setters:
        for (const key of Style.keys) {
            inject(this.prototype, {
                get [key]() {
                    return this._get(key);
                },
                set [key](value) {
                    this._set(key, value);
                }
            });
        }
    }
}
// Checks whether the font size has a unit, as a string that isn't a number:
function hasUnit(size) {
    return isNaN(+size);
}
