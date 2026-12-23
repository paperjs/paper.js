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
  HitResult,
  Item,
  LinkedSize,
  Matrix,
  Path,
  Point,
  Rectangle,
  Size,
  createEllipse,
  createRectangle,
  drawOutlined,
  drawPathValues,
  equals,
  getScope,
  getStrokeAlignment,
  getStrokeMatrix,
  isPlainObject,
  isRectangle,
  readEllipse,
  readRectangle,
  registerClasses,
  shouldInsert,
  transformSegments
} from '../internal.ts'
import type { PointLike } from '../basic/Point.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { RectangleLike } from '../basic/Rectangle.ts'
import type { BoundsOptions } from './Item.ts'
import type { DrawParam } from './draw.ts'
import type { HitTestOptions } from './HitResult.ts'
import type { InsertOptions, ItemProps } from './props.ts'
import type { RectangleProps } from '../path/shapes.ts'
import type { PathValues } from '../values/path.ts'

const { hypot, min, max, PI } = Math
const cornerSigns = [[1, 1], [-1, 1], [-1, -1], [1, -1]]

// The types of shapes:
export type ShapeType = 'rectangle' | 'circle' | 'ellipse'

/**
 * The Shape item represents a rectangle, with optionally rounded corners, a
 * circle or an ellipse, described by its {@link #type}, {@link #size} and
 * {@link #radius} instead of by segments as a {@link Path} is. Use
 * {@link #toPath(options)} to convert it to a path.
 */
export class Shape extends Item {
  declare _type: ShapeType
  declare _size: Size
  declare _radius: number | Size

  /**
   * Creates a circular shape item.
   *
   * @param center the center point of the circle
   * @param radius the radius of the circle
   * @return the newly created shape
   *
   * @example {@paperscript}
   * var shape = Shape.circle(new Point(80, 50), 30);
   * shape.strokeColor = 'black';
   */
  static circle(center: PointLike, radius: number): Shape
  /**
   * Creates a circular shape item from the properties described by an
   * object literal.
   *
   * @param object an object containing properties describing the shape's
   *     attributes
   * @return the newly created shape
   *
   * @example {@paperscript}
   * var shape = Shape.circle({
   *     center: [80, 50],
   *     radius: 30,
   *     strokeColor: 'black'
   * });
   */
  static circle(
    object: { center: PointLike; radius: number } & ItemProps<Shape>
  ): Shape
  static circle(center: any, radius?: number): Shape {
    const {
      center: point,
      radius: circleRadius,
      ...props
    } = isPlainObject(center) && radius === undefined
      ? center
      : { center, radius }
    return createShape(
      'circle',
      point,
      new Size(circleRadius * 2),
      circleRadius,
      props
    )
  }

