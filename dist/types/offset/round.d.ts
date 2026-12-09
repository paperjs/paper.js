import { Point } from '../basic/Point.ts';
import type { CurveValues, SegmentValues } from '../values/index.ts';
import { Sweep } from './sweep.ts';
import type { CurveParts, Part } from './sweep.ts';
export declare class RoundSweep extends Sweep {
    #private;
    readSegments(): SegmentValues[];
    splitCurve(v: CurveValues, points: Point[]): {
        parts: Part[];
        start: Point;
        end: Point;
    };
    addPart({ v }: Part): void;
    addTurn({ v }: Part): void;
    addJoin({ end: tangent1 }: CurveParts<Part>, curve2: CurveParts<Part>): void;
    addCap({ curve }: CurveParts<Part>, at: 'start' | 'end', tangent: Point): void;
    addDot(center: Point): void;
}
