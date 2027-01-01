import { Base, CurveLocation, PenStop } from '../internal.ts';
import type { PointLike, SelectablePoint } from '../basic/Point.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { Curve } from './Curve.ts';
import type { Path } from './Path.ts';
import type { PenStopLike } from './PenStop.ts';
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts';
/**
 * The properties that a segment can be created from, as an object.
 */
export type SegmentProps = {
    point: PointLike;
    handleIn?: PointLike | null;
    handleOut?: PointLike | null;
    selection?: number;
    name?: string;
    data?: object;
};
/**
 * What a segment can be passed as, where a function takes one.
 */
export type SegmentLike = Segment | PointLike | SegmentProps | [PointLike, (PointLike | null)?, (PointLike | null)?] | number[];
/**
 * The Segment object represents the points of a path through which its
 * {@link Curve} objects pass. The segments of a path can be accessed through
 * its {@link Path#segments} array.
 *
 * Each segment consists of an anchor point ({@link Segment#point}) and
 * optionally an incoming and an outgoing handle ({@link Segment#handleIn} and
 * {@link Segment#handleOut}), describing the tangents of the two {@link Curve}
 * objects that are connected by this segment.
 */
export declare class Segment extends Base {
    _path: Path | null;
    _index: number | null;
    _selection: number;
    _name: string | null;
    _data: object;
    /**
     * Creates a new Segment object.
     *
     * @param [point={x: 0, y: 0}] the anchor point of the segment
     * @param [handleIn={x: 0, y: 0}] the handle point relative to the anchor
     *     point of the segment that describes the in tangent of the segment
     * @param [handleOut={x: 0, y: 0}] the handle point relative to the anchor
     *     point of the segment that describes the out tangent of the segment
     *
     * @example {@paperscript}
     * var handleIn = new Point(-80, -100);
     * var handleOut = new Point(80, 100);
     *
     * var firstPoint = new Point(100, 50);
     * var firstSegment = new Segment(firstPoint, null, handleOut);
     *
     * var secondPoint = new Point(300, 50);
     * var secondSegment = new Segment(secondPoint, handleIn, null);
     *
     * var path = new Path(firstSegment, secondSegment);
     * path.strokeColor = 'black';
     */
    constructor(point?: PointLike, handleIn?: PointLike | null, handleOut?: PointLike | null);
    /**
     * Creates a new Segment object.
     *
     * @param object an object containing properties to be set on the
     *     segment
     *
     * @example {@paperscript}
     * // Creating segments using object notation:
     * var firstSegment = new Segment({
     *     point: [100, 50],
     *     handleOut: [80, 100]
     * });
     *
     * var secondSegment = new Segment({
     *     point: [300, 50],
     *     handleIn: [-80, -100]
     * });
     *
     * var path = new Path({
     *     segments: [firstSegment, secondSegment],
     *     strokeColor: 'black'
     * });
     */
    constructor(object: SegmentProps | Segment);
    _serialize(options: JsonOptions, dictionary: JsonDictionary): any;
    /**
     * The name of the segment. If the segment has a name, it can be accessed
     * by name through its path's segments list. If several segments share a
     * name, the first one is found.
     *
     * The name is stored in JSON, and in SVG in the `data-paper-segments`
     * attribute of the path, see {@link Segment#data}.
     *
     * @example
     * var path = new Path([10, 10], [50, 10], [50, 50]);
     * path.segments[1].name = 'corner';
     * console.log(path.segments['corner'].point); // { x: 50, y: 10 }
     */
    get name(): string | null;
    set name(name: string | null);
    /**
     * A plain javascript object which can be used to store arbitrary data on
     * the segment.
     *
     * The data is stored in JSON, and in SVG in the `data-paper-segments`
     * attribute of the path, keyed by the index of the segment. Paper.js drops
     * it on import if the indices don't fit the path anymore, as happens when
     * another editor removes segments.
     *
     * @example
     * var segment = new Segment([100, 100]);
     * segment.data.isCorner = true;
     *
     * @example
     * var segment = new Segment({
     *     point: [100, 50],
     *     handleOut: [80, 100],
     *     data: {
     *         isCorner: true
     *     }
     * });
     * console.log(segment.data.isCorner); // true
     */
    get data(): Record<string, any>;
    set data(data: Record<string, any>);
    /**
     * The anchor point of the segment.
     */
    get point(): SelectablePoint;
    set point(point: PointLike);
    /**
     * The handle point relative to the anchor point of the segment that
     * describes the in tangent of the segment.
     */
    get handleIn(): SelectablePoint;
    set handleIn(point: PointLike);
    /**
     * The handle point relative to the anchor point of the segment that
     * describes the out tangent of the segment.
     */
    get handleOut(): SelectablePoint;
    set handleOut(point: PointLike);
    /**
     * Checks if the segment has any curve handles set. Handles of which both
     * coordinates are 0 within a tolerance of 1e-12 count as not set, see
     * {@link Point#isZero()}.
     *
     * @return {@true if the segment has handles set}
     * @see Segment#handleIn
     * @see Segment#handleOut
     * @see Curve#hasHandles()
     * @see Path#hasHandles()
     */
    hasHandles(): boolean;
    /**
     * Checks if the segment connects two curves smoothly, meaning that its two
     * handles are collinear and segment does not form a corner.
     *
     * @return {@true if the segment is smooth}
     * @see Point#isCollinear()
     */
    isSmooth(): boolean;
    /**
     * Clears the segment's handles by setting their coordinates to zero,
     * turning the segment into a corner.
     */
    clearHandles(): void;
    /**
     * The selection state of the segment, a combination of the flags in
     * `SegmentSelection`.
     *
     * @private
     */
    get selection(): number;
    set selection(selection: number);
    _changeSelection(flag: number, selected: boolean): void;
    /**
     * Specifies whether the segment is selected.
     *
     * @example {@paperscript}
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 40
     * });
     *
     * // Select the third segment point:
     * path.segments[2].selected = true;
     */
    get selected(): boolean;
    set selected(selected: boolean);
    /**
     * {@grouptitle Hierarchy}
     *
     * The index of the segment in the {@link Path#segments} array that the
     * segment belongs to.
     */
    get index(): number | null;
    /**
     * The path that the segment belongs to.
     */
    get path(): Path | null;
    /**
     * The curve that the segment belongs to. For the last segment of an open
     * path, the previous curve is returned.
     */
    get curve(): Curve | null;
    /**
     * The curve location that describes this segment's position on the path.
     */
    get location(): CurveLocation | null;
    /**
     * The pen that draws the stroke of the path at this segment: the stop of its
     * {@link Path#penProfile} there, or `null` if it has none, or if the segment
     * doesn't belong to a path. Setting it replaces the stops there, and `null`
     * removes them. Where the profile has a step at the segment, this is the
     * pen after it.
     *
     * The path holds its pens, so copies of the segment don't have them. When
     * the segment is removed, its pen stays on the path.
     *
     * @example {@paperscript}
     * var path = new Path([20, 50], [100, 20], [180, 50]);
     * path.strokeColor = 'black';
     * path.strokeWidth = 10;
     * path.firstSegment.pen = { scale: 0.2 };
     * path.segments[1].pen = { scale: 2, ratio: 0.5 };
     * path.lastSegment.pen = { scale: 0.2 };
     * path.segments[1].pen.angle = 30;
     */
    get pen(): PenStop | null;
    set pen(pen: PenStopLike | null);
    /**
     * {@grouptitle Sibling Segments}
     *
     * The next segment in the {@link Path#segments} array that the segment
     * belongs to. If the segment belongs to a closed path, the first segment
     * is returned for the last segment of the path.
     */
    get next(): Segment | null;
    /**
     * Smooths the bezier curves that pass through this segment by taking into
     * account the segment's position and distance to the neighboring segments
     * and changing the direction and length of the segment's handles
     * accordingly without moving the segment itself.
     *
     * Two different smoothing methods are available:
     *
     * - `'catmull-rom'` uses the Catmull-Rom spline to smooth the segment.
     *
     *     The optionally passed factor controls the knot parametrization of the
     *     algorithm:
     *
     *     - `0.0`: the standard, uniform Catmull-Rom spline
     *     - `0.5`: the centripetal Catmull-Rom spline, guaranteeing no
     *         self-intersections
     *     - `1.0`: the chordal Catmull-Rom spline
     *
     * - `'geometric'` use a simple heuristic and empiric geometric method to
     *     smooth the segment's handles. The handles were weighted, meaning that
     *     big differences in distances between the segments will lead to
     *     probably undesired results.
     *
     *     The optionally passed factor defines the tension parameter (`0...1`),
     *     controlling the amount of smoothing as a factor by which to scale
     *     each handle.
     *
     * @option [options.type='catmull-rom'] {String} the type of smoothing
     *     method: {@values 'catmull-rom', 'geometric'}
     * @option options.factor {Number} the factor parameterizing the smoothing
     *     method — default: `0.5` for `'catmull-rom'`, `0.4` for `'geometric'`
     *
     * @param options the smoothing options
     *
     * @see PathItem#smooth([options])
     */
    smooth(options?: {
        type?: 'catmull-rom' | 'geometric';
        factor?: number;
    }): void;
    /**
     * The previous segment in the {@link Path#segments} array that the
     * segment belongs to. If the segment belongs to a closed path, the last
     * segment is returned for the first segment of the path.
     */
    get previous(): Segment | null;
    /**
     * Checks if this is the first segment in the {@link Path#segments}
     * array.
     *
     * @return {@true if this is the first segment}
     */
    isFirst(): boolean;
    /**
     * Checks if this is the last segment in the {@link Path#segments}
     * array.
     *
     * @return {@true if this is the last segment}
     */
    isLast(): boolean;
    /**
     * Reverses the {@link #handleIn} and {@link #handleOut} vectors of this
     * segment, modifying the actual segment without creating a copy.
     *
     * @return this segment itself, so calls can be chained
     * @chainable
     */
    reverse(): this;
    /**
     * Returns a reversed copy of the segment, without modifying the segment
     * itself.
     *
     * @return the reversed segment
     */
    reversed(): Segment;
    /**
     * Removes the segment from the path that it belongs to.
     * @return {@true if the segment was removed}
     */
    remove(): boolean;
    /**
     * Returns a copy of the segment, with its name and data.
     *
     * @return a copy of the segment
     */
    clone(): Segment;
    equals(segment: Segment): boolean;
    /**
     * Returns a string representation of the segment.
     *
     * @return a string representation of the segment
     */
    toString(): string;
    /**
     * Transforms the segment by the specified matrix.
     *
     * @param matrix the matrix to transform the segment by
     */
    transform(matrix: Matrix): void;
    /**
     * Interpolates between the two specified segments and sets the point and
     * handles of this segment accordingly.
     *
     * @param from the segment defining the geometry when `factor` is
     *     `0`
     * @param to the segment defining the geometry when `factor` is
     *     `1`
     * @param factor the interpolation coefficient, typically between
     *     `0` and `1`, but extrapolation is possible too
     */
    interpolate(from: Segment, to: Segment, factor: number): void;
    _getCoordinates(matrix: Matrix | null | undefined, coords: number[]): number[];
    _transformCoordinates(matrix: Matrix, coords: number[]): void;
    /**
     * Returns the passed segment if it is one already, or else a new segment
     * created from the passed value: an array of a point and its handles, a
     * flat array of their coordinates, `[x, y, inX, inY, outX, outY]`, or
     * anything that {@link Segment()} reads.
     *
     * @param segment the segment, or the value to create one from
     * @return the passed or the newly created segment
     */
    static from(segment: SegmentLike): Segment;
}
