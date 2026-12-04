import type { PathValues, SimplifyOptions, SmoothOptions } from '../values/index.ts';
export { formatSVGPath, parseSVGPath } from '../values/index.ts';
export type { PathValues, SimplifyOptions, SmoothOptions } from '../values/index.ts';
/**
 * Returns the path with the handles of its segments set so that its curves
 * run smoothly through its points, as {@link PathItem#smooth()} does.
 *
 * @param path the path to smooth
 * @param options the type of smoothing, `'asymmetric'` (the default),
 *     `'continuous'`, `'catmull-rom'` or `'geometric'`, its `factor`, and
 *     the range of segments to smooth, `from` and `to`, the end included, as
 *     indices that count from the end where negative
 * @return the smoothed path
 */
export declare function smooth(path: PathValues, options?: SmoothOptions): PathValues;
/**
 * Returns the path with fewer segments, fitted to its points within the
 * tolerance, as {@link PathItem#simplify()} does.
 *
 * @param path the path to simplify
 * @param options the `tolerance`, the largest distance of the curves from the
 *     points, `2.5` by default, and the range of segments to simplify, `from`
 *     and `to`, as with {@link smooth}
 * @return the simplified path
 */
export declare function simplify(path: PathValues, options?: SimplifyOptions): PathValues;
