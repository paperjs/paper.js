import type { CurveValues } from '../values/curve.ts';
import type { Rectangle } from '../basic/Rectangle.ts';
type Bounds = number[];
/**
 * Finds collisions between axis aligned bounding boxes of items.
 *
 * This function takes the bounds of all items in the items1 and items2
 * arrays and calls findBoundsCollisions().
 *
 * @param items1 Array of items for which collisions should be
 *     found.
 * @param items2 Array of items  that the first array should be
 *     compared with. If not provided, collisions between items within
 *     the first array will be returned.
 * @param tolerance If provided, the tolerance will be added to
 *     all sides of each bounds when checking for collisions.
 * @return Array containing for the bounds at the same index in
 *     items1 an array of the indexes of colliding bounds in items2
 */
export declare function findItemBoundsCollisions(items1: {
    bounds: Rectangle;
}[], items2?: {
    bounds: Rectangle;
}[], tolerance?: number): number[][];
/**
 * Finds collisions between curves bounds. For performance reasons this
 * uses broad bounds of the curve, which can be calculated much faster than
 * the actual bounds. Broad bounds guarantee to contain the full curve,
 * but they are usually larger than the actual bounds of a curve.
 *
 * This function takes the broad bounds of all curve values in the curves1
 * and curves2 arrays and calls findBoundsCollisions().
 *
 * @param curves1 Array of curve values for which collisions should
 *     be found.
 * @param curves2 Array of curve values that the first array
 *     should be compared with. If not provided, collisions between curve
 *     bounds within the first array will be returned.
 * @param tolerance If provided, the tolerance will be added to
 *     all sides of each bounds when checking for collisions.
 * @return Array containing for the bounds at the same index in
 *     curves1 an array of the indexes of colliding bounds in curves2
 */
export declare function findCurveBoundsCollisions(curves1: CurveValues[], curves2?: CurveValues[], tolerance?: number): number[][];
/**
 * Finds collisions between two sets of bounding rectangles.
 *
 * The collision detection is implemented as a sweep and prune algorithm
 * with sweep either along the x or y axis (primary axis) and immediate
 * check on secondary axis for potential pairs.
 *
 * Each entry in the bounds arrays must be an array of length 4 with
 * x0, y0, x1, and y1 as the array elements.
 *
 * The returned array has the same length as bounds1. Each entry
 * contains an array with all indices of overlapping bounds of
 * bounds2 (or bounds1 if bounds2 is not provided) sorted
 * in ascending order.
 *
 * If the second bounds array parameter is null, collisions between bounds
 * within the first bounds array will be found. In this case the indexed
 * returned for each bounds will not contain the bounds' own index.
 *
 *
 * @param boundsA Array of bounds objects for which collisions
 *     should be found.
 * @param boundsB Array of bounds that the first array should
 *     be compared with. If not provided, collisions between bounds within
 *     the first array will be returned.
 * @param tolerance If provided, the tolerance will be added to
 *     all sides of each bounds when checking for collisions.
 * @param sweepVertical If true, the sweep is performed along
 *     the y-axis.
 * @return Array containing for the bounds at the same index in
 *     boundsA an array of the indexes of colliding bounds in boundsB
 */
export declare function findBoundsCollisions(boundsA: Bounds[], boundsB?: Bounds[], tolerance?: number, sweepVertical?: boolean): number[][];
export {};
