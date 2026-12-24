import type { Matrix } from '../basic/Matrix.ts';
import type { Path } from './Path.ts';
export declare function drawPathGeometry(path: Path, ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null | undefined): void;
export declare function drawPathSelection(path: Path, ctx: CanvasRenderingContext2D, matrix: Matrix, handleSize: number, segmentSize: number, hidden: Uint8Array, start: number, isOutlineHidden: boolean): void;
