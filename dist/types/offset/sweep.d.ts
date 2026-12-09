import { Point } from '../basic/Point.ts';
import type { CurveValues, PathValues, RegionValues, SegmentValues } from '../values/index.ts';
import type { StrokeCap, StrokeJoin } from '../values/path.ts';
export type Stroke = {
    radius: number;
    tolerance: number;
    join: StrokeJoin;
    cap: StrokeCap;
    miterLimit: number;
};
export type Part = {
    v: CurveValues;
};
export type CurveParts<P extends Part> = {
    curve: CurveValues;
    parts: P[];
    reverses: boolean;
    start: Point;
    end: Point;
};
export declare abstract class Sweep<P extends Part = Part> {
    #private;
    path: PathValues;
    stroke: Stroke;
    areas: RegionValues[];
    parts: P[];
    length: number;
    constructor(path: PathValues, stroke: Stroke);
    sweep(): RegionValues[];
    readSegments(): SegmentValues[];
    abstract splitCurve(v: CurveValues, points: Point[], offset: number, length: number): {
        parts: P[];
        start: Point;
        end: Point;
    };
    abstract addPart(part: P): void;
    abstract addTurn(part1: P, part2: P): void;
    addStops(): void;
    abstract addJoin(curve1: CurveParts<P>, curve2: CurveParts<P>): void;
    abstract addCap(curve: CurveParts<P>, at: 'start' | 'end', tangent: Point): void;
    abstract addDot(center: Point): void;
    addArea(segments: PathValues['segments']): void;
    addPolygon(points: Point[]): void;
}
