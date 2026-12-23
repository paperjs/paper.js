import { HitResult, Item, Matrix, Path, Point, Rectangle, Size } from '../internal.ts';
import type { PointLike } from '../basic/Point.ts';
import type { SizeLike } from '../basic/Size.ts';
import type { RectangleLike } from '../basic/Rectangle.ts';
import type { BoundsOptions } from './Item.ts';
import type { DrawParam } from './draw.ts';
import type { HitTestOptions } from './HitResult.ts';
import type { InsertOptions, ItemProps } from './props.ts';
import type { RectangleProps } from '../path/shapes.ts';
import type { PathValues } from '../values/path.ts';
export type ShapeType = 'rectangle' | 'circle' | 'ellipse';
/**
 * The Shape item represents a rectangle, with optionally rounded corners, a
 * circle or an ellipse, described by its {@link #type}, {@link #size} and
 * {@link #radius} instead of by segments as a {@link Path} is. Use
 * {@link #toPath(options)} to convert it to a path.
 */
export declare class Shape extends Item {
    _type: ShapeType;
    _size: Size;
    _radius: number | Size;
    /**
     * Creates a circular shape item.
     *
     * @param center the center point of the circle
     * @param radius the radius of the circle
     * @return the newly created shape
     *
     * @example {@paperscript}
     * var shape = Shape.circle(new Point(80, 50), 30);
     * shape.strokeColor = 'black';
     */
    static circle(center: PointLike, radius: number): Shape;
    /**
     * Creates a circular shape item from the properties described by an
     * object literal.
     *
     * @param object an object containing properties describing the shape's
     *     attributes
     * @return the newly created shape
     *
     * @example {@paperscript}
     * var shape = Shape.circle({
     *     center: [80, 50],
     *     radius: 30,
     *     strokeColor: 'black'
     * });
     */
    static circle(object: {
        center: PointLike;
        radius: number;
    } & ItemProps<Shape>): Shape;
    /**
     * Creates a rectangular shape item, with optionally rounded corners.
     *
     * @param rectangle the rectangle object describing the geometry of the
     *     rectangular shape to be created
     * @param [radius=null] the size of the rounded corners
     * @return the newly created shape
     *
     * @example {@paperscript}
     * var rectangle = new Rectangle(new Point(20, 20), new Size(60, 60));
     * var shape = Shape.rectangle(rectangle);
     * shape.strokeColor = 'black';
     *
     * @example {@paperscript} // The same, with rounder corners
     * var rectangle = new Rectangle(new Point(20, 20), new Size(60, 60));
     * var cornerSize = new Size(10, 10);
     * var shape = Shape.rectangle(rectangle, cornerSize);
     * shape.strokeColor = 'black';
     */
    static rectangle(rectangle: RectangleLike, radius?: SizeLike | number): Shape;
    /**
     * Creates a rectangular shape item from a point and a size object.
     *
     * @param point the rectangle's top-left corner.
     * @param size the rectangle's size.
     * @return the newly created shape
     *
     * @example {@paperscript}
     * var point = new Point(20, 20);
     * var size = new Size(60, 60);
     * var shape = Shape.rectangle(point, size);
     * shape.strokeColor = 'black';
     */
    static rectangle(point: PointLike, size: SizeLike): Shape;
    /**
     * Creates a rectangular shape item from the passed points. These do not
     * necessarily need to be the top left and bottom right corners, the
     * constructor figures out how to fit a rectangle between them.
     *
     * @param from the first point defining the rectangle
     * @param to the second point defining the rectangle
     * @return the newly created shape
     *
     * @example {@paperscript}
     * var from = new Point(20, 20);
     * var to = new Point(80, 80);
     * var shape = Shape.rectangle(from, to);
     * shape.strokeColor = 'black';
     */
    static rectangle(from: PointLike, to: PointLike): Shape;
    /**
     * Creates a rectangular shape item from the properties described by an
     * object literal.
     *
     * @param object an object containing properties describing the shape's
     *     attributes
     * @return the newly created shape
     *
     * @example {@paperscript}
     * var shape = Shape.rectangle({
     *     point: [20, 20],
     *     size: [60, 60],
     *     strokeColor: 'black'
     * });
     *
     * @example {@paperscript}
     * var shape = Shape.rectangle({
     *     from: [20, 20],
     *     to: [80, 80],
     *     strokeColor: 'black'
     * });
     *
     * @example {@paperscript}
     * var shape = Shape.rectangle({
     *     rectangle: {
     *         topLeft: [20, 20],
     *         bottomRight: [80, 80]
     *     },
     *     strokeColor: 'black'
     * });
     *
     * @example {@paperscript}
     * var shape = Shape.rectangle({
     *     topLeft: [20, 20],
     *     bottomRight: [80, 80],
     *     radius: 10,
     *     strokeColor: 'black'
     * });
     */
    static rectangle(object: RectangleProps & ItemProps<Shape>): Shape;
    /**
     * Creates an elliptical shape item.
     *
     * @param rectangle the rectangle circumscribing the ellipse
     * @return the newly created shape
     *
     * @example {@paperscript}
     * var rectangle = new Rectangle(new Point(20, 20), new Size(180, 60));
     * var shape = Shape.ellipse(rectangle);
     * shape.fillColor = 'black';
     */
    static ellipse(rectangle: RectangleLike): Shape;
    /**
     * Creates an elliptical shape item from the properties described by an
     * object literal.
     *
     * @param object an object containing properties describing the shape's
     *     attributes
     * @return the newly created shape
     *
     * @example {@paperscript}
     * var shape = Shape.ellipse({
     *     point: [20, 20],
     *     size: [180, 60],
     *     fillColor: 'black'
     * });
     *
     * @example {@paperscript} // Placing by center and radius
     * var shape = Shape.ellipse({
     *     center: [110, 50],
     *     radius: [90, 30],
     *     fillColor: 'black'
     * });
     */
    static ellipse(object: RectangleProps & ItemProps<Shape>): Shape;
    constructor(props?: ItemProps<Shape>, point?: PointLike);
    _equals(item: Item): boolean;
    copyContent(source: this): void;
    /**
     * The type of shape of the item as a string.
     *
     * @values 'rectangle', 'circle', 'ellipse'
     */
    get type(): ShapeType;
    set type(type: ShapeType);
    /**
     * The size of the shape.
     */
    get size(): Size;
    set size(value: SizeLike | number);
    /**
     * The radius of the shape, as a number if it is a circle, or a size object
     * for ellipses and rounded rectangles.
     */
    get radius(): number | Size;
    set radius(value: number | SizeLike);
    isEmpty(): boolean;
    /**
     * Creates a new path item with same geometry as this shape item, and
     * inherits all settings from it, similar to {@link Item#clone()}.
     *
     * @option [options.insert=settings.insertItems] {Boolean} specifies
     *     whether the new path should be inserted into the scene graph. When set
     *     to `true`, it is inserted above the shape item
     *
     * @param [options] the options, or a boolean for `options.insert`
     * @return the newly created path item with the same geometry as this shape
     *     item
     * @see Path#toShape(options)
     */
    toPath(options?: InsertOptions): Path;
    toShape(options?: InsertOptions): Shape;
    _asPathItem(): Path;
    _draw(ctx: CanvasRenderingContext2D, param: DrawParam, strokeMatrix?: Matrix | null): void;
    _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null): void;
    _getPathValues(matrix: Matrix | null): PathValues[];
    _canComposite(): boolean;
    _getBounds(matrix: Matrix | null, options: BoundsOptions): Rectangle;
    _contains(point: Point): boolean;
    _hitTestSelf(point: Point, options: HitTestOptions, viewMatrix?: Matrix | null, strokeMatrix?: Matrix | null): HitResult | null;
}
