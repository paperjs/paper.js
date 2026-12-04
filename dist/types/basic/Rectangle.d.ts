import { Formatter } from '../util/Formatter.ts';
import { Base } from '../core/Base.ts';
import { Point } from './Point.ts';
import { Size } from './Size.ts';
import type { PointLike } from './Point.ts';
import type { SizeLike } from './Size.ts';
/**
 * What a rectangle can be passed as, where a function takes one.
 */
export type RectangleLike = Rectangle | number[] | {
    x: number;
    y: number;
    width: number;
    height: number;
} | {
    point: PointLike;
    size: SizeLike;
} | {
    from: PointLike;
    to: PointLike;
} | {
    [key: string]: number | PointLike | SizeLike;
};
export declare const corners: {
    topLeft: number[];
    topRight: number[];
    bottomLeft: number[];
    bottomRight: number[];
    leftCenter: number[];
    topCenter: number[];
    rightCenter: number[];
    bottomCenter: number[];
};
/**
 * A Rectangle specifies an area that is enclosed by its top-left point (x,
 * y), its width, and its height. It should not be confused with a rectangular
 * path, it is not an item.
 *
 * Wherever a rectangle is the only argument of a function, it can also be
 * passed in any of the forms that the {@link Rectangle()} constructors take,
 * e.g. `rect.unite(0, 0, 10, 10)`.
 */
