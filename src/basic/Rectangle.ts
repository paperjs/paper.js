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

import { ItemSelection } from '../constants.ts'
import { inject, isPlainObject } from '../util/object.ts'
import { Formatter } from '../util/Formatter.ts'
import { Base } from '../core/Base.ts'
import { registerClasses } from '../core/serialization.ts'
import { LinkedPoint, Point } from './Point.ts'
import { LinkedSize, Size } from './Size.ts'
import type { PointLike } from './Point.ts'
import type { SizeLike } from './Size.ts'

/**
 * What a rectangle can be passed as, where a function takes one.
 */
export type RectangleLike =
  | Rectangle
  | number[]
  | { x: number; y: number; width: number; height: number }
  | { point: PointLike; size: SizeLike }
  | { from: PointLike; to: PointLike }
  // Any other combination of the rectangle's properties, e.g.
  // `{ center, size }`:
  | { [key: string]: number | PointLike | SizeLike }

// Where the corners and the centers of the sides lie between the left and the
// right side and the top and the bottom, as fractions of the width and height:
export const corners = {
  topLeft: [0, 0],
  topRight: [1, 0],
  bottomLeft: [0, 1],
  bottomRight: [1, 1],
  leftCenter: [0, 0.5],
  topCenter: [0.5, 0],
  rightCenter: [1, 0.5],
  bottomCenter: [0.5, 1]
}

/**
 * A Rectangle specifies an area that is enclosed by its top-left point (x,
 * y), its width, and its height. It should not be confused with a rectangular
 * path, it is not an item.
 *
 * Wherever a rectangle is the only argument of a function, it can also be
 * passed in any of the forms that the {@link Rectangle()} constructors take,
 * e.g. `rect.unite(0, 0, 10, 10)`.
 */
export class Rectangle extends Base {
  /**
   * The x position of the rectangle.
   */
  declare x: number

  /**
   * The y position of the rectangle.
   */
  declare y: number

  /**
   * The width of the rectangle.
   */
  declare width: number

  /**
   * The height of the rectangle.
   */
  declare height: number

  /**
   * Creates a Rectangle object.
   *
   * @param point the top-left point of the rectangle
   * @param size the size of the rectangle
   */
  constructor(point: PointLike, size: SizeLike)
  /**
   * Creates a Rectangle object.
   *
   * @param object an object containing properties to be set on the
   * rectangle
   *
   * @example // Create a rectangle between {x: 20, y: 20} and {x: 80, y:80}
   * var rectangle = new Rectangle({
   *     point: [20, 20],
   *     size: [60, 60]
   * });
   *
   * @example // Create a rectangle between {x: 20, y: 20} and {x: 80, y:80}
   * var rectangle = new Rectangle({
   *     from: [20, 20],
   *     to: [80, 80]
   * });
   */
  constructor(object: Exclude<RectangleLike, Rectangle | number[]>)
  /**
   * Creates a rectangle object.
   *
   * @param x the left coordinate
   * @param y the top coordinate
   * @param width
   * @param height
   */
  constructor(x: number, y: number, width: number, height: number)
  /**
   * Creates a rectangle object from the passed points. These do not
   * necessarily need to be the top left and bottom right corners, the
   * constructor figures out how to fit a rectangle between them.
   *
   * @param from the first point defining the rectangle
   * @param to the second point defining the rectangle
   */
  constructor(from: PointLike, to: PointLike)
  /**
   * Creates a new rectangle object from the passed rectangle object.
   *
   * @param rectangle
   */
  constructor(rectangle?: Rectangle)
  // Any of the forms above, as Rectangle.from() reads them, for the types
  // only:
  constructor(
    rect: RectangleLike | PointLike | number,
    y?: PointLike | SizeLike | number,
    width?: number,
    height?: number
  )
  constructor(
    x?: RectangleLike | PointLike | number,
    y?: PointLike | SizeLike | number,
    width?: number,
    height?: number
  ) {
    super()
    this.set(x, y, width, height)
  }

