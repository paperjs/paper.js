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

// The pens of a profile: ellipses that move along curves while they
// turn and change their size, and where they touch the edge of the area that
// they sweep.
import {
  EPSILON,
  GEOMETRIC_EPSILON,
  findRoot,
  isZero,
  modulo,
  solveQuartic
} from '../util/numerical.ts'
import { Point } from '../basic/Point.ts'
import {
  createArcThrough,
  createMatrix,
  getCurvature,
  getCurvePoint,
  getCurveTangent,
  rotateMatrix,
  scaleMatrix,
  transformPoint,
  translateMatrix
} from '../values/index.ts'
import type { CurveValues, SegmentValues } from '../values/index.ts'
import type { PenValues } from '../values/profile.ts'

// The pen of a profile:
export type Pen = {
  a: number
  b: number
  angle: number
  da: number
  db: number
  dda: number
  ddb: number
  dAngle: number
  ddAngle: number
}

// A point where the pen touches the edge of the area that it sweeps:
export type Contact = {
  phi: number
  point: Point
  derivative: Point
  distance: number
}

// An arc of the pen's edge between two contacts, that sweeps the area:
export type Strip = { from: Contact; to: Contact; distance: number }

const { abs, acos, atan, atan2, ceil, cos, hypot, min, PI, sin } = Math

export const full = 2 * PI
// The steps that findRoot() takes at most to refine a contact's angle:
const rootIterations = 32

// Returns the angle on the pen that the strip covers:
export function getStripWidth({
  from,
  to
}: Pick<Strip, 'from' | 'to'>): number {
  return modulo(to.phi - from.phi, full) || full
}

// Returns the angle between two angles, up to half a turn:
export function getAngle(phi1: number, phi2: number): number {
  const angle = modulo(phi1 - phi2, full)
  return min(angle, full - angle)
}

export type Contacts = {
  sides: [Contact, Contact] | null
  strips: Strip[]
}

// Eight angles around the pen with their cosines and sines, and those of
// their doubles, to find one where f(φ) of getContacts() is far from zero:
const penAngleCount = 8
const penAngles: {
  cos: number
  sin: number
  cos2: number
  sin2: number
}[] = []

for (let i = 0; i < penAngleCount; i++) {
  const phi = i * full / penAngleCount
  penAngles.push({
    cos: cos(phi),
    sin: sin(phi),
    cos2: cos(2 * phi),
    sin2: sin(2 * phi)
  })
}

// Returns the pen with the values at the radius of the stroke, as the half
// axes of its ellipse and its angle in radians, with their first and second
// derivatives along the path. As the product of the scale and the ratio, b
// changes with both:
export function createPen(
  { scale, ratio, angle }: PenValues,
  radius: number
): Pen {
  const toRadians = PI / 180
  const a = radius * scale[0]
  return {
    a,
    b: a * ratio[0],
    angle: angle[0] * toRadians,
    da: radius * scale[1],
    db: radius * (scale[1] * ratio[0] + scale[0] * ratio[1]),
    dda: radius * scale[2],
    ddb: (
      radius * (
        scale[2] * ratio[0] +
        2 * scale[1] * ratio[1] +
        scale[0] * ratio[2]
      )
    ),
    dAngle: angle[1] * toRadians,
    ddAngle: angle[2] * toRadians
  }
}

// Returns the axes of the pen's ellipse:
function getAxes(pen: Pen): [Point, Point] {
  const c = cos(pen.angle)
  const s = sin(pen.angle)
  return [new Point(c, s), new Point(-s, c)]
}

// Returns the vector from the center of the pen to its edge at the angle φ:
export function getPenVector(pen: Pen, phi: number): Point {
  const [axis1, axis2] = getAxes(pen)
  return axis1
    .multiply(pen.a * cos(phi))
    .add(axis2.multiply(pen.b * sin(phi)))
}

// Returns the vector in the axes of the pen, scaled by them. Its length is how
// far the pen reaches in the direction of a unit vector:
export function projectOnPen(pen: Pen, vector: Point): Point {
  const [axis1, axis2] = getAxes(pen)
  return new Point(pen.a * vector.dot(axis1), pen.b * vector.dot(axis2))
}

