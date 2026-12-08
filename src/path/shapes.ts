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
  Item,
  KAPPA,
  Line,
  Path,
  Point,
  Rectangle,
  Segment,
  Shape,
  Size,
  createEllipse,
  createRectangle,
  getScope,
  isPlainObject,
  isZero
} from '../internal.ts'
import type { ItemProps, Props } from '../item/props.ts'
import type { PointLike } from '../basic/Point.ts'
import type { RectangleLike } from '../basic/Rectangle.ts'
import type { SizeLike } from '../basic/Size.ts'

// The properties of the named forms besides their geometry, set on the path:
export type PathProps = ItemProps<Path>

// The geometry of the named forms of rectangles and ellipses: a rectangle,
// or the properties that describe one, and the radius of rounded corners or
// of the ellipse:
export type RectangleProps = Props<Rectangle> & {
  rectangle?: RectangleLike
  from?: PointLike
  to?: PointLike
  radius?: SizeLike | number
}

export function createLinePath(...args: any[]): Path {
  const { from, to, ...props } = getNamedArguments(args, ['from', 'to'])
  return createPath([new Segment(from), new Segment(to)], false, props)
}

export function createCirclePath(...args: any[]): Path {
  const { center, radius, ...props } = getNamedArguments(args, [
    'center',
    'radius'
  ])
  return createEllipsePath({ center, radius: Size.coerce(radius), ...props })
}

export function createRectanglePath(arg0: any, arg1?: any): Path {
  // The named form, or a rectangle followed by the corner radius, or the
  // point and the size, or the two points that describe it:
  const { radius: corner, ...object } =
    arg1 === undefined
      ? isPlainObject(arg0)
        ? arg0
        : { rectangle: arg0 }
      : isRectangle(arg0)
        ? { rectangle: arg0, radius: arg1 }
        : { rectangle: new Rectangle(arg0, arg1) }
  const [rect, props] = readRectangle(object)
  const radius = corner ? Size.coerce(corner) : new Size()
  const segments = createRectangle(rect, radius).map(
    segment => new Segment(...segment)
  )
  return createPath(segments, true, props)
}

export function createEllipsePath(rectangle: any): Path {
  const object = isPlainObject(rectangle) ? rectangle : { rectangle }
  // Placed by its center and radius, or by the rectangle around it:
  const { center, radius, props } = readEllipse(object)
  const segments = createEllipse(center, radius).map(
    segment => new Segment(...segment)
  )
  return createPath(segments, true, props)
}

export function createArcPath(...args: any[]): Path {
  const { from, through, to, ...props } = getNamedArguments(args, [
    'from',
    'through',
    'to'
  ])
  // Draw the arc on a temporary path, and create the result from its
  // segments like all the other factories:
  const arc = new Path(Item.NO_INSERT)
  arc.moveTo(from)
  arc.arcTo(through, to)
  return createPath(arc._segments, false, props)
}

export function createRegularPolygonPath(...args: any[]): Path {
  const { center, sides, radius, ...props } = getNamedArguments(args, [
    'center',
    'sides',
    'radius'
  ])
  const centerPoint = Point.from(center)
  const step = -360 / sides
  // Start at the top as Illustrator does: at the top vertex, or the right
  // end of the top edge with an even number of sides, counterclockwise:
  const offset = sides % 2 ? 0 : -0.5
  const vector = new Point(0, -radius)
  const segments = new Array(sides)
  for (let i = 0; i < sides; i++) {
    segments[i] = new Segment(
      centerPoint.add(vector.rotate((i + offset) * step))
    )
  }
  return createPath(segments, true, props)
}

export function createStarPath(...args: any[]): Path {
  const { center, points, radius1, radius2, ...props } = getNamedArguments(
    args,
    ['center', 'points', 'radius1', 'radius2']
  )
  const centerPoint = Point.from(center)
  const count = points * 2
  const step = 360 / count
  const vector = new Point(0, -1)
  const segments = new Array(count)
  for (let i = 0; i < count; i++) {
    segments[i] = new Segment(
      centerPoint.add(
        vector.rotate(step * i).multiply(i % 2 ? radius2 : radius1)
      )
    )
  }
  return createPath(segments, true, props)
}

// Read the arguments by their names, from the single plain object of the
// named form or by their positions:
function getNamedArguments(
  args: any[],
  names: string[]
): Record<string, any> {
  return args.length === 1 && isPlainObject(args[0])
    ? args[0]
    : Object.fromEntries(names.map((name, index) => [name, args[index]]))
}

function createPath(
  segments: Segment[],
  closed: boolean,
  { insert, project, parent, ...props }: PathProps
): Path {
  // Let the constructor of Item handle the insertion:
  const path = new Path({ insert, project, parent })
  path._add(segments)
  // No need to use setter for _closed since _add() called _changed().
  path._closed = closed
  // Set named arguments at the end, since some depend on geometry to be
  // defined (e.g. #clockwise)
  return path.set(props)
}