  /**
   * Sets the rectangle to the passed values. Note that any sequence of
   * parameters that is supported by the various {@link Rectangle()}
   * constructors also work for calls of `set()`.
   *
   * @param rect the rectangle, its point or `from`, or its x-coordinate
   * @param y its size, `to` or y-coordinate
   * @param width its width, with numbers as the first arguments
   * @param height its height, with numbers as the first arguments
   */
  set(
    rect?: RectangleLike | PointLike | number,
    y?: PointLike | SizeLike | number,
    width?: number,
    height?: number
  ): this {
    if (typeof rect === 'number') {
      // new Rectangle(x, y, width, height)
      this._set(rect, y as number, width!, height!)
    } else if (rect === undefined || rect === null) {
      // new Rectangle(), new Rectangle(null)
      this._set(0, 0, 0, 0)
    } else if (y !== undefined) {
      // Look at the next value to see whether it's a size or a point.
      const next: any = y
      if (next && next.x !== undefined) {
        // new Rectangle(from, to)
        this.#setFromTo(rect as PointLike, next)
      } else {
        // new Rectangle(point, size)
        const point = Point.from(rect as PointLike)
        const size = Size.from(next)
        this._set(point.x, point.y, size.width, size.height)
      }
    } else {
      // This can either be an array, or an object literal.
      const obj: any = rect
      if (Array.isArray(obj)) {
        this._set(obj[0], obj[1], obj[2], obj[3])
      } else if (
        obj instanceof Rectangle || (
          obj.x !== undefined &&
          obj.y !== undefined &&
          obj.width !== undefined &&
          obj.height !== undefined
        )
      ) {
        // Another rectangle, or an object with all of its fields:
        this._set(obj.x, obj.y, obj.width, obj.height)
      } else if (obj.from !== undefined || obj.to !== undefined) {
        // new Rectangle({ from, to }), with a size of 0 without `to`
        this.#setFromTo(obj.from, obj.to ?? obj.from)
      } else {
        // An object that describes the rectangle through any of its
        // properties, such as `{ x, y, width, height }`, a size, or
        // `{ right: 100, width: 50 }`:
        this._set(...readObject(obj))
      }
    }
    return this
  }

