import { Point } from '../basic/Point.ts';
import type { CurveValues, SegmentValues } from '../values/index.ts';
import type { PenValues } from '../values/profile.ts';
export type Pen = {
    a: number;
    b: number;
    angle: number;
    da: number;
    db: number;
    dda: number;
    ddb: number;
    dAngle: number;
    ddAngle: number;
};
export type Contact = {
    phi: number;
    point: Point;
    derivative: Point;
    distance: number;
};
export type Strip = {
    from: Contact;
    to: Contact;
    distance: number;
};
export declare const full: number;
export declare function getStripWidth({ from, to }: Pick<Strip, 'from' | 'to'>): number;
export declare function getAngle(phi1: number, phi2: number): number;
export type Contacts = {
    sides: [Contact, Contact] | null;
    strips: Strip[];
};
export declare function createPen({ scale, ratio, angle }: PenValues, radius: number): Pen;
export declare function getPenVector(pen: Pen, phi: number): Point;
export declare function projectOnPen(pen: Pen, vector: Point): Point;
export declare function getContacts(v: CurveValues, t: number, pen: Pen): Contacts;
export declare function getPenSegments(point: Point, pen: Pen, strips?: Strip[]): SegmentValues[];
export declare function getPenArc(point: Point, pen: Pen, angles: number[]): SegmentValues[];