  /**
   * Creates a rectangular shape item, with optionally rounded corners.
   *
   * @param rectangle the rectangle object describing the geometry of the
   *     rectangular shape to be created
   * @param [radius=null] the size of the rounded corners
   * @return the newly created shape
   *
   * @example {@paperscript}
   * var rectangle = new Rectangle(new Point(20, 20), new Size(60, 60));
   * var shape = Shape.rectangle(rectangle);
   * shape.strokeColor = 'black';
   *
   * @example {@paperscript} // The same, with rounder corners
   * var rectangle = new Rectangle(new Point(20, 20), new Size(60, 60));
   * var cornerSize = new Size(10, 10);
   * var shape = Shape.rectangle(rectangle, cornerSize);
   * shape.strokeColor = 'black';
   */
  static rectangle(rectangle: RectangleLike, radius?: SizeLike | number): Shape
  /**
   * Creates a rectangular shape item from a point and a size object.
   *
   * @param point the rectangle's top-left corner.
   * @param size the rectangle's size.
   * @return the newly created shape
   *
   * @example {@paperscript}
   * var point = new Point(20, 20);
   * var size = new Size(60, 60);
   * var shape = Shape.rectangle(point, size);
   * shape.strokeColor = 'black';
   */
  static rectangle(point: PointLike, size: SizeLike): Shape
  /**
   * Creates a rectangular shape item from the passed points. These do not
   * necessarily need to be the top left and bottom right corners, the
   * constructor figures out how to fit a rectangle between them.
   *
   * @param from the first point defining the rectangle
   * @param to the second point defining the rectangle
   * @return the newly created shape
   *
   * @example {@paperscript}
   * var from = new Point(20, 20);
   * var to = new Point(80, 80);
   * var shape = Shape.rectangle(from, to);
   * shape.strokeColor = 'black';
   */
  static rectangle(from: PointLike, to: PointLike): Shape
  /**
   * Creates a rectangular shape item from the properties described by an
   * object literal.
   *
   * @param object an object containing properties describing the shape's
   *     attributes
   * @return the newly created shape
   *
   * @example {@paperscript}
   * var shape = Shape.rectangle({
   *     point: [20, 20],
   *     size: [60, 60],
   *     strokeColor: 'black'
   * });
   *
   * @example {@paperscript}
   * var shape = Shape.rectangle({
   *     from: [20, 20],
   *     to: [80, 80],
   *     strokeColor: 'black'
   * });
   *
   * @example {@paperscript}
   * var shape = Shape.rectangle({
   *     rectangle: {
   *         topLeft: [20, 20],
   *         bottomRight: [80, 80]
   *     },
   *     strokeColor: 'black'
   * });
   *
   * @example {@paperscript}
   * var shape = Shape.rectangle({
   *     topLeft: [20, 20],
   *     bottomRight: [80, 80],
   *     radius: 10,
   *     strokeColor: 'black'
   * });
   */
  static rectangle(object: RectangleProps & ItemProps<Shape>): Shape
  static rectangle(rectangle: any, radius?: any): Shape {
    // A second argument is either the radius, or the size or the second point
    // if the first one is a point, not a rectangle:
    const { radius: cornerRadius, ...object } =
      isPlainObject(rectangle) && radius === undefined
        ? rectangle
        : radius === undefined || isRectangle(rectangle)
          ? { rectangle, radius }
          : { rectangle: new Rectangle(rectangle, radius) }
    const { rectangle: rect, props } = readRectangle(object)
    const size = new Size(rect.width, rect.height)
    return createShape(
      'rectangle',
      rect.center.clone(),
      size,
      Size.min(new Size(cornerRadius ?? 0), size.divide(2)),
      props
    )
  }

  /**
   * Creates an elliptical shape item.
   *
   * @param rectangle the rectangle circumscribing the ellipse
   * @return the newly created shape
   *
   * @example {@paperscript}
   * var rectangle = new Rectangle(new Point(20, 20), new Size(180, 60));
   * var shape = Shape.ellipse(rectangle);
   * shape.fillColor = 'black';
   */
  static ellipse(rectangle: RectangleLike): Shape
  /**
   * Creates an elliptical shape item from the properties described by an
   * object literal.
   *
   * @param object an object containing properties describing the shape's
   *     attributes
   * @return the newly created shape
   *
   * @example {@paperscript}
   * var shape = Shape.ellipse({
   *     point: [20, 20],
   *     size: [180, 60],
   *     fillColor: 'black'
   * });
   *
   * @example {@paperscript} // Placing by center and radius
   * var shape = Shape.ellipse({
   *     center: [110, 50],
   *     radius: [90, 30],
   *     fillColor: 'black'
   * });
   */
  static ellipse(object: RectangleProps & ItemProps<Shape>): Shape
  static ellipse(rectangle: any): Shape {
    const { center, radius, props } = readEllipse(
      isPlainObject(rectangle) ? rectangle : { rectangle }
    )
    return createShape('ellipse', center, radius.multiply(2), radius, props)
  }

  // The factories above and JSON create shapes from their properties,
  // centered at the point:
  constructor(props?: ItemProps<Shape>, point?: PointLike) {
    super(props, point)
  }

  _equals(item: Item): boolean {
    const shape = item as Shape
    return (
      this._type === shape._type &&
      this._size.equals(shape._size) &&
      // Radius can be a number or size:
      equals(this._radius, shape._radius)
    )
  }

  copyContent(source: this) {
    this.type = source._type
    this.size = source._size
    this.radius = source._radius
  }

  /**
   * The type of shape of the item as a string.
   *
   * @values 'rectangle', 'circle', 'ellipse'
   */
  get type(): ShapeType {
    return this._type
  }

