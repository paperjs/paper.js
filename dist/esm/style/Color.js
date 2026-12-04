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
var _a;
import { Base, Change, EPSILON, Formatter, Gradient, Matrix, PatternDefinition, Point, equals, getContext, inject, isPlainObject, registerClasses, serialize } from "../internal.js";
// How far inside the radius the highlight of a radial gradient is kept:
const highlightInset = 0.1;
// Link color types to component indices and types:
const types = {
    gray: ['gray'],
    rgb: ['red', 'green', 'blue'],
    hsb: ['hue', 'saturation', 'brightness'],
    hsl: ['hue', 'saturation', 'lightness'],
    gradient: ['gradient', 'origin', 'destination', 'highlight', 'aspect'],
    pattern: ['pattern', 'matrix']
};
// Parsers of values for setters, by type and property
const componentParsers = {};
// Cache and canvas context for color name lookup
const namedColors = {
    // node-canvas appears to return wrong values for 'transparent'. Fix it by
    // having it pre-cached here:
    transparent: [0, 0, 0, 0]
};
let colorCtx;
// The gradient points are in the coordinates of the item's parent. If the
// item's content is transformed by a matrix, get them into its own
// coordinates by the inverse, and then through the strokeMatrix:
function getCanvasTransform(matrix, strokeMatrix) {
    const inverse = matrix?.inverted();
    return strokeMatrix && inverse
        ? strokeMatrix.appended(inverse)
        : strokeMatrix ?? inverse ?? null;
}
// Transforms the origin, destination, highlight and aspect of the gradient
// color's components into those of `dest`, which may be the components
// themselves, exactly for any matrix.
function transformGradient(components, dest, matrix) {
    const origin = components[1];
    const highlight = components[3];
    let aspect = components[4];
    const along = components[2].subtract(origin);
    const across = along.rotate(90);
    // Vectors map without the translation:
    const linear = matrix._shiftless();
    const u = linear._transformPoint(along);
    const start = matrix._transformPoint(origin);
    let vector = u;
    if (!along.isZero()) {
        if (components[0]._radial) {
            // The ellipse with the radius along the gradient and the aspect across
            // it maps to the ellipse of the vectors u and w. Its radii and axis
            // follow from the parts of [u w] that rotate and that reflect, p and q:
            const w = linear._transformPoint(across.multiply(aspect));
            const v = w.rotate(-90);
            const p = u.add(v);
            const q = u.subtract(v);
            const pLength = p.length;
            const qLength = q.length;
            let major = (pLength + qLength) / 2;
            const minor = Math.abs(pLength - qLength) / 2;
            let axis = u.normalize();
            aspect = 1;
            // Without either part, the ellipse is a circle:
            if (Math.min(pLength, qLength) > EPSILON * major) {
                axis = new Point({ angle: (p.angle + q.angle) / 2, length: 1 });
                // Take the axis closest to the mapped one:
                if (Math.abs(axis.cross(u)) > Math.abs(axis.dot(u))) {
                    axis = axis.rotate(90);
                    aspect = major / minor;
                    major = minor;
                }
                else {
                    aspect = minor / major;
                }
                if (axis.dot(u) < 0) {
                    axis = axis.negate();
                }
            }
            vector = axis.multiply(major);
        }
        else {
            // Linear gradients keep their stripes, which run across them: the
            // destination is where the line from the origin at right angles to the
            // mapped stripes meets the mapped end stripe.
            const stripe = linear._transformPoint(across);
            const normal = stripe.rotate(90);
            if (!normal.isZero()) {
                vector = normal.multiply(u.dot(normal) / normal.dot(normal));
            }
        }
    }
    dest[1] = (dest[1] ?? new Point())._set(start.x, start.y);
    dest[2] = (dest[2] ?? new Point())._set(start.x + vector.x, start.y + vector.y);
    if (highlight) {
        dest[3] = matrix._transformPoint(highlight, dest[3]);
    }
    dest[4] = aspect;
    return dest;
}
// The matrix that stretches the circle of an elliptical radial gradient into
// its ellipse, around its origin and along its axis:
function getEllipseMatrix(components) {
    const aspect = components[4];
    if (components[0]._radial && aspect !== 1) {
        const origin = components[1];
        const { angle } = components[2].subtract(origin);
        return new Matrix()
            .translate(origin)
            .rotate(angle)
            .scale(1, aspect)
            .rotate(-angle)
            .translate(origin.negate());
    }
    return null;
}
function fromCSS(string) {
    let match = (string.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})([\da-f]{2})?$/i) ||
        string.match(/^#([\da-f])([\da-f])([\da-f])([\da-f])?$/i));
    let type = 'rgb';
    let components;
    if (match) {
        // Hex with optional alpha channel:
        const amount = match[4] ? 4 : 3;
        components = new Array(amount);
        for (let i = 0; i < amount; i++) {
            const value = match[i + 1];
            components[i] = (parseInt(value.length === 1 ? value + value : value, 16) / 255);
        }
    }
    else if ((match = string.match(/^(rgb|hsl)a?\((.*)\)$/))) {
        // RGB / RGBA or HSL / HSLA
        type = match[1];
        const parts = match[2].trim().split(/[,\s]+/g);
        const isHSL = type === 'hsl';
        components = [];
        for (let i = 0, l = Math.min(parts.length, 4); i < l; i++) {
            const part = parts[i];
            // Use `parseFloat()` instead of `+value` to parse '\d+%' to float for
            // HSL:
            let value = parseFloat(part);
            if (isHSL) {
                if (i === 0) {
                    // handle 'deg', 'turn', 'rad' 'grad':
                    const unit = part.match(/([a-z]*)$/)[1];
                    value *= {
                        turn: 360,
                        rad: 180 / Math.PI,
                        grad: 0.9 // 360 / 400
                    }[unit] || 1;
                }
                else if (i < 3) {
                    // Percentages to 0..1
                    value /= 100;
                }
            }
            else if (i < 3) {
                // RGB color values to 0..1
                value /= /%$/.test(part) ? 100 : 255;
            }
            components[i] = value;
        }
    }
    else {
        // Named
        let color = namedColors[string];
        if (!color) {
            // Use a canvas to draw with the given name, then retrieve RGB values and
            // build a cache for all the used colors.
            if (!colorCtx) {
                colorCtx = getContext({ width: 1, height: 1 }, {
                    willReadFrequently: true
                });
                if (colorCtx) {
                    colorCtx.globalCompositeOperation = 'copy';
                }
            }
            if (colorCtx) {
                // Set the current fillStyle to transparent, so that it will be
                // transparent instead of the previously set color in case the new
                // color can not be interpreted.
                colorCtx.fillStyle = 'rgba(0,0,0,0)';
                // Set the fillStyle of the context to the passed name and fill the
                // canvas with it, then retrieve the data for the drawn pixel:
                colorCtx.fillStyle = string;
                colorCtx.fillRect(0, 0, 1, 1);
                const { data } = colorCtx.getImageData(0, 0, 1, 1);
                color = namedColors[string] = [
                    data[0] / 255,
                    data[1] / 255,
                    data[2] / 255
                ];
            }
            else {
                // Without a canvas, CSS color names can't be resolved.
                color = [0, 0, 0];
            }
        }
        components = color.slice();
    }
    return [type, components];
}
// For hsb-rgb conversion, used to lookup the right parameters in the values
// array.
const hsbIndices = [
    [0, 3, 1], // 0
    [2, 0, 1], // 1
    [1, 0, 3], // 2
    [1, 2, 0], // 3
    [3, 1, 0], // 4
    [0, 1, 2] // 5
];
// The hue of the RGB components in degrees, from their maximum and its
// distance to their minimum:
function getHue(r, g, b, max, delta) {
    return delta === 0
        ? 0
        : 60 * (max === r
            ? (g - b) / delta + (g < b ? 6 : 0)
            : max === g
                ? (b - r) / delta + 2
                : (r - g) / delta + 4);
}
// Calling convention for converters: The components are passed as an
// arguments list, and returned as an array. alpha is left out, because the
// conversion does not change it.
const converters = {
    'rgb-hsb'(r, g, b) {
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const delta = max - min;
        return [getHue(r, g, b, max, delta), max === 0 ? 0 : delta / max, max];
    },
    'hsb-rgb'(h, s, b) {
        // Scale h to 0..6 with modulo for negative values too
        h = (((h / 60) % 6) + 6) % 6;
        const i = Math.floor(h); // 0..5
        const f = h - i;
        const indices = hsbIndices[i];
        const v = [
            b, // b, index 0
            b * (1 - s), // p, index 1
            b * (1 - s * f), // q, index 2
            b * (1 - s * (1 - f)) // t, index 3
        ];
        return [v[indices[0]], v[indices[1]], v[indices[2]]];
    },
    // HSL code is based on:
    // http://mjijackson.com/2008/02/rgb-to-hsl-and-rgb-to-hsv-color-model-conversion-algorithms-in-javascript
    'rgb-hsl'(r, g, b) {
        const max = Math.max(r, g, b);
        const min = Math.min(r, g, b);
        const delta = max - min;
        const achromatic = delta === 0;
        const h = getHue(r, g, b, max, delta);
        const l = (max + min) / 2;
        const s = achromatic
            ? 0
            : l < 0.5
                ? delta / (max + min)
                : delta / (2 - max - min);
        return [h, s, l];
    },
    'hsl-rgb'(h, s, l) {
        // Scale h to 0..1 with modulo for negative values too
        h = (((h / 360) % 1) + 1) % 1;
        if (s === 0) {
            return [l, l, l];
        }
        const t3s = [h + 1 / 3, h, h - 1 / 3];
        const t2 = l < 0.5 ? l * (1 + s) : l + s - l * s;
        const t1 = 2 * l - t2;
        const c = [];
        for (let i = 0; i < 3; i++) {
            let t3 = t3s[i];
            if (t3 < 0) {
                t3 += 1;
            }
            if (t3 > 1) {
                t3 -= 1;
            }
            c[i] =
                6 * t3 < 1
                    ? t1 + (t2 - t1) * 6 * t3
                    : 2 * t3 < 1
                        ? t2
                        : 3 * t3 < 2
                            ? t1 + (t2 - t1) * ((2 / 3) - t3) * 6
                            : t1;
        }
        return c;
    },
    'rgb-gray'(r, g, b) {
        // Using the standard NTSC conversion formula that is used for calculating
        // the effective luminance of an RGB color:
        // http://www.mathworks.com/support/solutions/en/data/1-1ASCU/index.html?solution=1-1ASCU
        return [r * 0.2989 + g * 0.587 + b * 0.114];
    },
    'gray-rgb'(g) {
        return [g, g, g];
    },
    'gray-hsb'(g) {
        return [0, 0, g];
    },
    'gray-hsl'(g) {
        // Grays have equal maximum and minimum, so their lightness is their
        // brightness:
        return [0, 0, g];
    },
    // Gradients and patterns don't convert to other types, but this lets their
    // component accessors and operators read the components as undefined:
    'gradient-rgb'( /* gradient */) {
        return [];
    },
    'rgb-gradient'( /* r, g, b */) {
        return [];
    },
    'pattern-rgb'( /* pattern */) {
        return [];
    },
    'rgb-pattern'( /* r, g, b */) {
        return [];
    }
};
/**
 * All properties and functions that expect color values in the form
 * of instances of Color objects, also accept named colors and hex values as
 * strings which are then converted to instances of
 * {@link Color} internally.
 *
 * @classexample {@paperscript}
 * // Named color values:
 *
 * // Create a circle shaped path at {x: 80, y: 50}
 * // with a radius of 30.
 * var circle = Path.circle(new Point(80, 50), 30);
 *
 * // Pass a color name to the fillColor property, which is internally
 * // converted to a Color.
 * circle.fillColor = 'green';
 *
 * @classexample {@paperscript}
 * // Hex color values:
 *
 * // Create a circle shaped path at {x: 80, y: 50}
 * // with a radius of 30.
 * var circle = Path.circle(new Point(80, 50), 30);
 *
 * // Pass a hex string to the fillColor property, which is internally
 * // converted to a Color.
 * circle.fillColor = '#ff0000';
 */
