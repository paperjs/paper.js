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
import { Base, ChangeFlag, Color, LinkedPoint, Point, cloneValue, equals, getFrozenCopy, getPixelSize, getScope, inject, isPlainObject, registerClasses } from "../internal.js";
// Defaults for items without text-styles (PathItem, Shape, Raster, ...):
export const itemStyleDefaults = {
    // Paths
    fillColor: null,
    fillRule: 'nonzero',
    strokeColor: null,
    strokeWidth: 1,
    strokeCap: 'butt',
    strokeJoin: 'miter',
    strokeAlignment: 'center',
    strokeScaling: true,
    miterLimit: 10,
    dashOffset: 0,
    dashArray: Object.freeze([]),
    dashAlignment: 'exact',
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
    // Whether there is a stroke decides the stroke bounds, see hasStroke():
    strokeColor: ChangeFlag.STROKE | ChangeFlag.PAINT,
    strokeWidth: ChangeFlag.STROKE,
    strokeCap: ChangeFlag.STROKE,
    strokeJoin: ChangeFlag.STROKE,
    strokeAlignment: ChangeFlag.STROKE,
    // The dashes of strokes are their geometry too, see PathItem#dash():
    dashArray: ChangeFlag.STROKE,
    dashOffset: ChangeFlag.STROKE,
    dashAlignment: ChangeFlag.STROKE,
    // strokeScaling can change the coordinates of cached path items
    strokeScaling: ChangeFlag.STROKE | ChangeFlag.GEOMETRY,
    miterLimit: ChangeFlag.STROKE,
    // Aligned strokes are cut to the area that the fill covers:
    fillRule: ChangeFlag.STROKE | ChangeFlag.PAINT,
    // Shadows change the bounds as strokes do, see Item#previewBounds:
    shadowColor: ChangeFlag.STROKE | ChangeFlag.PAINT,
    shadowBlur: ChangeFlag.STROKE,
    shadowOffset: ChangeFlag.STROKE
};
const styleKeys = Object.keys(groupStyleDefaults);
// The keys of the color properties, which _getOwn() converts to colors:
const colorKeys = new Set(styleKeys.filter(key => key.endsWith('Color')));
// The keys of the properties that can be points, see _set() and _get():
const pointKeys = new Set(['shadowOffset', 'letterScaling']);
// The keys of the properties that shape the outlines of strokes, and of all
// that symbol items can provide, see getInheritedKey():
export const strokeKeys = styleKeys.filter(key => /^(stroke|dash|miter|fillRule)/.test(key) && !colorKeys.has(key));
export const itemStyleKeys = Object.keys(itemStyleDefaults);
for (const key of styleKeys) {
    // All text properties but the decorations change the layout:
    if (!(key in itemStyleDefaults) &&
        key !== 'underline' &&
        key !== 'strikethrough') {
        flags[key] = ChangeFlag.GEOMETRY;
    }
}
// Injects style getters and setters into the class, which redirect calls
// to the linked style object. This is the style that items are drawn in, which
// for the paths of a compound path is that of the compound path, see
// Path#style:
export function defineStyleAccessors(ctor) {
    for (const key of Style.keys) {
        inject(ctor.prototype, {
            get [key]() {
                return this.style._get(key);
            },
            set [key](value) {
                this.style._set(key, value);
            }
        });
    }
}
// The styles of the symbol items that are being drawn, measured or hit-tested,
// the innermost last. They provide the values that the content of their
// definitions leaves unset, as the <use> elements of SVG do, see SymbolItem:
const inheritedStyles = [];
// The change flags of all the values that they set:
let inheritedFlags = 0;
// The most results that an item keeps for different inherited values, as
// animated styles provide ever new ones:
const maxInherited = 1000;
/**
 * Calls the callback with the style providing the values that the styles read
 * meanwhile leave unset, and returns its result.
 *
 * @private
 */
