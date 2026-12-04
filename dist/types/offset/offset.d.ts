import type { PathValues, RegionValues } from '../values/index.ts';
import type { StrokeJoin } from '../values/path.ts';
export type OffsetOptions = {
    join?: StrokeJoin;
    miterLimit?: number;
};
export declare function offsetRegion(region: RegionValues, distance: number, { join, miterLimit }?: OffsetOptions): RegionValues;
/**
 * Returns the offset of the open path at the distance, on the side of its
 * normals where it is positive, as one or more open paths.
 *
 * @param path the open path to offset
 * @param distance the distance to offset it by
 * @param options the join at corners and the miter limit, as with
 *     {@link PathItem#offset()}
 * @return the paths of the offset
 */
export declare function offsetPath(path: PathValues, distance: number, { join, miterLimit }?: OffsetOptions): PathValues[];
