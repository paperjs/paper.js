/*
 * Paper.js - The Swiss Army Knife of Vector Graphics Scripting.
 * http://paperjs.org/
 *
 * Copyright (c) 2011 - 2026, Jürg Lehni & Jonathan Puckey
 * http://juerglehni.com/ & https://puckey.studio/
 *
 * Distributed under the MIT license. See LICENSE file for details.
 *
 * All rights reserved.
 */

import {
  Base,
  CURVETIME_EPSILON,
  CurveLocation,
  GEOMETRIC_EPSILON,
  Line,
  Path,
  Point,
  Rectangle,
  Segment,
  TRIGONOMETRIC_EPSILON,
  classifyCurve,
  findCurveBoundsCollisions,
  getCurvature,
  getCurveArea,
  getCurveControlBounds,
  getCurveIntersections,
  getCurveLength,
  getCurveNormal,
  getCurvePart,
  getCurvePeaks,
  getCurvePoint,
  getCurveSelfIntersection,
  getCurveTangent,
  getCurveTimeAt,
  getCurveTimeOf,
  getCurveTimesWithTangent,
  getNearestCurveTime,
  getPlainPen,
  getSegmentBounds,
  getSegmentStrokeBounds,
  getWeightedCurveNormal,
  getWeightedCurveTangent,
  hasLinearHandles,
  hasStraightHandles,
  registerClasses,
  serialize,
  subdivideCurve
} from '../internal.ts'
import type { PointLike, SelectablePoint } from '../basic/Point.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { CurveType, CurveValues } from '../values/curve.ts'
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts'

const { abs } = Math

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
export class Curve extends Base {
  _path: Path | null = null
  _segment1: Segment
  _segment2: Segment
  #length: number | undefined
  #bounds: Record<string, Rectangle> | undefined

  /**
   * Creates a new curve object between two segments, which are copied.
   *
   * @param segment1 the first segment of the curve
   * @param segment2 the second segment of the curve
   */
  constructor(segment1: Segment, segment2: Segment)
  /**
   * Creates a new curve object from its anchor points and handles.
   *
   * @param point1 the first anchor point of the curve
   * @param handle1 the handle of the first anchor point, relative to it
   * @param handle2 the handle of the second anchor point, relative to it
   * @param point2 the second anchor point of the curve
   */
  constructor(
    point1: PointLike,
    handle1: PointLike,
    handle2: PointLike,
    point2: PointLike
  )
  /**
   * Creates a new curve object from another curve, from an object with its
   * points and handles as {@link #toString()} prints them, or from the
   * values that {@link #values} holds.
   *
   * @param object the curve, the object with its points and handles, or
   *     the curve values
   */
  constructor(
    object?:
      | { segment1: Segment; segment2: Segment }
      | {
          point1: PointLike
          handle1?: PointLike
          handle2?: PointLike
          point2: PointLike
        }
      | number[]
  )
  /**
   * Creates a curve of a path, as Path#curves does.
   *
   * @internal
   */
  constructor(path: Path, segment1: Segment | null, segment2: Segment | null)
  constructor(
    arg0?:
      | Path
      | Segment
      | PointLike
      | { segment1: Segment; segment2: Segment }
      | {
          point1: PointLike
          handle1?: PointLike
          handle2?: PointLike
          point2: PointLike
        },
    arg1?: Segment | PointLike | null,
    arg2?: Segment | PointLike | null,
    arg3?: PointLike
  ) {
    super()
    const count = arguments.length
    let segment1: Segment | undefined
    let segment2: Segment | undefined
    let point1: PointLike | undefined
    let point2: PointLike | undefined
    let handle1: PointLike | undefined
    let handle2: PointLike | undefined
    // The following code has to either set segment1 & segment2,
    // or point1, point2, handle1 & handle2. At the end, the internal
    // segments are created accordingly.
    if (count === 3) {
      // new Curve(path, segment1, segment2), used by Path#curves
      this._path = arg0 as Path
      segment1 = arg1 as Segment
      segment2 = arg2 as Segment
    } else if (!arg0) {
      segment1 = new Segment()
      segment2 = new Segment()
    } else if (count === 1) {
      // new Curve(object)
      // NOTE: This copies from existing segments through their accessors
      if ('segment1' in arg0) {
        segment1 = new Segment(arg0.segment1)
        segment2 = new Segment(arg0.segment2)
      } else if ('point1' in arg0) {
        // As printed by #toString()
        point1 = arg0.point1
        handle1 = arg0.handle1
        handle2 = arg0.handle2
        point2 = arg0.point2
      } else if (Array.isArray(arg0)) {
        // Convert the #values array back to points and handles so we
        // can create segments for those.
        point1 = [arg0[0], arg0[1]]
        point2 = [arg0[6], arg0[7]]
        handle1 = [arg0[2] - arg0[0], arg0[3] - arg0[1]]
        handle2 = [arg0[4] - arg0[6], arg0[5] - arg0[7]]
      }
    } else if (count === 2) {
      // new Curve(segment1, segment2)
      segment1 = new Segment(arg0 as Segment)
      segment2 = new Segment(arg1 as Segment)
    } else if (count === 4) {
      point1 = arg0 as PointLike
      handle1 = arg1 as PointLike
      handle2 = arg2 as PointLike
      point2 = arg3
    }
    this._segment1 = segment1 ?? new Segment(point1, null, handle1)
    this._segment2 = segment2 ?? new Segment(point2, handle2, null)
  }