export declare class Rectangle extends Base {
    #private;
    /**
     * The x position of the rectangle.
     */
    x: number;
    /**
     * The y position of the rectangle.
     */
    y: number;
    /**
     * The width of the rectangle.
     */
    width: number;
    /**
     * The height of the rectangle.
     */
    height: number;
    /**
     * Creates a Rectangle object.
     *
     * @param point the top-left point of the rectangle
     * @param size the size of the rectangle
     */
    constructor(point: PointLike, size: SizeLike);
    /**
     * Creates a Rectangle object.
     *
     * @param object an object containing properties to be set on the
     * rectangle
     *
     * @example // Create a rectangle between {x: 20, y: 20} and {x: 80, y:80}
     * var rectangle = new Rectangle({
     *     point: [20, 20],
     *     size: [60, 60]
     * });
     *
     * @example // Create a rectangle between {x: 20, y: 20} and {x: 80, y:80}
     * var rectangle = new Rectangle({
     *     from: [20, 20],
     *     to: [80, 80]
     * });
     */
    constructor(object: Exclude<RectangleLike, Rectangle | number[]>);
    /**
     * Creates a rectangle object.
     *
     * @param x the left coordinate
     * @param y the top coordinate
     * @param width
     * @param height
     */
    constructor(x: number, y: number, width: number, height: number);
    /**
     * Creates a rectangle object from the passed points. These do not
     * necessarily need to be the top left and bottom right corners, the
     * constructor figures out how to fit a rectangle between them.
     *
     * @param from the first point defining the rectangle
     * @param to the second point defining the rectangle
     */
    constructor(from: PointLike, to: PointLike);
    /**
     * Creates a new rectangle object from the passed rectangle object.
     *
     * @param rectangle
     */
    constructor(rectangle?: Rectangle);
    constructor(rect: RectangleLike | PointLike | number, y?: PointLike | SizeLike | number, width?: number, height?: number);
    /**
     * Sets the rectangle to the passed values. Note that any sequence of
     * parameters that is supported by the various {@link Rectangle()}
     * constructors also work for calls of `set()`.
     *
     * @param rect the rectangle, its point or `from`, or its x-coordinate
     * @param y its size, `to` or y-coordinate
     * @param width its width, with numbers as the first arguments
     * @param height its height, with numbers as the first arguments
     */
    set(rect?: RectangleLike | PointLike | number, y?: PointLike | SizeLike | number, width?: number, height?: number): this;
    _set(x: number, y: number, width: number, height: number): this;
    /**
     * Returns a copy of the rectangle.
     */
    clone(): Rectangle;
    /**
     * Checks whether the coordinates and size of the rectangle are equal to
     * that of the supplied rectangle.
     *
     * @param rect
     * @return {@true if the rectangles are equal}
     */
    equals(rect: RectangleLike | null | undefined): boolean;
    /**
     * @return a string representation of this rectangle
     */
    toString(): string;
    _serialize(options: {
        formatter: Formatter;
    }): number[];
    /**
     * The rectangle's position and size as an array,
     * `[x, y, width, height]`, as {@link Matrix#values} gives those of a
     * matrix.
     */
    get values(): number[];
    /**
     * The top-left point of the rectangle. Setting it moves the whole
     * rectangle, unlike {@link #topLeft}.
     */
    get point(): Point;
    set point(point: PointLike);
    /**
     * The size of the rectangle
     */
    get size(): Size;
    set size(size: SizeLike);
    /**
     * {@grouptitle Side Positions}
     *
     * The position of the left hand side of the rectangle. Note that this
     * doesn't move the whole rectangle; the right hand side stays where it was.
     */
    get left(): number;
    set left(left: number);
    /**
     * The top coordinate of the rectangle. Note that this doesn't move the
     * whole rectangle: the bottom won't move.
     */
    get top(): number;
    set top(top: number);
    /**
     * The position of the right hand side of the rectangle. Note that this
     * doesn't move the whole rectangle; the left hand side stays where it was.
     */
    get right(): number;
    set right(right: number);
    /**
     * The bottom coordinate of the rectangle. Note that this doesn't move the
     * whole rectangle: the top won't move.
     */
    get bottom(): number;
    set bottom(bottom: number);
    /**
     * {@grouptitle Corner and Center Point Positions}
     *
     * The center point of the rectangle. Setting it moves the whole rectangle.
     */
    get center(): Point;
    set center(point: PointLike);
    /**
     * The area of the rectangle.
     */
    get area(): number;
    /**
     * @return {@true if the rectangle is empty}
     */
    isEmpty(): boolean;
    /**
     * {@grouptitle Geometric Tests}
     *
     * Tests if the specified point is inside the boundary of the rectangle.
     *
     * @param point the specified point
     * @return {@true if the point is inside the rectangle's boundary}
     *
     * @example {@paperscript}
     * // Checking whether the mouse position falls within the bounding
     * // rectangle of an item:
     *
     * // Create a circle shaped path at {x: 80, y: 50}
     * // with a radius of 30.
     * var circle = Path.circle(new Point(80, 50), 30);
     * circle.fillColor = 'red';
     *
     * function onMouseMove(event) {
     *     // Check whether the mouse position intersects with the
     *     // bounding box of the item:
     *     if (circle.bounds.contains(event.point)) {
     *         // If it intersects, fill it with green:
     *         circle.fillColor = 'green';
     *     } else {
     *         // If it doesn't intersect, fill it with red:
     *         circle.fillColor = 'red';
     *     }
     * }
     */
    contains(point: PointLike | number, y?: number): boolean;
    /**
     * Tests if the interior of the rectangle entirely contains the specified
     * rectangle.
     *
     * @param rect the specified rectangle
     * @return {@true if the rectangle entirely contains the specified
     * rectangle}
     *
     * @example {@paperscript}
     * // Checking whether the bounding box of one item is contained within
     * // that of another item:
     *
     * // All newly created paths will inherit these styles:
     * project.currentStyle = {
     *     fillColor: 'green',
     *     strokeColor: 'black'
     * };
     *
     * // Create a circle shaped path at {x: 80, y: 50}
     * // with a radius of 45.
     * var largeCircle = Path.circle(new Point(80, 50), 45);
     *
     * // Create a smaller circle shaped path in the same position
     * // with a radius of 30.
     * var circle = Path.circle(new Point(80, 50), 30);
     *
     * function onMouseMove(event) {
     *     // Move the circle to the position of the mouse:
     *     circle.position = event.point;
     *
     *     // Check whether the bounding box of the smaller circle
     *     // is contained within the bounding box of the larger item:
     *     if (largeCircle.bounds.contains(circle.bounds)) {
     *         // If it does, fill it with green:
     *         circle.fillColor = 'green';
     *         largeCircle.fillColor = 'green';
     *     } else {
     *         // If doesn't, fill it with red:
     *         circle.fillColor = 'red';
     *         largeCircle.fillColor = 'red';
     *     }
     * }
     */
    contains(rect: RectangleLike | number, y?: number, width?: number, height?: number): boolean;
    _containsPoint(point: Point): boolean;
    /**
     * Tests if the interior of this rectangle intersects the interior of
     * another rectangle. Rectangles just touching each other are considered as
     * non-intersecting, except if a `epsilon` value is specified by which this
     * rectangle's dimensions are increased before comparing.
     *
     * @param rect the specified rectangle
     * @param epsilon the epsilon against which to compare the
     *     rectangle's dimensions
     * @return {@true if the rectangle and the specified rectangle
     *     intersect each other}
     *
     * @example {@paperscript}
     * // Checking whether the bounding box of one item intersects with
     * // that of another item:
     *
     * // All newly created paths will inherit these styles:
     * project.currentStyle = {
     *     fillColor: 'green',
     *     strokeColor: 'black'
     * };
     *
     * // Create a circle shaped path at {x: 80, y: 50}
     * // with a radius of 45.
     * var largeCircle = Path.circle(new Point(80, 50), 45);
     *
     * // Create a smaller circle shaped path in the same position
     * // with a radius of 30.
     * var circle = Path.circle(new Point(80, 50), 30);
     *
     * function onMouseMove(event) {
     *     // Move the circle to the position of the mouse:
     *     circle.position = event.point;
     *
     *     // Check whether the bounding box of the two circle
     *     // shaped paths intersect:
     *     if (largeCircle.bounds.intersects(circle.bounds)) {
     *         // If it does, fill it with green:
     *         circle.fillColor = 'green';
     *         largeCircle.fillColor = 'green';
     *     } else {
     *         // If doesn't, fill it with red:
     *         circle.fillColor = 'red';
     *         largeCircle.fillColor = 'red';
     *     }
     * }
     */
    intersects(rect: RectangleLike, epsilon?: number): boolean;
    /**
     * {@grouptitle Boolean Operations}
     *
     * Returns a new rectangle representing the intersection of this rectangle
     * with the specified rectangle.
     *
     * @param rect the rectangle to be intersected with this
     * rectangle
     * @return the largest rectangle contained in both the specified
     * rectangle and in this rectangle
     *
     * @example {@paperscript}
     * // Intersecting two rectangles and visualizing the result using rectangle
     * // shaped paths:
     *
     * // Create two rectangles that overlap each other
     * var size = new Size(50, 50);
     * var rectangle1 = new Rectangle(new Point(25, 15), size);
     * var rectangle2 = new Rectangle(new Point(50, 40), size);
     *
     * // The rectangle that represents the intersection of the
     * // two rectangles:
     * var intersected = rectangle1.intersect(rectangle2);
     *
     * // To visualize the intersecting of the rectangles, we will
     * // create rectangle shaped paths using Path.rectangle()
     * // constructor.
     *
     * // Have all newly created paths inherit a black stroke:
     * project.currentStyle.strokeColor = 'black';
     *
     * // Create two rectangle shaped paths using the abstract rectangles
     * // we created before:
     * Path.rectangle(rectangle1);
     * Path.rectangle(rectangle2);
     *
     * // Create a path that represents the intersected rectangle,
     * // and fill it with red:
     * var intersectionPath = Path.rectangle(intersected);
     * intersectionPath.fillColor = 'red';
     */
    intersect(rect: RectangleLike | PointLike | number, y?: PointLike | SizeLike | number, width?: number, height?: number): Rectangle;
    /**
     * Returns a new rectangle representing the union of this rectangle with the
     * specified rectangle.
     *
     * @param rect the rectangle to be combined with this rectangle
     * @return the smallest rectangle containing both the specified
     * rectangle and this rectangle
     */
    unite(rect: RectangleLike | PointLike | number, y?: PointLike | SizeLike | number, width?: number, height?: number): Rectangle;
    /**
     * Adds a point to this rectangle. The resulting rectangle is the smallest
     * rectangle that contains both the original rectangle and the specified
     * point.
     *
     * After adding a point, a call to {@link #contains(point)} with the added
     * point as an argument does not necessarily return `true`. The {@link
     * Rectangle#contains(point)} method does not return `true` for points on
     * the right or bottom edges of a rectangle. Therefore, if the added point
     * falls on the left or bottom edge of the enlarged rectangle, {@link
     * Rectangle#contains(point)} returns `false` for that point.
     *
     * @param point
     * @return the smallest rectangle that contains both the
     * original rectangle and the specified point
     */
    include(point: PointLike | number, y?: number): Rectangle;
    /**
     * Returns a new rectangle expanded by the specified amount in horizontal
     * and vertical directions.
     *
     * @param amount the amount to expand the rectangle in
     * both directions
     * @return the expanded rectangle
     */
    expand(amount: SizeLike | number): Rectangle;
    /**
     * Returns a new rectangle expanded by the specified amounts in horizontal
     * and vertical directions.
     *
     * @param hor the amount to expand the rectangle in horizontal
     * direction
     * @param ver the amount to expand the rectangle in vertical
     * direction
     * @return the expanded rectangle
     */
    expand(hor: number, ver: number): Rectangle;
    /**
     * Returns a new rectangle scaled by the specified factor from its center,
     * or from the given center point.
     *
     * @param scale the scale factor
     * @param center
     * @return the scaled rectangle
     */
    scale(scale: PointLike | number, center?: PointLike): Rectangle;
    /**
     * Returns a new rectangle scaled in horizontal direction by the specified
     * `hor` factor and in vertical direction by the specified `ver` factor
     * from its center, or from the given center point.
     *
     * @param hor the horizontal scale factor
     * @param ver the vertical scale factor
     * @param center
     * @return the scaled rectangle
     */
    scale(hor: number, ver: number, center?: PointLike): Rectangle;
    /**
     * Returns the passed rectangle if it is one already, or else a new
     * rectangle created from the passed values, as {@link Rectangle()} reads
     * them.
     *
     * @param rect
     * @param y
     * @param width
     * @param height
     */
    static from(rect: RectangleLike | PointLike | number, y?: PointLike | SizeLike | number, width?: number, height?: number): Rectangle;
    /**
     * The top-left point of the rectangle. Note that this doesn't move the
     * whole rectangle; the bottom-right corner stays where it was.
     */
    get topLeft(): Point;
    set topLeft(point: PointLike);
    /**
     * The top-right point of the rectangle. Note that this doesn't move the
     * whole rectangle; the bottom-left corner stays where it was.
     */
    get topRight(): Point;
    set topRight(point: PointLike);
    /**
     * The bottom-left point of the rectangle. Note that this doesn't move the
     * whole rectangle; the top-right corner stays where it was.
     */
    get bottomLeft(): Point;
    set bottomLeft(point: PointLike);
    /**
     * The bottom-right point of the rectangle. Note that this doesn't move the
     * whole rectangle; the top-left corner stays where it was.
     */
    get bottomRight(): Point;
    set bottomRight(point: PointLike);
    /**
     * The left-center point of the rectangle. Setting it moves the left hand
     * side while the right hand side stays where it was, and moves the whole
     * rectangle vertically.
     */
    get leftCenter(): Point;
    set leftCenter(point: PointLike);
    /**
     * The top-center point of the rectangle. Setting it moves the top while
     * the bottom stays where it was, and moves the whole rectangle
     * horizontally.
     */
    get topCenter(): Point;
    set topCenter(point: PointLike);
    /**
     * The right-center point of the rectangle. Setting it moves the right
     * hand side while the left hand side stays where it was, and moves the
     * whole rectangle vertically.
     */
    get rightCenter(): Point;
    set rightCenter(point: PointLike);
    /**
     * The bottom-center point of the rectangle. Setting it moves the bottom
     * while the top stays where it was, and moves the whole rectangle
     * horizontally.
     */
    get bottomCenter(): Point;
    set bottomCenter(point: PointLike);
}
/**
 * The bounds of an item, as {@link Item#bounds} and {@link Item#strokeBounds}
 * return them, which can be selected.
 */
