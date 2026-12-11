import type { Matrix } from '../basic/Matrix.ts';
import type { DrawParam } from '../item/draw.ts';
import type { Path } from './Path.ts';
export declare function drawPath(path: Path, ctx: CanvasRenderingContext2D, param: DrawParam, viewMatrix: Matrix, strokeMatrix: Matrix | null | undefined): void;
export declare function drawPathGeometry(path: Path, ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null | undefined): void;
export declare function drawPathSelection(path: Path, ctx: CanvasRenderingContext2D, matrix: Matrix): void;