  #setFromTo(arg0: PointLike, arg1: PointLike) {
    let { x, y } = Point.from(arg0)
    const to = Point.from(arg1)
    let width = to.x - x
    let height = to.y - y
    // Check if horizontal or vertical order needs to be reversed.
    if (width < 0) {
      x = to.x
      width = -width
    }
    if (height < 0) {
      y = to.y
      height = -height
    }
    this._set(x, y, width, height)
  }

  // See Point#_set() for an explanation of _set():
  _set(x: number, y: number, width: number, height: number): this {
    this.x = x
    this.y = y
    this.width = width
    this.height = height
    return this
  }

  /**
   * Returns a copy of the rectangle.
   */
  clone(): Rectangle {
    return new Rectangle(this.x, this.y, this.width, this.height)
  }

  /**
   * Checks whether the coordinates and size of the rectangle are equal to
   * that of the supplied rectangle.
   *
   * @param rect
   * @return {@true if the rectangles are equal}
   */
  equals(rect: RectangleLike | null | undefined): boolean
  equals(rect: any): boolean {
    const other =
      isPlainObject(rect) || Array.isArray(rect)
        ? Rectangle.from(rect)
        : rect
    return (
      other === this || (
        other &&
        this.x === other.x &&
        this.y === other.y &&
        this.width === other.width &&
        this.height === other.height
      ) ||
      false
    )
  }

  /**
   * @return a string representation of this rectangle
   */
  toString(): string {
    const { instance } = Formatter
    return (
      `{ x: ${instance.number(this.x)}, y: ${instance.number(this.y)}, ` +
      `width: ${instance.number(this.width)}, ` +
      `height: ${instance.number(this.height)} }`
    )
  }

  _serialize(options: { formatter: Formatter }): number[] {
    const { formatter } = options
    // See Point#_serialize()
    return [
      formatter.number(this.x),
      formatter.number(this.y),
      formatter.number(this.width),
      formatter.number(this.height)
    ]
  }

  /**
   * The rectangle's position and size as an array,
   * `[x, y, width, height]`, as {@link Matrix#values} gives those of a
   * matrix.
   */
  get values(): number[] {
    return [this.x, this.y, this.width, this.height]
  }

  /**
   * The top-left point of the rectangle. Setting it moves the whole
   * rectangle, unlike {@link #topLeft}.
   */
  get point(): Point {
    return new LinkedPoint(this.x, this.y, this, 'point')
  }

  set point(point: PointLike) {
    const { x, y } = Point.from(point)
    this.x = x
    this.y = y
  }

  /**
   * The size of the rectangle
   */
  get size(): Size {
    return new LinkedSize(this.width, this.height, this, 'size')
  }

  set size(size: SizeLike) {
    const { width, height } = Size.from(size)
    this.width = width
    this.height = height
  }

  /**
   * {@grouptitle Side Positions}
   *
   * The position of the left hand side of the rectangle. Note that this
   * doesn't move the whole rectangle; the right hand side stays where it was.
   */
  get left(): number {
    return this.x
  }

  set left(left: number) {
    setSide(this, 'x', 'width', 0, left)
  }

  /**
   * The top coordinate of the rectangle. Note that this doesn't move the
   * whole rectangle: the bottom won't move.
   */
  get top(): number {
    return this.y
  }

  set top(top: number) {
    setSide(this, 'y', 'height', 0, top)
  }

  /**
   * The position of the right hand side of the rectangle. Note that this
   * doesn't move the whole rectangle; the left hand side stays where it was.
   */
  get right(): number {
    return this.x + this.width
  }

  set right(right: number) {
    setSide(this, 'x', 'width', 1, right)
  }

  /**
   * The bottom coordinate of the rectangle. Note that this doesn't move the
   * whole rectangle: the top won't move.
   */
  get bottom(): number {
    return this.y + this.height
  }

  set bottom(bottom: number) {
    setSide(this, 'y', 'height', 1, bottom)
  }

  /**
   * {@grouptitle Corner and Center Point Positions}
   *
   * The center point of the rectangle. Setting it moves the whole rectangle.
   */
  get center(): Point {
    return new LinkedPoint(
      this.x + this.width / 2,
      this.y + this.height / 2,
      this,
      'center'
    )
  }

  set center(point: PointLike) {
    const { x, y } = Point.from(point)
    setSide(this, 'x', 'width', 0.5, x)
    setSide(this, 'y', 'height', 0.5, y)
  }

  /**
   * The area of the rectangle.
   */
  get area(): number {
    return this.width * this.height
  }

  /**
   * @return {@true if the rectangle is empty}
   */
  isEmpty(): boolean {
    return this.width === 0 || this.height === 0
  }

  /**
   * {@grouptitle Geometric Tests}
   *
   * Tests if the specified point is inside the boundary of the rectangle.
   *
   * @param point the specified point
   * @return {@true if the point is inside the rectangle's boundary}
   *
   * @example {@paperscript}
   * // Checking whether the mouse position falls within the bounding
   * // rectangle of an item:
   *
   * // Create a circle shaped path at {x: 80, y: 50}
   * // with a radius of 30.
   * var circle = Path.circle(new Point(80, 50), 30);
   * circle.fillColor = 'red';
   *
   * function onMouseMove(event) {
   *     // Check whether the mouse position intersects with the
   *     // bounding box of the item:
   *     if (circle.bounds.contains(event.point)) {
   *         // If it intersects, fill it with green:
   *         circle.fillColor = 'green';
   *     } else {
   *         // If it doesn't intersect, fill it with red:
   *         circle.fillColor = 'red';
   *     }
   * }
   */
  contains(point: PointLike | number, y?: number): boolean
  /**
   * Tests if the interior of the rectangle entirely contains the specified
   * rectangle.
   *
   * @param rect the specified rectangle
   * @return {@true if the rectangle entirely contains the specified
   * rectangle}
   *
   * @example {@paperscript}
   * // Checking whether the bounding box of one item is contained within
   * // that of another item:
   *
   * // All newly created paths will inherit these styles:
   * project.currentStyle = {
   *     fillColor: 'green',
   *     strokeColor: 'black'
   * };
   *
   * // Create a circle shaped path at {x: 80, y: 50}
   * // with a radius of 45.
   * var largeCircle = Path.circle(new Point(80, 50), 45);
   *
   * // Create a smaller circle shaped path in the same position
   * // with a radius of 30.
   * var circle = Path.circle(new Point(80, 50), 30);
   *
   * function onMouseMove(event) {
   *     // Move the circle to the position of the mouse:
   *     circle.position = event.point;
   *
   *     // Check whether the bounding box of the smaller circle
   *     // is contained within the bounding box of the larger item:
   *     if (largeCircle.bounds.contains(circle.bounds)) {
   *         // If it does, fill it with green:
   *         circle.fillColor = 'green';
   *         largeCircle.fillColor = 'green';
   *     } else {
   *         // If doesn't, fill it with red:
   *         circle.fillColor = 'red';
   *         largeCircle.fillColor = 'red';
   *     }
   * }
   */
  contains(
    rect: RectangleLike | number,
    y?: number,
    width?: number,
    height?: number
  ): boolean
  contains(
    arg: RectangleLike | PointLike | number,
    y?: number,
    width?: number,
    height?: number
  ): boolean {
    // Detect rectangles either by checking for 'width' on the passed object
    // or by looking at the amount of values passed, as numbers or an array:
    const obj: any = arg
    return (
      obj?.width !== undefined ||
      Array.isArray(obj) && obj.length === 4 ||
      width !== undefined
    )
      ? this.#containsRectangle(Rectangle.from(arg, y, width, height))
      : this._containsPoint(Point.from(arg as PointLike, y))
  }

  _containsPoint(point: Point): boolean {
    const { x, y } = point
    return (
      x >= this.x &&
      y >= this.y &&
      x <= this.x + this.width &&
      y <= this.y + this.height
    )
  }

  #containsRectangle(rect: Rectangle): boolean {
    const { x, y } = rect
    return (
      x >= this.x &&
      y >= this.y &&
      x + rect.width <= this.x + this.width &&
      y + rect.height <= this.y + this.height
    )
  }

  /**
   * Tests if the interior of this rectangle intersects the interior of
   * another rectangle. Rectangles just touching each other are considered as
   * non-intersecting, except if a `epsilon` value is specified by which this
   * rectangle's dimensions are increased before comparing.
   *
   * @param rect the specified rectangle
   * @param epsilon the epsilon against which to compare the
   *     rectangle's dimensions
   * @return {@true if the rectangle and the specified rectangle
   *     intersect each other}
   *
   * @example {@paperscript}
   * // Checking whether the bounding box of one item intersects with
   * // that of another item:
   *
   * // All newly created paths will inherit these styles:
   * project.currentStyle = {
   *     fillColor: 'green',
   *     strokeColor: 'black'
   * };
   *
   * // Create a circle shaped path at {x: 80, y: 50}
   * // with a radius of 45.
   * var largeCircle = Path.circle(new Point(80, 50), 45);
   *
   * // Create a smaller circle shaped path in the same position
   * // with a radius of 30.
   * var circle = Path.circle(new Point(80, 50), 30);
   *
   * function onMouseMove(event) {
   *     // Move the circle to the position of the mouse:
   *     circle.position = event.point;
   *
   *     // Check whether the bounding box of the two circle
   *     // shaped paths intersect:
   *     if (largeCircle.bounds.intersects(circle.bounds)) {
   *         // If it does, fill it with green:
   *         circle.fillColor = 'green';
   *         largeCircle.fillColor = 'green';
   *     } else {
   *         // If doesn't, fill it with red:
   *         circle.fillColor = 'red';
   *         largeCircle.fillColor = 'red';
   *     }
   * }
   */
  intersects(rect: RectangleLike, epsilon = 0): boolean {
    const other = Rectangle.from(rect)
    return (
      other.x + other.width > this.x - epsilon &&
      other.y + other.height > this.y - epsilon &&
      other.x < this.x + this.width + epsilon &&
      other.y < this.y + this.height + epsilon
    )
  }

  /**
   * {@grouptitle Boolean Operations}
   *
   * Returns a new rectangle representing the intersection of this rectangle
   * with the specified rectangle.
   *
   * @param rect the rectangle to be intersected with this
   * rectangle
   * @return the largest rectangle contained in both the specified
   * rectangle and in this rectangle
   *
   * @example {@paperscript}
   * // Intersecting two rectangles and visualizing the result using rectangle
   * // shaped paths:
   *
   * // Create two rectangles that overlap each other
   * var size = new Size(50, 50);
   * var rectangle1 = new Rectangle(new Point(25, 15), size);
   * var rectangle2 = new Rectangle(new Point(50, 40), size);
   *
   * // The rectangle that represents the intersection of the
   * // two rectangles:
   * var intersected = rectangle1.intersect(rectangle2);
   *
   * // To visualize the intersecting of the rectangles, we will
   * // create rectangle shaped paths using Path.rectangle()
   * // constructor.
   *
   * // Have all newly created paths inherit a black stroke:
   * project.currentStyle.strokeColor = 'black';
   *
   * // Create two rectangle shaped paths using the abstract rectangles
   * // we created before:
   * Path.rectangle(rectangle1);
   * Path.rectangle(rectangle2);
   *
   * // Create a path that represents the intersected rectangle,
   * // and fill it with red:
   * var intersectionPath = Path.rectangle(intersected);
   * intersectionPath.fillColor = 'red';
   */
  intersect(
    rect: RectangleLike | PointLike | number,
    y?: PointLike | SizeLike | number,
    width?: number,
    height?: number
  ): Rectangle {
    const other = Rectangle.from(rect, y, width, height)
    const x1 = Math.max(this.x, other.x)
    const y1 = Math.max(this.y, other.y)
    const x2 = Math.min(this.x + this.width, other.x + other.width)
    const y2 = Math.min(this.y + this.height, other.y + other.height)
    return new Rectangle(x1, y1, x2 - x1, y2 - y1)
  }

  /**
   * Returns a new rectangle representing the union of this rectangle with the
   * specified rectangle.
   *
   * @param rect the rectangle to be combined with this rectangle
   * @return the smallest rectangle containing both the specified
   * rectangle and this rectangle
   */
  unite(
    rect: RectangleLike | PointLike | number,
    y?: PointLike | SizeLike | number,
    width?: number,
    height?: number
  ): Rectangle {
    const other = Rectangle.from(rect, y, width, height)
    const x1 = Math.min(this.x, other.x)
    const y1 = Math.min(this.y, other.y)
    const x2 = Math.max(this.x + this.width, other.x + other.width)
    const y2 = Math.max(this.y + this.height, other.y + other.height)
    return new Rectangle(x1, y1, x2 - x1, y2 - y1)
  }

  /**
   * Adds a point to this rectangle. The resulting rectangle is the smallest
   * rectangle that contains both the original rectangle and the specified
   * point.
   *
   * After adding a point, a call to {@link #contains(point)} with the added
   * point as an argument does not necessarily return `true`. The {@link
   * Rectangle#contains(point)} method does not return `true` for points on
   * the right or bottom edges of a rectangle. Therefore, if the added point
   * falls on the left or bottom edge of the enlarged rectangle, {@link
   * Rectangle#contains(point)} returns `false` for that point.
   *
   * @param point
   * @return the smallest rectangle that contains both the
   * original rectangle and the specified point
   */
  include(point: PointLike | number, y?: number): Rectangle {
    const other = Point.from(point, y)
    const x1 = Math.min(this.x, other.x)
    const y1 = Math.min(this.y, other.y)
    const x2 = Math.max(this.x + this.width, other.x)
    const y2 = Math.max(this.y + this.height, other.y)
    return new Rectangle(x1, y1, x2 - x1, y2 - y1)
  }

  /**
   * Returns a new rectangle expanded by the specified amount in horizontal
   * and vertical directions.
   *
   * @param amount the amount to expand the rectangle in
   * both directions
   * @return the expanded rectangle
   */
  expand(amount: SizeLike | number): Rectangle
  /**
   * Returns a new rectangle expanded by the specified amounts in horizontal
   * and vertical directions.
   *
   * @param hor the amount to expand the rectangle in horizontal
   * direction
   * @param ver the amount to expand the rectangle in vertical
   * direction
   * @return the expanded rectangle
   */
  expand(hor: number, ver: number): Rectangle
  expand(amount: SizeLike | number, ver?: number): Rectangle {
    const { width, height } = Size.coerce(amount, ver)
    return new Rectangle(
      this.x - width / 2,
      this.y - height / 2,
      this.width + width,
      this.height + height
    )
  }

  /**
   * Returns a new rectangle scaled by the specified factor from its center,
   * or from the given center point.
   *
   * @param scale the scale factor
   * @param center
   * @return the scaled rectangle
   */
  scale(scale: PointLike | number, center?: PointLike): Rectangle
  /**
   * Returns a new rectangle scaled in horizontal direction by the specified
   * `hor` factor and in vertical direction by the specified `ver` factor
   * from its center, or from the given center point.
   *
   * @param hor the horizontal scale factor
   * @param ver the vertical scale factor
   * @param center
   * @return the scaled rectangle
   */
  scale(hor: number, ver: number, center?: PointLike): Rectangle
  scale(
    arg0: PointLike | number,
    arg1?: PointLike | number,
    arg2?: PointLike
  ): Rectangle {
    const hasVer = typeof arg1 === 'number'
    const { x: sx, y: sy } = Point.coerce(arg0, hasVer ? arg1 : undefined)
    const center = (hasVer ? arg2 : arg1) ?? this.center
    const { x: cx, y: cy } = Point.from(center)
    const { left, top, right, bottom } = this
    // Scale the corners from the center, which also normalizes the
    // rectangle for negative amounts:
    return new Rectangle(
      new Point((left - cx) * sx + cx, (top - cy) * sy + cy),
      new Point((right - cx) * sx + cx, (bottom - cy) * sy + cy)
    )
  }

  /**
   * Returns the passed rectangle if it is one already, or else a new
   * rectangle created from the passed values, as {@link Rectangle()} reads
   * them.
   *
   * @param rect
   * @param y
   * @param width
   * @param height
   */
  static from(
    rect: RectangleLike | PointLike | number,
    y?: PointLike | SizeLike | number,
    width?: number,
    height?: number
  ): Rectangle {
    return rect instanceof Rectangle
      ? rect
      : new Rectangle(rect, y, width, height)
  }

  /**
   * The top-left point of the rectangle. Note that this doesn't move the
   * whole rectangle; the bottom-right corner stays where it was.
   */
  get topLeft(): Point {
    return this.#getCorner('topLeft')
  }

  set topLeft(point: PointLike) {
    this.#setCorner('topLeft', point)
  }

  /**
   * The top-right point of the rectangle. Note that this doesn't move the
   * whole rectangle; the bottom-left corner stays where it was.
   */
  get topRight(): Point {
    return this.#getCorner('topRight')
  }

  set topRight(point: PointLike) {
    this.#setCorner('topRight', point)
  }

  /**
   * The bottom-left point of the rectangle. Note that this doesn't move the
   * whole rectangle; the top-right corner stays where it was.
   */
  get bottomLeft(): Point {
    return this.#getCorner('bottomLeft')
  }

  set bottomLeft(point: PointLike) {
    this.#setCorner('bottomLeft', point)
  }

  /**
   * The bottom-right point of the rectangle. Note that this doesn't move the
   * whole rectangle; the top-left corner stays where it was.
   */
  get bottomRight(): Point {
    return this.#getCorner('bottomRight')
  }

  set bottomRight(point: PointLike) {
    this.#setCorner('bottomRight', point)
  }

  /**
   * The left-center point of the rectangle. Setting it moves the left hand
   * side while the right hand side stays where it was, and moves the whole
   * rectangle vertically.
   */
  get leftCenter(): Point {
    return this.#getCorner('leftCenter')
  }

  set leftCenter(point: PointLike) {
    this.#setCorner('leftCenter', point)
  }

  /**
   * The top-center point of the rectangle. Setting it moves the top while
   * the bottom stays where it was, and moves the whole rectangle
   * horizontally.
   */
  get topCenter(): Point {
    return this.#getCorner('topCenter')
  }

  set topCenter(point: PointLike) {
    this.#setCorner('topCenter', point)
  }

  /**
   * The right-center point of the rectangle. Setting it moves the right
   * hand side while the left hand side stays where it was, and moves the
   * whole rectangle vertically.
   */
  get rightCenter(): Point {
    return this.#getCorner('rightCenter')
  }

  set rightCenter(point: PointLike) {
    this.#setCorner('rightCenter', point)
  }

  /**
   * The bottom-center point of the rectangle. Setting it moves the bottom
   * while the top stays where it was, and moves the whole rectangle
   * horizontally.
   */
  get bottomCenter(): Point {
    return this.#getCorner('bottomCenter')
  }

  set bottomCenter(point: PointLike) {
    this.#setCorner('bottomCenter', point)
  }

  // The corners and the centers of the sides lie between the sides:
  #getCorner(key: keyof typeof corners): Point {
    const [fx, fy] = corners[key]
    return new LinkedPoint(
      this.x + this.width * fx,
      this.y + this.height * fy,
      this,
      key
    )
  }

  #setCorner(key: keyof typeof corners, point: PointLike) {
    const [fx, fy] = corners[key]
    const { x, y } = Point.from(point)
    setSide(this, 'x', 'width', fx, x)
    setSide(this, 'y', 'height', fy, y)
  }

  static {
    registerClasses({ Rectangle: this })
  }
}