  _serialize(options: JsonOptions, dictionary: JsonDictionary) {
    // If it has no handles, only serialize points, otherwise handles too.
    return serialize(
      this.hasHandles()
        ? [this.point1, this.handle1, this.handle2, this.point2]
        : [this.point1, this.point2],
      options,
      true,
      dictionary
    )
  }

  _changed() {
    // Clear cached values.
    this.#length = this.#bounds = undefined
  }

  /**
   * Returns a copy of the curve.
   */
  clone(): Curve {
    return new Curve(this._segment1, this._segment2)
  }

  /**
   * Returns a string representation of the curve.
   *
   * @return a string representation of the curve
   */
  toString(): string {
    const parts = [`point1: ${this._segment1._point}`]
    if (!this._segment1._handleOut.isZero()) {
      parts.push(`handle1: ${this._segment1._handleOut}`)
    }
    if (!this._segment2._handleIn.isZero()) {
      parts.push(`handle2: ${this._segment2._handleIn}`)
    }
    parts.push(`point2: ${this._segment2._point}`)
    return `{ ${parts.join(', ')} }`
  }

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
  classify(): { type: CurveType; roots: number[] | null } {
    return classifyCurve(this.values)
  }

  /**
   * Removes the curve from the path that it belongs to, by removing its
   * second segment and merging its handle with the first segment.
   * @return {@true if the curve was removed}
   */
  remove(): boolean {
    const path = this._path
    if (path) {
      const segment1 = this._segment1
      const segment2 = this._segment2
      const index = segment2._index!
      path._removeSegments(index, index + 1)
      segment1._handleOut.set(segment2._handleOut)
      if (segment2.hasPen()) {
        segment1._setPens(
          getPlainPen({ ...segment2._penIn, ...segment1._penIn }),
          getPlainPen({ ...segment1._penOut, ...segment2._penOut })
        )
      }
    }
    return !!path
  }

  /**
   * The first anchor point of the curve.
   */
  get point1(): SelectablePoint {
    return this._segment1._point
  }

  set point1(point: PointLike) {
    this._segment1._point.set(point)
  }

  /**
   * The second anchor point of the curve.
   */
  get point2(): SelectablePoint {
    return this._segment2._point
  }

  set point2(point: PointLike) {
    this._segment2._point.set(point)
  }

  /**
   * The handle point that describes the tangent in the first anchor point.
   */
  get handle1(): SelectablePoint {
    return this._segment1._handleOut
  }

  set handle1(point: PointLike) {
    this._segment1._handleOut.set(point)
  }

  /**
   * The handle point that describes the tangent in the second anchor point.
   */
  get handle2(): SelectablePoint {
    return this._segment2._handleIn
  }

