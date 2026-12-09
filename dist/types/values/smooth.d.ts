import type { SegmentValues } from './path.ts';
type Vector = number[];
export type SmoothType = 'asymmetric' | 'continuous' | 'catmull-rom' | 'geometric';
export type SmoothOptions = {
    type?: SmoothType;
    factor?: number;
    from?: number;
    to?: number;
};
/**
 * Returns the segments with the handles of those from `from` to `to`
 * smoothed, as `Path#smooth()` does, and the range of them, see getRange().
 */
export declare function smoothSegments(segments: SegmentValues[], closed: boolean, options?: SmoothOptions): {
    smoothed: SegmentValues[];
    from: number;
    to: number;
};
/**
 * Returns the handles that smooth the point between its neighbors, as
 * `Segment#smooth()` sets them: by Catmull-Rom splines or geometrically.
 * Points without a neighbor on a side get no handle there.
 */
export declare function getSmoothHandles(p0: Vector | null, p1: Vector, p2: Vector | null, { type, factor }: {
    type?: SmoothType;
    factor?: number;
}): {
    handleIn?: Vector;
    handleOut?: Vector;
};
/**
 * Resolves the `from` and `to` indices of a range of segments, the end
 * included. Negative indices count from the end. Where a range on a closed
 * path wraps around its end, `from` is negative, and without either, a
 * closed path is smoothed all around, as a loop.
 */
export declare function getRange(length: number, closed: boolean, from?: number, to?: number): {
    from: number;
    to: number;
    loop: boolean;
};
export {};
