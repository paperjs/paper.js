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
  ChangeFlag,
  CurveLocation,
  Pen,
  SegmentPoint,
  SegmentSelection,
  addNamed,
  checkName,
  clone,
  equals,
  getPlainPen,
  getSharedPenValue,
  getSmoothHandles,
  registerClasses,
  removeNamed,
  serialize
} from '../internal.ts'
import type { PointLike, SelectablePoint } from '../basic/Point.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { Curve } from './Curve.ts'
import type { Path } from './Path.ts'
import type { PenOwner, PenProps, PenSide } from './Pen.ts'
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts'
import type { PenOption, PlainPen } from '../values/profile.ts'

/**
 * The properties that a segment can be created from, as an object.
 */
export type SegmentProps = {
  point: PointLike
  handleIn?: PointLike | null
  handleOut?: PointLike | null
  pen?: PenProps | null
  penIn?: PenProps | null
  penOut?: PenProps | null
  selection?: number
  name?: string
  data?: object
}

/**
 * What a segment can be passed as, where a function takes one.
 */
export type SegmentLike =
  | Segment
  | PointLike
  | SegmentProps
  // A point with its handles, as JSON stores segments:
  | [PointLike, (PointLike | null)?, (PointLike | null)?]
  // The coordinates of a point and its handles, flat:
  | number[]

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
export class Segment extends Base implements PenOwner {
  // Created by the constructor, as SegmentPoint sets them on their owner:
  /** @internal */
  _point!: SegmentPoint
  /** @internal */
  _handleIn!: SegmentPoint
  /** @internal */
  _handleOut!: SegmentPoint
  // Set together while the segment is on a path:
  _path: Path | null = null
  _index: number | null = null
  // The selection state, a combination of SegmentSelection
  declare _selection: number
  declare _name: string | null
  declare _data: object
  // The pens on both sides, where they are set:
  declare _penIn: PlainPen | null
  declare _penOut: PlainPen | null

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
  constructor(
    point?: PointLike,
    handleIn?: PointLike | null,
    handleOut?: PointLike | null
  )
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
  constructor(object: SegmentProps | Segment)
  constructor(
    arg0?: PointLike | SegmentProps | Segment,
    arg1?: PointLike | null,
    arg2?: PointLike | null,
    // The selection of the array form in JSON, see #_serialize():
    arg3?: number
  ) {
    super()
    // NOTE: This copies from segments through accessors.
    const props: SegmentProps | Segment =
      arg0 && typeof arg0 === 'object' && 'point' in arg0
        ? arg0
        : {
            point: arg0 as PointLike,
            handleIn: arg1,
            handleOut: arg2,
            selection: arg3
          }
    const { point, handleIn, handleOut, selection, name } = props
    // Copy the data of segments without creating it, as #clone() does:
    const isSegment = props instanceof Segment
    const data = isSegment ? props._data && clone(props._data) : props.data
    // It doesn't matter if all of these arguments exist.
    // SegmentPoint() creates points with (0, 0) otherwise.
    new SegmentPoint(point, this, '_point')
    new SegmentPoint(handleIn, this, '_handleIn')
    new SegmentPoint(handleOut, this, '_handleOut')
    if (selection) {
      this.selection = selection
    }
    // Only store pens, name and data when set, so other segments don't pay:
    if (isSegment) {
      if (props.hasPen()) {
        this._penIn = props._penIn
        this._penOut = props._penOut
      }
    } else if (props.pen || props.penIn || props.penOut) {
      this._penIn = getPlainPen(props.penIn ?? props.pen)
      this._penOut = getPlainPen(props.penOut ?? props.pen)
    }
    if (name) {
      this.name = name
    }
    if (data) {
      this._data = data
    }
  }

