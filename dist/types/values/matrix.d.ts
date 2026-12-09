import { Point } from '../basic/Point.ts';
export type MatrixValues = [
    a: number,
    b: number,
    c: number,
    d: number,
    tx: number,
    ty: number
];
export declare function createMatrix(): MatrixValues;
export declare function setMatrix(v: MatrixValues, a: number, b: number, c: number, d: number, tx: number, ty: number): void;
export declare function resetMatrix(v: MatrixValues): void;
export declare function appendMatrix(v: MatrixValues, m: MatrixValues): void;
export declare function prependMatrix(v: MatrixValues, m: MatrixValues): void;
export declare function translateMatrix(v: MatrixValues, x: number, y: number): void;
export declare function scaleMatrix(v: MatrixValues, x: number, y: number, cx?: number, cy?: number): void;
export declare function shearMatrix(v: MatrixValues, x: number, y: number, cx?: number, cy?: number): void;
export declare function rotateMatrix(v: MatrixValues, angle: number, x?: number, y?: number): void;
export declare function transformPoint(v: MatrixValues, { x, y }: Point, dest?: Point): Point;
export declare function invertMatrix(v: MatrixValues): void;
export declare function inverseTransformPoint(v: MatrixValues, point: Point): Point;
