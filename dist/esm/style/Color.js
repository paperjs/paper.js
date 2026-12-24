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
import { Base, ChangeFlag, EPSILON, Formatter, FreeformImage, Gradient, Item, Matrix, PatternDefinition, Point, Rectangle, SwatchDefinition, TextItem, clamp, colorTypes, convertColor, deprecate, equals, getChangeFlags, getContext, getFreeformSources, getFrozenCopy, inject, isPlainObject, isZero, parseCssColor, registerClasses, serialize } from "../internal.js";
const { abs, max, min, random, round } = Math;
// How far inside the radius the highlight of a radial gradient is kept:
const highlightInset = 0.1;
// Parsers of values for setters, by type and property
const componentParsers = {};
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
    const destination = components[2];
    const highlight = components[3];
    let aspect = components[4];
    const [a, b, c, d, tx, ty] = matrix._values;
    // A translation shifts the points without changing the vector or aspect:
    if (a === 1 && b === 0 && c === 0 && d === 1) {
        dest[1] = (dest[1] ?? new Point())._set(origin.x + tx, origin.y + ty);
        dest[2] = (dest[2] ?? new Point())._set(destination.x + tx, destination.y + ty);
        if (highlight) {
            dest[3] = (dest[3] ?? new Point())._set(highlight.x + tx, highlight.y + ty);
        }
        dest[4] = aspect;
        return dest;
    }
    const along = destination.subtract(origin);
    // Vectors map without the translation:
    const linear = matrix._shiftless();
    const u = linear._transformPoint(along);
    const start = matrix._transformPoint(origin);
    let vector = u;
    if (!along.isZero()) {
        const across = new Point(-along.y, along.x);
        if (components[0].radial) {
            // The ellipse with the radius along the gradient and the aspect across
            // it maps to the ellipse of the vectors u and w. Its radii and axis
            // follow from the parts of [u w] that rotate and that reflect, p and q:
            const w = linear._transformPoint(across.multiply(aspect));
            const v = new Point(w.y, -w.x);
            const p = u.add(v);
            const q = u.subtract(v);
            const pLength = p.length;
            const qLength = q.length;
            let major = (pLength + qLength) / 2;
            const minor = abs(pLength - qLength) / 2;
            let axis = u.normalize();
            aspect = 1;
            // Without either part, the ellipse is a circle:
            if (min(pLength, qLength) > EPSILON * major) {
                axis = new Point({ angle: (p.angle + q.angle) / 2, length: 1 });
                // Take the axis closest to the mapped one:
                if (abs(axis.cross(u)) > abs(axis.dot(u))) {
                    axis = new Point(-axis.y, axis.x);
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
            const normal = new Point(-stripe.y, stripe.x);
            if (!normal.isZero()) {
                vector = normal.multiply(u.dot(normal) / normal.dot(normal));
            }
        }
    }
    dest[1] = (dest[1] ?? new Point())._set(start.x, start.y);
    dest[2] = (dest[2] ?? new Point())._set(start.x + vector.x, start.y + vector.y);
    if (highlight) {
        dest[3] = matrix._transformPoint(highlight, dest[3] ?? undefined);
    }
    dest[4] = aspect;
    return dest;
}
// Returns the components that place the gradient in the box: linear ones run
// through its center at the angle, between the lines at right angles to it that
// touch the corners. Radial ones are circles around the center that reach the
// sides farthest from it:
function fitGradient(gradient, angle, box) {
    const { center, width, height } = box;
    const direction = new Point({ angle, length: 1 });
    const radius = gradient.radial
        ? max(width, height) / 2
        : (width * abs(direction.x) + height * abs(direction.y)) / 2;
    const vector = direction.multiply(radius);
    return [
        gradient,
        gradient.radial ? center : center.subtract(vector),
        center.add(vector),
        null,
        1
    ];
}
// Returns the matrix that stretches the circle of an elliptical radial gradient
// into its ellipse, around its origin and along its axis:
function getEllipseMatrix(components) {
    const aspect = components[4];
    if (components[0].radial && aspect !== 1) {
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
// Parses a color passed in any of the forms that the Color constructors take
// into its type, its unparsed component values and its alpha:
function parseColor(args) {
    // The first argument can be any of the forms:
    let [arg] = args;
    // If first argument is an array, replace arguments with it.
    if (Array.isArray(arg)) {
        args = arg;
        arg = args[0];
    }
    let type;
    let values = args;
    if (typeof arg === 'string' && arg in colorTypes) {
        // A type string precedes the components, as JSON stores colors:
        type = arg;
        values = args.slice(1);
        arg = values[0];
    }
    if (arg instanceof Color) {
        // Copy other colors by their components, followed by their alpha:
        type = arg.type;
        values = arg.components;
    }
    else if (typeof arg === 'string') {
        ;
        [type, values] = parseCssColor(arg) ?? ['rgb', getNamedColor(arg)];
    }
    else if (isPlainObject(arg)) {
        // Determine type by presence of object property names
        type =
            'hue' in arg
                ? 'lightness' in arg
                    ? 'hsl'
                    : 'hsb'
                : 'gradient' in arg || 'stops' in arg || 'radial' in arg
                    ? 'gradient'
                    : 'points' in arg
                        ? 'freeform'
                        : 'pattern' in arg
                            ? 'pattern'
                            : 'gray' in arg
                                ? 'gray'
                                : 'rgb';
        values = [...colorTypes[type].map(name => arg[name]), arg.alpha];
        // Allow implicit definition of gradients through stops / radial properties:
        if (type === 'gradient' && values[0] == null && 'stops' in arg) {
            values[0] = { stops: arg.stops, radial: arg.radial };
        }
        if (type === 'gradient') {
            values[1] ??= arg.angle;
        }
    }
    else if (arg instanceof Gradient) {
        type = 'gradient';
    }
    else if (arg instanceof PatternDefinition) {
        type = 'pattern';
    }
    else if (type !== 'freeform') {
        // Read numbers and array-likes, and the defaults for anything else:
        values = typeof arg === 'number' ? values : arg?.length != null ? arg : [];
        type ??= values.length && values.length < 3 ? 'gray' : 'rgb';
    }
    // The alpha follows the components:
    const alpha = values[colorTypes[type].length];
    return [type, values, alpha == null ? null : clamp(alpha, 0, 1)];
}
// Returns the type, component values and alpha of the color of the swatch,
// as #set() takes them: those of its color, mixed towards white by the tint,
// or its gradient placed by the values:
function getSwatchColor(swatch, values) {
    const { color, gradient } = swatch;
    const tint = values[0];
    if (gradient) {
        return ['gradient', [gradient, ...values], null];
    }
    else if (!color) {
        return ['gray', [0], null];
    }
    else {
        const alpha = color.hasAlpha() ? color.alpha : null;
        if (tint == null || tint === 1) {
            return [color.type, color._convert(color.type), alpha];
        }
        else {
            const type = color.type === 'gray' ? 'gray' : 'rgb';
            const components = color._convert(type);
            return [type, components.map(value => 1 - tint * (1 - value)), alpha];
        }
    }
}
// Cache and canvas context for color name lookup
const namedColors = {
    // node-canvas appears to return wrong values for 'transparent'. Fix it by
    // having it pre-cached here:
    transparent: [0, 0, 0, 0]
};
let colorCtx;
function getNamedColor(name) {
    let color = namedColors[name];
    if (!color) {
        // Use a canvas to draw with the given name, then retrieve RGB values and
        // build a cache for all the used colors.
        if (!colorCtx) {
            colorCtx = getContext({ width: 1, height: 1 }, { willReadFrequently: true });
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
            colorCtx.fillStyle = name;
            colorCtx.fillRect(0, 0, 1, 1);
            const { data } = colorCtx.getImageData(0, 0, 1, 1);
            color = namedColors[name] = [data[0] / 255, data[1] / 255, data[2] / 255];
        }
        else {
            // Without a canvas, CSS color names can't be resolved.
            color = [0, 0, 0];
        }
    }
    return color;
}
// Returns the list of points of a freeform gradient, or its lines, as a string:
function formatList(list) {
    const entries = list.map(entry => Array.isArray(entry)
        ? formatList(entry)
        : isPlainObject(entry)
            ? `{ ${Object.entries(entry)
                .map(([key, value]) => `${key}: ${value}`)
                .join(', ')} }`
            : entry);
    return `[${entries.join(', ')}]`;
}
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
    // Set by set(), which the constructor calls:
    #type;
    #components;
    #alpha;
    #owner = null;
    // The style property that holds the color, and whether it stands for those of
    // the owner's children, on which it is then set again when it changes:
    #key = null;
    #isMerged = false;
    // Whether the color was visible when its owner last heard of it:
    #isVisible = true;
    // The swatch that the color refers to, and its tint, see #swatch:
    #swatch = null;
    #tint = null;
    // The cached style for drawing, which Style clears when disposing:
    _canvasStyle = null;
    // The color as it was last placed in an item that it fits, see #_fitTo():
    #placed = null;
    constructor(...args) {
        super();
        this.set(...args);
    }
    set(...args) {
        this._unlink();
        const reference = this.#getReference(args);
        if (reference) {
            const [swatch, values] = reference;
            if (!swatch.gradient) {
                const [tint] = values;
                values[0] = tint == null ? null : clamp(tint, 0, 1);
            }
            this.#applySwatch(swatch, values);
            // Colors that can't refer to the swatch only take its color:
            if (swatch._isReferable()) {
                this.#swatch = swatch;
                this.#tint = swatch.gradient ? null : values[0];
                swatch._addUser(this);
            }
        }
        else {
            this.#apply(...parseColor(args));
        }
        this._changed();
        return this;
    }
    // Releases the gradient or pattern before the components change type, as
    // they pass on their changes to the colors that use them:
    #release() {
        if (this.#type === 'gradient' || this.#type === 'pattern') {
            const shared = this.#components[0];
            shared?._removeUser(this);
        }
    }
    // Sets the type, the components that the type's parsers read from the
    // values, and the alpha:
    #apply(type, values, alpha) {
        // The parsers only see the new, empty components. Parsing also clones the
        // points and the matrix of other colors:
        this.#release();
        let components = (this.#components = []);
        const [, origin, destination, highlight] = values;
        if (type === 'gradient' &&
            typeof (origin ?? 0) === 'number' &&
            destination == null &&
            highlight == null) {
            // Without points, the gradient fits its item, see #_fitTo():
            const gradient = componentParsers.gradient[0].call(this, values[0]);
            components = [gradient, origin ?? 0, null, null, 1];
        }
        else {
            for (const [i, parser] of componentParsers[type].entries()) {
                const value = parser.call(this, values[i]);
                if (value != null) {
                    components[i] = value;
                }
            }
        }
        this.#type = type;
        this.#components = components;
        this.#alpha = alpha;
    }
    // Takes the color of the swatch, with the values that #getReference() returns:
    #applySwatch(swatch, values) {
        const [type, components, alpha] = getSwatchColor(swatch, values);
        if (type === 'gradient') {
            this.#apply(type, components, alpha);
        }
        else {
            // Skip the parsers, as the components are those of a color already:
            this.#release();
            this.#type = type;
            this.#components = components;
            this.#alpha = alpha;
        }
    }
    // Returns the swatch that the values passed to #set() refer to, with the
    // tint of a solid one or the placement of a gradient one, or null:
    #getReference(args) {
        let [arg] = args;
        if (Array.isArray(arg)) {
            args = arg;
            arg = args[0];
        }
        return arg instanceof SwatchDefinition
            ? [arg, args.slice(1)]
            : arg === 'swatch'
                ? [args[1], args.slice(2)]
                : arg instanceof _a && arg.#swatch
                    ? [arg.#swatch, arg.#getReferenceValues()]
                    : isPlainObject(arg) && arg.swatch
                        ? [
                            arg.swatch,
                            arg.swatch.gradient
                                ? [
                                    arg.origin ?? arg.angle,
                                    arg.destination,
                                    arg.highlight,
                                    arg.aspect
                                ]
                                : [arg.tint]
                        ]
                        : null;
    }
    // The values of a color that refers to a swatch, which it keeps when the
    // swatch changes: its tint, or the placement of the swatch's gradient:
    #getReferenceValues() {
        return !this.#swatch.gradient
            ? [this.#tint]
            : // A color that isn't a gradient yet has no placement to keep:
                this.#type === 'gradient'
                    ? this.#components.slice(1)
                    : [];
    }
    // Stops referring to the swatch, keeping its color:
    _unlink() {
        this.#swatch?._removeUser(this);
        this.#swatch = null;
        this.#tint = null;
    }
    _serialize(options, dictionary) {
        const { components } = this;
        const hasAlpha = this.#alpha != null;
        // Leave out the aspect of circles, and with it what isn't set before it,
        // the identity matrix of patterns and empty lines, unless the alpha
        // follows:
        if (this.#type === 'gradient' && components[4] === 1 && !hasAlpha) {
            components.length = this.#isFitted()
                ? components[1]
                    ? 2
                    : 1
                : components[3]
                    ? 4
                    : 3;
        }
        if (this.#type === 'pattern' &&
            components[1].isIdentity() &&
            !hasAlpha) {
            components.length = 1;
        }
        if (this.#type === 'freeform' &&
            !components[1]?.length &&
            !hasAlpha) {
            components.length = 1;
        }
        const swatch = this.#swatch;
        if (swatch) {
            // The swatch, with the placement of its gradient, or the tint unless
            // it's the default:
            const values = swatch.gradient
                ? components.slice(1)
                : this.#tint == null
                    ? []
                    : [this.#tint];
            return serialize(['swatch', swatch, ...values], options, true, dictionary);
        }
        return serialize(
        // We can omit the type for gray and rgb:
        /^(gray|rgb)$/.test(this.#type)
            ? components
            : [this.#type, ...components], options, true, dictionary);
    }
    // Called by the gradient, swatch or pattern that the color uses when it
    // changes, to redraw the items with the color. Colors that share the gradient
    // of their swatch already have it, and its stops:
    _sourceChanged() {
        const swatch = this.#swatch;
        if (swatch && swatch.gradient !== this.#components[0]) {
            this.#applySwatch(swatch, this.#getReferenceValues());
        }
        this._clearCache();
        // The children that a merged color stands for have colors of their own,
        // which hear of the change too, and may have changed since:
        if (!this.#isMerged) {
            const owner = this.#owner;
            if (owner instanceof _a) {
                // Points of freeform gradients can refer to swatches:
                owner._sourceChanged();
            }
            else {
                this.#notifyOwner();
            }
        }
    }
    // Clears what is kept for drawing the color:
    _clearCache() {
        this._canvasStyle = null;
        if (this.#placed) {
            this.#placed._canvasStyle = null;
        }
    }
    _changed() {
        this._clearCache();
        if (this.#isMerged) {
            this.#owner[this.#key] = this;
        }
        else {
            this.#notifyOwner();
        }
    }
    // Turning transparent or visible also changes what setting the color does, as
    // the bounds of strokes and shadows. All else only changes the paint, which
    // renderers update faster:
    #notifyOwner() {
        const key = this.#key;
        const isVisible = this.alpha > 0;
        const flags = key && isVisible !== this.#isVisible
            ? getChangeFlags(key)
            : ChangeFlag.PAINT;
        this.#isVisible = isVisible;
        this.#owner?._changed(flags);
    }
    _convert(type) {
        return type === this.#type
            ? this.#components.slice()
            : convertColor(this.#type, this.#components, type);
    }
    /**
     * Converts the color to another type.
     *
     * @param type the color type to convert to. Possible values:
     * {@values 'rgb', 'gray', 'hsb', 'hsl'}
     * @return the converted color as a new instance
     */
    convert(type) {
        return _a.#create(type, this._convert(type), this.#alpha);
    }
    /**
     * The type of the color as a string. Setting it converts the color to
     * one of the color spaces `'rgb'`, `'gray'`, `'hsb'` and `'hsl'`, as
     * {@link #convert(type)} does.
     *
     * @values 'rgb', 'gray', 'hsb', 'hsl', 'gradient', 'freeform', 'pattern'
     *
     * @example
     * var color = new Color(1, 0, 0);
     * console.log(color.type); // 'rgb'
     */
    get type() {
        return this.#type;
    }
    set type(type) {
        this._unlink();
        if (type !== this.#type) {
            this.#release();
        }
        this.#components = this._convert(type);
        this.#type = type;
        this._changed();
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
        return this.#alpha ?? 1;
    }
    set alpha(alpha) {
        this._unlink();
        this.#alpha = alpha == null ? null : clamp(alpha, 0, 1);
        this._changed();
    }
    /**
     * The swatch that the color refers to, or `null`. Such a color takes the
     * swatch's color, mixed towards white by its {@link #tint}, or its
     * gradient, placed by its own {@link #origin}, {@link #destination} and
     * {@link #highlight}, and changes along with the swatch. Changing its
     * components, alpha or type makes it a color of its own again, as does
     * setting it to `null`.
     */
    get swatch() {
        return this.#swatch;
    }
    set swatch(swatch) {
        if (swatch) {
            // Keep the tint or the placement, where the swatch is of the same kind:
            const current = this.#swatch;
            const isSameKind = current && !current.gradient === !swatch.gradient;
            this.set(swatch, ...(isSameKind ? this.#getReferenceValues() : []));
        }
        else {
            this._unlink();
            this._changed();
        }
    }
    /**
     * How much of the color of the solid swatch that the color refers to it
     * takes, as a value between `0` and `1`, mixed towards white for the
     * rest, see {@link #swatch}.
     *
     * @default 1
     */
    get tint() {
        return this.#tint ?? 1;
    }
    set tint(tint) {
        const swatch = this.#swatch;
        if (!swatch || swatch.gradient) {
            throw new Error('Unable to tint a color without a solid swatch.');
        }
        this.set(swatch, tint);
    }
    /**
     * The angle of the gradient's direction in degrees: of the line from its
     * {@link #origin} to its {@link #destination}. Setting it turns the gradient
     * around its origin.
     *
     * Gradients without an origin and a destination fit their item: linear ones
     * run across its bounds at this angle, and radial ones reach from its center
     * to its longer side. They keep fitting it when it changes, until one of
     * their points is set, or the item is rotated, sheared or flipped. Setting
     * the origin to `null` makes them fit it again.
     *
     * @default 0
     *
     * @example {@paperscript height=200}
     * // A gradient that fits its path, from the top to the bottom:
     * var path = Path.ellipse({
     *  center: view.center,
     *  radius: [80, 40],
     *  fillColor: {
     *      gradient: ['yellow', 'red', 'blue'],
     *      angle: 90
     *  }
     * });
     *
     * function onMouseMove(event) {
     *  // The gradient fits the path in each of its sizes:
     *  path.bounds.size = (event.point - path.bounds.topLeft).abs() + 10;
     * }
     */
    get angle() {
        return this.#isFitted()
            ? this.#components[1] ?? 0
            : this.destination?.subtract(this.origin).angle ?? 0;
    }
    set angle(angle) {
        if (this.#isFitted()) {
            this.#components[1] = angle;
            this._changed();
        }
        else if (this.#type === 'gradient') {
            this.transform(new Matrix().rotate(angle - this.angle, this.origin));
        }
    }
    /**
     * Checks if the color has an alpha value.
     *
     * @return {@true if the color has an alpha value}
     */
    hasAlpha() {
        return this.#alpha != null;
    }
    /**
     * Checks if the component color values of the color are the
     * same as those of the supplied one.
     *
     * @param color the color to compare with
     * @return {@true if the colors are the same}
     */
    equals(color) {
        const other = color != null ? _a.from(color) : null;
        return (other === this || (!!other &&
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
        const properties = colorTypes[this.#type];
        const parts = [];
        // Gradients and patterns have objects among their components:
        const isObject = !this._isSolid();
        const { instance } = Formatter;
        for (const [i, name] of properties.entries()) {
            const value = this.#components[i];
            if (value != null) {
                parts.push(i === 1 && this.#isFitted()
                    ? `angle: ${instance.number(value)}`
                    : `${name}: ${Array.isArray(value)
                        ? formatList(value)
                        : isObject
                            ? value
                            : instance.number(value)}`);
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
    toCss(hex) {
        const isCached = !hex && this._isSolid();
        if (isCached && typeof this._canvasStyle === 'string') {
            return this._canvasStyle;
        }
        const convert = (value) => round(clamp(value, 0, 1) * 255);
        const [red, green, blue] = this._convert('rgb').map(convert);
        const { alpha } = this;
        const css = hex
            ? '#' +
                ((1 << 24) + (red << 16) + (green << 8) + blue).toString(16).slice(1)
            : alpha < 1
                ? `rgba(${red},${green},${blue},${alpha})`
                : `rgb(${red},${green},${blue})`;
        if (isCached) {
            this._canvasStyle = css;
        }
        return css;
    }
    /**
     * @deprecated use {@link #toCss()} instead
     */
    toCSS(hex) {
        deprecate('Color#toCSS() is deprecated, use Color#toCss() instead.');
        return this.toCss(hex);
    }
    // Whether the color is in a color space, not a gradient or pattern:
    _isSolid() {
        return !/^(gradient|freeform|pattern)$/.test(this.#type);
    }
    // Whether the color is a gradient without points, which fits its item:
    #isFitted() {
        return (this.#type === 'gradient' &&
            !(this.#components[1] instanceof Point));
    }
    // Returns the color itself, or for a gradient that fits the item, the color
    // with the gradient placed in the item's bounds, in the coordinates of its
    // parent as all gradients. Strokes fit the bounds with half their width
    // around them. Without an item, both points are at 0, 0:
    _fitTo(item = this.#getItem()) {
        if (!this.#isFitted()) {
            return this;
        }
        const [gradient, angle] = this.#components;
        const placed = this.#getPlaced('gradient', item);
        const components = fitGradient(gradient, angle ?? 0, this.#getBox(item));
        // Keep the canvas style while the place stays the same:
        if (!equals(placed.#components, components)) {
            placed.#components = components;
            placed._canvasStyle = null;
        }
        placed.#alpha = this.#alpha;
        return placed;
    }
    // Returns the color as renderers draw it in the item: gradients that fit the
    // item in their place, and freeform ones as a pattern of their image, which
    // includes the alpha:
    _toPaint(item) {
        if (this.#type !== 'freeform') {
            return this._fitTo(item);
        }
        const box = this.#getBox(item);
        // Cover all that is drawn: miters and caps reach out of the box of strokes,
        // and letters out of that of text.
        let area = box;
        if (this.#key === 'strokeColor') {
            area = area.unite(item.getStrokeBounds());
        }
        if (item instanceof TextItem) {
            const [x, y] = Matrix._getCircleExtents(+item.fontSize || 0, item._matrix);
            area = area.expand(x, y);
        }
        const placed = this.#getPlaced('pattern', item);
        const image = (placed.#components[0] ??= new FreeformImage());
        const [points = [], lines = []] = this.#components;
        placed.#components[1] = image._draw(points, lines, this.alpha, box, area);
        return placed;
    }
    // Returns the numbers that a freeform gradient is computed from, for renderers
    // that mix its colors themselves, see getFreeformSources():
    _getFreeformSources(item) {
        const { width, height } = this.#getBox(item);
        const [points = [], lines = []] = this.#components;
        return getFreeformSources(points, lines, this.alpha, max(width, height) / 2);
    }
    // Returns the color that the item is drawn with in place of this one. It
    // stays the same for the item, by which SVG knows its definition:
    #getPlaced(type, item) {
        let placed = this.#placed;
        if (!placed || placed.#type !== type || placed.#owner !== item) {
            placed = this.#placed = _a.#create(type, [], null);
            placed.#owner = item;
        }
        return placed;
    }
    // Returns the box in the coordinates of the item's parent that gradients fit,
    // see #_fitTo():
    #getBox(item) {
        const box = item?.getBounds() ?? new Rectangle();
        if (item && this.#key === 'strokeColor') {
            const [x, y] = Matrix._getCircleExtents(item.strokeWidth ?? 0, item.strokeScaling === false ? null : item._matrix);
            return box.expand(x, y);
        }
        return box;
    }
    // Returns the item that the color belongs to. Linked text items share their
    // colors, so they fit the first:
    #getItem() {
        const owner = this.#owner;
        return owner instanceof Item
            ? owner
            : (owner?._story ?? owner)?._items?.[0] ?? null;
    }
    // Returns the components of a gradient color in the coordinates it's drawn
    // in, see getCanvasTransform():
    _getCanvasComponents(matrix, strokeMatrix) {
        const components = this.#components;
        const transform = getCanvasTransform(matrix, strokeMatrix);
        return transform
            ? transformGradient(components, [components[0]], transform)
            : components;
    }
    // Returns the matrix that elliptical radial gradients are drawn through, as
    // canvas only draws circles, or null for other colors. See paintItem():
    _getEllipseMatrix(matrix, strokeMatrix) {
        return this.#type === 'gradient'
            ? getEllipseMatrix(this._getCanvasComponents(matrix, strokeMatrix))
            : null;
    }
    // Pass the matrix of _getEllipseMatrix() as `ellipse` to get an elliptical
    // radial gradient as the circle to draw through it. Strokes and text can't
    // be drawn through a matrix without distorting them, so they draw such
    // gradients as circles.
    _toCanvasStyle(ctx, matrix, strokeMatrix, ellipse) {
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
        if (this.#type !== 'gradient') {
            return (this._canvasStyle = this.toCss());
        }
        const components = this._getCanvasComponents(matrix, strokeMatrix);
        const [gradient, origin, destination] = components;
        let highlight = components[3];
        let canvasGradient;
        if (ellipse && highlight) {
            highlight = ellipse._inverseTransform(highlight);
        }
        if (gradient.radial) {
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
        const { stops } = gradient;
        for (const [i, stop] of stops.entries()) {
            // Spread stops without an offset evenly:
            canvasGradient.addColorStop(stop.offset ?? i / (stops.length - 1), stop.color.toCss());
        }
        if (isCacheable) {
            this._canvasStyle = canvasGradient;
        }
        return canvasGradient;
    }
    /**
     * Transforms the gradient or pattern color by the specified matrix.
     * Radial gradients become ellipses, see {@link #aspect}, and the
     * stripes of linear gradients keep running across them, also when the
     * matrix scales unevenly or shears. Pattern colors transform their
     * {@link #matrix}, and freeform gradients the place of their
     * {@link #points}, whose spread stays round. Gradients that fit their item
     * keep fitting it when they move or scale along the axes, and stay where they
     * are otherwise, to be transformed from there.
     *
     * @param matrix the matrix to transform the color by
     */
    transform(matrix) {
        const [a, b, c, d] = matrix._values;
        if (this.#isFitted() && a > 0 && d > 0 && isZero(b) && isZero(c)) {
            // The item moves on to its new bounds, where the gradient fits it:
            this._changed();
        }
        else if (this.#type === 'gradient') {
            const components = this._fitTo().#components;
            this.#components = components;
            transformGradient(components, components, matrix);
            this._changed();
        }
        else if (this.#type === 'freeform') {
            this.points = (this.points ?? []).map(entry => ({
                ...entry,
                point: matrix._transformPoint(entry.point)
            }));
        }
        else if (this.#type === 'pattern') {
            ;
            this.#components[1].prepend(matrix);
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
        return new _a(random(), random(), random());
    }
    // Returns the color for the owner, which is a clone if it already belongs to
    // another one, or if the same owner sets it anew, as another of its colors:
    static _setOwner(color, owner, key = null, isNew = false) {
        if (color.#owner && (isNew || color.#owner !== owner)) {
            color = color.clone();
        }
        if (!color.#owner && owner) {
            color.#owner = owner;
            color.#key = key;
            color.#isVisible = color.alpha > 0;
        }
        return color;
    }
    // Makes the color stand for those of its owner's children, on which it is set
    // again when it changes:
    _setMerged() {
        this.#isMerged = true;
        return this;
    }
    _releaseOwner() {
        this.#owner = this.#key = null;
        this.#isMerged = false;
        this._clearCache();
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
    // Returns a new color of the operator applied to the components of this color
    // and those of the other, converted to this color's type:
    #operate(color, operator) {
        const other = _a.from(color);
        const type = this.#type;
        const components1 = this.#components;
        const components2 = other._convert(type);
        for (const [i, value] of components1.entries()) {
            components2[i] = operator(value, components2[i]);
        }
        return _a.#create(type, components2, this.#alpha != null ? operator(this.#alpha, other.alpha) : null);
    }
    // Creates a color from components that need no parsing:
    static #create(type, components, alpha) {
        const color = new _a();
        color.#type = type;
        color.#components = components;
        color.alpha = alpha;
        return color;
    }
    static {
        registerClasses({ Color: this });
        // Copies the points of a freeform gradient, whose colors tell it of their
        // changes:
        const parsePoints = function (value) {
            return Object.freeze((value ?? []).map(entry => {
                const color = new _a(entry.color);
                if (!color._isSolid()) {
                    throw new Error(`Invalid color of a freeform gradient point: '${color.type}'.`);
                }
                return Object.freeze({
                    point: Object.freeze(new Point(entry.point)),
                    color: _a._setOwner(color, this),
                    spread: clamp(entry.spread ?? 0, 0, 1)
                });
            }));
        };
        // Produce getters and setters for the various color components known by
        // the different color types. Requesting any of these components on any
        // color internally converts the color to the required type and then
        // returns its component.
        for (const [type, names] of Object.entries(colorTypes)) {
            // Keep track of parser functions per type.
            componentParsers[type] = [];
            for (const [index, name] of names.entries()) {
                // Both hue and saturation have overlapping properties between hsb and
                // hsl, so skip conversion between these:
                const hasOverlap = /^(hue|saturation)$/.test(name);
                const isOwnType = (color) => (color.#type === type || hasOverlap && /^hs[bl]$/.test(color.#type));
                // Gradients and patterns are shared, and pass on their changes to the
                // colors that use them:
                const parseShared = (from) => function (value) {
                    const current = this.#components[0];
                    const shared = value == null ? null : from(value);
                    if (current !== shared) {
                        current?._removeUser(this);
                        shared?._addUser(this);
                    }
                    return shared;
                };
                const parser = type === 'gradient'
                    ? name === 'gradient'
                        ? parseShared(value => Gradient.from(value))
                        : name === 'aspect'
                            ? // The aspect of radial gradients, 1 for circles:
                                (value) => Number(value ?? 1)
                            : // The point properties of gradient colors:
                                (value) => value == null && name === 'highlight'
                                    ? null
                                    : new Point(value)
                    : type === 'pattern'
                        ? name === 'pattern'
                            ? parseShared(value => PatternDefinition.from(value))
                            : // The matrix that places the tiles, a copy:
                                (value) => value ? new Matrix(value) : new Matrix()
                        : name === 'points'
                            ? parsePoints
                            : name === 'lines'
                                ? (value) => getFrozenCopy((value ?? []))
                                : // Numbers aren't clamped here, only when producing CSS:
                                    (value) => Number(value) || 0;
                componentParsers[type][index] = parser;
                inject(this.prototype, {
                    get [name]() {
                        return !isOwnType(this)
                            ? this._convert(type)[index]
                            : index && type === 'gradient'
                                ? this._fitTo().#components[index]
                                : this.#components[index];
                    },
                    set [name](value) {
                        // Only the placement of a swatch's gradient is the color's own:
                        if (!this.#swatch?.gradient ||
                            type !== 'gradient' ||
                            name === 'gradient') {
                            this._unlink();
                        }
                        // Convert to the requested type before setting the value
                        if (!isOwnType(this)) {
                            this.#release();
                            this.#components = this._convert(type);
                            this.#type = type;
                        }
                        if (/^(origin|destination)$/.test(name) && value == null) {
                            // Without its points, a gradient fits its item, see #_fitTo():
                            const [gradient] = this.#components;
                            this.#components = [gradient, this.angle, null, null, 1];
                        }
                        else {
                            // Keep the place that a gradient has once it is changed:
                            if (type === 'gradient' && index && value != null) {
                                this.#components = this._fitTo().#components;
                            }
                            this.#components[index] = parser.call(this, value);
                        }
                        this._changed();
                    }
                });
            }
        }
    }
}
_a = Color;