export function withInheritedStyle(style, callback) {
    const styleFlags = getSetFlags(style);
    if (!styleFlags) {
        return callback();
    }
    const outerFlags = inheritedFlags;
    inheritedStyles.push(style);
    inheritedFlags |= styleFlags;
    try {
        return callback();
    }
    finally {
        inheritedStyles.pop();
        inheritedFlags = outerFlags;
    }
}
/**
 * Returns whether styles read now may take unset values from a symbol item,
 * see {@link withInheritedStyle()}: any values, or only those whose changes
 * have one of the flags. What depends on these can't be kept on the items, as
 * all placements of a symbol share them.
 *
 * @private
 */
export function isInheritingStyle(flags = ~0) {
    return (inheritedFlags & flags) !== 0;
}
/**
 * Returns a key for what depends on the style of an item, which tells apart
 * the values that symbol items provide for the style keys. It is empty if
 * there are none, and `null` if a gradient or pattern is among them, as these
 * can change in place.
 *
 * @private
 */
export function getInheritedKey(keys) {
    let inheritedKey = '';
    if (isInheritingStyle()) {
        for (const key of keys) {
            const style = getInheritedStyle(key);
            if (style) {
                const valueKey = getValueKey(style._getOwn(key));
                if (valueKey === null) {
                    return null;
                }
                inheritedKey += `${key}:${valueKey};`;
            }
        }
    }
    return inheritedKey;
}
/**
 * Adds a result to those that an item keeps by their inherited values, see
 * {@link getInheritedKey()}, and returns it.
 *
 * @private
 */