export class Color extends Base {
    // Set by #set(), which the constructor calls:
    #type;
    #components;
    #alpha;
    #owner = null;
    #key = null;
    // The cached style for drawing, which Style clears when disposing:
    _canvasStyle = null;
    constructor(...args) {
        super();
        this.set(...args);
    }
    set(...args) {
        // We are storing color internally as an array of components
        let [arg] = args;
        // If first argument is an array, replace arguments with it.
        if (Array.isArray(arg)) {
            args = arg;
            arg = args[0];
        }
        let type;
        let components;
        let alpha;
        let values;
        // First see if it's a type string argument, and if so, set it and shift
        // it out of the arguments list.
        let argType = arg != null && typeof arg;
        if (argType === 'string' && arg in types) {
            type = arg;
            arg = args[1];
            if (Array.isArray(arg)) {
                // Internal constructor that is called with the following arguments,
                // without parsing: (type, components, alpha)
                components = arg;
                alpha = args[2];
            }
            else {
                // Shift type out of the arguments, and process normally.
                args = args.slice(1);
                argType = typeof arg;
            }
        }
        if (!components) {
            // Determine if there is a values array
            values =
                argType === 'number'
                    ? args
                    : // Array-like objects too:
                        argType === 'object' && arg.length != null
                            ? arg
                            : null;
            // The various branches below produce a values array if the values still
            // need parsing, and a components array if they are already parsed.
            if (values) {
                type ??=
                    values.length >= 3
                        ? 'rgb'
                        : 'gray';
                const { length } = types[type];
                alpha = values[length];
                if (values.length > length) {
                    values = values.slice(0, length);
                }
            }
            else if (argType === 'string') {
                ;
                [type, components] = fromCSS(arg);
                if (components.length === 4) {
                    alpha = components[3];
                    components.length--;
                }
            }
            else if (argType === 'object') {
                if (arg.constructor === _a) {
                    type = arg.#type;
                    components = arg.#components.slice();
                    alpha = arg.#alpha;
                    // Clone all points and the matrix, since they belong to the other
                    // color already.
                    if (type === 'gradient') {
                        for (let i = 1; i < 4; i++) {
                            components[i] = components[i]?.clone();
                        }
                    }
                    else if (type === 'pattern') {
                        components[1] = components[1].clone();
                    }
                }
                else if (arg.constructor === Gradient) {
                    type = 'gradient';
                    values = args;
                }
                else if (arg.constructor === PatternDefinition) {
                    type = 'pattern';
                    values = args;
                }
                else {
                    // Determine type by presence of object property names
                    type =
                        'hue' in arg
                            ? 'lightness' in arg
                                ? 'hsl'
                                : 'hsb'
                            : 'gradient' in arg || 'stops' in arg || 'radial' in arg
                                ? 'gradient'
                                : 'pattern' in arg
                                    ? 'pattern'
                                    : 'gray' in arg
                                        ? 'gray'
                                        : 'rgb';
                    // Convert to array and parse in one loop, for efficiency. The
                    // gradient parser reads the components, so set them first:
                    const properties = types[type];
                    const parsers = componentParsers[type];
                    this.#components = components = [];
                    for (let i = 0, l = properties.length; i < l; i++) {
                        let value = arg[properties[i]];
                        // Allow implicit definition of gradients through stops / radial
                        // properties. Conversion happens here on the fly:
                        if (value == null &&
                            !i &&
                            type === 'gradient' &&
                            'stops' in arg) {
                            value = { stops: arg.stops, radial: arg.radial };
                        }
                        value = parsers[i].call(this, value);
                        if (value != null) {
                            components[i] = value;
                        }
                    }
                    alpha = arg.alpha;
                }
            }
        }
        // Default fallbacks: rgb, black
        this.#type = type || 'rgb';
        if (!components) {
            // Produce a components array now, and parse values. Even if no values
            // are defined, parsers are still called to produce defaults.
            this.#components = components = [];
            const parsers = componentParsers[this.#type];
            for (let i = 0, l = parsers.length; i < l; i++) {
                const value = parsers[i].call(this, values?.[i]);
                if (value != null) {
                    components[i] = value;
                }
            }
        }
        this.#components = components;
        this.#alpha = alpha;
        return this;
    }
    _serialize(options, dictionary) {
        const { components } = this;
        const hasAlpha = this.#alpha != null;
        // Leave out the aspect of circles, and with it an unset highlight, and
        // the identity matrix of patterns, unless the alpha follows:
        if (this.#type === 'gradient' && components[4] === 1 && !hasAlpha) {
            components.length = components[3] ? 4 : 3;
        }
        if (this.#type === 'pattern' &&
            components[1].isIdentity() &&
            !hasAlpha) {
            components.length = 1;
        }
        return serialize(
        // We can omit the type for gray and rgb:
        /^(gray|rgb)$/.test(this.#type)
            ? components
            : [this.#type, ...components], options, true, dictionary);
    }
    /**
     * Called by various setters whenever a color value changes
     */
    _changed() {
        this._canvasStyle = null;
        const owner = this.#owner;
        if (owner) {
            if (this.#key) {
                owner[this.#key] = this;
            }
            else {
                owner._changed(Change.STYLE);
            }
        }
    }
    /**
     * @return the converted components as an array
     */
    _convert(type) {
        const components = this.#components;
        const converter = converters[`${this.#type}-${type}`];
        return this.#type === type
            ? components.slice()
            : converter
                ? converter(...components)
                : // Convert to and from rgb if no direct converter exists
                    converters[`rgb-${type}`](...converters[`${this.#type}-rgb`](...components));
    }
    /**
     * Converts the color to another type.
     *
     * @param type the color type to convert to. Possible values:
     * {@values 'rgb', 'gray', 'hsb', 'hsl'}
     * @return the converted color as a new instance
     */
    convert(type) {
        return new _a(type, this._convert(type), this.#alpha);
    }
    /**
     * The type of the color as a string.
     *
     * @values 'rgb', 'gray', 'hsb', 'hsl', 'gradient', 'pattern'
     *
     * @example
     * var color = new Color(1, 0, 0);
     * console.log(color.type); // 'rgb'
     */
    get type() {
        return this.#type;
    }
    set type(type) {
        this.#components = this._convert(type);
        this.#type = type;
    }
    /**
     * The color components that define the color, including the alpha value
     * if defined.
     */
    get components() {
        const components = this.#components.slice();
        if (this.#alpha != null) {
            components.push(this.#alpha);
        }
        return components;
    }
    /**
     * The color's alpha value as a number between `0` and `1`.
     * All colors of the different subclasses support alpha values.
     *
     * @default 1
     *
     * @example {@paperscript}
     * // A filled path with a half transparent stroke:
     * var circle = Path.circle(new Point(80, 50), 30);
     *
     * // Fill the circle with red and give it a 20pt green stroke:
     * circle.style = {
     *  fillColor: 'red',
     *  strokeColor: 'green',
     *  strokeWidth: 20
     * };
     *
     * // Make the stroke half transparent:
     * circle.strokeColor.alpha = 0.5;
     */
    get alpha() {
        return this.#alpha != null ? this.#alpha : 1;
    }
    set alpha(alpha) {
        this.#alpha = alpha == null ? null : Math.min(Math.max(alpha, 0), 1);
        this._changed();
    }
    /**
     * Checks if the color has an alpha value.
     *
     * @return {@true if the color has an alpha value}
     */
    hasAlpha() {
        return this.#alpha != null;
    }
    equals(color) {
        const other = isPlainObject(color) || Array.isArray(color) || typeof color === 'string'
            ? _a.from(color)
            : color;
        return (other === this || (other instanceof _a &&
            this.#type === other.#type &&
            this.alpha === other.alpha &&
            equals(this.#components, other.#components)));
    }
    /**
     * Returns a copy of the color object.
     *
     * @return a copy of the color object
     */
    clone() {
        return new _a(this);
    }
    /**
     * {@grouptitle String Representations}
     * @return a string representation of the color
     */
    toString() {
        const properties = types[this.#type];
        const parts = [];
        // Gradients and patterns have objects among their components:
        const isObject = /^(gradient|pattern)$/.test(this.#type);
        const { instance } = Formatter;
        for (let i = 0, l = properties.length; i < l; i++) {
            const value = this.#components[i];
            if (value != null) {
                parts.push(`${properties[i]}: ${isObject ? value : instance.number(value)}`);
            }
        }
        if (this.#alpha != null) {
            parts.push(`alpha: ${instance.number(this.#alpha)}`);
        }
        return `{ ${parts.join(', ')} }`;
    }
    /**
     * Returns the color as a CSS string.
     *
     * @param hex whether to return the color in hexadecimal
     *     representation or as a CSS RGB / RGBA string
     * @return a CSS string representation of the color
     */
    toCSS(hex) {
        const convert = (value) => Math.round((value < 0 ? 0 : value > 1 ? 1 : value) * 255);
        const [red, green, blue] = this._convert('rgb').map(convert);
        const alpha = hex || this.#alpha == null ? 1 : this.#alpha;
        return hex
            ? '#' +
                ((1 << 24) + (red << 16) + (green << 8) + blue).toString(16).slice(1)
            : alpha < 1
                ? `rgba(${red},${green},${blue},${alpha < 0 ? 0 : alpha})`
                : `rgb(${red},${green},${blue})`;
    }
    // Returns the components of a gradient color in the coordinates it's drawn
    // in, see getCanvasTransform():
    #getCanvasComponents(matrix, strokeMatrix) {
        const components = this.#components;
        const transform = getCanvasTransform(matrix, strokeMatrix);
        return transform
            ? transformGradient(components, [components[0]], transform)
            : components;
    }
    // Returns the matrix that elliptical radial gradients are drawn through, as
    // canvas only draws circles, or null for other colors. See paintItem():
    _getEllipseMatrix(matrix, strokeMatrix) {
        return ((this.#type === 'gradient' &&
            getEllipseMatrix(this.#getCanvasComponents(matrix, strokeMatrix))) ||
            null);
    }
    // Pass true for `isEllipse` to get an elliptical radial gradient as the
    // circle to draw through #_getEllipseMatrix(). Strokes and text can't be
    // drawn through a matrix without distorting them, so they draw such
    // gradients as circles.
    toCanvasStyle(ctx, matrix, strokeMatrix, isEllipse) {
        // Patterns are drawn at the resolution of the context, which changes
        // without notifying the color, so they aren't cached. They are placed in
        // the coordinates of the item's parent, as gradients:
        if (this.#type === 'pattern') {
            const transform = getCanvasTransform(matrix, strokeMatrix);
            const placement = this.#components[1];
            return this.#components[0]._toCanvasStyle(ctx, transform?.appended(placement) ?? placement);
        }
        // Gradients drawn with a strokeMatrix depend on it, and it can change
        // without notifying the color, so we can't cache these, nor elliptical
        // ones, which are drawn in two ways:
        const isCacheable = !(this.#type === 'gradient' &&
            (strokeMatrix || this.#components[4] !== 1));
        if (this._canvasStyle && isCacheable) {
            return this._canvasStyle;
        }
        // Normal colors are simply represented by their CSS string.
        if (this.#type !== 'gradient') {
            return (this._canvasStyle = this.toCSS());
        }
        // Gradient code form here onwards
        const components = this.#getCanvasComponents(matrix, strokeMatrix);
        const [gradient, origin, destination] = components;
        let highlight = components[3];
        let canvasGradient;
        if (isEllipse && highlight) {
            // Elliptical gradients have their matrix:
            highlight = getEllipseMatrix(components)._inverseTransform(highlight);
        }
        if (gradient._radial) {
            const radius = destination.getDistance(origin);
            if (highlight) {
                const vector = highlight.subtract(origin);
                if (vector.length > radius) {
                    highlight = origin.add(vector.normalize(radius - highlightInset));
                }
            }
            const start = highlight ?? origin;
            canvasGradient = ctx.createRadialGradient(start.x, start.y, 0, origin.x, origin.y, radius);
        }
        else {
            canvasGradient = ctx.createLinearGradient(origin.x, origin.y, destination.x, destination.y);
        }
        const stops = gradient._stops;
        for (let i = 0, l = stops.length; i < l; i++) {
            const stop = stops[i];
            const offset = stop._offset;
            // Use the defined offset, and fall back to automatic linear
            // calculation.
            // NOTE: that if _offset is 0 for the first entry, the fall-back will be
            // so too.
            canvasGradient.addColorStop(offset == null ? i / (l - 1) : offset, stop._color.toCanvasStyle());
        }
        if (isCacheable) {
            this._canvasStyle = canvasGradient;
        }
        return canvasGradient;
    }
    /**
     * Transform the gradient or pattern color by the specified matrix.
     * Radial gradients become ellipses, see {@link #aspect}, and the
     * stripes of linear gradients keep running across them, also when the
     * matrix scales unevenly or shears. Pattern colors transform their
     * {@link #matrix}.
     *
     * @param matrix the matrix to transform the color by
     */
    transform(matrix) {
        const components = this.#components;
        if (this.#type === 'gradient') {
            transformGradient(components, components, matrix);
            this._changed();
        }
        else if (this.#type === 'pattern') {
            components[1].prepend(matrix);
            this._changed();
        }
    }
    /**
     * Returns the passed color if it is one already, or else a new color
     * created from the passed value, as {@link Color()} reads it.
     *
     * @param color the color, or a value describing one
     */
    static from(color) {
        return color instanceof _a ? color : new _a(color);
    }
    /**
     * Returns a color object with random {@link #red}, {@link #green}
     * and {@link #blue} values between `0` and `1`.
     *
     * @return the newly created color object
     *
     * @example {@paperscript}
     * var circle = Path.circle(view.center, 50);
     * // Set a random color as circle fill color.
     * circle.fillColor = Color.random();
     */
    static random() {
        const { random } = Math;
        return new _a(random(), random(), random());
    }
    static _setOwner(color, owner, key) {
        if (color) {
            // Clone color if owner changes:
            if (color.#owner && owner && color.#owner !== owner) {
                color = color.clone();
            }
            if (!color.#owner !== !owner) {
                color.#owner = owner ?? null;
                color.#key = key ?? null;
            }
        }
        return color;
    }
    add(color) {
        return this.#operate(color, (a, b) => a + b);
    }
    subtract(color) {
        return this.#operate(color, (a, b) => a - b);
    }
    multiply(color) {
        return this.#operate(color, (a, b) => a * b);
    }
    divide(color) {
        return this.#operate(color, (a, b) => a / b);
    }
    // Returns a new color of the operator applied to the components of this
    // color and those of the other, converted to this color's type:
    #operate(color, operator) {
        const other = _a.from(color);
        const type = this.#type;
        const components1 = this.#components;
        const components2 = other._convert(type);
        for (let i = 0, l = components1.length; i < l; i++) {
            components2[i] = operator(components1[i], components2[i]);
        }
        return new _a(type, components2, this.#alpha != null ? operator(this.#alpha, other.alpha) : null);
    }
    static {
        registerClasses({ Color: this });
        // Produce getters and setters for the various color components known by
        // the different color types. Requesting any of these components on any
        // color internally converts the color to the required type and then
        // returns its component.
        for (const [type, names] of Object.entries(types)) {
            // Keep track of parser functions per type.
            componentParsers[type] = [];
            names.forEach((name, index) => {
                // Both hue and saturation have overlapping properties between hsb and
                // hsl. Handle this here separately, by testing for overlaps and
                // skipping conversion if the type is /hs[bl]/
                const hasOverlap = /^(hue|saturation)$/.test(name);
                // Produce value parser function for the given type / property
                const parser = (componentParsers[type][index] =
                    type === 'gradient'
                        ? name === 'gradient'
                            ? // gradient property of gradient color:
                                function (value) {
                                    const current = this.#components[0];
                                    const gradient = value == null ? null : Gradient.from(value);
                                    if (current !== gradient) {
                                        current?._removeOwner(this);
                                        gradient?._addOwner(this);
                                    }
                                    return gradient;
                                }
                            : name === 'aspect'
                                ? // The aspect of radial gradients, 1 for circles:
                                    (value) => (value == null ? 1 : +value)
                                : // The point properties of gradient colors:
                                    (value) => value == null && name === 'highlight'
                                        ? null
                                        : new Point(value)
                        : type === 'pattern'
                            ? name === 'pattern'
                                ? (value) => value == null ? null : PatternDefinition.from(value)
                                : // The matrix that places the tiles, a copy:
                                    (value) => (value ? new Matrix(value) : new Matrix())
                            : // Normal number component properties:
                                (value) => 
                                // NOTE: We don't clamp values here, they're only clamped once
                                // the actual CSS values are produced. Gotta love the fact that
                                // isNaN(null) is false, while isNaN(undefined) is true.
                                value == null || isNaN(value) ? 0 : +value);
                inject(this.prototype, {
                    get [name]() {
                        return (this.#type === type ||
                            hasOverlap && /^hs[bl]$/.test(this.#type))
                            ? this.#components[index]
                            : this._convert(type)[index];
                    },
                    set [name](value) {
                        // Convert to the requested type before setting the value
                        if (this.#type !== type &&
                            !(hasOverlap && /^hs[bl]$/.test(this.#type))) {
                            this.#components = this._convert(type);
                            this.#type = type;
                        }
                        this.#components[index] = parser.call(this, value);
                        this._changed();
                    }
                });
            });
        }
    }
}
_a = Color;