export interface SelectableRectangle extends Rectangle {
    /**
     * Specifies whether the item's bounds are to appear as selected.
     *
     * Paper.js draws the bounds of items with selected bounds on top of
     * your project. This is very useful when debugging. {@link Item#bounds}
     * and {@link Item#strokeBounds} are selected independently of each other,
     * each showing its own bounds.
     *
     * @default false
     *
     * @example {@paperscript}
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 40,
     *     selected: true
     * });
     *
     * path.bounds.selected = true;
     */
    selected: boolean;
}
/**
 * Tells whether the first of several arguments describes a rectangle, rather
 * than the point of (point, size) or (from, to): an array of four values, or
 * an object with both `x` and `width`.
 *
 * @private
 */
export declare function isRectangle(value: any): boolean;
/**
 * Reads the rectangle that a named object describes, through its `rectangle`
 * or through any of the rectangle's properties, and returns it with the
 * object's other properties, for set(), as the Path and Shape factories use it.
 *
 * @private
 */
export declare function readRectangle(object: Record<string, any>): [Rectangle, Record<string, any>];
/**
 * Reads the center and radius of an ellipse from a named object, either from
 * its `center` and `radius`, or from the rectangle that it describes, see
 * readRectangle(), and returns them with the object's other properties, for
 * set(), as the Path and Shape factories use it.
 *
 * @private
 */
export declare function readEllipse(object: Record<string, any>): {
    center: Point;
    radius: Size;
    props: Record<string, any>;
};
