import { HitResult, Matrix, Path, Point } from '../internal.ts';
import type { HitTestOptions } from '../item/HitResult.ts';
/**
 * Hit-tests the path, see Item#hitTest().
 *
 * @private
 */
export declare function hitTestPath(path: Path, point: Point, options: HitTestOptions, viewMatrix: Matrix | null | undefined, strokeMatrix: Matrix | null | undefined): HitResult | HitResult[] | null;
