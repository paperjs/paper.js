import type { PathValues, RegionValues } from '../values/index.ts';
export type SplitPiece = PathValues & {
    isInside: boolean;
    source: number;
    offset: number;
    isWhole: boolean;
};
/**
 * Splits the paths where they cross the outline of the region, into pieces
 * inside of it and outside, in their order along the paths. The graph cuts
 * the paths as it does for the boolean operations, so it decides as they do
 * where paths touch the outline or run along it. The pieces along it count
 * as inside, but are split from the pieces next to them.
 *
 * @param paths the paths to split, open or closed
 * @param region the region to split them by
 * @return the pieces of the paths
 */
export declare function splitGraph(paths: PathValues[], region: RegionValues): SplitPiece[];
