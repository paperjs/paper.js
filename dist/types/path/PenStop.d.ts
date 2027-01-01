import { Base } from '../internal.ts';
import type { Path } from './Path.ts';
import type { PenProfile } from './PenProfile.ts';
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts';
/**
 * The properties that a pen stop can be created from.
 */
export type PenStopProps = {
    offset?: number;
    scale?: number | null;
    ratio?: number | null;
    angle?: number | null;
    smooth?: boolean | null;
    index?: number | null;
};
/**
 * What a pen can be passed as, where a function takes one.
 */
export type PenStopLike = PenStop | PenStopProps;
export type LegacyStop = {
    index: number;
    width?: number | null;
    aspect?: number | null;
    angle?: number | null;
    smooth?: boolean;
};
/**
 * A stop of the pen profile of a path, see {@link Path#penProfile}: the
 * pen that draws its stroke at an offset along the path, an ellipse with a
 * scale, a ratio and an angle. Between the stops, each of them changes along
 * the path, in curves through smooth stops and in straight lines from the
 * others, see {@link #smooth}. A stop can set only some of them, and leave the
 * others to the stops around it.
 */
export declare class PenStop extends Base {
    #private;
    _path: Path | null;
    _index: number | null;
    _compactSerialize: boolean;
    /**
     * Creates a pen stop.
     *
     * @param object the properties of the stop, its `offset`, `scale`,
     *     `ratio`, `angle` and `smooth`
     *
     * @example
     * var path = Path.line([20, 50], [180, 50]);
     * path.strokeColor = 'black';
     * path.strokeWidth = 10;
     * path.penProfile = [
     *     new PenStop({ offset: 0, scale: 0.5 }),
     *     new PenStop({ offset: 160, scale: 2 })
     * ];
     */
    constructor(object?: PenStopProps);
    /**
     * Returns a copy of the stop, without a path.
     *
     * @return a copy of the stop, without a path
     */
    clone(): PenStop;
    _serialize(options: JsonOptions, dictionary: JsonDictionary): any;
    _getProps(): PenStopProps;
    _attach(path: Path, profile: PenProfile): void;
    _detach(): void;
    /**
     * The path whose pen profile the stop is part of.
     */
    get path(): Path | null;
    /**
     * The offset of the stop along its path, as in
     * {@link Path#getPointAt(offset)}. Unlike the offset of gradient stops, it
     * is a length, not a fraction. The stop stays between the same segments
     * when they move, so its offset changes with the lengths of the curves
     * before it.
     */
    get offset(): number;
    set offset(offset: number);
    /**
     * The scale of the pen at the stop, as a factor of the path's
     * {@link Style#strokeWidth}: `1` for the stroke width, `2` for twice
     * as wide. Stops without a scale leave it to the stops around them, and
     * without any, it is `1`.
     */
    get scale(): number | null;
    set scale(scale: number | null);
    /**
     * The ratio of the pen at the stop: its height as a factor of its scale,
     * `1` for a round pen, less for a flat nib. Stops without a ratio leave
     * it to the stops around them, and without any, it is `1`.
     */
    get ratio(): number | null;
    set ratio(ratio: number | null);
    /**
     * The angle of the pen at the stop, in degrees, in the path's coordinates.
     * Angles aren't wrapped: from `0` at one stop to `720` at the next, the
     * pen turns twice. Stops without an angle leave it to the stops around
     * them, and without any, it is `0`.
     */
    get angle(): number | null;
    set angle(angle: number | null);
    /**
     * Specifies whether the values pass through the stop in a curve. By default,
     * with `null`, they do so where the path runs through the stop without a
     * corner, and change in straight lines at corners and at the ends of open
     * paths.
     *
     * Where a value rises or falls through a smooth stop, between a smaller and a
     * larger one, it passes it at a slant. Where it turns at the stop, as at a
     * peak, and at the first and the last stop, it arrives and leaves flat.
     * Between two smooth stops, a value follows a cubic from one to the other,
     * without overshooting them. Without smoothing, the values change in straight
     * lines to the stops on either side.
     *
     * @default null
     */
    get smooth(): boolean | null;
    set smooth(smooth: boolean | null);
    /**
     * Checks whether the stop is equal to the supplied one.
     *
     * @param stop the stop to compare with
     * @return {@true if they are equal}
     */
    equals(stop: PenStop): boolean;
}
