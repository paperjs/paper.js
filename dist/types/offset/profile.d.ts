import { Point } from '../basic/Point.ts';
import type { CurveValues, PathValues, RegionValues } from '../values/index.ts';
import type { StrokePens } from '../values/profile.ts';
import type { Contacts } from './pen.ts';
import { Sweep } from './sweep.ts';
import type { CurveParts, Part, Stroke } from './sweep.ts';
type Span = {
    start: number;
    end: number;
};
type Sliver = {
    strip: RegionValues;
    sides: [end: Point, start: Point][];
};
type PenPart = Part & {
    offset: number;
    length: number;
    curveLength: number;
    slivers: Sliver[];
};
export declare class ProfileSweep extends Sweep<PenPart> {
    #private;
    constructor(path: PathValues, pens: StrokePens, stroke: Stroke);
    splitCurve(v: CurveValues, points: Point[], offset: number, length: number): {
        parts: PenPart[];
        start: Point;
        end: Point;
    };
    addPart(part: PenPart): void;
    addTurn(part1: PenPart, part2: PenPart): void;
    addDot(center: Point): void;
    getContacts(part: PenPart, t: number, span: Span): Contacts;
    addStops(): void;
    addJoin(curve1: CurveParts<PenPart>, curve2: CurveParts<PenPart>): void;
    addCap(curve: CurveParts<PenPart>, at: 'start' | 'end', tangent: Point): void;
}
export {};