  set handle2(point: PointLike) {
    this._segment2._handleIn.set(point)
  }

  /**
   * The first segment of the curve.
   */
  get segment1(): Segment {
    return this._segment1
  }

  /**
   * The second segment of the curve.
   */
  get segment2(): Segment {
    return this._segment2
  }

  /**
   * The path that the curve belongs to.
   */
  get path(): Path | null {
    return this._path
  }

  /**
   * The index of the curve in the {@link Path#curves} array.
   */
  get index(): number | null {
    return this._segment1._index
  }

  /**
   * The next curve in the {@link Path#curves} array that the curve
   * belongs to.
   */
  get next(): Curve | null {
    const path = this._path
    const curves = path?._curves
    return (
      curves && (
        curves[this._segment1._index! + 1] ||
        path!._closed && curves[0]
      ) ||
      null
    )
  }

  /**
   * The previous curve in the {@link Path#curves} array that the curve
   * belongs to.
   */
  get previous(): Curve | null {
    const path = this._path
    const curves = path?._curves
    return (
      curves && (
        curves[this._segment1._index! - 1] ||
        path!._closed && curves.at(-1)
      ) ||
      null
    )
  }

  /**
   * Checks if this is the first curve in the {@link Path#curves} array.
   *
   * @return {@true if this is the first curve}
   */
  isFirst(): boolean {
    return !this._segment1._index
  }

  /**
   * Checks if this is the last curve in the {@link Path#curves} array.
   *
   * @return {@true if this is the last curve}
   */
  isLast(): boolean {
    // Counted from the segments, as the path drops its curves when they
    // change, e.g. in reverse():
    const path = this._path
    return !!path && this._segment1._index === path._countCurves() - 1
  }

  /**
   * Specifies whether the points and handles of the curve are selected.
   */
  get selected(): boolean {
    return (
      this.point1.selected &&
      this.handle1.selected &&
      this.handle2.selected &&
      this.point2.selected
    )
  }

  set selected(selected: boolean) {
    this.point1.selected = selected
    this.handle1.selected = selected
    this.handle2.selected = selected
    this.point2.selected = selected
  }

  /**
   * An array of 8 float values, describing this curve's geometry in four
   * absolute x/y pairs (point1, handle1, handle2, point2), as a new array on
   * each read. This format is used internally for efficient processing of
   * curve geometries, e.g. when calculating intersections or bounds.
   *
   * Note that the handles are converted to absolute coordinates.
   */
  get values(): CurveValues {
    return getCurveValues(this._segment1, this._segment2)
  }

  /**
   * An array of 4 point objects, describing this curve's geometry in absolute
   * coordinates (point1, handle1, handle2, point2).
   *
   * Note that the handles are converted to absolute coordinates.
   */
  get points(): Point[] {
    // Convert to array of absolute points
    const coords = this.values
    const points: Point[] = []
    for (let i = 0; i < 8; i += 2) {
      points.push(new Point(coords[i], coords[i + 1]))
    }
    return points
  }

  /**
   * The approximated length of the curve.
   */
  get length(): number {
    this.#length ??= getCurveLength(this.values, 0, 1)
    return this.#length
  }

  /**
   * The area that the curve's geometry is covering.
   */
  get area(): number {
    return getCurveArea(this.values)
  }

  /**
   * @private
   */
  get line(): Line {
    return new Line(this._segment1._point, this._segment2._point)
  }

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
  getPart(from: number, to: number): Curve {
    return new Curve(getCurvePart(this.values, from, to))
  }