// Creates the shape item that has the path's geometry, or null, see
// Path#toShape():
export function createShape(path: Path, insert?: boolean): Shape | null {
  if (!path._closed) return null

  const segments = path._segments
  let create: ((props: object) => Shape) | undefined
  let size: Size | undefined
  let radius: Size | number | undefined
  // Set along with create:
  let topCenter!: Point

  // The path is closed, so each segment has a previous and next one:
  function isCollinear(i: number, j: number) {
    const seg1 = segments[i]
    const seg2 = seg1.next!
    const seg3 = segments[j]
    const seg4 = seg3.next!
    return (
      seg1._handleOut.isZero() &&
      seg2._handleIn.isZero() &&
      seg3._handleOut.isZero() &&
      seg4._handleIn.isZero() &&
      seg2._point.subtract(seg1._point).isCollinear(
        seg4._point.subtract(seg3._point)
      )
    )
  }

  function isOrthogonal(i: number) {
    const seg2 = segments[i]
    const seg1 = seg2.previous!
    const seg3 = seg2.next!
    return (
      seg1._handleOut.isZero() &&
      seg2._handleIn.isZero() &&
      seg2._handleOut.isZero() &&
      seg3._handleIn.isZero() &&
      seg2._point.subtract(seg1._point).isOrthogonal(
        seg3._point.subtract(seg2._point)
      )
    )
  }

  function isArc(i: number) {
    const seg1 = segments[i]
    const seg2 = seg1.next!
    const handle1 = seg1._handleOut
    const handle2 = seg2._handleIn
    const kappa = KAPPA
    // Look at handle length and the distance to the imaginary corner
    // point and see if it their relation is kappa.
    if (handle1.isOrthogonal(handle2)) {
      const pt1 = seg1._point
      const pt2 = seg2._point
      // Find the corner point by intersecting the lines described
      // by both handles:
      const corner = Line.intersect(
        pt1.x, pt1.y, handle1.x, handle1.y,
        pt2.x, pt2.y, handle2.x, handle2.y,
        true, true, true
      )
      return (
        corner &&
        isZero(handle1.length / corner.subtract(pt1).length - kappa) &&
        isZero(handle2.length / corner.subtract(pt2).length - kappa)
      )
    }
    return false
  }

  function getDistance(i: number, j: number) {
    return segments[i]._point.getDistance(segments[j]._point)
  }

  // See if actually have any curves in the path. Differentiate
  // between straight objects (line, polyline, rect, and polygon) and
  // objects with curves(circle, ellipse, roundedRectangle).
  if (
    !path.hasHandles() &&
    segments.length === 4 &&
    isCollinear(0, 2) &&
    isCollinear(1, 3) &&
    isOrthogonal(1)
  ) {
    // From the top left, as Path.rectangle() creates it:
    create = Shape.rectangle
    size = new Size(getDistance(0, 1), getDistance(0, 3))
    topCenter = segments[0]._point.add(segments[1]._point).divide(2)
  } else if (
    segments.length === 8 &&
    isArc(1) &&
    isArc(3) &&
    isArc(5) &&
    isArc(7) &&
    isCollinear(0, 4) &&
    isCollinear(2, 6)
  ) {
    // It's a rounded rectangle, from the start of its top side.
    create = Shape.rectangle
    size = new Size(getDistance(7, 2), getDistance(0, 5))
    // Subtract side lengths from total width and divide by 2 to get the
    // corner radius size.
    radius = size
      .subtract(new Size(getDistance(0, 1), getDistance(2, 3)))
      .divide(2)
    topCenter = segments[0]._point.add(segments[1]._point).divide(2)
  } else if (
    segments.length === 4 &&
    isArc(0) &&
    isArc(1) &&
    isArc(2) &&
    isArc(3)
  ) {
    // If the distance between (point0 and point2) and (point1
    // and point3) are equal, then it is a circle
    if (isZero(getDistance(0, 2) - getDistance(1, 3))) {
      create = Shape.circle as (props: object) => Shape
      radius = getDistance(0, 2) / 2
    } else {
      create = Shape.ellipse
      radius = new Size(getDistance(2, 0) / 2, getDistance(3, 1) / 2)
    }
    // From the right, as Path.ellipse() creates it, so the top is the last:
    topCenter = segments[3]._point
  }

  if (create) {
    // In the path's own coordinates, which the shape takes on through the
    // path's matrix, and not at its pivot:
    const { center } = path.getBounds({ internal: true })
    const shape = create({
      center,
      size,
      radius,
      insert: false
    })
    shape.rotate(topCenter.subtract(center).angle + 90, center)
    shape._matrix.prepend(path._matrix)
    // Pass `true` to exclude the matrix, which the shape has already. Its
    // pivot then lands where the path's is:
    shape.copyAttributes(path, true)
    if (insert !== undefined ? insert : getScope().settings.insertItems) {
      shape.insertAbove(path)
    }
    return shape
  }
  return null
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