  set type(type: ShapeType) {
    const { _type: current, _size: size } = this
    this._type = type
    // Convert the radius of existing shapes: circles take the average of
    // width and height as in #size, ellipses half the size, and rectangles
    // the radius as corners:
    if (size && type !== current) {
      const { width, height } = size
      if (type === 'circle') {
        const radius = (width + height) / 4
        size._set(radius * 2, radius * 2)
        this._radius = radius
      } else {
        this._radius =
          type === 'ellipse'
            ? new Size(width / 2, height / 2)
            : Size.coerce(this._radius)
      }
      this._changed(ChangeFlag.GEOMETRY)
    }
  }

  /**
   * The size of the shape.
   */
  get size(): Size {
    const size = this._size
    return new LinkedSize(size.width, size.height, this, 'size')
  }

  set size(value: SizeLike | number) {
    const size = Size.from(value)
    if (!this._size) {
      // First time, e.g. when reading from JSON...
      this._size = size.clone()
    } else if (!this._size.equals(size)) {
      const type = this._type
      let { width, height } = size
      if (type === 'rectangle') {
        // Shrink radius accordingly
        const radius = this._radius as Size
        radius.set(Size.min(radius, size.divide(2).abs()))
      } else if (type === 'circle') {
        // Use average of width and height as new size, then calculate
        // radius as a number from that:
        width = height = (width + height) / 2
        this._radius = width / 2
      } else if (type === 'ellipse') {
        // The radius is a size.
        ;(this._radius as Size)._set(width / 2, height / 2)
      }
      this._size._set(width, height)
      this._changed(ChangeFlag.GEOMETRY)
    }
  }

  /**
   * The radius of the shape, as a number if it is a circle, or a size object
   * for ellipses and rounded rectangles.
   */
  get radius(): number | Size {
    const radius = this._radius
    return this._type === 'circle'
      ? radius
      : new LinkedSize(
          (radius as Size).width,
          (radius as Size).height,
          this,
          'radius'
        )
  }

  set radius(value: number | SizeLike) {
    const type = this._type
    if (type === 'circle') {
      if (value === this._radius) {
        return
      }
      const size = (value as number) * 2
      this._radius = value as number
      if (this._size) {
        this._size._set(size, size)
      } else {
        // First time, e.g. when no size was set before:
        this._size = new Size(size, size)
      }
    } else {
      const radius = Size.coerce(value)
      if (!this._radius) {
        // First time, e.g. when reading from JSON...
        this._radius = radius.clone()
      } else {
        const ownRadius = this._radius as Size
        if (ownRadius.equals(radius)) {
          return
        }
        ownRadius.set(radius)
      }
      if (type === 'rectangle') {
        // Grow size accordingly
        this._size = this._size
          ? Size.max(this._size, radius.multiply(2))
          : radius.multiply(2)
      } else if (type === 'ellipse') {
        if (this._size) {
          this._size._set(radius.width * 2, radius.height * 2)
        } else {
          this._size = new Size(radius.width * 2, radius.height * 2)
        }
      }
    }
    this._changed(ChangeFlag.GEOMETRY)
  }

  isEmpty(): boolean {
    // A shape can never be "empty" in the sense that it always holds a
    // definition. This is required for Group#bounds to work correctly when
    // containing a Shape.
    return false
  }

  /**
   * Creates a new path item with same geometry as this shape item, and
   * inherits all settings from it, similar to {@link Item#clone()}.
   *
   * @option [options.insert=settings.insertItems] {Boolean} specifies
   *     whether the new path should be inserted into the scene graph. When set
   *     to `true`, it is inserted above the shape item
   *
   * @param [options] the options, or a boolean for `options.insert`
   * @return the newly created path item with the same geometry as this shape
   *     item
   * @see Path#toShape(options)
   */
  toPath(options?: InsertOptions): Path {
    const path = this._asPathItem()
    // Respect the setting of paper.settings.applyMatrix for new paths:
    if (getScope().settings.applyMatrix) {
      path.applyMatrix = true
    }
    if (shouldInsert(options)) {
      path.insertAbove(this)
    }
    return path
  }

  toShape(options?: InsertOptions): Shape {
    return this.clone(options)
  }

