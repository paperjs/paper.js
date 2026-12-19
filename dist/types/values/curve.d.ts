import { Point } from '../basic/Point.ts';
export type CurveValues = [
    x1: number,
    y1: number,
    handle1x: number,
    handle1y: number,
    handle2x: number,
    handle2y: number,
    x2: number,
    y2: number
];
export declare function isStraightCurve(v: CurveValues): boolean;
export declare function subdivideCurve(v: CurveValues, t?: number): [CurveValues, CurveValues];
export declare function getMonoCurves(v: CurveValues): CurveValues[];
export declare function solveCurve(v: CurveValues, coordinate: number, value: number, roots: number[], min?: number, max?: number): number;
export declare function getCurvePart(v: CurveValues, from: number, to: number): CurveValues;
export declare function isFlatCurve(v: CurveValues, flatness: number): boolean;
export declare function getCurveArea(v: CurveValues): number;
export type CurveType = 'line' | 'quadratic' | 'serpentine' | 'cusp' | 'loop' | 'arch';
export declare function classifyCurve(v: CurveValues): {
    type: CurveType;
    roots: number[] | null;
};
export declare function getCurveLength(v: CurveValues, a?: number, b?: number): number;
export declare function getCurveTimeAt(v: CurveValues, offset: number, start?: number): number | null;
export declare function getCurveTimeOf(v: CurveValues, point: Point, tolerance?: number): number | null;
export declare function getCurveTimeOfCoordinates(v: CurveValues, px: number, py: number, tolerance?: number): number | null;
export declare function getNearestCurveTime(v: CurveValues, point: Point, tolerance?: number): number;
export declare function getNearestCurveTimeCoordinates(v: CurveValues, px: number, py: number, tolerance?: number): number;
export declare function refineNearestCurveTime(v: CurveValues, point: Point, t: number): number;
export declare function getCurvePoint(v: CurveValues, t: number): Point;
export declare function getCurveTangent(v: CurveValues, t: number): Point;
export declare function getWeightedCurveTangent(v: CurveValues, t: number): Point;
export declare function getCurveNormal(v: CurveValues, t: number): Point;
export declare function getWeightedCurveNormal(v: CurveValues, t: number): Point;
export declare function getCurvature(v: CurveValues, t: number): number;
export declare function getCurvePeaks(v: CurveValues): number[];
export declare function getCurveReversals(v: CurveValues, tolerance: number): number[];
export declare function getCurveTimesWithTangent(v: CurveValues, tangent: Point): number[];
export declare function getCurveControlBounds(v: CurveValues, padding?: number): number[];
export declare function getCurveControlBoundsDistanceSquared(v: CurveValues, px: number, py: number): number;
export declare function addCurveBounds(v0: number, v1: number, v2: number, v3: number, coordinate: number, padding: number, min: number[], max: number[], roots: number[]): void;
export declare function getCurveRayWinding(v: CurveValues, point: Point, tolerance?: number): number | null;
export declare function hasStraightHandles(x1: number, y1: number, h1x: number, h1y: number, h2x: number, h2y: number, x2: number, y2: number): boolean;
export declare function hasLinearHandles(x1: number, y1: number, h1x: number, h1y: number, h2x: number, h2y: number, x2: number, y2: number): boolean;
