import { Base, CurveLocation, Line, Path, Point, Rectangle, Segment } from '../internal.ts';
import type { PointLike, SelectablePoint } from '../basic/Point.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { CurveType, CurveValues } from '../values/curve.ts';
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts';
/**
 * The Curve object represents the parts of a path that are connected by
 * two following {@link Segment} objects. The curves of a path can be accessed
 * through its {@link Path#curves} array.
 *
 * While a segment describe the anchor point and its incoming and outgoing
 * handles, a Curve object describes the curve passing between two such
 * segments. Curves and segments represent two different ways of looking at the
 * same thing, but focusing on different aspects. Curves for example offer many
 * convenient ways to work with parts of the path, finding lengths, positions or
 * tangents at given offsets.
 */
export declare class Curve extends Base {
    #private;
    _path: Path | null;
    _segment1: Segment;
    _segment2: Segment;
    /**
     * Creates a new curve object between two segments, which are copied.
     *
     * @param segment1 the first segment of the curve
     * @param segment2 the second segment of the curve
     */
    constructor(segment1: Segment, segment2: Segment);
    /**
     * Creates a new curve object from its anchor points and handles.
     *
     * @param point1 the first anchor point of the curve
     * @param handle1 the handle of the first anchor point, relative to it
     * @param handle2 the handle of the second anchor point, relative to it
     * @param point2 the second anchor point of the curve
     */
    constructor(point1: PointLike, handle1: PointLike, handle2: PointLike, point2: PointLike);
    /**
     * Creates a new curve object from another curve, from an object with its
     * points and handles as {@link #toString()} prints them, or from the
     * values that {@link #values} holds.
     *
     * @param object the curve, the object with its points and handles, or
     *     the curve values
     */
    constructor(object?: {
        segment1: Segment;
        segment2: Segment;
    } | {
        point1: PointLike;
        handle1?: PointLike;
        handle2?: PointLike;
        point2: PointLike;
    } | number[]);
    _serialize(options: JSONOptions, dictionary: JSONDictionary): any;
    _changed(): void;
    /**
     * Returns a copy of the curve.
     */
    clone(): Curve;
    /**
     * Returns a string representation of the curve.
     *
     * @return a string representation of the curve
     */
    toString(): string;
    /**
     * Determines the type of cubic Bézier curve via discriminant
     * classification, as well as the curve-time parameters of the associated
     * points of inflection, loops, cusps, etc.
     *
     * @return the curve classification information as an object, see
     *     options
     * @result info.type {String} the type of Bézier curve, possible values are:
     *     {@values 'line', 'quadratic', 'serpentine', 'cusp', 'loop', 'arch'}
     * @result info.roots {Number[]} the curve-time parameters of the
     *     associated points of inflection for serpentine curves, loops, cusps,
     *     etc
     */
    classify(): {
        type: CurveType;
        roots: number[] | null;
    };
    /**
     * Removes the curve from the path that it belongs to, by removing its
     * second segment and merging its handle with the first segment.
     * @return {@true if the curve was removed}
     */
    remove(): boolean;
    /**
     * The first anchor point of the curve.
     */
    get point1(): SelectablePoint;
    set point1(point: PointLike);
    /**
     * The second anchor point of the curve.
     */
    get point2(): SelectablePoint;
    set point2(point: PointLike);
    /**
     * The handle point that describes the tangent in the first anchor point.
     */
    get handle1(): SelectablePoint;
    set handle1(point: PointLike);
    /**
     * The handle point that describes the tangent in the second anchor point.
     */
    get handle2(): SelectablePoint;
    set handle2(point: PointLike);
    /**
     * The first segment of the curve.
     */
    get segment1(): Segment;
    /**
     * The second segment of the curve.
     */
    get segment2(): Segment;
    /**
     * The path that the curve belongs to.
     */
    get path(): Path | null;
    /**
     * The index of the curve in the {@link Path#curves} array.
     */
    get index(): number | null;
    /**
     * The next curve in the {@link Path#curves} array that the curve
     * belongs to.
     */
    get next(): Curve | null;
    /**
     * The previous curve in the {@link Path#curves} array that the curve
     * belongs to.
     */
    get previous(): Curve | null;
    /**
     * Checks if this is the first curve in the {@link Path#curves} array.
     *
     * @return {@true if this is the first curve}
     */
    isFirst(): boolean;
    /**
     * Checks if this is the last curve in the {@link Path#curves} array.
     *
     * @return {@true if this is the last curve}
     */
    isLast(): boolean;
    /**
     * Specifies whether the points and handles of the curve are selected.
     */
    get selected(): boolean;
    set selected(selected: boolean);
    /**
     * An array of 8 float values, describing this curve's geometry in four
     * absolute x/y pairs (point1, handle1, handle2, point2), as a new array on
     * each read. This format is used internally for efficient processing of
     * curve geometries, e.g. when calculating intersections or bounds.
     *
     * Note that the handles are converted to absolute coordinates.
     */
    get values(): CurveValues;
    /**
     * An array of 4 point objects, describing this curve's geometry in absolute
     * coordinates (point1, handle1, handle2, point2).
     *
     * Note that the handles are converted to absolute coordinates.
     */
    get points(): Point[];
    /**
     * The approximated length of the curve.
     */
    get length(): number;
    /**
     * The area that the curve's geometry is covering.
     */
    get area(): number;
    /**
     * @private
     */
    get line(): Line;
    /**
     * Creates a new curve as a sub-curve from this curve, its range defined by
     * the given curve-time parameters. If `from` is larger than `to`, then
     * the resulting curve will have its direction reversed.
     *
     * @param from the curve-time parameter at which the sub-curve
     * starts
     * @param to the curve-time parameter at which the sub-curve
     * ends
     * @return the newly created sub-curve
     */
    getPart(from: number, to: number): Curve;
    /**
     * Returns the length of the part of the curve between the given
     * curve-time parameters.
     *
     * @param from the curve-time parameter at which the part starts
     * @param to the curve-time parameter at which the part ends
     * @return the length of the part
     */
    getPartLength(from: number, to: number): number;
    /**
     * Divides the curve into two curves at the given offset or location. The
     * curve itself is modified and becomes the first part, the second part is
     * returned as a new curve. If the curve belongs to a path item, a new
     * segment is inserted into the path at the given location, and the second
     * part becomes a part of the path as well.
     *
     * @param location the offset or location on the
     *     curve at which to divide
     * @return the second part of the divided curve if the location is
     *     valid, `null` otherwise
     * @see #divideAtTime(time)
     */
    divideAt(location: number | CurveLocation): Curve | null;
    /**
     * Divides the curve into two curves at the given curve-time parameter. The
     * curve itself is modified and becomes the first part, the second part is
     * returned as a new curve. If the modified curve belongs to a path item,
     * the second part is also added to the path.
     *
     * @param time the curve-time parameter on the curve at which to
     *     divide
     * @return the second part of the divided curve, if the time is
     *     within the valid range, `null` otherwise.
     * @see #divideAt(location)
     */
    divideAtTime(time: number): Curve | null;
    /**
     * Splits the path this curve belongs to at the given offset. After
     * splitting, the path will be open. If the path was open already, splitting
     * will result in two paths.
     *
     * @param location the offset or location on the
     *     curve at which to split
     * @return the path after the split point: a new path for open paths, the
     *     path itself for closed ones, or `null` at the end of the path or off
     *     it
     * @see Path#splitAt(location)
     */
    splitAt(location: number | CurveLocation): Path | null;
    /**
     * Splits the path this curve belongs to at the given curve-time parameter.
     * After splitting, the path will be open. If the path was open already,
     * splitting will result in two paths.
     *
     * @param time the curve-time parameter on the curve at which to
     *     split
     * @return the path after the split point: a new path for open paths, the
     *     path itself for closed ones, or `null` at the end of the path or off
     *     it
     * @see Path#splitAt(location)
     */
    splitAtTime(time: number): Path | null;
    /**
     * Returns a reversed version of the curve, without modifying the curve
     * itself.
     *
     * @return a reversed version of the curve
     */
    reversed(): Curve;
    /**
     * Clears the curve's handles by setting their coordinates to zero,
     * turning the curve into a straight line.
     */
    clearHandles(): void;
    /**
     * {@grouptitle Bounding Boxes}
     *
     * The bounding rectangle of the curve excluding stroke width.
     */
    get bounds(): Rectangle;
    /**
     * The bounding rectangle of the curve including stroke width.
     */
    get strokeBounds(): Rectangle;
    /**
     * The bounding rectangle of the curve including handles.
     */
    get handleBounds(): Rectangle;
    /**
     * {@grouptitle Curve Tests}
     *
     * Checks if this curve has any curve handles set. Handles of which both
     * coordinates are 0 within a tolerance of 1e-12 count as not set, see
     * {@link Point#isZero()}.
     *
     * @return {@true if the curve has handles set}
     * @see Curve#handle1
     * @see Curve#handle2
     * @see Segment#hasHandles()
     * @see Path#hasHandles()
     */
    hasHandles(): boolean;
    /**
     * Checks if this curve has any length.
     *
     * @param [epsilon=0] the epsilon against which to compare the
     *     curve's length
     * @return {@true if the curve is longer than the given epsilon}
     */
    hasLength(epsilon?: number): boolean;
    /**
     * Checks if the two curves describe straight lines that are
     * collinear, meaning they run in parallel.
     *
     * @param curve the other curve to check against
     * @return {@true if the two lines are collinear}
     */
    isCollinear(curve: Curve | null): boolean;
    /**
     * Checks if the curve is a straight horizontal line.
     *
     * @return {@true if the line is horizontal}
     */
    isHorizontal(): boolean;
    /**
     * Checks if the curve is a straight vertical line.
     *
     * @return {@true if the line is vertical}
     */
    isVertical(): boolean;
    /**
     * {@grouptitle Positions on Curves}
     *
     * Calculates the curve location at the specified offset on the curve, or
     * `null` if the offset exceeds the length of the curve.
     *
     * @param offset the offset on the curve
     * @return the curve location at the specified offset
     */
    getLocationAt(offset: number): CurveLocation | null;
    /**
     * Calculates the curve location at the specified curve-time parameter on
     * the curve, or `null` if the parameter lies outside of `0..1`.
     *
     * @param time the curve-time parameter on the curve
     * @return the curve location at the specified curve-time parameter
     */
    getLocationAtTime(time: number | null): CurveLocation | null;
    /**
     * Calculates the curve-time parameter of the specified offset on the curve,
     * relative to the provided start parameter. If offset is a negative value,
     * the parameter is searched to the left of the start parameter. If no start
     * parameter is provided, it defaults to `0` for positive values of
     * `offset` and to `1` for negative ones.
     *
     * @param offset the offset at which to find the curve-time, in
     *     curve length units
     * @param [start] the curve-time in relation to which the offset is
     *     determined
     * @return the curve-time parameter at the specified location, or
     *     `null` if the offset exceeds the length of the curve
     */
    getTimeAt(offset: number, start?: number): number | null;
    /**
     * Calculates the curve-time parameters where the curve is tangential to
     * provided tangent. Note that tangents at the start or end are included.
     *
     * @param tangent the tangent to which the curve must be tangential
     * @return at most two curve-time parameters, where the curve is
     * tangential to the given tangent
     */
    getTimesWithTangent(tangent: PointLike | number, y?: number): number[];
    /**
     * Returns the curve-time parameters of the peaks of the curve: where its
     * first derivative is perpendicular to its second, so that its speed is
     * the least or the most. They are similar to the extrema of its curvature,
     * and cheaper to find.
     *
     * @return the curve-time parameters of the peaks
     */
    getPeaks(): number[];
    /**
     * Calculates the curve offset at the specified curve-time parameter on
     * the curve.
     *
     * @param time the curve-time parameter on the curve
     * @return the curve offset at the specified curve-time parameter
     */
    getOffsetAtTime(time: number): number;
    /**
     * Returns the curve location of the specified point if it lies on the
     * curve, `null` otherwise.
     *
     * @param point the point on the curve
     * @return the curve location of the specified point
     */
    getLocationOf(point: PointLike | number, y?: number): CurveLocation | null;
    /**
     * Returns the length of the path from its beginning up to the
     * specified point if it lies on the curve, `null` otherwise.
     *
     * @param point the point on the curve
     * @return the length of the path up to the specified point
     */
    getOffsetOf(point: PointLike | number, y?: number): number | null;
    /**
     * Returns the curve-time parameter of the specified point if it lies on the
     * curve, `null` otherwise.
     * Note that if there is more than one possible solution in a
     * self-intersecting curve, the first found result is returned.
     *
     * @param point the point on the curve
     * @return the curve-time parameter of the specified point
     */
    getTimeOf(point: PointLike | number, y?: number): number | null;
    /**
     * Returns the nearest location on the curve to the specified point.
     *
     * @param point the point for which we search the nearest location
     * @return the location on the curve that's the closest to
     * the specified point
     */
    getNearestLocation(point: PointLike | number, y?: number): CurveLocation;
    _getNearestLocation(target: Point, matrix?: Matrix | null): CurveLocation;
    /**
     * Returns the nearest point on the curve to the specified point.
     *
     * @param point the point for which we search the nearest point
     * @return the point on the curve that's the closest to the
     * specified point
     */
    getNearestPoint(point: PointLike | number, y?: number): Point;
    static getIntersections(curves1: Curve[], curves2: Curve[] | null, include?: ((location: CurveLocation) => boolean) | null, matrix1?: Matrix | null, matrix2?: Matrix | null, _returnFirst?: boolean): CurveLocation[];
    /**
     * Returns all intersections between two {@link Curve} objects as an
     * array of {@link CurveLocation} objects.
     *
     * @param curve the other curve to find the intersections with
     *     (if it is omitted or the curve itself, the self intersection of
     *     the curve is returned, if it exists)
     * @return the locations of all intersections between
     *     the curves
     */
    getIntersections(curve?: Curve): CurveLocation[];
    /**
     * Checks if this curve appears as a straight line. This can mean that
     * it has no handles defined, or that the handles run collinear with the
     * line that connects the curve's start and end point, not falling
     * outside of the line.
     *
     * @return {@true if the curve is straight}
     */
    isStraight(): boolean;
    /**
     * Checks if this curve is parametrically linear, meaning that it is
     * straight and its handles are positioned at 1/3 and 2/3 of the total
     * length of the curve.
     *
     * @return {@true if the curve is parametrically linear}
     */
    isLinear(): boolean;
    /**
     * Calculates the point on the curve at the given location.
     *
     * @param location the offset or location on the
     *     curve
     * @return the point on the curve at the given location, or `null` if the
     *     location isn't on the curve
     */
    getPointAt(location: number | CurveLocation): Point | null;
    /**
     * Calculates the point on the curve at the given curve-time parameter.
     *
     * @param time the curve-time parameter on the curve
     * @return the point on the curve at the given curve-time parameter, or `null`
     *     for times outside 0 to 1
     */
    getPointAtTime(time: number): Point | null;
    /**
     * Calculates the normalized tangent vector of the curve at the given
     * location.
     *
     * @param location the offset or location on the
     *     curve
     * @return the normalized tangent of the curve at the given location, or
     *     `null` if the location isn't on the curve
     */
    getTangentAt(location: number | CurveLocation): Point | null;
    /**
     * Calculates the normalized tangent vector of the curve at the given
     * curve-time parameter.
     *
     * @param time the curve-time parameter on the curve
     * @return the normalized tangent of the curve at the given curve-time
     *     parameter, or `null` for times outside 0 to 1
     */
    getTangentAtTime(time: number): Point | null;
    /**
     * Calculates the normal vector of the curve at the given location.
     *
     * @param location the offset or location on the
     *     curve
     * @return the normal of the curve at the given location, or `null` if the
     *     location isn't on the curve
     */
    getNormalAt(location: number | CurveLocation): Point | null;
    /**
     * Calculates the normal vector of the curve at the given curve-time
     * parameter.
     *
     * @param time the curve-time parameter on the curve
     * @return the normal of the curve at the given curve-time parameter, or
     *     `null` for times outside 0 to 1
     */
    getNormalAtTime(time: number): Point | null;
    /**
     * Calculates the weighted tangent vector of the curve at the given
     * location, its length reflecting the curve velocity at that location.
     *
     * @param location the offset or location on the
     *     curve
     * @return the weighted tangent of the curve at the given location, or `null`
     *     if the location isn't on the curve
     */
    getWeightedTangentAt(location: number | CurveLocation): Point | null;
    /**
     * Calculates the weighted tangent vector of the curve at the given
     * curve-time parameter, its length reflecting the curve velocity there.
     *
     * @param time the curve-time parameter on the curve
     * @return the weighted tangent of the curve at the given curve-time
     *     parameter, or `null` for times outside 0 to 1
     */
    getWeightedTangentAtTime(time: number): Point | null;
    /**
     * Calculates the weighted normal vector of the curve at the given location,
     * its length reflecting the curve velocity at that location.
     *
     * @param location the offset or location on the
     *     curve
     * @return the weighted normal of the curve at the given location, or `null`
     *     if the location isn't on the curve
     */
    getWeightedNormalAt(location: number | CurveLocation): Point | null;
    /**
     * Calculates the weighted normal vector of the curve at the given
     * curve-time parameter, its length reflecting the curve velocity there.
     *
     * @param time the curve-time parameter on the curve
     * @return the weighted normal of the curve at the given curve-time parameter,
     *     or `null` for times outside 0 to 1
     */
    getWeightedNormalAtTime(time: number): Point | null;
    /**
     * Calculates the curvature of the curve at the given location. Curvatures
     * indicate how sharply a curve changes direction. A straight line has zero
     * curvature, where as a circle has a constant curvature. The curve's radius
     * at the given location is the reciprocal value of its curvature.
     *
     * @param location the offset or location on the
     *     curve
     * @return the curvature of the curve at the given location, or `null` if the
     *     location isn't on the curve
     */
    getCurvatureAt(location: number | CurveLocation): number | null;
    /**
     * Calculates the curvature of the curve at the given curve-time
     * parameter. Curvatures indicate how sharply a curve changes direction. A
     * straight line has zero curvature, where as a circle has a constant
     * curvature. The curve's radius at the given curve-time parameter is the
     * reciprocal value of its curvature.
     *
     * @param time the curve-time parameter on the curve
     * @return the curvature of the curve at the given curve-time parameter, or
     *     `null` for times outside 0 to 1
     */
    getCurvatureAtTime(time: number): number | null;
}
export declare function getCurveValues(segment1: Segment, segment2: Segment, matrix?: Matrix | null, straight?: boolean): CurveValues;
export declare function getCurvesValues(curves: Curve[], matrix?: Matrix | null, values?: CurveValues[]): CurveValues[];
export declare function getCurvesIntersections(curves1: Curve[], values1: CurveValues[], curves2: Curve[] | null, values2: CurveValues[] | null, include?: ((location: CurveLocation) => boolean) | null, _returnFirst?: boolean): CurveLocation[];
