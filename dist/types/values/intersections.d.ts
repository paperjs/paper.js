import type { CurveValues } from './curve.ts';
export type Intersection = [time1: number, time2: number, overlap?: boolean];
export type IntersectionOptions = {
    sharesStart?: boolean;
    sharesEnd?: boolean;
    tolerance?: number;
};
export declare function getCurveIntersections(v1: CurveValues, v2: CurveValues, options?: IntersectionOptions): Intersection[];
export declare function isCurveBesideLine(v: CurveValues, line: CurveValues): boolean;
export declare function getCurveSelfIntersection(v: CurveValues, isClosed?: boolean): Intersection[];
export declare function getCurveOverlaps(v1: CurveValues, v2: CurveValues, tolerance?: number): number[][] | null;
export declare function compareCurves(curves1: CurveValues[], curves2: CurveValues[]): boolean;
