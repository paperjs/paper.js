import type { SegmentValues } from './path.ts';
type Vector = number[];
/**
 * Fits curves to the points, within the tolerance, as segments with their
 * handles. The tangents, where given, are the directions in which the curves
 * leave the first point and enter the last one.
 */
export declare function fitCurves(points: Vector[], closed: boolean, tolerance: number, tangent1?: Vector, tangent2?: Vector): SegmentValues[];
export type SimplifyOptions = {
    tolerance?: number;
    from?: number;
    to?: number;
};
/**
 * Fits curves to the segments from `from` to `to`, as `Path#simplify()`
 * does, joining them tangentially to the curves outside of the range where
 * these have handles. Returns the fitted segments and the range they replace,
 * see getRange().
 */
export declare function fitRange(segments: SegmentValues[], closed: boolean, options?: SimplifyOptions): {
    fitted: SegmentValues[];
    from: number;
    to: number;
    loop: boolean;
};
export {};
