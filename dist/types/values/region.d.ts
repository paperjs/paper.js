import type { Point } from '../basic/Point.ts';
import { Rectangle } from '../basic/Rectangle.ts';
import type { CurveValues } from './curve.ts';
import type { PathValues } from './path.ts';
export type FillRule = 'nonzero' | 'evenodd';
export type RegionValues = {
    paths: PathValues[];
    fillRule: FillRule;
};
export declare function createRegion(segments: PathValues['segments']): RegionValues;
export declare function containsPoint(curves: CurveValues[], fillRule: FillRule, point: Point): boolean;
export declare function getRegionBounds({ paths }: Pick<RegionValues, 'paths'>): Rectangle;
export declare function reduceRegion({ paths, fillRule }: RegionValues): RegionValues;
