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
  Change,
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
  equals,
  getScope,
  getStrokeMatrix,
  isPlainObject,
  isRectangle,
  paintItem,
  readEllipse,
  readRectangle,
  registerClasses
} from '../internal.ts'
import type { PointLike } from '../basic/Point.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { RectangleLike } from '../basic/Rectangle.ts'
import type { BoundsOptions } from './Item.ts'
import type { DrawParam } from './draw.ts'
import type { HitTestOptions } from './HitResult.ts'
import type { ItemProps } from './props.ts'
import type { RectangleProps } from '../path/shapes.ts'
import type { SegmentValues } from '../values/path.ts'

const { PI } = Math

// The types of shapes:
export type ShapeType = 'rectangle' | 'circle' | 'ellipse'

/**
 * The Shape item represents a rectangle, with optionally rounded corners, a
 * circle or an ellipse, described by its {@link #type}, {@link #size} and
 * {@link #radius} instead of by segments as a {@link Path} is. Use
 * {@link #toPath(insert)} to convert it to a path.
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
      this._changed(Change.GEOMETRY)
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
      this._changed(Change.GEOMETRY)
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
        if (type === 'rectangle') {
          // Grow size accordingly
          this._size.set(Size.max(this._size, radius.multiply(2)))
        } else if (type === 'ellipse') {
          this._size._set(radius.width * 2, radius.height * 2)
        }
      }
    }
    this._changed(Change.GEOMETRY)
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
   * @param [insert=true] specifies whether the new path should be inserted
   *     into the scene graph. When set to `true`, it is inserted above the
   *     shape item
   * @return the newly created path item with the same geometry as this shape
   *     item
   * @see Path#toShape(insert)
   */
  toPath(insert?: boolean): Path {
    const path = this._asPathItem()
    const { settings } = getScope()
    // Respect the setting of paper.settings.applyMatrix for new paths:
    if (settings.applyMatrix) {
      path.applyMatrix = true
    }
    if (insert ?? settings.insertItems) {
      path.insertAbove(this)
    }
    return path
  }

  toShape(insert?: boolean): Shape {
    return this.clone(insert)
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
    viewMatrix: Matrix,
    strokeMatrix?: Matrix | null
  ) {
    const style = this._style
    if (style.hasFill() || style.hasStroke()) {
      ctx.beginPath()
      this._drawGeometry(ctx, strokeMatrix ?? null)
      paintItem(this, ctx, param, viewMatrix, strokeMatrix)
    }
  }

  _drawGeometry(ctx: CanvasRenderingContext2D, matrix: Matrix | null) {
    const type = this._type
    const radius = this._radius
    const isCircle = type === 'circle'
    if (!matrix && isCircle) {
      ctx.arc(0, 0, radius as number, 0, PI * 2, true)
    } else {
      const { width, height } = this._size
      const size = isCircle
        ? new Size(radius as number)
        : (radius as Size)
      if (!matrix && type === 'rectangle' && size.isZero()) {
        // Rectangles with no rounding
        ctx.rect(-width / 2, -height / 2, width, height)
      } else {
        // Round rectangles, ellipses, transformed circles:
        drawSegments(
          ctx,
          type === 'rectangle'
            ? createRectangle(
                new Rectangle(-width / 2, -height / 2, width, height),
                size
              )
            : createEllipse(new Point(), size),
          matrix
        )
      }
    }
    ctx.closePath()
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
    const style = this._style
    const strokeRadius = (
      options.stroke &&
      style.hasStroke() &&
      style.strokeWidth / 2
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
      return center
        ? // If there's a quarter ellipse center, use the same check as for
          // ellipses below.
          point.subtract(center).divide(this._radius as Size).length <= 1
        : super._contains(point)
    } else {
      return point.divide(this._size).length <= 0.5
    }
  }

  _hitTestSelf(
    point: Point,
    options: HitTestOptions,
    viewMatrix?: Matrix | null,
    strokeMatrix?: Matrix | null
  ): HitResult | null {
    // Hit-test the shape as its path, see #toPath(), which measures strokes
    // and tolerance where they're drawn (#2334), but without its segments,
    // handles and curves, which shapes don't have:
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
    )
    return hit && new HitResult((hit as HitResult).type, this)
  }

  static {
    registerClasses({ Shape: this })
    Object.assign(this.prototype, {
      _applyMatrix: false,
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
    const halfSize = shape._size.divide(2)
    for (let q = 1; q <= 4; q++) {
      // Calculate the bounding boxes of the four quarter ellipses that
      // define the rounded rectangle, and hit-test these.
      // Setup `dir` to be in quadrant `q` (See Point#isInQuadrant()):
      const dir = new Point(q > 1 && q < 4 ? -1 : 1, q > 2 ? -1 : 1)
      const corner = dir.multiply(halfSize)
      const center = corner.subtract(dir.multiply(radius))
      const rect = new Rectangle(corner, center)
      if (rect.contains(point)) {
        return center
      }
    }
  }
}

// Draws the closed outline of the segments, transformed by the matrix if there
// is one:
function drawSegments(
  ctx: CanvasRenderingContext2D,
  segments: SegmentValues[],
  matrix?: Matrix | null
) {
  // prettier-ignore
  const coords = segments.flatMap(([[x, y], [inX, inY], [outX, outY]]) => [
    x + inX, y + inY, x, y, x + outX, y + outY
  ])
  matrix?.transform(coords, coords, coords.length / 2)
  const { length } = coords
  ctx.moveTo(coords[2], coords[3])
  for (let i = 0; i < length; i += 6) {
    const j = (i + 6) % length
    // Straight sides are lines, as paths draw them:
    const isStraight = (
      coords[i + 4] === coords[i + 2] &&
      coords[i + 5] === coords[i + 3] &&
      coords[j] === coords[j + 2] &&
      coords[j + 1] === coords[j + 3]
    )
    if (isStraight) {
      ctx.lineTo(coords[j + 2], coords[j + 3])
    } else {
      // prettier-ignore
      ctx.bezierCurveTo(
        coords[i + 4], coords[i + 5],
        coords[j], coords[j + 1],
        coords[j + 2], coords[j + 3]
      )
    }
  }
}