// Returns the points where the pen at the time on the curve touches the edge
// of the area that it sweeps, with their derivatives along the length. On
// the pen p + a cos(φ) e1 + b sin(φ) e2, they lie at the roots of f(φ), where
// its motion runs along its edge. The arcs between them where f(φ) > 0 move
// outwards and sweep strips: mostly one, between the sides of the stroke, and
// two where the pen turns faster than it moves. Strips and sides are sorted
// along the curve's normal:
export function getContacts(v: CurveValues, t: number, pen: Pen): Contacts {
  const { a, b, da, db, dda, ddb, dAngle, ddAngle } = pen
  const contacts: Contacts = { sides: null, strips: [] }
  if (a > 0) {
    const point = getCurvePoint(v, t)
    const pointX = point.x
    const pointY = point.y
    const tangent = getCurveTangent(v, t)
    const normalX = -tangent.y
    const normalY = tangent.x
    const curvature = getCurvature(v, t)
    const [{ x: x1, y: y1 }, { x: x2, y: y2 }] = getAxes(pen)
    // The tangent in the pen's axes, and its changes:
    const t1 = tangent.x * x1 + tangent.y * y1
    const t2 = tangent.x * x2 + tangent.y * y2
    const dt1 = (dAngle - curvature) * t2
    const dt2 = (curvature - dAngle) * t1
    // In cosines and sines of φ and 2φ, f(φ) is
    // k1 cos(φ) + k2 sin(φ) + k3 cos(2φ) + k4 sin(2φ) + k5:
    const k1 = t1 * b
    const k2 = t2 * a
    const k3 = (da * b - a * db) / 2
    const k4 = dAngle * (a * a - b * b) / 2
    const k5 = (da * b + a * db) / 2
    const getValue = (cos: number, sin: number, cos2: number, sin2: number) => (
      k1 * cos + k2 * sin + k3 * cos2 + k4 * sin2 + k5
    )
    const f = (phi: number) => {
      const c = cos(phi)
      const s = sin(phi)
      return getValue(c, s, c * c - s * s, 2 * s * c)
    }
    const df = (phi: number) => {
      const c = cos(phi)
      const s = sin(phi)
      return k2 * c - k1 * s + 2 * (k4 * (c * c - s * s) - k3 * 2 * s * c)
    }
    const roots: Contact[] = []

    // Adds the side at the root φ of f(φ), with the change of φ along the
    // length that keeps it there, for the derivative of its point:
    const addRoot = (phi: number) => {
      const c = cos(phi)
      const s = sin(phi)
      const dfs = (
        (dt1 * b + t1 * db) * c +
        (dt2 * a + t2 * da) * s +
        da * db +
        dda * b * c * c +
        a * ddb * s * s +
        (
          ddAngle * (a * a - b * b) +
          2 * dAngle * (a * da - b * db)
        ) *
        s *
        c
      )
      const dfphi = df(phi)
      const dphi = dfphi ? -dfs / dfphi : 0
      const edgeX = pointX + x1 * (a * c) + x2 * (b * s)
      const edgeY = pointY + y1 * (a * c) + y2 * (b * s)
      const delta1 = t1 + da * c - (a * dphi + dAngle * b) * s
      const delta2 = t2 + db * s + (b * dphi + dAngle * a) * c
      roots.push({
        phi,
        point: new Point(edgeX, edgeY),
        derivative: new Point(
          x1 * delta1 + x2 * delta2,
          y1 * delta1 + y2 * delta2
        ),
        distance: (edgeX - pointX) * normalX + (edgeY - pointY) * normalY
      })
    }

    if (isZero(k3) && isZero(k4)) {
      // A pen that keeps its shape, as round ones do, has two roots at equal
      // angles around the one where k1 cos(φ) + k2 sin(φ) peaks, or none
      // where it changes its size faster than it moves:
      const cosine = -k5 / hypot(k1, k2)
      if (abs(cosine) < 1) {
        const peak = atan2(k2, k1)
        const angle = acos(cosine)
        addRoot(peak - angle)
        addRoot(peak + angle)
      }
    } else {
      // With u = tan(ψ / 2), it is a quartic in u over (1 + u²)², which has no
      // root at ψ = π. So we measure ψ from the angle opposite the one where
      // f(φ) is furthest from zero, the quartic's leading coefficient:
      let pole = penAngles[0]
      let value = 0
      for (const angle of penAngles) {
        const v = getValue(angle.cos, angle.sin, angle.cos2, angle.sin2)
        if (abs(v) > abs(value)) {
          pole = angle
          value = v
        }
      }
      const k1r = -k1 * pole.cos - k2 * pole.sin
      const k2r = k1 * pole.sin - k2 * pole.cos
      const k3r = k3 * pole.cos2 + k4 * pole.sin2
      const k4r = -k3 * pole.sin2 + k4 * pole.cos2
      const phis: number[] = []
      const start = atan2(-pole.sin, -pole.cos)
      const count = solveQuartic(
        k5 + k3r - k1r,
        2 * k2r - 4 * k4r,
        2 * k5 - 6 * k3r,
        2 * k2r + 4 * k4r,
        k1r + k3r + k5,
        phis
      )
      for (let i = 0; i < count; i++) {
        phis[i] = start + 2 * atan(phis[i])
      }
      phis.sort((phi1, phi2) => phi1 - phi2)
      // Between its roots, f(φ) keeps its sign, so the angles halfway between
      // them bracket each root to refine it, and tell those apart where it
      // only touches zero:
      const middles: number[] = []
      const values: number[] = []
      for (let i = 0; i < phis.length; i++) {
        const phi = (
          (phis[i] + (i < phis.length - 1 ? phis[i + 1] : phis[0] + full)) /
          2
        )
        middles.push(phi)
        values.push(f(phi))
      }
      for (let i = 0; i < phis.length; i++) {
        const j = i ? i - 1 : phis.length - 1
        const phi0 = i ? middles[j] : middles[j] - full
        const f0 = values[j]
        if (f0 * values[i] < 0) {
          const sign = f0 < 0 ? 1 : -1
          addRoot(
            findRoot(
              phi => sign * f(phi),
              phi => sign * df(phi),
              phis[i],
              phi0,
              middles[i],
              rootIterations,
              EPSILON
            )
          )
        }
      }
    }
    const count = roots.length
    for (let i = 0; i < count; i++) {
      const from = roots[i]
      const to = roots[(i + 1) % count]
      const phi = from.phi + getStripWidth({ from, to }) / 2
      if (f(phi) > 0) {
        const radiusCos = a * cos(phi)
        const radiusSin = b * sin(phi)
        contacts.strips.push({
          from,
          to,
          distance: (
            (x1 * radiusCos + x2 * radiusSin) * normalX +
            (y1 * radiusCos + y2 * radiusSin) * normalY
          )
        })
      }
    }
    contacts.strips.sort((strip1, strip2) => strip2.distance - strip1.distance)
    if (count > 1) {
      roots.sort((root1, root2) => root2.distance - root1.distance)
      contacts.sides = [roots[0], roots[count - 1]]
    }
  }
  return contacts
}