// The member that only the rectangles of Item#bounds and Item#strokeBounds
// have, see LinkedRectangle:
export interface Rectangle {
  /**
   * {@grouptitle Item Bounds}
   *
   * Specifies whether an item's bounds are to appear as selected.
   *
   * Paper.js draws the bounds of items with selected bounds on top of
   * your project. This is very useful when debugging.
   *
   * This property is only available on the rectangles returned by
   * {@link Item#bounds} and {@link Item#strokeBounds}, which are
   * selected independently of each other, each showing its own
   * bounds. Rectangles returned by other getters such as {@link
   * Item#handleBounds} don't have it.
   *
   * @default false
   *
   * @example {@paperscript}
   * var path = Path.circle({
   *     center: [80, 50],
   *     radius: 40,
   *     selected: true
   * });
   *
   * path.bounds.selected = true;
   */
  selected: boolean
}

/**
 * An internal version of Rectangle that notifies its owner of each change
 * through setting itself again on the property that produced it.
 *
 * @private
 * @internal
 */
export class LinkedRectangle extends Rectangle {
  #x: number
  #y: number
  #width: number
  #height: number
  #owner: any
  #key: string

  constructor(
    x: number, y: number,
    width: number, height: number,
    owner: any, key: string
  ) {
    super()
    this.#x = x
    this.#y = y
    this.#width = width
    this.#height = height
    this.#owner = owner
    this.#key = key
  }