  _serialize(options: JsonOptions, dictionary: JsonDictionary) {
    const point = this._point
    const selection = this._selection
    const name = this._name
    const data = this._data
    const hasData = data && !equals(data, {})
    if (name || hasData || this.hasPen()) {
      // Use the object notation, which can also hold pens, name and data:
      const props = serialize(
        {
          point,
          handleIn: this._handleIn,
          handleOut: this._handleOut,
          selection,
          ...getPenProps(this)
        },
        options,
        true,
        dictionary
      )
      if (name) {
        props.name = name
      }
      // Do not use compact mode for data, as in Item#_serialize():
      if (hasData) {
        props.data = serialize(data, options, false, dictionary)
      }
      // Pass the object as the only argument to the constructor:
      return [props]
    } else {
      // If it has no handles, only serialize point, otherwise handles too.
      const obj: any =
        selection || this.hasHandles()
          ? [point, this._handleIn, this._handleOut]
          : point
      if (selection) {
        obj.push(selection)
      }
      return serialize(obj, options, true, dictionary)
    }
  }

  /** @internal */
  _changed(point?: SegmentPoint) {
    const path = this._path
    if (path) {
      // Delegate changes to affected curves if they exist.
      const curves = path._curves
      const index = this._index!
      if (curves) {
        // Update the neighboring curves that the changing point affects:
        if (point !== this._handleOut && (index > 0 || path._closed)) {
          curves.at(index - 1)?._changed()
        }
        // No wrap around needed for outgoing curve, as only closed paths
        // will have one for the last segment.
        if (point !== this._handleIn) {
          curves[index]?._changed()
        }
      }
      path._changed(ChangeFlag.GEOMETRY)
    }
  }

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
  get name(): string | null {
    return this._name
  }

  set name(name: string | null) {
    checkName(name)
    // Keep the name lookup on the path's segments list in sync, as
    // Item#name does on the children list. Paths only create it once a
    // segment has a name:
    const path = this._path
    const named = path?._namedSegments
    if (this._name && named) {
      removeNamed(path._segments, named, this._name, this)
    }
    if (name && path) {
      addNamed(
        path._segments,
        named || (path._namedSegments = Object.create(null)),
        name,
        this
      )
    }
    this._name = name || null
  }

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
  get data(): Record<string, any> {
    return (this._data ??= {})
  }

  set data(data: Record<string, any>) {
    this._data = data
  }

  /**
   * The anchor point of the segment.
   */
  get point(): SelectablePoint {
    return this._point
  }

  set point(point: PointLike) {
    this._point.set(point)
  }

  /**
   * The handle point relative to the anchor point of the segment that
   * describes the in tangent of the segment.
   */
  get handleIn(): SelectablePoint {
    return this._handleIn
  }

  set handleIn(point: PointLike) {
    this._handleIn.set(point)
  }

  /**
   * The handle point relative to the anchor point of the segment that
   * describes the out tangent of the segment.
   */
  get handleOut(): SelectablePoint {
    return this._handleOut
  }

  set handleOut(point: PointLike) {
    this._handleOut.set(point)
  }

  /**
   * The pen that draws the stroke of the path at the segment. It changes along
   * the path to the next segment that sets a pen, see {@link Pen}.
   *
   * It stands for both {@link #penIn} and {@link #penOut}: its values are
   * `undefined` where these differ, and setting them sets both. Set it to
   * `null` to remove it. Where the path has no segment for a pen, add one with
   * {@link Path#divideAt(location)}.
   *
   * @example {@paperscript}
   * var path = new Path([20, 70], [80, 30], [140, 70]);
   * path.strokeColor = 'black';
   * path.strokeWidth = 10;
   *
   * // A nib that turns:
   * path.firstSegment.pen = { ratio: 0.2, angle: -35 };
   * path.lastSegment.pen.angle = 90;
   */
  get pen(): Pen {
    return new Pen(null, this)
  }

  set pen(pen: PenProps | null) {
    const plain = getPlainPen(pen)
    this._setPens(plain, plain)
  }

  /**
   * The pen that arrives at the segment. Where it differs from
   * {@link #penOut}, the stroke changes at the segment at once.
   *
   * @example
   * segment.penIn.scale = 2;
   * segment.penOut.scale = 0.5;
   */
  get penIn(): Pen {
    return new Pen(null, this, 'in')
  }

  set penIn(pen: PenProps | null) {
    this._setPens(getPlainPen(pen), this._penOut)
  }