  _asPathItem(): Path {
    // The factories of Path take the same properties as the shape:
    const create = Path[this._type] as (props: object) => Path
    const path = create({
      center: new Point(),
      size: this._size,
      radius: this._radius,
      insert: false
    })
    // The created path inherits #applyMatrix from this Shape, hence it
    // will always be false, as required by Item#_asPathItem().
    path.copyAttributes(this)
    return path
  }

  _draw(
    ctx: CanvasRenderingContext2D,
    param: DrawParam,
    strokeMatrix?: Matrix | null
  ) {
    drawOutlined(this, ctx, param, strokeMatrix)
  }

  _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null) {
    const type = this._type
    const radius = this._radius
    if (!matrix && type === 'circle') {
      ctx.arc(0, 0, radius as number, 0, PI * 2, true)
      ctx.closePath()
    } else if (!matrix && type === 'rectangle' && (radius as Size).isZero()) {
      // Rectangles with no rounding
      const { width, height } = this._size
      ctx.rect(-width / 2, -height / 2, width, height)
    } else {
      // Round rectangles, ellipses, transformed circles:
      drawPathValues(ctx, this._getPathValues(null)[0], matrix)
    }
  }

  // Returns the outline of the shape as the values of a path, as SVG
  // converts it, see createRectangle() and createEllipse():
  _getPathValues(matrix: Matrix | null): PathValues[] {
    const { width, height } = this._size
    const radius = this._radius
    const segments =
      this._type === 'rectangle'
        ? createRectangle(
            new Rectangle(-width / 2, -height / 2, width, height),
            radius as Size
          )
        : createEllipse(
            new Point(),
            this._type === 'circle'
              ? new Size(radius as number)
              : (radius as Size)
          )
    return [
      {
        segments: matrix ? transformSegments(segments, matrix) : segments,
        closed: true
      }
    ]
  }

  _canComposite(): boolean {
    // A path with only a fill or a stroke can be directly blended, but if it
    // has both, it needs to be drawn into a separate canvas first.
    return !(this.hasFill() && this.hasStroke())
  }

  _getBounds(matrix: Matrix | null, options: BoundsOptions): Rectangle {
    // set() may transform the shape before it sets its size:
    const { width, height } = this._size ?? new Size()
    let rect = new Rectangle(-width / 2, -height / 2, width, height)
    const { stroke } = this._style._getPaint()
    // Inside strokes stay within the shape, outside strokes reach as far as
    // centred strokes of twice their width:
    const alignment = getStrokeAlignment(this)
    const strokeRadius = (
      options.stroke &&
      stroke &&
      alignment !== 'inside' &&
      stroke.width / (alignment === 'outside' ? 1 : 2)
    )
    // If we're getting the strokeBounds, include the stroke width before
    // or after transforming the rect, based on strokeScaling.
    if (matrix) {
      if (this._type === 'rectangle') {
        rect = matrix._transformBounds(rect)
      } else {
        // Use the exact bounds of the transformed ellipse, the unit circle
        // transformed by the matrix scaled to its radii:
        const [x, y] = Matrix._getCircleExtents(
          1,
          matrix.clone().scale(width / 2, height / 2)
        )
        rect = new Rectangle(matrix.tx - x, matrix.ty - y, x * 2, y * 2)
      }
    }
    return strokeRadius
      ? rect.expand(
          new Size(
            Matrix._getCircleExtents(
              strokeRadius,
              getStrokeMatrix(this, matrix, options)
            )
          ).multiply(2)
        )
      : rect
  }

  _contains(point: Point): boolean {
    if (this._type === 'rectangle') {
      const center = getCornerCenter(this, point)
      if (center) {
        const radius = this._radius as Size
        // Quarter-ellipse corner check, guarding degenerate 0-axis radii:
        const dx = radius.width ? (point.x - center.x) / radius.width : 0
        const dy = radius.height ? (point.y - center.y) / radius.height : 0
        return dx * dx + dy * dy <= 1
      }
      return super._contains(point)
    } else {
      const { width, height } = this._size
      if (!width || !height) return false
      const dx = point.x / width
      const dy = point.y / height
      return dx * dx + dy * dy <= 0.25
    }
  }

  _hitTestSelf(
    point: Point,
    options: HitTestOptions,
    viewMatrix?: Matrix | null,
    strokeMatrix?: Matrix | null
  ): HitResult | null {
    const stroke = options.stroke ? this._style._getPaint().stroke : null
    const hitStroke = !!stroke
    // Transparent fills are hit too, see hitTestPath():
    const hitFill = options.fill && !!this.fillColor
    // Analytic fill-only hit avoids allocating a Path:
    if (hitFill && !hitStroke && this._contains(point)) {
      return new HitResult('fill', this)
    }
    // Analytic hit-testing for circles with scaling strokes:
    if (this._type === 'circle') {
      const r = this._radius as number
      if (r <= 0) {
        return null
      }
      if (!strokeMatrix) {
        const tolerance = max(options.tolerance!, 0)
        // Aligned strokes as in hitTestPath(), on their side only:
        const alignment = hitStroke ? getStrokeAlignment(this) : 'center'
        const strokeRadius = stroke
          ? stroke.width / (alignment === 'center' ? 2 : 1)
          : hitFill && tolerance > 0
            ? 0
            : null
        const { x, y } = point
        const d = hypot(x, y)
        const isOnSide = (
          alignment === 'center' ||
          alignment === (d <= r ? 'inside' : 'outside')
        )
        if (strokeRadius !== null && isOnSide) {
          const pad = options._tolerancePadding!
          const nx = d ? x * r / d : r
          const ny = d ? y * r / d : 0
          const sx = pad.width + strokeRadius
          const sy = pad.height + strokeRadius
          const dx = (x - nx) / sx
          const dy = (y - ny) / sy
          if (dx * dx + dy * dy <= 1) {
            return hitStroke
              ? new HitResult('stroke', this, { point: new Point(nx, ny) })
              : new HitResult('fill', this)
          }
        }
        return hitFill && d <= r ? new HitResult('fill', this) : null
      }
    }
    if (!hitStroke && !hitFill) {
      return null
    }
    // Hit-test the shape as its path, see #toPath(), which measures strokes
    // and tolerance where they're drawn (#2334), but without its segments,
    // handles and curves, which shapes don't have. Only the point of the hit
    // is kept, as its location is on that path:
    const hit = this._asPathItem()._hitTestSelf(
      point,
      Object.assign(Object.create(options), {
        segments: false,
        handles: false,
        ends: false,
        curves: false,
        all: false
      }),
      viewMatrix,
      strokeMatrix
    ) as HitResult | null
    return hit
      ? new HitResult(hit.type, this, hit.point && { point: hit.point })
      : null
  }

  static {
    registerClasses({ Shape: this })
    Object.assign(this.prototype, {
      _canApplyMatrix: false,
      _canScaleStroke: true,
      _serializeFields: {
        ...Item.prototype._serializeFields,
        type: null,
        size: null,
        radius: null
      },
      // Set the geometry first, the type before the size and radius that
      // depend on it, and all of them before properties such as `bounds`:
      _prioritize: ['type', 'size', 'radius']
    })
  }
}

function createShape(
  type: ShapeType,
  point: PointLike,
  size: Size,
  radius: number | Size,
  props: object
): Shape {
  return new Shape({ ...props, type, size, radius }, point)
}

// Returns the center of the quarter corner ellipse of a rounded rectangle, if
// the point lies within its bounding box.
function getCornerCenter(shape: Shape, point: Point): Point | undefined {
  const radius = shape._radius as Size
  if (!radius.isZero()) {
    const hx = shape._size.width / 2
    const hy = shape._size.height / 2
    const rx = radius.width
    const ry = radius.height
    const { x, y } = point
    for (const [dx, dy] of cornerSigns) {
      // Calculate the bounding boxes of the four quarter ellipses that
      // define the rounded rectangle, and hit-test these.
      const cornerX = dx * hx
      const centerX = cornerX - dx * rx
      const cornerY = dy * hy
      const centerY = cornerY - dy * ry
      if (
        x >= min(cornerX, centerX) &&
        x <= max(cornerX, centerX) &&
        y >= min(cornerY, centerY) &&
        y <= max(cornerY, centerY)
      ) {
        return new Point(centerX, centerY)
      }
    }
  }
}