  /**
   * Returns the length of the part of the curve between the given
   * curve-time parameters.
   *
   * @param from the curve-time parameter at which the part starts
   * @param to the curve-time parameter at which the part ends
   * @return the length of the part
   */
  getPartLength(from: number, to: number): number {
    return getCurveLength(this.values, from, to)
  }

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
  divideAt(location: number | CurveLocation): Curve | null {
    const time = getLocationTime(this, location)
    return time == null ? null : this.divideAtTime(time)
  }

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
  divideAtTime(time: number): Curve | null {
    // Only divide if not at the beginning or end.
    const tMin = CURVETIME_EPSILON
    const tMax = 1 - tMin
    let result: Curve | null = null
    if (time >= tMin && time <= tMax) {
      const [left, right] = subdivideCurve(this.values, time)
      const setHandles = this.hasHandles()
      const segment1 = this._segment1
      const segment2 = this._segment2
      const path = this._path
      if (setHandles) {
        // Adjust the handles on the existing segments. The new segment
        // will be inserted between the existing segment1 and segment2:
        // Convert absolute -> relative
        segment1._handleOut._set(left[2] - left[0], left[3] - left[1])
        segment2._handleIn._set(right[4] - right[6], right[5] - right[7])
      }
      // Create the new segment:
      const x = left[6]
      const y = left[7]
      const segment = new Segment(
        new Point(x, y),
        setHandles ? new Point(left[4] - x, left[5] - y) : null,
        setHandles ? new Point(right[2] - x, right[3] - y) : null
      )
      // Insert it in the segments list, if needed:
      if (path) {
        // By inserting at segment1.index + 1, we make sure to insert at
        // the end if this curve is a closing curve of a closed path,
        // as with segment2.index it would be inserted at 0.
        path.insert(segment1._index! + 1, segment)
        // The newly inserted segment is the start of the next curve:
        result = this.next
      } else {
        // otherwise create it from the result of split
        this._segment2 = segment
        this._changed()
        result = new Curve(segment, segment2)
      }
    }
    return result
  }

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
  splitAt(location: number | CurveLocation): Path | null {
    const time = getLocationTime(this, location)
    return time == null ? null : this.splitAtTime(time)
  }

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
  splitAtTime(time: number): Path | null {
    const location = this.getLocationAtTime(time)
    return (location && this._path?.splitAt(location)) ?? null
  }

  /**
   * Returns a reversed version of the curve, without modifying the curve
   * itself.
   *
   * @return a reversed version of the curve
   */
  reversed(): Curve {
    return new Curve(this._segment2.reversed(), this._segment1.reversed())
  }

  /**
   * Clears the curve's handles by setting their coordinates to zero,
   * turning the curve into a straight line.
   */
  clearHandles() {
    this._segment1._handleOut._set(0, 0)
    this._segment2._handleIn._set(0, 0)
  }

  /**
   * {@grouptitle Bounding Boxes}
   *
   * The bounding rectangle of the curve excluding stroke width.
   */
  get bounds(): Rectangle {
    return this.#getBounds(false)
  }

  /**
   * The bounding rectangle of the curve including stroke width.
   */
  get strokeBounds(): Rectangle {
    return this.#getBounds(true)
  }

