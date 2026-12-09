/**
 * The offsets and stroke outlines of plain descriptions of paths, without the
 * items of the library, imported as `paper/offset`, with paths and regions
 * as in {@link paper/boolean}, and with its `parseSVGPath()` and
 * `formatSVGPath()` for SVG path data.
 *
 * @example
 * import { outline } from 'paper/offset'
 * const line = { segments: [[0, 0], [100, 0]], closed: false }
 * const stroke = outline([line], { width: 20, cap: 'round' })
 *
 * @module paper/offset
 */
import type { PathValues, RegionValues } from '../values/index.ts';
import { offsetPath } from './offset.ts';
import type { OffsetOptions } from './offset.ts';
import type { OutlineOptions } from './outline.ts';
import type { ProfileEntry } from '../values/profile.ts';
export { formatSVGPath, parseSVGPath } from '../values/index.ts';
export type { PathValues, RegionValues } from '../values/index.ts';
export { offsetPath };
export type { OffsetOptions } from './offset.ts';
export type { OutlineOptions } from './outline.ts';
/**
 * A stop of the stroke profile of a path: the pen that draws its stroke at an
 * offset along it, an ellipse with a width, an aspect and an angle, as with
 * {@link Path#strokeProfile}.
 */
export type ProfileStop = ProfileEntry;
/**
 * A path to outline, with the stops of its stroke profile, if it has one.
 */
export type ProfilePath = PathValues & {
    profile?: ProfileStop[];
};
/**
 * Returns the region grown by the distance, or shrunk where it is negative.
 *
 * @param region the region to offset
 * @param distance the distance to offset it by
 * @param options the join at corners, `'miter'`, `'round'` or `'bevel'`,
 *     and the miter limit, as with {@link PathItem#offset()}
 * @return the offset region
 */
export declare function offset(region: RegionValues, distance: number, { join, miterLimit }?: OffsetOptions): RegionValues;
export declare namespace offset {
    var feature: {
        name: "offset";
        offset: typeof offset;
        offsetPath: typeof offsetPath;
        outline: typeof outline;
    };
}
/**
 * Returns the outline of the strokes of the paths, as the region that they
 * cover.
 *
 * @param paths the paths to outline, each with its stroke profile as
 *     `profile`, if it has one
 * @param options the width of the strokes, their join, cap and miter limit,
 *     and their dashes as a dash array with its offset and alignment, as with
 *     {@link PathItem#outline()}
 * @return the region of the outline
 */
export declare function outline(paths: ProfilePath[], { width, join, cap, miterLimit, dashArray, dashOffset, dashAlignment }?: OutlineOptions): RegionValues;
