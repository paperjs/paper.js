import { Path, Point, Rectangle, Shape, Size } from '../internal.ts';
import type { ItemProps, Props } from '../item/props.ts';
import type { PointLike } from '../basic/Point.ts';
import type { RectangleLike } from '../basic/Rectangle.ts';
import type { SizeLike } from '../basic/Size.ts';
export type PathProps = ItemProps<Path>;
export type RectangleProps = Props<Rectangle> & {
    rectangle?: RectangleLike;
    from?: PointLike;
    to?: PointLike;
    radius?: SizeLike | number;
};
export declare function createLinePath(...args: any[]): Path;
export declare function createCirclePath(...args: any[]): Path;
export declare function createRectanglePath(arg0: any, arg1?: any): Path;
export declare function createEllipsePath(rectangle: any): Path;
export declare function createArcPath(...args: any[]): Path;
export declare function createRegularPolygonPath(...args: any[]): Path;
export declare function createStarPath(...args: any[]): Path;
export declare function createShape(path: Path, insert?: boolean): Shape | null;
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
