import type { CurveValues } from './curve.ts';
export type StrokeJoin = 'miter' | 'round' | 'bevel';
export type StrokeCap = 'round' | 'square' | 'butt';
export type StrokeAlignment = 'center' | 'inside' | 'outside';
export type DashAlignment = 'exact' | 'corners';
export type DashPattern = {
    dashArray: readonly number[];
    dashOffset: number;
};
export type SegmentValues = [
    point: number[],
    handleIn: number[],
    handleOut: number[]
];
export type PathValues = {
    segments: (number[] | [number[], (number[] | null)?, (number[] | null)?])[];
    closed: boolean;
};
export declare function getPathSegments({ segments }: PathValues): SegmentValues[];
export declare function getCurve([[x1, y1], , [h1x, h1y]]: SegmentValues, [[x2, y2], [h2x, h2y]]: SegmentValues, straight?: boolean): CurveValues;
export declare function reverseSegments(segments: SegmentValues[]): SegmentValues[];
export declare function hasHandles([, , handle1]: SegmentValues, [, handle2]: SegmentValues): boolean;
export declare function getPathCurves(path: PathValues): CurveValues[];
export declare function getStrokeCurves(path: PathValues): CurveValues[];
export declare function getPathLength(path: PathValues): number;
export type PathDash = {
    path: PathValues;
    from: number;
    to: number;
};
export declare function getDashPattern(path: PathValues, dashArray: readonly number[], dashOffset?: number, dashAlignment?: DashAlignment): DashPattern;
export declare function getDashRuns(curves: CurveValues[], closed: boolean, dashAlignment: DashAlignment): number[][];
export declare function isDashing(dashArray: readonly number[]): boolean;
export declare function getPathDashes(path: PathValues, pattern: readonly number[], offset?: number, align?: DashAlignment): PathDash[] | null;
export declare function getPathArea(path: PathValues): number;
export declare function reducePath(path: PathValues): PathValues;