  /**
   * The pen that leaves the segment, see {@link #penIn}.
   */
  get penOut(): Pen {
    return new Pen(null, this, 'out')
  }

  set penOut(pen: PenProps | null) {
    this._setPens(this._penIn, getPlainPen(pen))
  }

  /**
   * Checks if the segment sets any values of a {@link #pen}.
   *
   * @return {@true if the segment has a pen set}
   */
  hasPen(): boolean {
    return !!(this._penIn || this._penOut)
  }

  _setPens(penIn: PlainPen | null, penOut: PlainPen | null) {
    this._penIn = penIn
    this._penOut = penOut
    const path = this._path
    if (path) {
      path._hasPens = undefined
      path._changed(ChangeFlag.STROKE)
    }
  }

  _getPenValue(key: PenOption, side: PenSide) {
    const { _penIn: penIn, _penOut: penOut } = this
    return getSharedPenValue(
      [side === 'out' ? penOut : penIn, side === 'in' ? penIn : penOut], key
    )
  }

  _setPenValue(key: PenOption, value: unknown, side: PenSide) {
    const { _penIn: penIn, _penOut: penOut } = this
    this._setPens(
      side === 'out' ? penIn : getPlainPen({ ...penIn, [key]: value }),
      side === 'in' ? penOut : getPlainPen({ ...penOut, [key]: value })
    )
  }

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
  hasHandles(): boolean {
    return !this._handleIn.isZero() || !this._handleOut.isZero()
  }

  /**
   * Checks if the segment connects two curves smoothly, meaning that its two
   * handles are collinear and segment does not form a corner.
   *
   * @return {@true if the segment is smooth}
   * @see Point#isCollinear()
   */
  isSmooth(): boolean {
    const handleIn = this._handleIn
    const handleOut = this._handleOut
    return (
      !handleIn.isZero() &&
      !handleOut.isZero() &&
      handleIn.isCollinear(handleOut)
    )
  }

  /**
   * Clears the segment's handles by setting their coordinates to zero,
   * turning the segment into a corner.
   */
  clearHandles() {
    this._handleIn._set(0, 0)
    this._handleOut._set(0, 0)
  }

  /**
   * The selection state of the segment, a combination of the flags in
   * `SegmentSelection`.
   *
   * @private
   */
  get selection(): number {
    return this._selection
  }

  set selection(selection: number) {
    const oldSelection = this._selection
    const path = this._path
    // Set the selection state even if path is not defined yet, to allow
    // selected segments to be inserted into paths and make JSON
    // deserialization work.
    this._selection = selection ||= 0
    // If the selection state of the segment has changed, we need to let
    // its path know and possibly add or remove it from
    // project._selectionItems
    if (path && selection !== oldSelection) {
      path._updateSelection(this, oldSelection, selection)
      // Let the project know, so the view draws the selection again, see
      // Item#selection:
      const project = path._project
      if (project) {
        project._changed(ChangeFlag.SELECTION, path._getChangeOwner())
      }
    }
  }

  _changeSelection(flag: number, selected: boolean) {
    const selection = this._selection
    this.selection = selected ? selection | flag : selection & ~flag
  }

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
  get selected(): boolean {
    return !!(this._selection & SegmentSelection.ALL)
  }

  set selected(selected: boolean) {
    this._changeSelection(SegmentSelection.ALL, selected)
  }

  /**
   * {@grouptitle Hierarchy}
   *
   * The index of the segment in the {@link Path#segments} array that the
   * segment belongs to.
   */
  get index(): number | null {
    return this._index
  }

  /**
   * The path that the segment belongs to.
   */
  get path(): Path | null {
    return this._path
  }

  /**
   * The curve that the segment belongs to. For the last segment of an open
   * path, the previous curve is returned.
   */
  get curve(): Curve | null {
    const path = this._path
    let index = this._index!
    if (path) {
      // The last segment of an open path belongs to the last curve.
      if (index > 0 && !path._closed && index === path._segments.length - 1) {
        index--
      }
      return path.curves[index] ?? null
    }
    return null
  }

