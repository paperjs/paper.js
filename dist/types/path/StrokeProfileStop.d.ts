import { Base } from '../internal.ts';
import type { Path } from './Path.ts';
import type { StrokeProfile } from './StrokeProfile.ts';
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts';
/**
 * The properties that a stroke profile stop can be created from.
 */
export type StrokeProfileStopProps = {
    offset?: number;
    width?: number | null;
    aspect?: number | null;
    angle?: number | null;
    smooth?: boolean;
    index?: number | null;
};
/**
 * A stop of the stroke profile of a path, see {@link Path#strokeProfile}: the
 * pen that draws its stroke at an offset along the path, an ellipse with a
 * width, an aspect and an angle. Between the stops, each of them changes along
 * the path, in curves through smooth stops and in straight lines from the
 * others, see {@link #smooth}. A stop can set only some of them, and leave the
 * others to the stops around it.
 */
export declare class StrokeProfileStop extends Base {
    #private;
    _path: Path | null;
    _index: number | null;
    _compactSerialize: boolean;
    /**
     * Creates a stroke profile stop.
     *
     * @param object the properties of the stop, its `offset`, `width`,
     *     `aspect`, `angle` and `smooth`
     *
     * @example
     * var path = Path.line([20, 50], [180, 50]);
     * path.strokeColor = 'black';
     * path.strokeWidth = 10;
     * path.strokeProfile = [
     *     new StrokeProfileStop({ offset: 0, width: 0.5 }),
     *     new StrokeProfileStop({ offset: 160, width: 2 })
     * ];
     */
    constructor(object?: StrokeProfileStopProps);
    /**
     * Returns a copy of the stop, without a path.
     *
     * @return a copy of the stop, without a path
     */
    clone(): StrokeProfileStop;
    _serialize(options: JSONOptions, dictionary: JSONDictionary): any;
    _attach(path: Path, profile: StrokeProfile): void;
    _detach(): void;
    /**
     * The path whose stroke profile the stop is part of.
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
     * The width of the pen at the stop, as a factor of the path's
     * {@link Style#strokeWidth}: `1` for the stroke width, `2` for twice
     * as wide. Stops without a width leave it to the stops around them, and
     * without any, it is `1`.
     */
    get width(): number | null;
    set width(width: number | null);
    /**
     * The aspect of the pen at the stop: its height as a factor of its width,
     * `1` for a round pen, less for a flat nib. Stops without an aspect leave
     * it to the stops around them, and without any, it is `1`.
     */
    get aspect(): number | null;
    set aspect(aspect: number | null);
    /**
     * The angle of the pen at the stop, in degrees, in the path's coordinates.
     * Angles aren't wrapped: from `0` at one stop to `720` at the next, the
     * pen turns twice. Stops without an angle leave it to the stops around
     * them, and without any, it is `0`.
     */
    get angle(): number | null;
    set angle(angle: number | null);
    /**
     * Specifies whether the values pass through the stop in a curve. Where a
     * value rises or falls through the stop, between a smaller and a larger
     * one, it passes it at a slant. Where it turns at the stop, as at a peak, and
     * at the first and the last stop of an open path, it arrives and leaves
     * flat. Between two smooth stops, a value follows a cubic from one to the
     * other, without overshooting them. Without smoothing, the values change in
     * straight lines to the stops on either side.
     *
     * @default true
     */
    get smooth(): boolean;
    set smooth(smooth: boolean);
    /**
     * Checks whether the stop is equal to the supplied one.
     *
     * @param stop the stop to compare with
     * @return {@true if they are equal}
     */
    equals(stop: StrokeProfileStop): boolean;
}
