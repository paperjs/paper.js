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
  ChangeFlag,
  Item,
  Path,
  PathItem,
  Point,
  drawGeometry,
  drawOutlined,
  getCommandPoints,
  getPathArea,
  getPathLength,
  getPathValues,
  interpolateParts,
  isPlainObject,
  push,
  registerClasses
} from '../internal.ts'
import type { ItemProps } from '../item/props.ts'
import type { HitResult } from '../item/HitResult.ts'
import type { Project } from '../item/Project.ts'
import type { PointLike } from '../basic/Point.ts'
import type {
  ArcByArguments,
  ArcToArguments,
  CubicCoordinates,
  QuadraticCoordinates
} from './PathItem.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { Segment, SegmentLike } from './Segment.ts'
import type { Curve } from './Curve.ts'
import type { DrawParam, SelectionTarget } from '../item/draw.ts'
import type { Color } from '../style/Color.ts'
import type { HitTestOptions } from '../item/HitResult.ts'
import type { InternalTransformOptions } from '../item/Item.ts'
import type { PathSimplifyOptions, PathSmoothOptions } from './smooth.ts'

/**
 * A compound path is a complex path that is made up of one or more
 * simple sub-paths. It can have the `nonzero` fill rule, or the `evenodd` rule
 * applied. Both rules use mathematical equations to determine if any region is
 * outside or inside the final shape. The `evenodd` rule is more predictable:
 * Every other region within a such a compound path is a hole, regardless of
 * path direction.
 *
 * All the paths in a compound path take on the style of the compound path and
 * can be accessed through its {@link Item#children} list. Styles set on one of
 * them are set on the compound path. Those that a path had before are its own
 * again once it is removed.
 */
export class CompoundPath extends PathItem {
  declare _children: Path[]

  /**
   * Creates a new compound path item and places it in the active layer.
   *
   * @param paths the paths to place within the compound path
   *
   * @example {@paperscript}
   * // Create a circle shaped path with a hole in it:
   * var circle = Path.circle({
   *     center: new Point(50, 50),
   *     radius: 30
   * });
   *
   * var innerCircle = Path.circle({
   *     center: new Point(50, 50),
   *     radius: 10
   * });
   *
   * var compoundPath = new CompoundPath([circle, innerCircle]);
   * compoundPath.fillColor = 'red';
   *
   * // Move the inner circle 5pt to the right:
   * compoundPath.children[1].position.x += 5;
   */
  constructor(paths?: Path[])
  /**
   * Creates a new compound path item from SVG path-data and places it at the
   * top of the active layer.
   *
   * @param pathData the SVG path-data that describes the geometry
   * of this path
   * @return the newly created path
   *
   * @example {@paperscript}
   * var pathData = 'M20,50c0,-16.56854 13.43146,-30 30,-30c16.56854,0 30,13.43146 30,30c0,16.56854 -13.43146,30 -30,30c-16.56854,0 -30,-13.43146 -30,-30z M50,60c5.52285,0 10,-4.47715 10,-10c0,-5.52285 -4.47715,-10 -10,-10c-5.52285,0 -10,4.47715 -10,10c0,5.52285 4.47715,10 10,10z';
   * var path = new CompoundPath(pathData);
   * path.fillColor = 'black';
   */
  constructor(pathData: string)
  constructor(...paths: Path[])
  // The object comes last, as TypeScript reports the errors of the last
  // overload when none matches:
  /**
   * Creates a new compound path item from an object description and places it
   * at the top of the active layer.
   *
   * @param object an object containing properties to be set on the
   *     path
   * @return the newly created path
   *
   * @example {@paperscript}
   * var path = new CompoundPath({
   *     children: [
   *         Path.circle({
   *             center: new Point(50, 50),
   *             radius: 30
   *         }),
   *         Path.circle({
   *             center: new Point(50, 50),
   *             radius: 10
   *         })
   *     ],
   *     fillColor: 'black',
   *     selected: true
   * });
   */
  constructor(object: ItemProps<CompoundPath>)
  constructor(...args: any[]) {
    const [arg] = args
    super(
      !args.length || isPlainObject(arg)
        ? arg
        : typeof arg === 'string'
          ? { pathData: arg }
          : { children: Array.isArray(arg) ? arg : args }
    )
  }

