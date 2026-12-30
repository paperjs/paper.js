import { Curve, HitResult, Matrix, Path, Point } from '../internal.ts';
import type { HitTestOptions } from '../item/HitResult.ts';
export type NearestCurveState = {
    curve: Curve | null;
    time: number;
    point: Point | null;
    matrix: Matrix | null;
    distance: number;
    distanceSq: number;
};
/**
 * Updates `best` with the closest curve among `curves` (optionally transformed
 * by `matrix`) to `target`, skipping curves whose control-point bounds exceed
 * the distance of the nearest segment, or the best one found so far.
 *
 * @private
 */
export declare function findNearestCurve(curves: Curve[], target: Point, matrix: Matrix | null | undefined, best: NearestCurveState): void;
/**
 * Hit-tests the path, see Item#hitTest().
 *
 * @private
 */
export declare function hitTestPath(path: Path, point: Point, options: HitTestOptions, strokeMatrix: Matrix | null | undefined): HitResult | HitResult[] | null;
