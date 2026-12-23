import { Path, Point, Rectangle, Shape, Size } from '../internal.ts';
import type { InsertOptions, ItemProps, Props } from '../item/props.ts';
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
export declare function createShape(path: Path, options?: InsertOptions): Shape | null;
export declare function isRectangle(value: any): boolean;
export declare function readRectangle(object: Record<string, any>): {
    rectangle: Rectangle;
    props: Record<string, any>;
};
export declare function readEllipse(object: Record<string, any>): {
    center: Point;
    radius: Size;
    props: Record<string, any>;
};
