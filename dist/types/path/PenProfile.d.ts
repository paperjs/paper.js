import { PenStop } from '../internal.ts';
import type { Path } from './Path.ts';
import type { ProfileEntry, ProfilePart, ProfileRun } from '../values/profile.ts';
import type { PenStopLike, PenStopProps } from './PenStop.ts';
type PathStop = PenStop & {
    _index: number;
};
/**
 * The pen profile of a path, see {@link Path#penProfile}. Each stop
 * keeps its position as the index of the segment before it plus the fraction
 * of the arc length to the next segment, so that it stays between the same
 * segments when they move. The path updates the indices when it inserts,
 * removes or reverses segments, and the methods that keep its shape,
 * {@link Path#splitAt()} and {@link Path#join()}, move the stops by their
 * offsets.
 *
 * @private
 */
export declare class PenProfile {
    #private;
    _stops: PathStop[];
    constructor(path: Path, stops: PenStopLike[]);
    getIndexAt(offset: number): number;
    getOffsetAt(index: number): number;
    getStopsAt(index: number): PathStop[];
    isSmoothAt(index: number): boolean;
    sort(): void;
    release(stops: PenStop[]): void;
    insert(index: number, amount: number): void;
    remove(start: number, end: number): void;
    reverse(): void;
}
/**
 * Returns the pen of the path's pen profile at the offset, see
 * {@link Path#getPenAt()}.
 *
 * @private
 */
export declare function getPenProfileAt(path: Path, offset: number): PenStop;
/**
 * Returns the stops of the profiles of two paths with the same segments,
 * blended by the factor, see {@link PathItem#interpolate()}: at the indices
 * of the stops of both, with the values of both profiles there blended, a
 * step where either has one, and smooth where all stops there are. Paths
 * without a profile count as drawn with the defaults.
 *
 * @private
 */
export declare function interpolatePenProfiles(from: Path, to: Path, factor: number): PenStopProps[];
/**
 * Takes the pen profile off the path, as entries by offset, for the
 * methods that move it by offsets, see {@link setPenProfileRuns()}.
 *
 * @private
 */
export declare function takePenProfile(path: Path): ProfilePart;
/**
 * Returns the pen profile of the path as entries by offset, for the
 * methods that build other paths from parts of it, see
 * {@link setPenProfileRuns()}.
 *
 * @private
 */
export declare function getPenProfilePart(path: Path): ProfilePart;
/**
 * Sets the pen profile of the path from runs of the profiles of paths,
 * which follow each other all along the path, as it follows these paths.
 * Where a run meets another one that doesn't continue it, or ends within
 * its profile, it keeps its values there as a stop.
 *
 * @private
 */
export declare function setPenProfileRuns(path: Path, runs: ProfileRun[]): void;
export declare function getPenProfileEntries(path: Path): ProfileEntry[];
export {};
