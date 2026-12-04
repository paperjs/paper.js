import { Matrix, Point, Rectangle, Segment } from '../internal.ts';
import type { BoundsOptions } from '../item/Item.ts';
import type { Path } from './Path.ts';
import type { StrokeCap, StrokeJoin } from '../values/path.ts';
/**
 * Returns the bounding rectangle of the item excluding stroke width.
 *
 * @private
 */
export declare function getSegmentBounds(segments: Segment[], closed: boolean, path?: Path | null, matrix?: Matrix | null, options?: BoundsOptions, strokePadding?: number[]): Rectangle;
/**
 * Returns the bounding rectangle of the item including stroke width.
 *
 * @private
 */
export declare function getSegmentStrokeBounds(segments: Segment[], closed: boolean, path: Path, matrix?: Matrix | null, options?: BoundsOptions): Rectangle;
export declare function addBevelJoin(segment: Segment, join: StrokeJoin, radius: number, miterLimit: number, matrix: Matrix | null | undefined, strokeMatrix: Matrix | null | undefined, addPoint: (point: Point) => void, isArea?: boolean): void;
export declare function addSquareCap(segment: Segment, cap: StrokeCap, radius: number, matrix: Matrix | null | undefined, strokeMatrix: Matrix | null | undefined, addPoint: (point: Point) => void, isArea?: boolean): void;
/**
 * Returns the bounding rectangle of the item including handles.
 *
 * @private
 */
export declare function getSegmentHandleBounds(segments: Segment[], closed: boolean, path: Path, matrix: Matrix | null | undefined, options: BoundsOptions): Rectangle;