  /**
   * The curve location that describes this segment's position on the path.
   */
  get location(): CurveLocation | null {
    const { curve } = this
    return curve
      ? // Determine whether the parameter for this segment is 0 or 1.
        new CurveLocation(curve, this === curve._segment1 ? 0 : 1)
      : null
  }

  /**
   * {@grouptitle Sibling Segments}
   *
   * The next segment in the {@link Path#segments} array that the segment
   * belongs to. If the segment belongs to a closed path, the first segment
   * is returned for the last segment of the path.
   */
  get next(): Segment | null {
    const path = this._path
    const segments = path?._segments
    return (
      segments && (
        segments[this._index! + 1] ||
        path!._closed && segments[0]
      ) ||
      null
    )
  }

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
  smooth(
    options: { type?: 'catmull-rom' | 'geometric'; factor?: number } = {}
  ) {
    const { previous, next } = this
    const { _x: x, _y: y } = this._point
    const getValues = (segment: Segment | null) => (
      segment && [segment._point._x, segment._point._y]
    )
    const { handleIn, handleOut } = getSmoothHandles(
      getValues(previous),
      [x, y],
      getValues(next),
      options
    )
    if (handleIn) {
      this.handleIn = handleIn
    }
    if (handleOut) {
      this.handleOut = handleOut
    }
  }

  /**
   * The previous segment in the {@link Path#segments} array that the
   * segment belongs to. If the segment belongs to a closed path, the last
   * segment is returned for the first segment of the path.
   */
  get previous(): Segment | null {
    const path = this._path
    const segments = path?._segments
    return (
      segments && (
        segments[this._index! - 1] ||
        path!._closed && segments.at(-1)
      ) ||
      null
    )
  }

  /**
   * Checks if this is the first segment in the {@link Path#segments}
   * array.
   *
   * @return {@true if this is the first segment}
   */
  isFirst(): boolean {
    return !this._index
  }

  /**
   * Checks if this is the last segment in the {@link Path#segments}
   * array.
   *
   * @return {@true if this is the last segment}
   */
  isLast(): boolean {
    return this._path?._segments.at(-1) === this
  }

  /**
   * Reverses the {@link #handleIn} and {@link #handleOut} vectors of this
   * segment, and its {@link #penIn} and {@link #penOut}, modifying the actual
   * segment without creating a copy.
   *
   * @return this segment itself, so calls can be chained
   * @chainable
   */
  reverse(): this {
    const handleIn = this._handleIn
    const handleOut = this._handleOut
    const tmp = handleIn.clone()
    handleIn.set(handleOut)
    handleOut.set(tmp)
    if (this.hasPen()) {
      this._setPens(this._penOut, this._penIn)
    }
    return this
  }

  /**
   * Returns a reversed copy of the segment, without modifying the segment
   * itself.
   *
   * @return the reversed segment
   */
  reversed(): Segment {
    const segment = new Segment(this._point, this._handleOut, this._handleIn)
    segment._setPens(this._penOut, this._penIn)
    return segment
  }

  /**
   * Removes the segment from the path that it belongs to.
   * @return {@true if the segment was removed}
   */
  remove(): boolean {
    return !!this._path?.removeSegment(this._index!)
  }

  /**
   * Returns a copy of the segment, with its pens, name and data.
   *
   * @return a copy of the segment
   */
  clone(): Segment {
    const segment = new Segment(this._point, this._handleIn, this._handleOut)
    if (this.hasPen()) {
      segment._setPens(this._penIn, this._penOut)
    }
    const name = this._name
    const data = this._data
    if (name) {
      segment._name = name
    }
    if (data) {
      segment._data = clone(data)
    }
    return segment
  }

  equals(segment: Segment): boolean {
    return (
      segment === this || (
        segment &&
        this.className === segment.className &&
        this._point.equals(segment._point) &&
        this._handleIn.equals(segment._handleIn) &&
        this._handleOut.equals(segment._handleOut) &&
        equals(this._penIn, segment._penIn) &&
        equals(this._penOut, segment._penOut)
      ) ||
      false
    )
  }