  _initializeContent(project: Project) {
    // CompoundPath has children and supports named children. They're its
    // content, which loading resets, unlike a group's, and which the style
    // that it takes from the project changes already, see #_changed():
    this._children = []
    this._namedChildren = Object.create(null)
    super._initializeContent(project)
  }

  _transformContent(
    matrix: Matrix,
    options?: InternalTransformOptions
  ): boolean {
    if (options?.strokes) {
      this._scaleStroke(matrix)
    }
    return super._transformContent(matrix, options)
  }

  // @override
  _getPaths(): Path[] {
    return this._children
  }

  insertChildren(
    index: number | undefined,
    items: (Item | SegmentLike[] | null)[] | SegmentLike[]
  ): Item[] | null {
    // If we're passed a segment array describing a simple path instead of a
    // compound-path, wrap it in another array to turn it into the array
    // notation for compound-paths.
    let list: any[] = items
    const [first] = list
    if (first && typeof first[0] === 'number') {
      list = [list]
    }
    // Perform some conversions depending on the type of item passed:
    // Convert array-notation to paths, and expand compound-paths in the
    // items list by adding their children to the list, replacing their parent.
    for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i]
      // Clone the list array before modifying it, as it may be a passed
      // children array from another item.
      if (list === items && !(item instanceof Path)) {
        list = list.slice()
      }
      if (Array.isArray(item)) {
        list[i] = new Path({ segments: item, insert: false })
      } else if (item instanceof CompoundPath) {
        // Compound paths always have children:
        list.splice(i, 1, ...item.removeChildren()!)
        item.remove()
      }
    }
    return super.insertChildren(index, list)
  }

  /**
   * Reduces the compound path: reduces its paths, see
   * {@link Path#reduce(options)}, and removes the empty ones. A compound path
   * left with one path is replaced by that path, and one left with none by an
   * empty path, both with the compound path's attributes.
   *
   * @param [options] the options passed on to {@link Path#reduce(options)}
   * @return the reduced item
   */
  reduce(options?: { simplify?: boolean }): PathItem {
    const children = this._children
    for (let i = children.length - 1; i >= 0; i--) {
      const path = children[i].reduce(options)
      if (path.isEmpty()) {
        path.remove()
      }
    }
    if (children.length) {
      const item = super.reduce()
      // A single child takes on the attributes that it was drawn with:
      if (item !== this) {
        item.copyAttributes(this, true)
      }
      return item
    } else {
      // Replace with a simple empty Path
      const path = new Path(Item.NO_INSERT)
      path.copyAttributes(this)
      path.insertAbove(this)
      this.remove()
      return path
    }
  }

  /**
   * Specifies whether the compound-path is fully closed, meaning all its
   * contained sub-paths are closed.
   *
   * @see Path#closed
   */
  get closed(): boolean {
    return this._children.every(child => child._closed)
  }

  set closed(closed: boolean) {
    for (const child of this._children) {
      child.closed = closed
    }
  }

  /**
   * The first Segment contained within the compound-path, a short-cut to
   * calling {@link Path#firstSegment} on {@link Item#firstChild}.
   */
  get firstSegment(): Segment | null {
    return this._children[0]?.firstSegment ?? null
  }

  /**
   * The last Segment contained within the compound-path, a short-cut to
   * calling {@link Path#lastSegment} on {@link Item#lastChild}.
   */
  get lastSegment(): Segment | null {
    return this._children.at(-1)?.lastSegment ?? null
  }

  /**
   * All the curves contained within the compound-path, from all its child
   * {@link Path} items.
   */
  get curves(): Curve[] {
    const curves: Curve[] = []
    for (const child of this._children) {
      push(curves, child.curves)
    }
    return curves
  }

  /**
   * The first Curve contained within the compound-path, a short-cut to
   * calling {@link Path#firstCurve} on {@link Item#firstChild}.
   */
  get firstCurve(): Curve | null {
    return this._children[0]?.firstCurve ?? null
  }

  /**
   * The last Curve contained within the compound-path, a short-cut to
   * calling {@link Path#lastCurve} on {@link Item#lastChild}.
   */
  get lastCurve(): Curve | null {
    return this._children.at(-1)?.lastCurve ?? null
  }

  /**
   * The area that the compound-path's geometry is covering, calculated by
   * getting the {@link Path#area} of each sub-path and adding them up.
   * Note that self-intersecting paths and sub-paths of different orientation
   * can result in areas that cancel each other out.
   */
  get area(): number {
    let area = 0
    for (const child of this._children) {
      const matrix = this._getChildMatrix(child)
      area += matrix ? getPathArea(getPathValues(child, matrix)) : child.area
    }
    return area
  }

  /**
   * The total length of all sub-paths in this compound-path, calculated by
   * getting the {@link Path#length} of each sub-path and adding them up.
   */
  get length(): number {
    let length = 0
    for (const child of this._children) {
      const matrix = this._getChildMatrix(child)
      length += matrix
        ? getPathLength(getPathValues(child, matrix))
        : child.length
    }
    return length
  }

  _changed(flags: number) {
    super._changed(flags)
    if (
      flags &
      (ChangeFlag.GEOMETRY | ChangeFlag.STROKE | ChangeFlag.CHILDREN)
    ) {
      this._strokeOutlines = undefined
    }
    // The children have their strokes in the compound path's style, so
    // their bounds and outlines change with it:
    if (flags & ChangeFlag.STROKE) {
      for (const child of this._children) {
        child._bounds = child._strokeOutlines = undefined
      }
    }
  }

  // @override
  _hasStrokeProfile(): boolean {
    return (
      !!this._style._getPaint().stroke &&
      this._children.some(child => child._strokeProfile)
    )
  }

  _hitTestChildren(
    point: Point,
    options: HitTestOptions,
    viewMatrix?: Matrix | null
  ): HitResult | null {
    return super._hitTestChildren(
      point,
      // If we're not specifically asked to return paths through
      // options.class == Path, do not test children for fill, since a
      // compound path forms one shape.
      options.class === Path
        ? options
        : Object.assign(Object.create(options), { fill: false }),
      viewMatrix
    )
  }

  _draw(
    ctx: CanvasRenderingContext2D,
    param: DrawParam,
    strokeMatrix?: Matrix | null
  ) {
    if (this._children.length) {
      drawOutlined(this, ctx, param, strokeMatrix)
    }
  }

  _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null) {
    for (const child of this._children) {
      drawGeometry(child, ctx, matrix)
    }
  }

  _drawSelected(target: SelectionTarget, matrix: Matrix, color: Color | null) {
    for (const child of this._children) {
      const childMatrix = child._matrix
      // Do not draw this child now if it's separately marked as selected,
      // as it would be drawn twice otherwise.
      if (!child.selected) {
        child._drawSelected(
          target,
          childMatrix.isIdentity() ? matrix : matrix.appended(childMatrix),
          color
        )
      }
    }
  }

  // NOTE: Documentation for these methods is found in PathItem, as they are
  // considered abstract methods of PathItem and need to be defined in all
  // implementing classes.
  moveTo(point: PointLike | number, y?: number): this {
    const current = this._children.at(-1)
    // Reuse current path if nothing was added yet
    const path = current?.isEmpty() ? current : new Path(Item.NO_INSERT)
    if (path !== current) {
      this.addChild(path)
    }
    path.moveTo(point, y)
    return this
  }

  moveBy(point: PointLike | number, y?: number): this {
    const last = getCurrentPath(this).lastSegment
    const vector = Point.from(point, y)
    return this.moveTo(last ? vector.add(last._point) : vector)
  }

  closePath(tolerance?: number): this {
    getCurrentPath(this).closePath(tolerance)
    return this
  }

  // Redirect all other drawing commands to the current path:

  lineTo(point: PointLike | number, y?: number): this {
    getCurrentPath(this).lineTo(point, y)
    return this
  }

  cubicCurveTo(handle1: PointLike, handle2: PointLike, to: PointLike): this
  cubicCurveTo(...coordinates: CubicCoordinates): this
  cubicCurveTo(...args: (PointLike | number)[]): this {
    const [handle1, handle2, to] = getCommandPoints(args, 3)
    getCurrentPath(this).cubicCurveTo(handle1, handle2, to)
    return this
  }

  quadraticCurveTo(handle: PointLike, to: PointLike): this
  quadraticCurveTo(...coordinates: QuadraticCoordinates): this
  quadraticCurveTo(...args: (PointLike | number)[]): this {
    const [handle, to] = getCommandPoints(args, 2)
    getCurrentPath(this).quadraticCurveTo(handle, to)
    return this
  }

  curveTo(through: PointLike, to: PointLike, time?: number): this {
    getCurrentPath(this).curveTo(through, to, time)
    return this
  }

  arcTo(through: PointLike, to: PointLike): this
  arcTo(to: PointLike, clockwise?: boolean): this
  arcTo(
    to: PointLike,
    radius: SizeLike | number,
    rotation: number,
    clockwise: boolean,
    large: boolean
  ): this
  arcTo(...args: ArcToArguments): this {
    // The arguments fit one of the forms, which TypeScript can't pick:
    getCurrentPath(this).arcTo(...(args as [PointLike]))
    return this
  }

  arcAround(center: PointLike, angle: number): this {
    getCurrentPath(this).arcAround(center, angle)
    return this
  }

  arcTowards(point: PointLike | number, y?: number): this {
    getCurrentPath(this).arcTowards(point, y)
    return this
  }

  lineBy(point: PointLike | number, y?: number): this {
    getCurrentPath(this).lineBy(point, y)
    return this
  }

  curveBy(through: PointLike, to: PointLike, time?: number): this {
    getCurrentPath(this).curveBy(through, to, time)
    return this
  }

  cubicCurveBy(handle1: PointLike, handle2: PointLike, to: PointLike): this
  cubicCurveBy(...coordinates: CubicCoordinates): this
  cubicCurveBy(...args: (PointLike | number)[]): this {
    const [handle1, handle2, to] = getCommandPoints(args, 3)
    getCurrentPath(this).cubicCurveBy(handle1, handle2, to)
    return this
  }

  quadraticCurveBy(handle: PointLike, to: PointLike): this
  quadraticCurveBy(...coordinates: QuadraticCoordinates): this
  quadraticCurveBy(...args: (PointLike | number)[]): this {
    const [handle, to] = getCommandPoints(args, 2)
    getCurrentPath(this).quadraticCurveBy(handle, to)
    return this
  }

  arcBy(through: PointLike, to: PointLike): this
  arcBy(to: PointLike, clockwise?: boolean): this
  arcBy(...args: ArcByArguments): this {
    // The arguments fit one of the forms, which TypeScript can't pick:
    getCurrentPath(this).arcBy(...(args as [PointLike]))
    return this
  }

  // NOTE: Documentation is in PathItem#interpolate()
  interpolate(from: CompoundPath, to: CompoundPath, factor: number) {
    interpolateParts(
      from,
      to,
      factor,
      [this._children, from._children, to._children],
      () => this.addChild(new Path(Item.NO_INSERT)),
      start => this.removeChildren(start)
    )
  }

  // Forward these methods to the child paths:

  reverse(): this {
    for (const child of this._children) {
      child.reverse()
    }
    return this
  }

  flatten(flatness?: number): this {
    for (const child of this._children) {
      child.flatten(flatness)
    }
    return this
  }

  smooth(options?: PathSmoothOptions): this {
    for (const child of this._children) {
      child.smooth(options)
    }
    return this
  }

  // NOTE: Documentation is in PathItem
  simplify(options?: PathSimplifyOptions | number): boolean {
    let result = false
    for (const child of this._children) {
      result = child.simplify(options) || result
    }
    return result
  }

  static {
    registerClasses({ CompoundPath: this })
    Object.assign(this.prototype, {
      _serializeFields: {
        ...PathItem.prototype._serializeFields,
        children: []
      }
    })
  }
}

// Returns the current path, which needs a moveTo() command first:
function getCurrentPath(compoundPath: CompoundPath): Path {
  const path = compoundPath._children.at(-1)
  if (!path) {
    throw new Error('Unable to draw without a moveTo() command first.')
  }
  return path
}
