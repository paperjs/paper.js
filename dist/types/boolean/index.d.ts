import { createGraph, traceGraph } from './graph.ts';
import { splitGraph } from './split.ts';
import { combineBalanced, traceRegions, uniteRegions } from './operations.ts';
import type { PathValues, RegionValues } from '../values/index.ts';
export { formatSvgPath, parseSvgPath } from '../values/index.ts';
export type { PathValues, RegionValues } from '../values/index.ts';
/**
 * Unites the regions.
 *
 * @param regions the regions to unite
 * @return the region that they cover together
 */
export declare function unite(regions: RegionValues[]): RegionValues;
/**
 * Subtracts the other regions from the region.
 *
 * @param region the region to subtract from
 * @param others the region or regions to subtract
 * @return the part of the region that the others don't cover
 */
export declare function subtract(region: RegionValues, others: RegionValues | RegionValues[]): RegionValues;
/**
 * Intersects the region with the other regions.
 *
 * @param region the region to intersect
 * @param others the region or regions to intersect it with
 * @return the part of the region that all others cover
 */
export declare function intersect(region: RegionValues, others: RegionValues | RegionValues[]): RegionValues;
/**
 * Excludes the other regions from the region, and the region from them.
 *
 * @param region the region to exclude
 * @param others the region or regions to exclude it with
 * @return the parts that either the region or the others cover, not both
 */
export declare function exclude(region: RegionValues, others: RegionValues | RegionValues[]): RegionValues;
/**
 * Checks whether the region contains the point, which it also does on its
 * outline.
 *
 * @param region the region to check
 * @param point the point, as `[x, y]`
 * @return true if the region contains the point
 */
export declare function contains(region: RegionValues, [x, y]: number[]): boolean;
/**
 * Splits the paths where they cross the outline of the region. The pieces
 * along the outline count as inside of it.
 *
 * @param paths the paths to split, open or closed
 * @param region the region to split them by
 * @return the pieces inside the region and outside of it, in their order
 *     along the paths
 */
export declare function split(paths: PathValues[], region: RegionValues): {
    inside: PathValues[];
    outside: PathValues[];
};
/**
 * The boolean operations of path items, for `use(boolean)` with
 * `paper/core`, see the `use()` function there.
 */
export declare const boolean: {
    feature: {
        name: "boolean";
        booleanOperators: Record<"intersect" | "unite" | "subtract" | "exclude", import("./graph.ts").Operator>;
        combineBalanced: typeof combineBalanced;
        createGraph: typeof createGraph;
        splitGraph: typeof splitGraph;
        traceGraph: typeof traceGraph;
        traceRegions: typeof traceRegions;
        uniteRegions: typeof uniteRegions;
    };
};