  #getBounds(stroke: boolean): Rectangle {
    this.#bounds ??= {}
    const key = stroke ? 'strokeBounds' : 'bounds'
    let bounds = this.#bounds[key]
    if (!bounds) {
      // Calculate the curve bounds by passing a segment list for the
      // curve to the getSegment*Bounds() functions. Without a path,
      // there is no stroke, so the stroke bounds are the bounds.
      const path = this._path
      const segments = [this._segment1, this._segment2]
      bounds = this.#bounds[key] =
        path && stroke
          ? getSegmentStrokeBounds(segments, false, path)
          : getSegmentBounds(segments, false, path)
    }
    return bounds.clone()
  }

  /**
   * The bounding rectangle of the curve including handles.
   */
  get handleBounds(): Rectangle {
    // Unlike getSegmentHandleBounds(), only include the curve's own handles,
    // not the outer handles of its two segments.
    const [x1, y1, x2, y2] = getCurveControlBounds(this.values)
    return new Rectangle(x1, y1, x2 - x1, y2 - y1)
  }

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
  hasHandles(): boolean {
    return (
      !this._segment1._handleOut.isZero() ||
      !this._segment2._handleIn.isZero()
    )
  }

  /**
   * Checks if this curve has any length.
   *
   * @param [epsilon=0] the epsilon against which to compare the
   *     curve's length
   * @return {@true if the curve is longer than the given epsilon}
   */
  hasLength(epsilon = 0): boolean {
    return (
      (!this.point1.equals(this.point2) || this.hasHandles()) &&
      this.length > epsilon
    )
  }

  /**
   * Checks if the two curves describe straight lines that are
   * collinear, meaning they run in parallel.
   *
   * @param curve the other curve to check against
   * @return {@true if the two lines are collinear}
   */
  isCollinear(curve: Curve | null): boolean {
    return (
      !!curve &&
      this.isStraight() &&
      curve.isStraight() &&
      this.line.isCollinear(curve.line)
    )
  }

  /**
   * Checks if the curve is a straight horizontal line.
   *
   * @return {@true if the line is horizontal}
   */
  isHorizontal(): boolean {
    return (
      this.isStraight() &&
      abs(getCurveTangent(this.values, 0.5).y) < TRIGONOMETRIC_EPSILON
    )
  }

  /**
   * Checks if the curve is a straight vertical line.
   *
   * @return {@true if the line is vertical}
   */
  isVertical(): boolean {
    return (
      this.isStraight() &&
      abs(getCurveTangent(this.values, 0.5).x) < TRIGONOMETRIC_EPSILON
    )
  }

  /**
   * {@grouptitle Positions on Curves}
   *
   * Calculates the curve location at the specified offset on the curve, or
   * `null` if the offset exceeds the length of the curve.
   *
   * @param offset the offset on the curve
   * @return the curve location at the specified offset
   */
  getLocationAt(offset: number): CurveLocation | null {
    return this.getLocationAtTime(this.getTimeAt(offset))
  }

  /**
   * Calculates the curve location at the specified curve-time parameter on
   * the curve, or `null` if the parameter lies outside of `0..1`.
   *
   * @param time the curve-time parameter on the curve
   * @return the curve location at the specified curve-time parameter
   */
  getLocationAtTime(time: number | null): CurveLocation | null {
    return time != null && time >= 0 && time <= 1
      ? new CurveLocation(this, time)
      : null
  }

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
  getTimeAt(offset: number, start?: number): number | null {
    return getCurveTimeAt(this.values, offset, start)
  }

  /**
   * Calculates the curve-time parameters where the curve is tangential to
   * provided tangent. Note that tangents at the start or end are included.
   *
   * @param tangent the tangent to which the curve must be tangential
   * @return at most two curve-time parameters, where the curve is
   * tangential to the given tangent
   */
  getTimesWithTangent(tangent: PointLike | number, y?: number): number[] {
    const vector = Point.from(tangent, y)
    return vector.isZero()
      ? []
      : getCurveTimesWithTangent(this.values, vector)
  }

  /**
   * Returns the curve-time parameters of the peaks of the curve: where its
   * first derivative is perpendicular to its second, so that its speed is
   * the least or the most. They are similar to the extrema of its curvature,
   * and cheaper to find.
   *
   * @return the curve-time parameters of the peaks
   */
  getPeaks(): number[] {
    return getCurvePeaks(this.values)
  }

  /**
   * Calculates the curve offset at the specified curve-time parameter on
   * the curve.
   *
   * @param time the curve-time parameter on the curve
   * @return the curve offset at the specified curve-time parameter
   */
  getOffsetAtTime(time: number): number {
    return this.getPartLength(0, time)
  }

  /**
   * Returns the curve location of the specified point if it lies on the
   * curve, `null` otherwise.
   *
   * @param point the point on the curve
   * @return the curve location of the specified point
   */
  getLocationOf(point: PointLike | number, y?: number): CurveLocation | null {
    return this.getLocationAtTime(this.getTimeOf(point, y))
  }

  /**
   * Returns the length of the path from its beginning up to the
   * specified point if it lies on the curve, `null` otherwise.
   *
   * @param point the point on the curve
   * @return the length of the path up to the specified point
   */
  getOffsetOf(point: PointLike | number, y?: number): number | null {
    const location = this.getLocationOf(point, y)
    return location?.offset ?? null
  }

  /**
   * Returns the curve-time parameter of the specified point if it lies on the
   * curve, `null` otherwise.
   * Note that if there is more than one possible solution in a
   * self-intersecting curve, the first found result is returned.
   *
   * @param point the point on the curve
   * @return the curve-time parameter of the specified point
   */
  getTimeOf(point: PointLike | number, y?: number): number | null {
    return getCurveTimeOf(this.values, Point.from(point, y))
  }

  /**
   * Returns the nearest location on the curve to the specified point.
   *
   * @param point the point for which we search the nearest location
   * @return the location on the curve that's the closest to
   * the specified point
   */
  getNearestLocation(point: PointLike | number, y?: number): CurveLocation {
    return this._getNearestLocation(Point.from(point, y))
  }

  _getNearestLocation(target: Point, matrix?: Matrix | null): CurveLocation {
    const values = getCurveValues(this._segment1, this._segment2, matrix)
    const t = getNearestCurveTime(values, target)
    const nearest = getCurvePoint(values, t)
    const location = new CurveLocation(this, t, matrix ? null : nearest)
    location._distance = target.getDistance(nearest)
    return location
  }

  /**
   * Returns the nearest point on the curve to the specified point.
   *
   * @param point the point for which we search the nearest point
   * @return the point on the curve that's the closest to the
   * specified point
   */
  getNearestPoint(point: PointLike | number, y?: number): Point {
    return this.getNearestLocation(point, y).point
  }

  static getIntersections(
    curves1: Curve[],
    curves2: Curve[] | null,
    include?: ((location: CurveLocation) => boolean) | null,
    matrix1?: Matrix | null,
    matrix2?: Matrix | null,
    _returnFirst?: boolean
  ): CurveLocation[] {
    return getCurvesIntersections(
      curves1,
      getCurvesValues(curves1, matrix1),
      curves2,
      curves2 ? getCurvesValues(curves2, matrix2) : null,
      include,
      _returnFirst
    )
  }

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
  getIntersections(curve?: Curve): CurveLocation[] {
    const locations: CurveLocation[] = []
    if (curve && curve !== this) {
      addIntersections(locations, null, this, this.values, curve, curve.values)
    } else {
      addIntersections(locations, null, this, this.values)
    }
    return locations
  }

  /**
   * Checks if this curve appears as a straight line. This can mean that
   * it has no handles defined, or that the handles run collinear with the
   * line that connects the curve's start and end point, not falling
   * outside of the line.
   *
   * @return {@true if the curve is straight}
   */
  isStraight(): boolean {
    return this.#testHandles(hasStraightHandles)
  }

  /**
   * Checks if this curve is parametrically linear, meaning that it is
   * straight and its handles are positioned at 1/3 and 2/3 of the total
   * length of the curve.
   *
   * @return {@true if the curve is parametrically linear}
   */
  isLinear(): boolean {
    return this.#testHandles(hasLinearHandles)
  }

  // The tests on curve objects pass the coordinates without creating points
  // or arrays, as they are called a lot:
  #testHandles(test: typeof hasStraightHandles): boolean {
    const p1 = this._segment1._point
    const h1 = this._segment1._handleOut
    const h2 = this._segment2._handleIn
    const p2 = this._segment2._point
    return test(p1._x, p1._y, h1._x, h1._y, h2._x, h2._y, p2._x, p2._y)
  }

  /**
   * Calculates the point on the curve at the given location.
   *
   * @param location the offset or location on the
   *     curve
   * @return the point on the curve at the given location, or `null` if the
   *     location isn't on the curve
   */
  getPointAt(location: number | CurveLocation): Point | null {
    return evaluateAt(this, location, getCurvePoint)
  }

  /**
   * Calculates the point on the curve at the given curve-time parameter.
   *
   * @param time the curve-time parameter on the curve
   * @return the point on the curve at the given curve-time parameter, or `null`
   *     for times outside 0 to 1
   */
  getPointAtTime(time: number): Point | null {
    return evaluateAtTime(this, time, getCurvePoint)
  }

  /**
   * Calculates the normalized tangent vector of the curve at the given
   * location.
   *
   * @param location the offset or location on the
   *     curve
   * @return the normalized tangent of the curve at the given location, or
   *     `null` if the location isn't on the curve
   */
  getTangentAt(location: number | CurveLocation): Point | null {
    return evaluateAt(this, location, getCurveTangent)
  }

  /**
   * Calculates the normalized tangent vector of the curve at the given
   * curve-time parameter.
   *
   * @param time the curve-time parameter on the curve
   * @return the normalized tangent of the curve at the given curve-time
   *     parameter, or `null` for times outside 0 to 1
   */
  getTangentAtTime(time: number): Point | null {
    return evaluateAtTime(this, time, getCurveTangent)
  }

  /**
   * Calculates the normal vector of the curve at the given location.
   *
   * @param location the offset or location on the
   *     curve
   * @return the normal of the curve at the given location, or `null` if the
   *     location isn't on the curve
   */
  getNormalAt(location: number | CurveLocation): Point | null {
    return evaluateAt(this, location, getCurveNormal)
  }

  /**
   * Calculates the normal vector of the curve at the given curve-time
   * parameter.
   *
   * @param time the curve-time parameter on the curve
   * @return the normal of the curve at the given curve-time parameter, or
   *     `null` for times outside 0 to 1
   */
  getNormalAtTime(time: number): Point | null {
    return evaluateAtTime(this, time, getCurveNormal)
  }

  /**
   * Calculates the weighted tangent vector of the curve at the given
   * location, its length reflecting the curve velocity at that location.
   *
   * @param location the offset or location on the
   *     curve
   * @return the weighted tangent of the curve at the given location, or `null`
   *     if the location isn't on the curve
   */
  getWeightedTangentAt(location: number | CurveLocation): Point | null {
    return evaluateAt(this, location, getWeightedCurveTangent)
  }

  /**
   * Calculates the weighted tangent vector of the curve at the given
   * curve-time parameter, its length reflecting the curve velocity there.
   *
   * @param time the curve-time parameter on the curve
   * @return the weighted tangent of the curve at the given curve-time
   *     parameter, or `null` for times outside 0 to 1
   */
  getWeightedTangentAtTime(time: number): Point | null {
    return evaluateAtTime(this, time, getWeightedCurveTangent)
  }

  /**
   * Calculates the weighted normal vector of the curve at the given location,
   * its length reflecting the curve velocity at that location.
   *
   * @param location the offset or location on the
   *     curve
   * @return the weighted normal of the curve at the given location, or `null`
   *     if the location isn't on the curve
   */
  getWeightedNormalAt(location: number | CurveLocation): Point | null {
    return evaluateAt(this, location, getWeightedCurveNormal)
  }

  /**
   * Calculates the weighted normal vector of the curve at the given
   * curve-time parameter, its length reflecting the curve velocity there.
   *
   * @param time the curve-time parameter on the curve
   * @return the weighted normal of the curve at the given curve-time parameter,
   *     or `null` for times outside 0 to 1
   */
  getWeightedNormalAtTime(time: number): Point | null {
    return evaluateAtTime(this, time, getWeightedCurveNormal)
  }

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
  getCurvatureAt(location: number | CurveLocation): number | null {
    return evaluateAt(this, location, getCurvature)
  }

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
  getCurvatureAtTime(time: number): number | null {
    return evaluateAtTime(this, time, getCurvature)
  }

  static {
    registerClasses({ Curve: this })
  }
}

