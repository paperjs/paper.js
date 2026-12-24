import { Base, Gradient, Item, Matrix, PatternDefinition, Point, SwatchDefinition } from '../internal.ts';
import type { ColorSpace, ColorType } from '../values/color.ts';
import type { PointLike } from '../basic/Point.ts';
import type { FreeformPoint } from './FreeformImage.ts';
import type { GradientLike } from './Gradient.ts';
import type { GradientStopLike } from './GradientStop.ts';
import type { StyleKey } from './Style.ts';
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts';
/**
 * What a color can be passed as, where a function takes one: a color, a CSS
 * string, a gray value, an array of components, or an object describing the
 * components, see the {@link Color} constructors.
 */
export type ColorLike = Color | string | number | number[] | ColorProps | Gradient | PatternDefinition | SwatchDefinition;
type ColorProps = {
    red?: number;
    green?: number;
    blue?: number;
    alpha?: number;
} | {
    gray: number;
    alpha?: number;
} | {
    hue: number;
    saturation?: number;
    brightness?: number;
    alpha?: number;
} | {
    hue: number;
    saturation?: number;
    lightness?: number;
    alpha?: number;
} | {
    pattern: PatternDefinition | Item;
    matrix?: Matrix;
    alpha?: number;
} | {
    points: FreeformPointLike[];
    lines?: number[][];
    alpha?: number;
} | {
    swatch: SwatchDefinition;
    tint?: number | null;
    origin?: PointLike;
    destination?: PointLike;
    highlight?: PointLike | null;
    aspect?: number;
    angle?: number;
} | {
    gradient?: GradientLike;
    stops?: GradientStopLike[];
    radial?: boolean;
    origin?: PointLike;
    destination?: PointLike;
    highlight?: PointLike | null;
    aspect?: number;
    angle?: number;
    alpha?: number;
};
interface FreeformPointLike {
    readonly point: PointLike;
    readonly color: ColorLike;
    readonly spread?: number;
}
type ColorComponent = number | Gradient | Point | PatternDefinition | Matrix | readonly FreeformPoint[] | readonly (readonly number[])[] | null;
type GradientComponents = [
    gradient: Gradient,
    origin: Point,
    destination: Point,
    highlight: Point | null,
    aspect: number
];
interface ColorOwner extends Partial<Record<StyleKey, unknown>> {
    _changed(flags: number): void;
    _items?: Item[];
    _story?: ColorOwner;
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
export declare class Color extends Base {
    #private;
    _canvasStyle: string | CanvasGradient | CanvasPattern | null;
    /**
     * Creates a RGB Color object.
     *
     * @param red the amount of red in the color as a value between
     *     `0` and `1`
     * @param green the amount of green in the color as a value
     *     between `0` and `1`
     * @param blue the amount of blue in the color as a value
     *     between `0` and `1`
     * @param alpha the alpha of the color as a value between `0`
     *     and `1`
     *
     * @example {@paperscript}
     * // Creating a RGB Color:
     *
     * // Create a circle shaped path at {x: 80, y: 50}
     * // with a radius of 30:
     * var circle = Path.circle(new Point(80, 50), 30);
     *
     * // 100% red, 0% green, 50% blue:
     * circle.fillColor = new Color(1, 0, 0.5);
     */
    constructor(red: number, green: number, blue: number, alpha?: number);
    /**
     * Creates a gray Color object.
     *
     * @param gray the amount of gray in the color as a value
     *     between `0` and `1`
     * @param alpha the alpha of the color as a value between `0`
     *     and `1`
     *
     * @example {@paperscript}
     * // Creating a gray Color:
     *
     * // Create a circle shaped path at {x: 80, y: 50}
     * // with a radius of 30:
     * var circle = Path.circle(new Point(80, 50), 30);
     *
     * // Create a gray color with 50% gray:
     * circle.fillColor = new Color(0.5);
     */
    constructor(gray: number, alpha?: number);
    /**
     * Creates a Color object from a CSS string. All common CSS color string
     * formats are supported:
     * - Named colors (e.g. `'red'`, `'fuchsia'`, …)
     * - Hex strings (`'#ffff00'`, `'#ff0'`, …)
     * - RGB strings (`'rgb(255, 128, 0)'`, `'rgba(255, 128, 0, 0.5)'`, …)
     * - HSL strings (`'hsl(180deg, 20%, 50%)'`,
     *   `'hsla(3.14rad, 20%, 50%, 0.5)'`, …)
     *
     * @param color the color's CSS string representation
     *
     * @example {@paperscript}
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 30,
     *     fillColor: new Color('rgba(255, 255, 0, 0.5)')
     * });
     */
    constructor(color: string);
    /**
     * Creates a gradient Color object.
     *
     * @param gradient the gradient that describes the color stops and the
     *     type of gradient
     * @param origin the origin point of the gradient
     * @param destination the destination point of the gradient
     * @param highlight the highlight point of a radial gradient
     * @param [aspect=1] the aspect of a radial gradient, see {@link #aspect}
     * @param alpha the alpha of the color as a value between `0` and `1`
     *
     * @example {@paperscript height=200}
     * // Applying a linear gradient color containing evenly distributed
     * // color stops:
     *
     * // Define two points which we will be using to construct
     * // the path and to position the gradient color:
     * var topLeft = view.center - [80, 80];
     * var bottomRight = view.center + [80, 80];
     *
     * // Create a rectangle shaped path between
     * // the topLeft and bottomRight points:
     * var path = Path.rectangle(topLeft, bottomRight);
     *
     * // Create the gradient, passing it an array of colors to be converted
     * // to evenly distributed color stops:
     * var gradient = new Gradient(['yellow', 'red', 'blue']);
     *
     * // Have the gradient color run between the topLeft and
     * // bottomRight points we defined earlier:
     * var gradientColor = new Color(gradient, topLeft, bottomRight);
     *
     * // Set the fill color of the path to the gradient color:
     * path.fillColor = gradientColor;
     *
     * @example {@paperscript height=200}
     * // Applying a radial gradient color containing unevenly distributed
     * // color stops:
     *
     * // Create a circle shaped path at the center of the view
     * // with a radius of 80:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 80
     * });
     *
     * // The stops array: yellow mixes with red between 0 and 15%,
     * // 15% to 30% is pure red, red mixes with black between 30% and 90%:
     * var stops = [
     *     ['yellow', 0],
     *     ['red', 0.15],
     *     ['red', 0.3],
     *     ['black', 0.9]
     * ];
     *
     * // Create a radial gradient using the color stops array:
     * var gradient = new Gradient(stops, true);
     *
     * // We will use the center point of the circle shaped path as
     * // the origin point for our gradient color
     * var from = path.position;
     *
     * // The destination point of the gradient color will be the
     * // center point of the path + 80pt in horizontal direction:
     * var to = path.position + [80, 0];
     *
     * // Create the gradient color:
     * var gradientColor = new Color(gradient, from, to);
     *
     * // Set the fill color of the path to the gradient color:
     * path.fillColor = gradientColor;
     */
    constructor(gradient: Gradient, origin: PointLike, destination: PointLike, highlight?: PointLike | null, aspect?: number, alpha?: number);
    /**
     * Creates a pattern Color object, which repeats the tiles of the
     * pattern, placed by the matrix in the item's coordinates. As with
     * gradient colors, the matrix is transformed along with the item.
     *
     * @param pattern the pattern whose tiles the color repeats
     * @param matrix the matrix that places the tiles in the item's
     *     coordinates
     * @param alpha the alpha of the color as a value between `0` and `1`
     *
     * @example {@paperscript height=200}
     * // Filling a rectangle with a dotted pattern, and stroking it with
     * // the same pattern, turned by 45 degrees:
     * var dot = Path.circle({
     *     center: [4, 4],
     *     radius: 2,
     *     fillColor: 'black'
     * });
     * var pattern = new PatternDefinition(dot, {
     *     size: [8, 8]
     * });
     *
     * var path = Path.rectangle({
     *     point: [40, 40],
     *     size: [160, 120],
     *     strokeWidth: 16
     * });
     * path.fillColor = new Color(pattern);
     * path.strokeColor = new Color(pattern, new Matrix().rotate(45));
     */
    constructor(pattern: PatternDefinition, matrix?: Matrix | null, alpha?: number);
    constructor(color?: ColorLike);
    /**
     * Creates a color of the given type from its components, followed by the
     * alpha value if there is one, as JSON stores colors.
     *
     * @param type the type of the color: `'gray'`, `'rgb'`, `'hsb'`, `'hsl'`,
     *     `'gradient'` or `'pattern'`
     * @param components the components of the color, followed by its alpha
     */
    constructor(type: ColorType, ...components: (ColorComponent | PointLike | undefined)[]);
    /**
     * Creates a HSB, HSL, gradient or pattern Color object, or one that
     * refers to a swatch, from the properties of the provided object:
     *
     * @option hsb.hue {Number} the hue of the color as a value in degrees
     *     between `0` and `360`
     * @option hsb.saturation {Number} the saturation of the color as a
     *     value between `0` and `1`
     * @option hsb.brightness {Number} the brightness of the color as a
     *     value between `0` and `1`
     * @option hsb.alpha {Number} the alpha of the color as a value between
     *     `0` and `1`
     *
     * @option hsl.hue {Number} the hue of the color as a value in degrees
     *     between `0` and `360`
     * @option hsl.saturation {Number} the saturation of the color as a
     *     value between `0` and `1`
     * @option hsl.lightness {Number} the lightness of the color as a value
     *     between `0` and `1`
     * @option hsl.alpha {Number} the alpha of the color as a value between
     *     `0` and `1`
     *
     * @option gradient.gradient {Gradient} the gradient object that
     *     describes the color stops and type of gradient to be used
     * @option gradient.origin {Point} the origin point of the gradient.
     *     Without an origin and a destination, the gradient fits the item
     * @option gradient.destination {Point} the destination point of the
     *     gradient
     * @option gradient.angle {Number} the angle at which the gradient fits the
     *     item, see {@link #angle}
     * @option gradient.stops {GradientStop[]} the gradient stops describing
     *     the gradient, as an alternative to providing a gradient object
     * @option gradient.radial {Boolean} controls whether the gradient is
     *     radial, as an alternative to providing a gradient object
     *
     * @option freeform.points {Object[]} the points of a freeform gradient, see
     *     {@link #points}
     * @option freeform.lines {Number[][]} the lines through the points, see
     *     {@link #lines}
     * @option freeform.alpha {Number} the alpha of the color as a value between
     *     `0` and `1`
     *
     * @option pattern.pattern {PatternDefinition} the pattern whose tiles
     *     the color repeats
     * @option pattern.matrix {Matrix} the matrix that places the tiles in
     *     the item's coordinates
     *
     * @option swatch.swatch {SwatchDefinition} the swatch that the color
     *     refers to, see {@link #swatch}
     * @option swatch.tint {Number} how much of the color of a solid swatch the
     *     color takes, see {@link #tint}
     * @option swatch.origin {Point} the origin point of the gradient of a
     *     gradient swatch
     * @option swatch.destination {Point} the destination point of the
     *     gradient of a gradient swatch
     *
     * @param object an object describing the components and
     *     properties of the color
     *
     * @example {@paperscript}
     * // Creating a HSB Color:
     *
     * // Create a circle shaped path at {x: 80, y: 50}
     * // with a radius of 30:
     * var circle = Path.circle(new Point(80, 50), 30);
     *
     * // Create an HSB Color with a hue of 90 degrees, a saturation
     * // 100% and a brightness of 100%:
     * circle.fillColor = { hue: 90, saturation: 1, brightness: 1 };
     *
     * @example {@paperscript}
     * // Creating a HSL Color:
     *
     * // Create a circle shaped path at {x: 80, y: 50}
     * // with a radius of 30:
     * var circle = Path.circle(new Point(80, 50), 30);
     *
     * // Create an HSL Color with a hue of 90 degrees, a saturation
     * // 100% and a lightness of 50%:
     * circle.fillColor = { hue: 90, saturation: 1, lightness: 0.5 };
     *
     * @example {@paperscript height=200}
     * // Creating a gradient color from an object literal:
     *
     * // Define two points which we will be using to construct
     * // the path and to position the gradient color:
     * var topLeft = view.center - [80, 80];
     * var bottomRight = view.center + [80, 80];
     *
     * var path = Path.rectangle({
     *  topLeft: topLeft,
     *  bottomRight: bottomRight,
     *  // Fill the path with a gradient of three color stops
     *  // that runs between the two points we defined earlier:
     *  fillColor: {
     *      stops: ['yellow', 'red', 'blue'],
     *      origin: topLeft,
     *      destination: bottomRight
     *  }
     * });
     */
    constructor(object: ColorProps);
    /**
     * Sets the color to the passed values. Note that any sequence of
     * parameters that is supported by the various {@link Color()}
     * constructors also work for calls of `set()`.
     *
     * @param values the values, in any of the forms of the constructors
     * @return the color itself
     */
    set(...values: (ColorLike | ColorComponent | PointLike | undefined)[]): this;
    _unlink(): void;
    _serialize(options: JsonOptions, dictionary: JsonDictionary): any;
    _sourceChanged(): void;
    _clearCache(): void;
    _changed(): void;
    _convert(type: ColorSpace): number[];
    _convert(type: ColorType): ColorComponent[];
    /**
     * Converts the color to another type.
     *
     * @param type the color type to convert to. Possible values:
     * {@values 'rgb', 'gray', 'hsb', 'hsl'}
     * @return the converted color as a new instance
     */
    convert(type: ColorSpace): Color;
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
    get type(): ColorType;
    set type(type: ColorSpace);
    /**
     * The color components that define the color, including the alpha value
     * if defined.
     */
    get components(): ColorComponent[];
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
    get alpha(): number;
    set alpha(alpha: number | null);
    /**
     * The swatch that the color refers to, or `null`. Such a color takes the
     * swatch's color, mixed towards white by its {@link #tint}, or its
     * gradient, placed by its own {@link #origin}, {@link #destination} and
     * {@link #highlight}, and changes along with the swatch. Changing its
     * components, alpha or type makes it a color of its own again, as does
     * setting it to `null`.
     */
    get swatch(): SwatchDefinition | null;
    set swatch(swatch: SwatchDefinition | null);
    /**
     * How much of the color of the solid swatch that the color refers to it
     * takes, as a value between `0` and `1`, mixed towards white for the
     * rest, see {@link #swatch}.
     *
     * @default 1
     */
    get tint(): number;
    set tint(tint: number | null);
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
    get angle(): number;
    set angle(angle: number);
    /**
     * Checks if the color has an alpha value.
     *
     * @return {@true if the color has an alpha value}
     */
    hasAlpha(): boolean;
    /**
     * Checks if the component color values of the color are the
     * same as those of the supplied one.
     *
     * @param color the color to compare with
     * @return {@true if the colors are the same}
     */
    equals(color: ColorLike | null | undefined): boolean;
    /**
     * Returns a copy of the color object.
     *
     * @return a copy of the color object
     */
    clone(): Color;
    /**
     * {@grouptitle String Representations}
     * @return a string representation of the color
     */
    toString(): string;
    /**
     * Returns the color as a CSS string.
     *
     * @param hex whether to return the color in hexadecimal
     *     representation or as a CSS RGB / RGBA string
     * @return a CSS string representation of the color
     */
    toCss(hex?: boolean): string;
    /**
     * @deprecated use {@link #toCss()} instead
     */
    toCSS(hex?: boolean): string;
    _isSolid(): boolean;
    _fitTo(item?: Item | null): Color;
    _toPaint(item: Item): Color;
    _getFreeformSources(item: Item): number[];
    _getCanvasComponents(matrix: Matrix | null | undefined, strokeMatrix: Matrix | null | undefined): GradientComponents;
    _getEllipseMatrix(matrix: Matrix | null | undefined, strokeMatrix: Matrix | null | undefined): Matrix | null;
    _toCanvasStyle(ctx: CanvasRenderingContext2D, matrix?: Matrix | null, strokeMatrix?: Matrix | null, ellipse?: Matrix | null): string | CanvasGradient | CanvasPattern;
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
    transform(matrix: Matrix): void;
    /**
     * Returns the passed color if it is one already, or else a new color
     * created from the passed value, as {@link Color()} reads it.
     *
     * @param color the color, or a value describing one
     */
    static from(color: ColorLike): Color;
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
    static random(): Color;
    static _setOwner(color: Color, owner: ColorOwner | null | undefined, key?: StyleKey | null, isNew?: boolean): Color;
    _setMerged(): this;
    _releaseOwner(): void;
    /**
     * Returns the addition of the supplied value to all components of
     * the color as a new color.
     * The object itself is not modified!
     *
     * @operator
     * @param number the number to add
     * @return the addition of the color and the value as a new
     * color
     *
     * @example
     * var color = new Color(0.5, 0.25, 0);
     * var result = color + 0.25; // PaperScript
     * var result = color.add(0.25); // JavaScript
     * console.log(result); // { red: 0.75, green: 0.5, blue: 0.25 }
     */
    add(number: number): Color;
    /**
     * Returns the addition of the supplied color to the color as a new
     * color.
     * The object itself is not modified!
     *
     * @operator
     * @param color the color to add
     * @return the addition of the two colors as a new color
     *
     * @example
     * var color1 = new Color(0, 1, 1);
     * var color2 = new Color(1, 0, 0);
     * var result = color1 + color2; // PaperScript
     * var result = color1.add(color2); // JavaScript
     * console.log(result); // { red: 1, green: 1, blue: 1 }
     */
    add(color: ColorLike): Color;
    /**
     * Returns the subtraction of the supplied value to all components of
     * the color as a new color.
     * The object itself is not modified!
     *
     * @operator
     * @param number the number to subtract
     * @return the subtraction of the color and the value as a new
     * color
     *
     * @example
     * var color = new Color(0.5, 1, 1);
     * var result = color - 0.5; // PaperScript
     * var result = color.subtract(0.5); // JavaScript
     * console.log(result); // { red: 0, green: 0.5, blue: 0.5 }
     */
    subtract(number: number): Color;
    /**
     * Returns the subtraction of the supplied color to the color as a new
     * color.
     * The object itself is not modified!
     *
     * @operator
     * @param color the color to subtract
     * @return the subtraction of the two colors as a new color
     *
     * @example
     * var color1 = new Color(1, 1, 1);
     * var color2 = new Color(1, 0, 0);
     * var result = color1 - color2; // PaperScript
     * var result = color1.subtract(color2); // JavaScript
     * console.log(result); // { red: 0, green: 1, blue: 1 }
     */
    subtract(color: ColorLike): Color;
    /**
     * Returns the multiplication of the supplied value to all components
     * of the color as a new color.
     * The object itself is not modified!
     *
     * @operator
     * @param number the number to multiply
     * @return the multiplication of the color and the value as a
     * new color
     *
     * @example
     * var color = new Color(0.5, 1, 1);
     * var result = color * 0.5; // PaperScript
     * var result = color.multiply(0.5); // JavaScript
     * console.log(result); // { red: 0.25, green: 0.5, blue: 0.5 }
     */
    multiply(number: number): Color;
    /**
     * Returns the multiplication of the supplied color to the color as a
     * new color.
     * The object itself is not modified!
     *
     * @operator
     * @param color the color to multiply
     * @return the multiplication of the two colors as a new color
     *
     * @example
     * var color1 = new Color(0, 1, 1);
     * var color2 = new Color(0.5, 0, 0.5);
     * var result = color1 * color2; // PaperScript
     * var result = color1.multiply(color2); // JavaScript
     * console.log(result); // { red: 0, green: 0, blue: 0.5 }
     */
    multiply(color: ColorLike): Color;
    /**
     * Returns the division of the supplied value to all components of
     * the color as a new color.
     * The object itself is not modified!
     *
     * @operator
     * @param number the number to divide
     * @return the division of the color and the value as a new
     * color
     *
     * @example
     * var color = new Color(0.5, 1, 1);
     * var result = color / 2; // PaperScript
     * var result = color.divide(2); // JavaScript
     * console.log(result); // { red: 0.25, green: 0.5, blue: 0.5 }
     */
    divide(number: number): Color;
    /**
     * Returns the division of the supplied color to the color as a new
     * color.
     * The object itself is not modified!
     *
     * @operator
     * @param color the color to divide
     * @return the division of the two colors as a new color
     *
     * @example
     * var color1 = new Color(0, 1, 1);
     * var color2 = new Color(0.5, 1, 2);
     * var result = color1 / color2; // PaperScript
     * var result = color1.divide(color2); // JavaScript
     * console.log(result); // { red: 0, green: 1, blue: 0.5 }
     */
    divide(color: ColorLike): Color;
}
export interface Color {
    /**
     * {@grouptitle RGB Components}
     *
     * The amount of red in the color as a value between `0` and `1`.
     *
     *
     * @example {@paperscript}
     * // Changing the amount of red in a color:
     * var circle = Path.circle(new Point(80, 50), 30);
     * circle.fillColor = 'blue';
     *
     * // Blue + red = purple:
     * circle.fillColor.red = 1;
     */
    red: number;
    /**
     * The amount of green in the color as a value between `0` and `1`.
     *
     *
     * @example {@paperscript}
     * // Changing the amount of green in a color:
     * var circle = Path.circle(new Point(80, 50), 30);
     *
     * // First we set the fill color to red:
     * circle.fillColor = 'red';
     *
     * // Red + green = yellow:
     * circle.fillColor.green = 1;
     */
    green: number;
    /**
     * The amount of blue in the color as a value between `0` and `1`.
     *
     *
     * @example {@paperscript}
     * // Changing the amount of blue in a color:
     * var circle = Path.circle(new Point(80, 50), 30);
     *
     * // First we set the fill color to red:
     * circle.fillColor = 'red';
     *
     * // Red + blue = purple:
     * circle.fillColor.blue = 1;
     */
    blue: number;
    /**
     * {@grouptitle Gray Components}
     *
     * The amount of gray in the color as a value between `0` and `1`.
     */
    gray: number;
    /**
     * {@grouptitle HSB Components}
     *
     * The hue of the color as a value in degrees between `0` and `360`.
     *
     *
     * @example {@paperscript}
     * // Changing the hue of a color:
     * var circle = Path.circle(new Point(80, 50), 30);
     * circle.fillColor = 'red';
     * circle.fillColor.hue += 30;
     *
     * @example {@paperscript}
     * // Hue cycling:
     *
     * // Create a rectangle shaped path, using the dimensions
     * // of the view:
     * var path = Path.rectangle(view.bounds);
     * path.fillColor = 'red';
     *
     * function onFrame(event) {
     *  path.fillColor.hue += 0.5;
     * }
     */
    hue: number;
    /**
     * The saturation of the color as a value between `0` and `1`.
     */
    saturation: number;
    /**
     * The brightness of the color as a value between `0` and `1`.
     */
    brightness: number;
    /**
     * {@grouptitle HSL Components}
     *
     * The lightness of the color as a value between `0` and `1`.
     *
     * Note that all other components are shared with HSB.
     */
    lightness: number;
    /**
     * {@grouptitle Gradient Components}
     *
     * The gradient object describing the type of gradient and the stops.
     */
    gradient: Gradient;
    /**
     * The origin point of the gradient.
     *
     *
     * @example {@paperscript height=200}
     * // Move the origin point of the gradient, by moving your mouse over
     * // the view below:
     *
     * // Create a rectangle shaped path with the same dimensions as
     * // that of the view and fill it with a gradient color:
     * var path = Path.rectangle(view.bounds);
     * var gradient = new Gradient(['yellow', 'red', 'blue']);
     *
     * // Have the gradient color run from the top left point of the view,
     * // to the bottom right point of the view:
     * var from = view.bounds.topLeft;
     * var to = view.bounds.bottomRight;
     * var gradientColor = new Color(gradient, from, to);
     * path.fillColor = gradientColor;
     *
     * function onMouseMove(event) {
     *  // Set the origin point of the path's gradient color
     *  // to the position of the mouse:
     *  path.fillColor.origin = event.point;
     * }
     */
    get origin(): Point;
    set origin(point: PointLike);
    /**
     * The destination point of the gradient.
     *
     *
     * @example {@paperscript height=300}
     * // Move the destination point of the gradient, by moving your mouse
     * // over the view below:
     *
     * // Create a circle shaped path at the center of the view,
     * // using 40% of the height of the view as its radius
     * // and fill it with a radial gradient color:
     * var path = Path.circle({
     *  center: view.center,
     *  radius: view.bounds.height * 0.4
     * });
     *
     * var gradient = new Gradient(['yellow', 'red', 'black'], true);
     * var from = view.center;
     * var to = view.bounds.bottomRight;
     * var gradientColor = new Color(gradient, from, to);
     * path.fillColor = gradientColor;
     *
     * function onMouseMove(event) {
     *  // Set the destination point of the path's gradient color
     *  // to the position of the mouse:
     *  path.fillColor.destination = event.point;
     * }
     */
    get destination(): Point;
    set destination(point: PointLike);
    /**
     * The highlight point of the gradient.
     *
     *
     * @example {@paperscript height=300}
     * // Create a circle shaped path at the center of the view,
     * // using 40% of the height of the view as its radius
     * // and fill it with a radial gradient color:
     * var path = Path.circle({
     *  center: view.center,
     *  radius: view.bounds.height * 0.4
     * });
     *
     * path.fillColor = {
     *  gradient: {
     *      stops: ['yellow', 'red', 'black'],
     *      radial: true
     *  },
     *  origin: path.position,
     *  destination: path.bounds.rightCenter
     * };
     *
     * function onMouseMove(event) {
     *  // Set the origin highlight of the path's gradient color
     *  // to the position of the mouse:
     *  path.fillColor.highlight = event.point;
     * }
     */
    get highlight(): Point | null;
    set highlight(point: PointLike | null);
    /**
     * The aspect of a radial gradient: its radius across the line from
     * the origin to the destination, as a factor of its radius along it,
     * which makes it an ellipse. Transforming a gradient color sets it, so
     * that the gradient stretches, shears and rotates with its item.
     *
     * @default 1
     *
     * @example {@paperscript height=200}
     * // An elliptical radial gradient, twice as wide as tall:
     * var path = Path.ellipse({
     *  center: view.center,
     *  radius: [80, 40],
     *  fillColor: {
     *      gradient: {
     *          stops: ['yellow', 'red', 'black'],
     *          radial: true
     *      },
     *      origin: view.center,
     *      destination: view.center + [80, 0],
     *      aspect: 0.5
     *  }
     * });
     */
    aspect: number;
    /**
     * {@grouptitle Freeform Gradient Components}
     *
     * The points of a freeform gradient, whose colors spread from them and mix in
     * between:
     *
     * - `point`: {@link Point} — the place of the color, in the coordinates of
     *   the item's parent. It moves along with the item.
     * - `color`: {@link Color} — the color, with its alpha. It can't be a
     *   gradient or pattern.
     * - `spread`: {@link Number} — the radius of the disc around the point that
     *   only has its color, between `0` and `1`, as a part of half the longer
     *   side of the item's bounds. The default is `0`.
     *
     * The list can't be changed in place, only set as a whole. The colors in it
     * can be changed.
     *
     * @example {@paperscript height=200}
     * var path = Path.circle({
     *  center: view.center,
     *  radius: 80,
     *  fillColor: {
     *      points: [
     *          { point: view.center - [50, 40], color: 'red' },
     *          { point: view.center + [40, -30], color: 'yellow', spread: 0.2 },
     *          { point: view.center + [0, 60], color: 'blue' }
     *      ]
     *  }
     * });
     *
     * function onMouseMove(event) {
     *  // Move the yellow point with the mouse:
     *  var color = path.fillColor;
     *  color.points = color.points.map(function(entry, i) {
     *      return i === 1 ? Object.assign({}, entry, {
     *          point: event.point
     *      }) : entry;
     *  });
     * }
     */
    get points(): readonly FreeformPoint[];
    set points(points: readonly FreeformPointLike[]);
    /**
     * The lines of a freeform gradient, each as a list of the indices of its
     * {@link #points}. The colors also spread from the smooth curve through
     * them, along which they change from one to the next. The list can't be
     * changed in place, only set as a whole.
     *
     * @default []
     *
     * @example {@paperscript height=200}
     * var path = Path.rectangle({
     *  point: [20, 20],
     *  size: [160, 160],
     *  fillColor: {
     *      points: [
     *          { point: [40, 160], color: 'red' },
     *          { point: [80, 60], color: 'yellow' },
     *          { point: [160, 40], color: 'blue' }
     *      ],
     *      lines: [[0, 1, 2]]
     *  }
     * });
     */
    get lines(): readonly (readonly number[])[];
    set lines(lines: readonly (readonly number[])[]);
    /**
     * {@grouptitle Pattern Components}
     *
     * The pattern whose tiles the color repeats.
     */
    pattern: PatternDefinition;
    /**
     * The matrix that places the tiles of the pattern in the item's
     * coordinates.
     */
    matrix: Matrix;
}
export {};