  // See Point#_set() for an explanation of _set():
  _set(x: number, y: number, width: number, height: number): this {
    // Rectangle's constructor calls this before the private fields exist:
    if (#owner in this) {
      this.#x = x
      this.#y = y
      this.#width = width
      this.#height = height
      this.#owner[this.#key] = this
    }
    return this
  }

  // @ts-expect-error: Rectangle declares x as a field, LinkedRectangle reads #x
  get x(): number {
    return this.#x
  }

  set x(x: number) {
    this.#x = x
    this.#owner[this.#key] = this
  }

  // @ts-expect-error: See x
  get y(): number {
    return this.#y
  }

  set y(y: number) {
    this.#y = y
    this.#owner[this.#key] = this
  }

  // @ts-expect-error: See x
  get width(): number {
    return this.#width
  }

  set width(width: number) {
    this.#width = width
    this.#owner[this.#key] = this
  }

  // @ts-expect-error: See x
  get height(): number {
    return this.#height
  }

  set height(height: number) {
    this.#height = height
    this.#owner[this.#key] = this
  }

  get selected(): boolean {
    return !!(this.#owner._selection & this.#getSelection())
  }

  set selected(selected: boolean) {
    const owner = this.#owner
    if (owner._changeSelection) {
      owner._changeSelection(this.#getSelection(), selected)
    }
  }

  #getSelection(): number {
    return this.#key === 'strokeBounds'
      ? ItemSelection.STROKE_BOUNDS
      : ItemSelection.BOUNDS
  }

  static {
    // Have the properties derived from x, y, width and height change a plain
    // copy, so the owner is notified only once per change:
    const keys = [
      'point',
      'size',
      'center',
      'left',
      'top',
      'right',
      'bottom',
      ...Object.keys(corners)
    ]
    for (const key of keys) {
      // The keys above are all accessors:
      const get = Object.getOwnPropertyDescriptor(
        Rectangle.prototype,
        key
      )!.get!
      inject(this.prototype, {
        get [key]() {
          return get.call(this)
        },
        set [key](value: unknown) {
          const rect = this.clone()
          Reflect.set(rect, key, value)
          this._set(rect.x, rect.y, rect.width, rect.height)
        }
      })
    }
  }
}

// Moves the side of the rectangle that lies at the fraction of its width or
// height, keeping the opposite side, or the whole rectangle at its center:
function setSide(
  rect: Rectangle,
  key: 'x' | 'y',
  size: 'width' | 'height',
  fraction: number,
  value: number
) {
  if (fraction === 0.5) {
    rect[key] = value - rect[size] / 2
  } else if (fraction === 1) {
    rect[size] = value - rect[key]
  } else {
    rect[size] -= value - rect[key]
    rect[key] = value
  }
}

// The points that objects can describe rectangles with, and where they lie:
const pointKeys = Object.entries({
  point: [0, 0],
  center: [0.5, 0.5],
  ...corners
}).map(([key, [fx, fy]]) => [key, fx, fy] as const)

// Reads an object that describes a rectangle through any of its properties,
// in any order: per axis, two of its start, center, end and length do.
function readObject(obj: any): [number, number, number, number] {
  // The values at the start, center and end of each axis:
  const xs = [obj.x ?? obj.left, undefined, obj.right]
  const ys = [obj.y ?? obj.top, undefined, obj.bottom]
  for (const [key, fx, fy] of pointKeys) {
    if (obj[key] !== undefined) {
      const { x, y } = Point.from(obj[key])
      xs[fx * 2] ??= x
      ys[fy * 2] ??= y
    }
  }
  const size = obj.size !== undefined ? Size.from(obj.size) : null
  const [x, width] = readAxis(xs, obj.width ?? size?.width)
  const [y, height] = readAxis(ys, obj.height ?? size?.height)
  return [x, y, width, height]
}

// Returns the start and length of an axis from two of its start, center, end
// and length:
function readAxis(
  [start, center, end]: number[],
  length?: number
): [number, number] {
  length ??=
    end !== undefined
      ? start !== undefined
        ? end - start
        : center !== undefined
          ? (end - center) * 2
          : 0
      : center !== undefined && start !== undefined
        ? (center - start) * 2
        : 0
  start ??=
    end !== undefined
      ? end - length
      : center !== undefined
        ? center - length / 2
        : 0
  return [start, length]
}

/**
 * Tells whether the first of several arguments describes a rectangle, rather
 * than the point of (point, size) or (from, to): an array of four values, or
 * an object with both `x` and `width`.
 *
 * @private
 */
export function isRectangle(value: any): boolean {
  return Array.isArray(value)
    ? value.length === 4
    : value.x !== undefined && value.width !== undefined
}

/**
 * Reads the rectangle that a named object describes, through its `rectangle`
 * or through any of the rectangle's properties, and returns it with the
 * object's other properties, for set(), as the Path and Shape factories use it.
 *
 * @private
 */
export function readRectangle(
  object: Record<string, any>
): [Rectangle, Record<string, any>] {
  const { rectangle, ...rest } = object
  if (rectangle) {
    return [Rectangle.from(rectangle), rest]
  } else {
    // Tell the rectangle's properties by the ones a rectangle has, plus the
    // `from` and `to` that its constructor takes:
    const supported = new Rectangle()
    const values: Record<string, any> = {}
    const props: Record<string, any> = {}
    for (const [key, value] of Object.entries(rest)) {
      if (key in supported || key === 'from' || key === 'to') {
        values[key] = value
      } else {
        props[key] = value
      }
    }
    return [new Rectangle(values), props]
  }
}

/**
 * Reads the center and radius of an ellipse from a named object, either from
 * its `center` and `radius`, or from the rectangle that it describes, see
 * readRectangle(), and returns them with the object's other properties, for
 * set(), as the Path and Shape factories use it.
 *
 * @private
 */
export function readEllipse(object: Record<string, any>): {
  center: Point
  radius: Size
  props: Record<string, any>
} {
  if (object.radius != null) {
    const { center, radius, ...props } = object
    return { center: Point.from(center), radius: Size.from(radius), props }
  } else {
    const [rect, props] = readRectangle(object)
    return {
      center: rect.center.clone(),
      radius: rect.size.divide(2),
      props
    }
  }
}