  /**
   * Returns a string representation of the segment.
   *
   * @return a string representation of the segment
   */
  toString(): string {
    const parts = [`point: ${this._point}`]
    if (!this._handleIn.isZero()) {
      parts.push(`handleIn: ${this._handleIn}`)
    }
    if (!this._handleOut.isZero()) {
      parts.push(`handleOut: ${this._handleOut}`)
    }
    return `{ ${parts.join(', ')} }`
  }

  /**
   * Transforms the segment by the specified matrix.
   *
   * @param matrix the matrix to transform the segment by
   */
  transform(matrix: Matrix) {
    this._transformCoordinates(matrix, new Array(6))
    this._changed()
  }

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
  interpolate(from: Segment, to: Segment, factor: number) {
    const u = 1 - factor
    // Sets the coordinates without notifying, as we do so once after:
    const interpolate = (
      point: SegmentPoint,
      point1: SegmentPoint,
      point2: SegmentPoint
    ) => {
      point._x = u * point1._x + factor * point2._x
      point._y = u * point1._y + factor * point2._y
    }
    interpolate(this._point, from._point, to._point)
    interpolate(this._handleIn, from._handleIn, to._handleIn)
    interpolate(this._handleOut, from._handleOut, to._handleOut)
    this._changed()
  }

  // Returns the coordinates of the point and its absolute handles in coords,
  // transformed by the matrix if there is one:
  _getCoordinates(matrix: Matrix | null | undefined, coords: number[]) {
    const { _x: x, _y: y } = this._point
    coords[0] = x
    coords[1] = y
    coords[2] = this._handleIn._x + x
    coords[3] = this._handleIn._y + y
    coords[4] = this._handleOut._x + x
    coords[5] = this._handleOut._y + y
    return matrix ? matrix._transformCoordinates(coords, coords, 3) : coords
  }

  // Transforms the point and the handles in place, through coords, without
  // notifying the path. Handles that aren't set stay so:
  _transformCoordinates(matrix: Matrix, coords: number[]) {
    const { _point: point, _handleIn: handleIn, _handleOut: handleOut } = this
    this._getCoordinates(matrix, coords)
    const x = (point._x = coords[0])
    const y = (point._y = coords[1])
    if (!handleIn.isZero()) {
      handleIn._x = coords[2] - x
      handleIn._y = coords[3] - y
    }
    if (!handleOut.isZero()) {
      handleOut._x = coords[4] - x
      handleOut._y = coords[5] - y
    }
  }

  /**
   * Returns the passed segment if it is one already, or else a new segment
   * created from the passed value: an array of a point and its handles, a
   * flat array of their coordinates, `[x, y, inX, inY, outX, outY]`, or
   * anything that {@link Segment()} reads.
   *
   * @param segment the segment, or the value to create one from
   * @return the passed or the newly created segment
   */
  static from(segment: SegmentLike): Segment {
    if (segment instanceof Segment) {
      return segment
    } else if (Array.isArray(segment)) {
      // Numbers are a point, or a point and its handles, as flat pairs:
      const points =
        typeof segment[0] === 'number'
          ? [0, 2, 4]
              .filter(index => index < segment.length)
              .map(index => segment.slice(index, index + 2) as number[])
          : (segment as PointLike[])
      return new Segment(...(points as [PointLike, PointLike, PointLike]))
    } else {
      return new Segment(segment as any)
    }
  }

  static {
    registerClasses({ Segment: this })
    this.prototype._selection = 0
    this.prototype._name = null
    this.prototype._penIn = null
    this.prototype._penOut = null
  }
}

// Returns the pens of the segment as the properties to create it from, as one
// if both sides have the same:
export function getPenProps(segment: Segment): {
  pen?: PlainPen
  penIn?: PlainPen
  penOut?: PlainPen
} {
  const { _penIn: penIn, _penOut: penOut } = segment
  return equals(penIn, penOut)
    ? { ...(penIn && { pen: penIn }) }
    : { ...(penIn && { penIn }), ...(penOut && { penOut }) }
}