// Adds the intersections of the two curves with their values to the
// locations, or those of the first curve with itself: as two locations that
// are linked to each other, merged with the one that is there already at the
// same place. The filter leaves out the ones it rejects.
function addIntersections(
  locations: CurveLocation[],
  include: ((location: CurveLocation) => boolean) | null | undefined,
  curve1: Curve,
  v1: CurveValues,
  curve2?: Curve,
  v2?: CurveValues
) {
  const intersections =
    curve2 && v2
      ? getCurveIntersections(v1, v2, {
          sharesStart: curve1.previous === curve2,
          sharesEnd: curve1.next === curve2
        })
      : getCurveSelfIntersection(v1, curve1.previous === curve1)
  for (const [time1, time2, overlap] of intersections) {
    // NOTE: We don't pass points, because the values may be transformed by
    // the matrices of their paths, while the curves are not. CurveLocation
    // gets the points from the curves then.
    const location1 = new CurveLocation(curve1, time1)
    const location2 = new CurveLocation(curve2 ?? curve1, time2)
    location1._intersection = location2
    location2._intersection = location1
    location1._overlap = location2._overlap = overlap
    if (!include || include(location1)) {
      CurveLocation.insert(locations, location1)
    }
  }
}

// Returns the values of the curve between two segments, transformed by the
// matrix if one is given, and without the handles if it is to be straight.
export function getCurveValues(
  segment1: Segment,
  segment2: Segment,
  matrix?: Matrix | null,
  straight?: boolean
): CurveValues {
  const p1 = segment1._point
  const h1 = segment1._handleOut
  const h2 = segment2._handleIn
  const p2 = segment2._point
  const x1 = p1._x
  const y1 = p1._y
  const x2 = p2._x
  const y2 = p2._y
  const values: CurveValues = straight
    ? [x1, y1, x1, y1, x2, y2, x2, y2]
    : [
        x1,
        y1,
        x1 + h1._x,
        y1 + h1._y,
        x2 + h2._x,
        y2 + h2._y,
        x2,
        y2
      ]
  if (matrix) {
    matrix._transformCoordinates(values, values, 4)
  }
  return values
}

