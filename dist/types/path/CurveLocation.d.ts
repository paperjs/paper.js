import { Base, Curve } from '../internal.ts';
import type { Point } from '../basic/Point.ts';
import type { Path } from './Path.ts';
import type { Segment } from './Segment.ts';
/**
 * CurveLocation objects describe a location on {@link Curve} objects, as
 * defined by the curve-time {@link #time}, a value between `0` (beginning of
 * the curve) and `1` (end of the curve). If the curve is part of a
 * {@link Path} item, its {@link #index} inside the {@link Path#curves} array
 * is also provided.
 *
 * The class is in use in many places, such as
 * {@link Path#getLocationAt(offset)},
 * {@link Path#getLocationOf(point)},
 * {@link PathItem#getNearestLocation(point)},
 * {@link PathItem#getIntersections(path)},
 * {@link PathItem#getFirstIntersection(line)},
 * etc.
 */
export declare class CurveLocation extends Base {
    #private;
    _intersection: CurveLocation | null;
    _distance: number | undefined;
    _overlap: boolean | undefined;
    /**
     * Creates a new CurveLocation object.
     *
     * @param curve the curve that the location lies on
     * @param time the curve-time parameter of the location on the curve
     * @param point the point of the location, if it is known already
     */
    constructor(curve: Curve, time: number, point?: Point | null);
    /**
     * The segment of the curve which is closer to the described location.
     */
    get segment(): Segment;
    /**
     * The curve that this location belongs to.
     */
    get curve(): Curve | null;
    /**
     * The path that this location is situated on.
     */
    get path(): Path | null;
    /**
     * The index of the {@link #curve} within the {@link Path#curves} list, if
     * it is part of a {@link Path} item.
     */
    get index(): number | null;
    /**
     * The curve-time parameter, as used by various bezier curve calculations.
     * It is a value between `0` (beginning of the curve) and `1` (end of the
     * curve).
     */
    get time(): number;
    /**
     * The point which is defined by the {@link #curve} and
     * {@link #time}.
     */
    get point(): Point;
    /**
     * The length of the path from its beginning up to the location described
     * by this object. If the curve is not part of a path, then the length
     * within the curve is returned instead.
     */
    get offset(): number;
    /**
     * The length of the curve from its beginning up to the location described
     * by this object.
     */
    get curveOffset(): number;
    /**
     * The curve location on the intersecting curve, if this location is the
     * result of a call to {@link PathItem#getIntersections(path)} /
     * {@link Curve#getIntersections(curve)}.
     */
    get intersection(): CurveLocation | null;
    /**
     * The distance from the queried point, or from the point of the queried line,
     * to the returned location.
     *
     * @see Curve#getNearestLocation(point)
     * @see PathItem#getNearestLocation(point)
     * @see PathItem#getFirstIntersection(line)
     */
    get distance(): number | undefined;
    /**
     * Divides the curve at the location, inserting a segment there, which the
     * location then lies on, see {@link Curve#divideAtTime(time)}.
     *
     * @return the second part of the divided curve, or `null` if the location
     *     lies at one of the curve's ends, where it can't be divided
     */
    divide(): Curve | null;
    /**
     * Splits the path at the location, see {@link Curve#splitAtTime(time)}.
     *
     * @return the newly created path after splitting, if any
     */
    split(): Path | null;
    /**
     * Checks whether two CurveLocation objects are describing the same location
     * on a path, by applying the same tolerances as elsewhere when dealing with
     * curve-time parameters.
     *
     * @param location the location to compare with
     * @return {@true if the locations are equal}
     */
    equals(location: CurveLocation): boolean;
    /**
     * Returns a string representation of the curve location.
     *
     * @return a string representation of the curve location
     */
    toString(): string;
    /**
     * {@grouptitle Tests}
     * Checks if the location is an intersection with another curve and is
     * merely touching the other curve, as opposed to crossing it.
     *
     * @return {@true if the location is an intersection that is
     * merely touching another curve}
     * @see #isCrossing()
     */
    isTouching(): boolean;
    /**
     * Checks if the location is an intersection with another curve and is
     * crossing the other curve, as opposed to just touching it.
     *
     * @return {@true if the location is an intersection that is
     * crossing another curve}
     * @see #isTouching()
     */
    isCrossing(): boolean;
    /**
     * Checks if the location is an intersection with another curve and is
     * part of an overlap between the two involved paths.
     *
     * @return {@true if the location is an intersection that is
     * part of an overlap between the two involved paths}
     * @see #isCrossing()
     * @see #isTouching()
     */
    hasOverlap(): boolean;
    static insert(locations: CurveLocation[], location: CurveLocation): CurveLocation;
    /**
     * The tangential vector to the {@link #curve} at the given location.
     */
    get tangent(): Point | null;
    /**
     * The normal vector to the {@link #curve} at the given location.
     */
    get normal(): Point | null;
    /**
     * The weighted tangential vector to the {@link #curve} at the given
     * location, its length reflecting the curve velocity at that location.
     */
    get weightedTangent(): Point | null;
    /**
     * The weighted normal vector to the {@link #curve} at the given location,
     * its length reflecting the curve velocity at that location.
     */
    get weightedNormal(): Point | null;
    /**
     * The curvature of the {@link #curve} at the given location.
     */
    get curvature(): number | null;
}
