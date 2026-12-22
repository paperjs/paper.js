import type { PathValues, RegionValues } from '../values/index.ts';
import type { StrokePens } from '../values/profile.ts';
import type { DashAlignment, StrokeCap, StrokeJoin } from '../values/path.ts';
import type { OffsetOptions } from './offset.ts';
export type OutlineOptions = OffsetOptions & {
    width?: number;
    cap?: StrokeCap;
    dashArray?: readonly number[];
    dashOffset?: number;
    dashAlignment?: DashAlignment;
};
export type StrokePath = PathValues & {
    pens?: StrokePens;
};
export declare function outlineStroke(paths: StrokePath[], radius: number, join: StrokeJoin, cap: StrokeCap, miterLimit: number): RegionValues;