export function getCurvesValues(
  curves: Curve[],
  matrix?: Matrix | null,
  values: CurveValues[] = []
): CurveValues[] {
  for (const curve of curves) {
    values.push(getCurveValues(curve._segment1, curve._segment2, matrix))
  }
  return values
}

export function getCurvesIntersections(
  curves1: Curve[],
  values1: CurveValues[],
  curves2: Curve[] | null,
  values2: CurveValues[] | null,
  include?: ((location: CurveLocation) => boolean) | null,
  returnFirst?: boolean
): CurveLocation[] {
  const isSelf = !curves2
  const others = curves2 ?? curves1
  const otherValues = isSelf ? values1 : values2!
  const locations: CurveLocation[] = []
  const boundsCollisions = findCurveBoundsCollisions(
    values1, otherValues, GEOMETRIC_EPSILON
  )
  for (let index1 = 0; index1 < curves1.length; index1++) {
    const curve1 = curves1[index1]
    const v1 = values1[index1]
    if (isSelf) {
      // First check for self-intersections within the same curve.
      addIntersections(locations, include, curve1, v1)
    }
    // Check for intersections with potentially intersecting curves.
    const collisions1 = boundsCollisions[index1]
    if (collisions1) {
      for (const index2 of collisions1) {
        // There might be already one location from the above
        // self-intersection check:
        if (returnFirst && locations.length) return locations
        if (!isSelf || index2 > index1) {
          addIntersections(
            locations, include, curve1, v1, others[index2], otherValues[index2]
          )
        }
      }
    }
  }
  return locations
}

// Returns the curve-time of an offset on the curve, or of a location on it, as
// well as of objects that act like locations:
function getLocationTime(curve: Curve, location: number | CurveLocation) {
  return (location as CurveLocation)?.curve === curve
    ? (location as CurveLocation).time
    : curve.getTimeAt(location as number)
}

// Evaluates the curve at the location, if it lies on the curve, see
// Curve#getPointAt():
function evaluateAt<T>(
  curve: Curve,
  location: number | CurveLocation,
  evaluate: (values: CurveValues, time: number) => T
): T | null {
  const time = getLocationTime(curve, location)
  return time == null ? null : evaluate(curve.values, time)
}

// Times outside the curve have nothing to evaluate, see
// Curve#getPointAtTime():
function evaluateAtTime<T>(
  curve: Curve,
  time: number,
  evaluate: (values: CurveValues, time: number) => T
): T | null {
  return time >= 0 && time <= 1 ? evaluate(curve.values, time) : null
}