export function keepInherited(results, key, result) {
    if (results.size >= maxInherited) {
        results.clear();
    }
    results.set(key, result);
    return result;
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
    // The paint that the style resolves to, see #_getPaint():
    _paint;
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
    set(style) {
        // If the passed style object is also a Style, clone its colors rather than
        // taking them over. Other values are copied where they are set.
        const isStyle = style instanceof Style;
        // Use the other style's _values object for iteration
        const values = isStyle ? style._values : style;
        for (const key in values) {
            if (key in this._defaults) {
                const value = values[key];
                this[key] =
                    isStyle && value instanceof Color ? value.clone() : value;
            }
        }
        return this;
    }
    // Takes over the values of the other style and unsets all others, which #set()
    // would keep:
    _copy(style) {
        for (const key of Object.keys(this._values)) {
            if (style._values[key] === undefined) {
                this._set(key, undefined);
            }
        }
        this.set(style);
    }
    // Style values are handled like this:
    // - They are all stored in _values, which starts empty, with a fallback on
    //   _defaults in _get().
    // - Only the styles that are explicitly set on the object get defined in
    //   _values.
    // - Color values are not stored as converted colors immediately. The raw
    //   value is stored, and conversion only happens in _get().
    // - Points, lists and objects are stored as copies, so nobody else can change
    //   them. Points are changed through those that _get() returns, and lists and
    //   objects are frozen.
    _set(key, value) {
        const owner = this.#owner;
        const isColor = colorKeys.has(key);
        if (!isColor) {
            value = getOwnValue(key, value);
        }
        // The styles the owner stands for, as a Group its children's:
        const styles = owner?._getStylesToSet?.(key) ?? owner?._getStyles(key);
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
            if (isColor ? old !== value : !equals(old, value)) {
                if (isColor) {
                    // The old value may be a native string or other color description
                    // that wasn't coerced to a color object yet
                    if (old instanceof Color) {
                        Color._setOwner(old, null);
                        old._clearCache();
                    }
                    // Colors are converted once _get() is called, except those that use
                    // swatches, gradients and patterns, which tell them of changes:
                    if (isSharedColor(value)) {
                        value = new Color(value);
                    }
                    if (value instanceof Color) {
                        value = Color._setOwner(value, owner, key, 
                        // The owner sets the color again if the style is to be applied
                        // to the children:
                        !!styles, true);
                    }
                }
                this._values[key] = value;
                this._paint = undefined;
                // Notify the owner of the style change, with the key's own flags,
                // such as STROKE or GEOMETRY, or else STYLE:
                owner?._changed(getChangeFlags(key));
            }
        }
    }
    _get(key) {
        const owner = this.#owner;
        const styles = owner?._getStyles(key);
        const value = styles ? getMergedValue(styles, key) : this._getOwn(key);
        // Color._setOwner() may clone the color if it already has a different
        // owner. The owner sets the merged color again on the children:
        return value instanceof Point
            ? new LinkedPoint(value.x, value.y, this, key)
            : styles && value && colorKeys.has(key)
                ? Color._setOwner(value, owner, key, true)
                : value;
    }
    _getOwn(key) {
        const defaults = this._defaults;
        let value = this._values[key];
        if (value === undefined) {
            if (!(key in defaults))
                return undefined;
            // An unset value comes from the symbol items around the style, if
            // one of them sets it, as their own:
            const style = getInheritedStyle(key);
            if (style) {
                return style._getOwn(key);
            }
            const def = defaults[key];
            if (def === null || typeof def !== 'object')
                return def;
            value = cloneValue(def);
        }
        else if (value !== null &&
            colorKeys.has(key) &&
            value.constructor !== Color) {
            // Convert to a color, and store the result of the conversion.
            this._values[key] = value = new Color(value);
        }
        // Color._setOwner() may clone the color if it already has a different
        // owner:
        return value instanceof Color
            ? Color._setOwner(value, this.#owner, key)
            : value;
    }
    // Returns what the style paints, resolved from its own values once until
    // they change, or their colors, see Item#_changed(). Symbol items lend their
    // values while their content is drawn, so the paint resolved with them
    // isn't kept:
    _getPaint() {
        return isInheritingStyle()
            ? resolvePaint(this)
            : (this._paint ??= resolvePaint(this));
    }
    // Transforms the gradients and patterns among the style's own fill and
    // stroke colors, see Item#transform():
    _transformColors(matrix, options) {
        for (const key of ['fillColor', 'strokeColor']) {
            const value = this._values[key];
            // Colors are stored as they are set, owned by the style's item, and
            // descriptions of them become colors in _get():
            const color = value ? this._getOwn(key) : null;
            const type = color?.type;
            if (/^(gradient|freeform)$/.test(type) && options?.gradients !== false ||
                type === 'pattern' && options?.patterns !== false) {
                color.transform(matrix);
            }
        }
    }
    equals(style) {
        // Since we're dealing with defaults, compare the values set in either
        // style with those of the other, falling back on its defaults:
        const isEqual = (style1, style2, key) => {
            const value2 = style2._values[key];
            return equals(style1._values[key], value2 === undefined ? style2._defaults[key] : value2);
        };
        const { _values: values } = this;
        return (style === this || (style instanceof Style &&
            Object.keys(values).every(key => isEqual(this, style, key)) &&
            // Only compare the keys that this style doesn't set itself:
            Object.keys(style._values).every(key => key in values || isEqual(style, this, key))));
    }
    _dispose() {
        for (const key of colorKeys) {
            const value = this._values[key];
            if (value instanceof Color) {
                value._clearCache();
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
    // Returns the font as canvas takes it, at the font size in pixels:
    _getCanvasFont(fontSize) {
        const { fontStyle } = this;
        // CSS reads unquoted families only as identifiers, which can't start with
        // digits, so quote all but single words and the ones that are quoted
        // already:
        const families = this.fontFamily.split(',').map(family => {
            family = family.trim();
            return /^(["'].*|[a-z-]+)$/i.test(family)
                ? family
                : `"${family.replace(/["\\]/g, '\\$&')}"`;
        });
        // Superscripts and subscripts are set smaller:
        const { size } = baselinePositions[this.baselinePosition];
        return ((fontStyle !== 'normal' ? fontStyle + ' ' : '') +
            (this.letterCase === 'small-caps' ? 'small-caps ' : '') +
            `${this.fontWeight} ${fontSize * size}px ` +
            families.join(', '));
    }
    // Returns the letter tracking as canvas takes it: in thousandths of an em,
    // which canvas resolves through the font of the context:
    _getCanvasLetterSpacing() {
        return `${this.letterTracking / 1000}em`;
    }
    // Returns the font size in pixels, which it can be given in other units:
    _getFontSize() {
        const { fontSize } = this;
        return hasUnit(fontSize)
            ? getPixelSize(this.view, fontSize)
            : +fontSize;
    }
    // Returns the line height in pixels: automatic ('auto', 1.2, or another
    // factor) of the font size in pixels, or fixed, with units as the font size
    // takes them:
    _getLineHeight(fontSize) {
        const { lineHeight } = this;
        return lineHeight === 'auto'
            ? autoLineHeight * fontSize
            : hasUnit(lineHeight)
                ? getPixelSize(this.view, lineHeight)
                : +lineHeight * fontSize;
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
// Checks whether a size has a unit, as a string that isn't a number:
function hasUnit(size) {
    return isNaN(+size);
}
// Returns whether the description of a color uses a swatch, gradient or
// pattern, which keep the colors that use them, see Color#_changed(), or the
// colors of a freeform gradient, which can refer to swatches:
function isSharedColor(value) {
    const [first] = Array.isArray(value) ? value : [value];
    return (first instanceof Base && !(first instanceof Color) ||
        /^(swatch|gradient|freeform|pattern)$/.test(first) ||
        isPlainObject(first) && !!(first.swatch ||
            first.gradient ||
            first.pattern ||
            first.points ||
            first.stops));
}
// Returns the value as a style keeps it, see Style#_set():
function getOwnValue(key, value) {
    return (pointKeys.has(key) &&
        value != null &&
        !(key === 'letterScaling' && typeof value === 'number'))
        ? new Point(value)
        : getFrozenCopy(value);
}
// Returns the value that all styles share for key, or undefined if they
// differ:
function getMergedValue(styles, key) {
    const value = styles[0]?._get(key);
    return styles.slice(1).every(style => equals(style._get(key), value))
        ? value
        : undefined;
}
// Returns the change flags of the values that the style sets:
function getSetFlags(style) {
    const values = style._values;
    let setFlags = 0;
    for (const key in values) {
        if (values[key] !== undefined) {
            setFlags |= getChangeFlags(key);
        }
    }
    return setFlags;
}
// Returns the style of the innermost symbol item that sets the value:
function getInheritedStyle(key) {
    for (let i = inheritedStyles.length - 1; i >= 0; i--) {
        const style = inheritedStyles[i];
        if (style._values[key] !== undefined) {
            return style;
        }
    }
    return null;
}
function getValueKey(value) {
    if (value instanceof Color) {
        return value._isSolid() ? `${value.type},${value.components}` : null;
    }
    else {
        return value instanceof Point ? `${value.x},${value.y}` : `${value}`;
    }
}
function getChangeFlags(key) {
    return flags[key] || ChangeFlag.PAINT;
}
function resolvePaint(style) {
    const fill = style._getOwn('fillColor');
    const strokeColor = style._getOwn('strokeColor');
    const strokeWidth = strokeColor && strokeColor.alpha > 0 ? style._getOwn('strokeWidth') : 0;
    let stroke = null;
    if (strokeColor && strokeWidth > 0) {
        const dashArray = style._getOwn('dashArray');
        stroke = {
            color: strokeColor,
            width: strokeWidth,
            join: style._getOwn('strokeJoin'),
            cap: style._getOwn('strokeCap'),
            miterLimit: style._getOwn('miterLimit'),
            dashArray: dashArray?.length ? dashArray : null,
            dashOffset: style._getOwn('dashOffset'),
            dashAlignment: style._getOwn('dashAlignment'),
            scaling: style._getOwn('strokeScaling')
        };
    }
    const shadowColor = style._getOwn('shadowColor');
    let shadow = null;
    if (shadowColor && shadowColor.alpha > 0) {
        const shadowBlur = style._getOwn('shadowBlur');
        const shadowOffset = style._getOwn('shadowOffset');
        if (shadowBlur > 0 || !shadowOffset.isZero()) {
            shadow = { color: shadowColor, blur: shadowBlur, offset: shadowOffset };
        }
    }
    return {
        fill: fill && fill.alpha > 0 ? fill : null,
        fillRule: style._getOwn('fillRule'),
        paintOrder: style._getOwn('paintOrder'),
        stroke,
        shadow
    };
}