// Returns the segments of the pen at the point, with points at the angles
// where the sides of the strips that end and start there touch it, so that
// it meets them there instead of crossing them at shallow angles, as the
// pen's ellipse drawn with points at its axes would. A pen without an area
// has none:
export function getPenSegments(
  point: Point,
  pen: Pen,
  strips?: Strip[]
): SegmentValues[] {
  if (pen.a > 0 && pen.b > 0) {
    const angles: number[] = []
    for (const { from, to } of strips ?? []) {
      for (const phi of [from.phi, to.phi]) {
        angles.push(modulo(phi, full))
      }
    }
    angles.sort((a, b) => a - b)
    if (!angles.length) {
      angles.push(0)
    }
    angles.push(angles[0] + full)
    const segments = getPenArc(point, pen, angles)
    // The last segment lies on the first one, which takes its handle:
    const last = segments.pop()!
    if (new Point(segments[0][0]).isClose(last[0], GEOMETRIC_EPSILON)) {
      segments[0][1] = last[1]
    } else {
      segments.push(last)
    }
    return segments
  } else {
    return []
  }
}

// Returns the segments of the arc of the pen at the point that runs through
// the angles, which follow each other in one direction around it:
export function getPenArc(
  point: Point,
  pen: Pen,
  angles: number[]
): SegmentValues[] {
  // Returns the point on the unit circle, which the pen's matrix maps:
  function getPoint(phi: number): Point {
    return new Point(cos(phi), sin(phi))
  }

  const start = getPoint(angles[0])
  const segments: SegmentValues[] = [[[start.x, start.y], [0, 0], [0, 0]]]
  for (let i = 1, l = angles.length; i < l; i++) {
    const phi0 = angles[i - 1]
    const sweep = angles[i] - phi0
    // Arcs of up to 90°, as Path.ellipse() has:
    const count = ceil(abs(sweep) / (PI / 2) - GEOMETRIC_EPSILON)
    const step = sweep / count
    if (abs(sweep) > GEOMETRIC_EPSILON) {
      for (let j = 1; j <= count; j++) {
        const last = segments.at(-1)!
        const [first, ...arc] = createArcThrough(
          new Point(last[0]),
          getPoint(phi0 + (j - 0.5) * step),
          getPoint(phi0 + j * step)
        )
        last[2] = first[2]
        segments.push(...arc)
      }
    }
  }
  const matrix = createMatrix()
  translateMatrix(matrix, point.x, point.y)
  rotateMatrix(matrix, pen.angle * 180 / PI)
  scaleMatrix(matrix, pen.a, pen.b)
  return segments.map(([point, handleIn, handleOut]) => {
    const center = new Point(point)
    const { x, y } = transformPoint(matrix, center)
    // Handles are transformed as points, where there are any:
    const transform = (handle: number[]) => {
      if (handle[0] || handle[1]) {
        const to = transformPoint(matrix, center.add(handle))
        return [to.x - x, to.y - y]
      } else {
        return handle
      }
    }
    return [[x, y], transform(handleIn), transform(handleOut)]
  })
}
