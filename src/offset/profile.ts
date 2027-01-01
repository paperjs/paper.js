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

// The areas that the pens of a profile sweep: the ellipses that change
// along curves between the stops, see Path#penProfile. The sides of the
// stroke lie where the moving pen touches the edge of the area, which we find
// exactly at each time on the curves, and fit with cubics. Where the pens
// change abruptly or the sides end, at stops, steps, corners and reversals,
// we add the pens there as they are, as each lies within the area.
import {
  CURVETIME_EPSILON,
  GEOMETRIC_EPSILON,
  clamp,
  findSignChange,
  isZero,
  modulo
} from '../util/numerical.ts'
import { Line } from '../basic/Line.ts'
import { Point } from '../basic/Point.ts'
import {
  createRegion,
  getCurveLength,
  getCurvePoint,
  getCurveTangent,
  getCurveTimeAt,
  getPathArea,
  hasHandles,
  isStraightCurve
} from '../values/index.ts'
import type { CurveValues, PathValues, RegionValues } from '../values/index.ts'
import type { StepSide, StrokePens } from '../values/profile.ts'
import { uniteRegions } from '../boolean/operations.ts'
import {
  addCurve,
  createSide,
  fitRatio,
  fitSide,
  getCurvatureExtrema,
  getInflections,
  getTurn,
  handleRatio,
  isThin,
  joinSides,
  regularizeCusp
} from './curves.ts'
import type { Side, SidePoint } from './curves.ts'
import {
  createPen,
  full,
  getAngle,
  getAxes,
  getContacts,
  getPenArc,
  getPenSegments,
  getStripWidth
} from './pen.ts'
import type { Contact, Contacts, Pen, Strip } from './pen.ts'
import { Sweep } from './sweep.ts'
import type { CurveParts, Part, Stroke } from './sweep.ts'

// The stretch of a pen profile between two of its stops, by their offsets:
type Span = { start: number; end: number }

// The half-plane ahead of the line through the point, across the normal:
type HalfPlane = { point: Point; normal: Point }
// An arc of the pen from the angle phi, between the half-planes that it
// starts and ends on:
type PenArc = { phi: number; sweep: number; from: HalfPlane; to: HalfPlane }
// A strip that was left out as too thin, with the points where its two sides
// end and start:
type Sliver = { strip: RegionValues; sides: [end: Point, start: Point][] }

// Two times on a part between which no strips are swept, see getSplits():
type Split = [start: number, end: number, strips?: Strip[]]

// A part of a curve, with its offset and length along the path, and the
// length of its curve:
type PenPart = Part & {
  offset: number
  length: number
  curveLength: number
  // The slivers left out at its end, see ProfileSweep#slivers:
  slivers: Sliver[]
}

const { abs, acos, atan2, ceil, cos, min, max, PI, sin } = Math

// The angle on the pen, about 20°, by which the ends of strips jump where
// pairs of them appear and vanish again between samples, see isClose():
const maxStripMove = 0.35

// The samples of a piece that isn't straight: at least this many, and one
// for every 10° that the pen and the curve turn:
const minSamples = 16
const maxSampleTurn = PI / 18
// How often the time between two samples is halved to find where the strips
// change:
const maxHalvings = 40

export class ProfileSweep extends Sweep<PenPart> {
  #pens: StrokePens
  #spans: Span[] = []
  // The slivers left out last. What comes right after them starts where
  // they do instead of where they end, to meet the strips before them: the
  // next strips, or the join or cap at the end of a part:
  #slivers: Sliver[] = []

  constructor(path: PathValues, pens: StrokePens, stroke: Stroke) {
    super(path, stroke)
    const { offsets } = pens
    this.#pens = pens
    for (let i = 1, l = offsets.length; i < l; i++) {
      if (offsets[i] > offsets[i - 1]) {
        this.#spans.push({ start: offsets[i - 1], end: offsets[i] })
      }
    }
  }

  // Curves that reverse along their line become straight parts between the
  // reversals, where the pen turns as it is. Each part keeps its offset along
  // the path, and the length of its curve, measured once for #getOffset() and
  // #getTime(). Straight parts get handles, as the contacts need a derivative:
  // @override
  splitCurve(
    v: CurveValues,
    points: Point[],
    offset: number,
    length: number
  ) {
    const parts: PenPart[] = []
    if (points.length > 2) {
      // The runs share the curve's length along the path, see #getOffset():
      let total = 0
      for (let i = 1, l = points.length; i < l; i++) {
        total += points[i - 1].getDistance(points[i])
      }
      for (let i = 1, start = offset, l = points.length; i < l; i++) {
        const p1 = points[i - 1]
        const p2 = points[i]
        const third = p2.subtract(p1).divide(3)
        const distance = p1.getDistance(p2) * length / total
        parts.push(
          createPart(
            [
              p1.x,
              p1.y,
              p1.x + third.x,
              p1.y + third.y,
              p2.x - third.x,
              p2.y - third.y,
              p2.x,
              p2.y
            ],
            start,
            distance
          )
        )
        start += distance
      }
    } else {
      parts.push(
        createPart(
          regularizeCusp(v, this.stroke.tolerance * handleRatio),
          offset,
          length
        )
      )
    }
    return {
      parts,
      start: getCurveTangent(parts[0].v, 0),
      end: getCurveTangent(parts.at(-1)!.v, 1)
    }
  }

  // Adds the areas that the pen sweeps along the part, split at the spans
  // that it crosses:
  // @override
  addPart(part: PenPart) {
    const start = part.offset
    const end = start + part.length
    for (const span of this.#spans) {
      const from = max(span.start, start)
      const to = min(span.end, end)
      const ta = this.#getTime(part, from)
      const tb = this.#getTime(part, to)
      if (to > from && tb > ta) {
        this.#addPiece(part, span, ta, tb)
      }
    }
    part.slivers = this.#slivers
  }

  // @override
  addTurn(part1: PenPart, part2: PenPart) {
    const start = part2.offset
    const span = this.#getSpan(start, 'before')
    this.#addPen(
      new Point(part2.v[0], part2.v[1]),
      this.#getSpanPen(span, start),
      this.getContacts(part1, 1, span).strips.concat(
        this.getContacts(part2, 0, span).strips
      )
    )
  }

  // A dot is the pen, or the rectangle around it:
  // @override
  addDot(center: Point) {
    const pen = this.#getPen(0, 'after')
    if (this.stroke.cap === 'round') {
      this.#addPen(center, pen)
    } else {
      const axes = getAxes(pen)
      const x = axes[0].multiply(pen.a)
      const y = axes[1].multiply(pen.b)
      this.addPolygon([
        center.subtract(x).subtract(y),
        center.add(x).subtract(y),
        center.add(x).add(y),
        center.subtract(x).add(y)
      ])
    }
  }

  // Returns the pen at the offset. Where a step lies there, `side` picks the
  // side of it:
  #getPen(offset: number, side: StepSide): Pen {
    return createPen(this.#pens.getValues(offset, side), this.stroke.radius)
  }

  // Returns the pen of the span at the offset within it, also where rounding
  // took the offset beyond its ends, or close enough to them to count as on
  // a step there. The pen only steps at the ends of spans, so it is taken on
  // the side of the nearer end that faces into the span:
  #getSpanPen({ start, end }: Span, offset: number): Pen {
    return this.#getPen(
      clamp(offset, start, end),
      offset - start < end - offset ? 'after' : 'before'
    )
  }

  // Returns the offset along the path at the time on the part. Regularizing can
  // make its curve a little longer or shorter than the part is along the
  // path, so we scale its lengths, and the parts meet at the same offsets,
  // with the same pens:
  #getOffset(part: PenPart, t: number): number {
    return (
      part.offset +
      part.length *
      getCurveLength(part.v, 0, t) /
      part.curveLength
    )
  }

  // Returns the time on the part at the offset along the path, the inverse of
  // #getOffset():
  #getTime(part: PenPart, offset: number): number {
    const start = part.offset
    return offset <= start
      ? 0
      : offset >= start + part.length
        ? 1
        : // The offset lies within the part:
          getCurveTimeAt(
            part.v,
            (offset - start) *
            part.curveLength /
            part.length
          )!
  }

  // Returns the span at the offset, or where two meet, the one on the side.
  // Before the start of closed paths lies their end:
  #getSpan(offset: number, side: StepSide): Span {
    const spans = this.#spans
    const isAfter = side === 'after'
    const at = this.path.closed && !isAfter && !offset ? this.length : offset
    return (
      spans.find(span => (isAfter ? at < span.end : at <= span.end)) ??
      spans.at(-1)!
    )
  }

  // Returns where the pen at the time on the part touches the edge of the area
  // that it sweeps, see getContacts():
  getContacts(part: PenPart, t: number, span: Span): Contacts {
    return getContacts(
      part.v,
      t,
      this.#getSpanPen(span, this.#getOffset(part, t))
    )
  }

  // Adds the strips that the pen sweeps along the curve from ta to tb within
  // the span, between the paths of its contacts, see getContacts(), split at
  // the times of getSplits(). Strips that fold over sweep beyond their inner
  // edge, see #addFold():
  #addPiece(part: PenPart, span: Span, ta: number, tb: number) {
    const { tolerance } = this.stroke
    const { v } = part
    const pen1 = this.#getSpanPen(span, this.#getOffset(part, ta))
    const pen2 = this.#getSpanPen(span, this.#getOffset(part, tb))
    // Along a straight part, a pen that doesn't change touches the edge in
    // the same points all the way, so its strips are straight too, and
    // their ends tell them:
    const isStraight = isStraightCurve(v) && isConstant(pen1, pen2)
    // Otherwise, as the points that touch the edge move around the pen as
    // it and the curve turn, sample them at least every 10°:
    const turn = abs(pen2.angle - pen1.angle) + getTurn(v, ta, tb)
    const count = isStraight
      ? 1
      : max(minSamples, ceil(turn / maxSampleTurn))
    const piece = new Piece(this, part, span, isStraight)

    // Sample the strips evenly, and where the curve's curvature
    // peaks or changes sign, as the strips fold over around there:
    const samples: number[] = []
    for (let i = 0; i < count; i++) {
      samples.push(ta + (tb - ta) * i / count)
    }
    // Exactly at the end, as rounding could take it beyond:
    samples.push(tb)
    if (!isStraight) {
      for (const t of getCurvatureExtrema(v).concat(getInflections(v))) {
        if (t > ta && t < tb) {
          samples.push(t)
        }
      }
    }
    samples.sort((a, b) => a - b)
    const splits = getSplits(t => piece.getStrips(t), samples)
    // The pens where the strips change lie within the area, and cover the
    // ends of the strips there:
    for (const [t, , strips] of splits) {
      if (strips) {
        this.#addPen(
          getCurvePoint(v, t),
          this.#getSpanPen(span, this.#getOffset(part, t)),
          strips
        )
      }
    }
    // Moves the start of the side where a sliver left out ends to where it
    // starts, so that it meets the strip before the sliver:
    const moveStart = (side: Side) => {
      const [{ x, y }] = getSliverSide(this.#slivers, new Point(side[0][0]))
      side[0][0] = [x, y]
    }

    for (let i = 1, l = splits.length; i < l; i++) {
      const t0 = splits[i - 1][1]
      const t1 = splits[i][0]
      const strips =
        t1 - t0 > GEOMETRIC_EPSILON ? piece.getStrips((t0 + t1) / 2) : []
      const slivers: Sliver[] = []
      for (let j = 0, m = strips.length; j < m; j++) {
        const motions = getMotions(strips[j])
        const from = piece.getSide(t => piece.getEnd(t, j, 'from'), t0, t1)
        const to = piece.getSide(t => piece.getEnd(t, j, 'to'), t0, t1)
        const starts = [new Point(from[0][0]), new Point(to[0][0])]
        moveStart(from)
        moveStart(to)
        // Strips whose ends stand still sweep nothing, and the
        // points that stand still across them are only noise:
        if (
          motions[0] * motions[1] < 0 &&
          (isMoving(from, tolerance) || isMoving(to, tolerance))
        ) {
          this.#addFold(piece, j, t0, t1, from, to, starts, slivers)
        } else {
          this.#addStrip(from, to, slivers)
        }
      }
      this.#slivers = slivers
    }
  }

  // Adds the strip j of the piece between the sides, from t0 to t1, that
  // folds over, as its ends move in opposite directions. It sweeps beyond
  // its inner edge, so we split it into two areas at the points that stand
  // still across it, as RoundSweep#addPart() does at the evolute (Nehab).
  // `starts` are the sides' starts before slivers moved them:
  #addFold(
    piece: Piece,
    j: number,
    t0: number,
    t1: number,
    from: Side,
    to: Side,
    [start1, start2]: Point[],
    slivers: Sliver[]
  ) {
    const { tolerance } = this.stroke
    const minMove = tolerance * fitRatio
    // While the sides still stand at their starts, the point only moves
    // along the strip, and sweeps nothing. Start it once they have moved, as
    // it would run back along the strip's start, at the first halving of the
    // time where they haven't yet:
    const isMoved = (t: number) => (
      piece.getEnd(t, j, 'from').point.getDistance(start1) > minMove ||
      piece.getEnd(t, j, 'to').point.getDistance(start2) > minMove
    )
    let ts = isMoved(t1) ? t1 : t0
    while (ts - t0 > CURVETIME_EPSILON && isMoved(ts)) {
      ts = (t0 + ts) / 2
    }
    const still = fitSide(
      time => {
        // At the times of the sides' samples, which the cache holds:
        const t = max(time, ts)
        const strip = piece.getStrips(t)[j]
        return strip ? getStillPoint(strip, time >= ts) : piece.getCenter(t)
      },
      t0,
      t1,
      tolerance
    )
    // It starts between the sides as before, also where they moved:
    const distance = start1.getDistance(start2)
    const { x, y } = new Point(from[0][0]).add(
      new Point(to[0][0])
        .subtract(from[0][0])
        .multiply(
          distance ? start1.getDistance(new Point(still[0][0])) / distance : 0
        )
    )
    still[0][0] = [x, y]
    // Both halves of the fold connect the strips before and after it, also
    // where they are thin. Where only one of them is, the strip between the
    // sides covers both. The halves are resolved in one, as the loops of the
    // still side that they share would come out of separate ones apart by
    // more than the union's precision, and leave holes:
    const strip1 = createStrip(from, still)
    const strip2 = createStrip(to, still)
    if (isThin(strip1, tolerance) === isThin(strip2, tolerance)) {
      this.areas.push(
        uniteRegions([
          createRegion(joinSides(from, still)),
          createRegion(joinSides(to, still))
        ])
      )
    } else {
      this.#addStrip(from, to, slivers)
    }
  }

  // Adds the pens where the spans meet and the pen changes abruptly, as the
  // sides jump there, except at steps, which end the parts straight across, as
  // butt caps do. Where the pen changes smoothly, the parts meet in the same
  // points:
  // @override
  addStops() {
    const { length, parts } = this
    const { closed } = this.path
    const { offsets } = this.#pens
    for (const [i, offset] of offsets.entries()) {
      if (
        offset !== offsets[i - 1] &&
        (closed ? offset < length : offset > 0 && offset < length)
      ) {
        const pen = this.#getPen(offset, 'after')
        const before = this.#getPen(offset, 'before')
        const hasStep = isStep(offsets, offset)
        // Where values change in straight lines through the stop, the rates on
        // both sides only differ by rounding:
        const rate = hasStep
          ? max(getRate(before), getRate(pen))
          : getRate(pen, before)
        // The part that the stop lies on, and the one before it where the
        // stop starts it. There is none when trailing curves were shorter
        // than geometric precision:
        const j = parts.findIndex(part => part.offset + part.length > offset)
        const part = parts[j]
        if (part && rate > GEOMETRIC_EPSILON) {
          const t2 = this.#getTime(part, offset)
          const t1 = t2 || 1
          const previous = t2 ? part : parts.at(j - 1)!
          const point = getCurvePoint(part.v, t2)
          const { strips: strips1, sides: sides1 } = this.getContacts(
            previous, t1, this.#getSpan(offset, 'before')
          )
          const { strips: strips2, sides: sides2 } = this.getContacts(
            part, t2, this.#getSpan(offset, 'after')
          )
          const tangent1 = getCurveTangent(previous.v, t1)
          const tangent2 = getCurveTangent(part.v, t2)
          if (!hasStep) {
            this.#addPen(point, pen, strips1.concat(strips2))
          } else if (
            sides1 &&
            sides2 &&
            // Corners have a join:
            isZero(tangent1.cross(tangent2)) &&
            tangent1.dot(tangent2) > 0
          ) {
            // Pens that grow or shrink end their parts before or after the
            // step. Fill the gaps up to it, as round joins do:
            this.#addRoundJoin(
              point, before, pen, sides1, sides2, tangent1, tangent2, []
            )
          }
        }
      }
    }
  }

  // Adds the join at the start of the second curve, on the outer side of
  // their turn. Round joins are the part of the pen that the parts leave
  // uncovered, the others connect its sides there:
  // @override
  addJoin(curve1: CurveParts<PenPart>, curve2: CurveParts<PenPart>) {
    const { radius, tolerance, join, miterLimit } = this.stroke
    const point = new Point(curve2.curve[0], curve2.curve[1])
    const part1 = curve1.parts.at(-1)!
    const part2 = curve2.parts[0]
    const { offset } = part2
    const tangent1 = curve1.end
    const tangent2 = curve2.start
    const cross = tangent1.cross(tangent2)
    const span1 = this.#getSpan(offset, 'before')
    const span = this.#getSpan(offset, 'after')
    const pen = this.#getSpanPen(span, offset)
    const contacts1 = this.getContacts(part1, 1, span1)
    const contacts2 = this.getContacts(part2, 0, span)
    const strips1 = contacts1.strips
    const strips2 = contacts2.strips
    // Where the curves continue each other, their parts meet in the same
    // points, and need no join:
    if (!isZero(cross) || tangent1.dot(tangent2) < 0) {
      const sides1 = contacts1.sides
      const sides2 = contacts2.sides
      const pen1 = this.#getSpanPen(span1, part1.offset + part1.length)
      const { slivers } = part1
      if (join === 'round') {
        // Where the pen turns faster than it moves, so that the parts end in
        // more than one strip, it stays whole:
        if (
          sides1 &&
          sides2 &&
          strips1.length === 1 &&
          strips2.length === 1
        ) {
          this.#addRoundJoin(
            point,
            pen1,
            pen,
            sides1,
            sides2,
            tangent1,
            tangent2,
            slivers
          )
        } else {
          this.#addPen(point, pen, strips1.concat(strips2))
        }
      } else if (sides1 && sides2) {
        // The side against the turn, see getContacts():
        const k = cross > 0 ? 1 : 0
        // Widen the join into the parts on both sides, as RoundSweep#addJoin()
        // does, by turning the sides' points around their pens, back along the
        // first curve and ahead along the second. The sides themselves run
        // against their curves where these bend more tightly than the pen:
        const widening = tolerance / radius
        const widen = (side: Contact, pen: Pen, ahead: Point): number => {
          const axes = getAxes(pen)
          const along = axes[0]
            .multiply(-pen.a * sin(side.phi))
            .add(axes[1].multiply(pen.b * cos(side.phi)))
            .dot(ahead)
          return side.phi + (along > 0 ? widening : -widening)
        }
        // Returns the point at the angle on the pen that touches the side:
        const getPoint = (side: Contact, pen: Pen, phi: number): Point => {
          const axes = getAxes(pen)
          return side.point
            .add(
              axes[0].multiply(pen.a * (cos(phi) - cos(side.phi)))
            )
            .add(
              axes[1].multiply(pen.b * (sin(phi) - sin(side.phi)))
            )
        }
        const side1 = sides1[k].point
        const side2 = sides2[k].point
        const phi1 = widen(sides1[k], pen1, tangent1.negate())
        const phi2 = widen(sides2[k], pen, tangent2)
        // From the inner sides, as the ends of the parts only run
        // through the point where the pen doesn't change, and from
        // where the slivers left out at the end of the first part
        // start, which the join covers that way:
        const inner1 = getSliverSide(slivers, sides1[1 - k].point)[0]
        const inner2 = sides2[1 - k].point
        const ends1 = getSliverSide(slivers, side1)
        const points = [inner1, getPoint(sides1[k], pen1, phi1), ...ends1]
        if (join === 'miter') {
          const direction1 = sides1[k].derivative.normalize()
          const direction2 = sides2[k].derivative.normalize()
          const miter = Line.intersect(
            side1.x, side1.y,
            direction1.x, direction1.y,
            side2.x, side2.y,
            direction2.x, direction2.y,
            true, true, true
          )
          if (miter && miter.getDistance(point) <= miterLimit * pen.a) {
            points.push(miter)
          }
        }
        this.addPolygon(
          points.concat(side2, getPoint(sides2[k], pen, phi2), inner2)
        )
        // Where the pen turns faster than it moves, the parts leave the
        // middle of the pen between their strips uncovered at the join:
        for (const strips of [strips1, strips2]) {
          if (strips.length > 1) {
            this.addPolygon(
              [...strips]
                .sort(
                  (a, b) => modulo(a.from.phi, full) - modulo(b.from.phi, full)
                )
                .flatMap(({ from, to }) => [from.point, to.point])
            )
          }
        }
      }
    } else {
      // Closed paths start before they end, so their first part can't start
      // where the slivers left out at the end of the last part do:
      if (this.path.closed && !offset) {
        this.areas.push(...part1.slivers.map(({ strip }) => strip))
      }
      // Where their parts don't meet, the pen covers the seam between them,
      // except at steps, which end the parts straight across:
      if (
        !isMeeting(strips1, strips2) &&
        !isStep(this.#pens.offsets, offset)
      ) {
        this.#addPen(point, pen, strips1.concat(strips2))
      }
    }
  }

  // Adds the round join at the point: the part of the pen that the parts
  // leave uncovered, ahead of the line across it where the first one ends,
  // and behind the one where the second one starts. Where the pen steps
  // there, the pen before covers the first half of the turn and the one
  // after the second. The join reaches beyond these lines by the tolerance,
  // to overlap the parts instead of meeting them in seams, and adds the
  // slivers left out at the end of the first part:
  #addRoundJoin(
    point: Point,
    pen1: Pen,
    pen2: Pen,
    sides1: Contact[],
    sides2: Contact[],
    tangent1: Point,
    tangent2: Point,
    slivers: Sliver[]
  ) {
    const { tolerance } = this.stroke
    // The half-plane ahead of the line through the point, moved back by the
    // tolerance:
    const getHalfPlane = (point: Point, normal: Point): HalfPlane => ({
      point: point.subtract(normal.multiply(tolerance)),
      normal
    })
    // The half-plane ahead of the line between the sides in the direction:
    const getEnd = ([side1, side2]: Contact[], direction: Point) => {
      const { x, y } = side2.point.subtract(side1.point)
      const normal = new Point(-y, x).normalize()
      return getHalfPlane(
        side1.point,
        normal.dot(direction) < 0 ? normal.negate() : normal
      )
    }
    const end = getEnd(sides1, tangent1)
    const start = getEnd(sides2, tangent2.negate())
    if (isSamePen(pen1, pen2)) {
      this.#addPenWithin(point, pen2, [end, start])
    } else {
      // Across the middle of the turn, or along hairpins:
      const middle = tangent1.add(tangent2)
      const normal = isZero(middle.length)
        ? new Point(-tangent1.y, tangent1.x)
        : middle.normalize()
      this.#addPenWithin(point, pen1, [
        end,
        getHalfPlane(point, normal.negate())
      ])
      this.#addPenWithin(point, pen2, [getHalfPlane(point, normal), start])
    }
    this.areas.push(...slivers.map(({ strip }) => strip))
  }

  // Adds the part of the pen at the point that lies within the half-planes,
  // from the arcs of the pen within each of them, in angles on the circle
  // that the pen's matrix maps, see getPenArc():
  #addPenWithin(point: Point, pen: Pen, planes: HalfPlane[]) {
    const axes = getAxes(pen)
    const arcs: PenArc[] = []
    for (const plane of planes) {
      const normal = new Point(
        pen.a * plane.normal.dot(axes[0]),
        pen.b * plane.normal.dot(axes[1])
      )
      const distance = (
        plane.point.subtract(point).dot(plane.normal) /
        normal.length
      )
      // Half-planes that hold all of the pen leave it whole:
      if (distance > -1) {
        const angle = acos(min(distance, 1))
        arcs.push({
          phi: atan2(normal.y, normal.x) - angle,
          sweep: 2 * angle,
          from: plane,
          to: plane
        })
      }
    }
    if (arcs.length) {
      const [first, ...rest] = arcs
      const pieces = rest.reduce(intersectArcs, first.sweep > 0 ? [first] : [])
      const segments: PathValues['segments'] = []
      for (const [i, piece] of pieces.entries()) {
        segments.push(
          ...getPenArc(point, pen, [piece.phi, piece.phi + piece.sweep])
        )
        // Pieces that end on different half-planes meet where their lines
        // cross:
        const next = pieces[(i + 1) % pieces.length]
        if (piece.to !== next.from) {
          const { point: point1, normal: normal1 } = piece.to
          const { point: point2, normal: normal2 } = next.from
          const corner = Line.intersect(
            point1.x, point1.y,
            -normal1.y, normal1.x,
            point2.x, point2.y,
            -normal2.y, normal2.x,
            true, true, true
          )
          if (corner) {
            segments.push([corner.x, corner.y])
          }
        }
      }
      if (segments.length) {
        this.addArea(segments)
      }
    } else {
      this.#addPen(point, pen)
    }
  }

  // Round caps are the pen, square ones extend its sides as far as it
  // reaches ahead:
  // @override
  addCap(curve: CurveParts<PenPart>, at: 'start' | 'end', tangent: Point) {
    const { cap } = this.stroke
    const { parts } = curve
    const isEnd = at === 'end'
    const t = isEnd ? 1 : 0
    const part = isEnd ? parts.at(-1)! : parts[0]
    const offset = part.offset + (isEnd ? part.length : 0)
    const span = this.#getSpan(offset, isEnd ? 'before' : 'after')
    const pen = this.#getSpanPen(span, offset)
    if (cap === 'round') {
      this.#addPen(
        getCurvePoint(part.v, t),
        pen,
        this.getContacts(part, t, span).strips
      )
    } else if (cap === 'square') {
      const { sides } = this.getContacts(part, t, span)
      // From where the slivers left out at the end of the part start:
      const slivers = isEnd ? part.slivers : []
      if (sides) {
        const axes = getAxes(pen)
        const reach = new Point(
          pen.a * tangent.dot(axes[0]),
          pen.b * tangent.dot(axes[1])
        ).length
        const ahead = tangent.multiply(reach)
        const side0 = sides[0].point
        const side1 = sides[1].point
        this.addPolygon([
          getSliverSide(slivers, side0)[0],
          side0.add(ahead),
          side1.add(ahead),
          getSliverSide(slivers, side1)[0]
        ])
      }
    } else if (isEnd) {
      // Nothing covers the slivers left out before a butt cap:
      this.areas.push(...part.slivers.map(({ strip }) => strip))
    }
  }

  // Adds the pen at the point, with points where the strips touch it, see
  // getPenSegments(), if it has an area:
  #addPen(point: Point, pen: Pen, strips?: Strip[]) {
    const segments = getPenSegments(point, pen, strips)
    if (segments.length) {
      this.addArea(segments)
    }
  }

  // Adds the strip between the two sides, resolved. A sliver thinner than
  // the tolerance only adds points so close to the others' that the union
  // can't tell them apart, but without it, the strips around it miss each
  // other by its width. So we only leave it out where it is short enough
  // for what follows to start where it does, and add it to the slivers:
  #addStrip(side1: Side, side2: Side, slivers: Sliver[]) {
    const { tolerance } = this.stroke
    const strip = createStrip(side1, side2)
    const sides = [side1, side2].map((side): [Point, Point] => [
      new Point(side.at(-1)![0]),
      new Point(side[0][0])
    ])
    if (
      isThin(strip, tolerance) &&
      sides.every(([end, start]) => end.isClose(start, 2 * tolerance))
    ) {
      slivers.push({ strip, sides })
    } else {
      this.areas.push(strip)
    }
  }
}

// A stretch of a part within a span, with the strips that the pen sweeps
// along it, cached for the times that fitting asks for once per end:
class Piece {
  #sweep: ProfileSweep
  #part: PenPart
  #span: Span
  #isStraight: boolean
  #cache = new Map<number, Strip[]>()

  constructor(
    sweep: ProfileSweep,
    part: PenPart,
    span: Span,
    isStraight: boolean
  ) {
    this.#sweep = sweep
    this.#part = part
    this.#span = span
    this.#isStraight = isStraight
  }

  getStrips(t: number): Strip[] {
    let strips = this.#cache.get(t)
    if (!strips) {
      strips = this.#sweep.getContacts(this.#part, t, this.#span).strips
      this.#cache.set(t, strips)
    }
    return strips
  }

  // Returns the curve's point, for the sides where a change between the samples
  // took their strip away, as it lies within the pen too. The sides reach
  // it in directions of their own:
  getCenter(t: number): SidePoint {
    return { point: getCurvePoint(this.#part.v, t), derivative: new Point() }
  }

  getEnd(t: number, j: number, end: 'from' | 'to'): SidePoint {
    return this.getStrips(t)[j]?.[end] ?? this.getCenter(t)
  }

  // Returns the side along the points that the function returns from t0 to t1:
  getSide(evaluate: (t: number) => SidePoint, t0: number, t1: number): Side {
    if (this.#isStraight) {
      const zero = new Point()
      const side = createSide(evaluate(t0).point)
      addCurve(side, zero, evaluate(t1).point, zero)
      return side
    } else {
      return fitSide(evaluate, t0, t1, this.#sweep.stroke.tolerance)
    }
  }
}

// Returns the side of one of the slivers that ends at the point, from its
// start, or only the point:
function getSliverSide(slivers: Sliver[], point: Point): Point[] {
  for (const { sides } of slivers) {
    for (const [end, start] of sides) {
      if (end.isClose(point, GEOMETRIC_EPSILON)) return [start, point]
    }
  }
  return [point]
}

// Returns the times between the first and the last sample where the strips
// of getStrips() change, in order: twice the same time where a strip folds
// over, and the times right before and after where strips appear, vanish or
// trade places, with the strips on both sides. The samples only need to be
// close enough to tell the strips of neighboring ones apart:
function getSplits(
  getStrips: (t: number) => Strip[],
  samples: number[]
): Split[] {
  const ta = samples[0]
  const tb = samples.at(-1)!
  const splits: Split[] = [[ta, ta], [tb, tb]]
  let t0 = ta
  let s0 = getStrips(ta)
  for (let i = 1; i < samples.length; i++) {
    const t1 = samples[i]
    const s1 = getStrips(t1)
    if (
      isSame(s1, s0) &&
      !isClose(s1, s0) &&
      t1 - t0 > CURVETIME_EPSILON
    ) {
      // Sample halfway before going on:
      samples.splice(i--, 0, (t0 + t1) / 2)
      continue
    }
    // There may be more than one change between the samples:
    while (!isSame(s1, s0)) {
      let t = t0
      let u = t1
      let last = s0
      for (let j = 0; j < maxHalvings; j++) {
        const middle = (t + u) / 2
        const strips = getStrips(middle)
        // Close to the last ones too, to find the first of the changes:
        if (isSame(strips, s0) && isClose(strips, last)) {
          t = middle
          last = strips
        } else {
          u = middle
        }
      }
      const next = getStrips(u)
      // Where they only moved too fast for the samples, nothing changes:
      if (!isSame(next, last) || !isClose(next, last)) {
        splits.push([t, u, last.concat(next)])
      }
      t0 = u
      s0 = next
    }
    for (let j = 0; j < s0.length; j++) {
      const m0 = getMotions(s0[j])
      const m1 = getMotions(s1[j])
      const getMotion = (t: number, k: number) => {
        const strip = getStrips(t)[j]
        return strip ? getMotions(strip)[k] : 0
      }
      const addChange = (
        k: number,
        from: number,
        to: number,
        motion1: number,
        motion2: number
      ) => {
        const t = findSignChange(
          t => getMotion(t, k),
          from,
          to,
          motion1,
          motion2,
          CURVETIME_EPSILON
        )
        splits.push([t, t])
        return t
      }
      for (let k = 0; k < 2; k++) {
        if (m0[k] * m1[k] < 0) {
          const t = addChange(k, t0, t1, m0[k], m1[k])
          // The other end may change twice between the samples, around
          // this change, where its motion has the other sign:
          const other = 1 - k
          const m = getMotion(t, other)
          if (m0[other] * m1[other] > 0 && m0[other] * m < 0) {
            addChange(other, t0, t, m0[other], m)
            addChange(other, t, t1, m, m1[other])
          }
        }
      }
    }
    t0 = t1
    s0 = s1
  }
  return splits.sort((a, b) => a[0] - b[0])
}

// Returns the strip between the two sides, resolved. Between two lines, it is a
// quadrilateral, which only needs its orientation if neither its sides nor
// its ends cross:
function createStrip(side1: Side, side2: Side): RegionValues {
  const region = createRegion(joinSides(side1, side2))
  if (
    side1.length === 2 &&
    side2.length === 2 &&
    !hasHandles(side1[0], side1[1]) &&
    !hasHandles(side2[0], side2[1])
  ) {
    const [from1, to1] = side1.map(([point]) => new Point(point))
    const [from2, to2] = side2.map(([point]) => new Point(point))
    const isCrossing = (p1: Point, p2: Point, p3: Point, p4: Point) =>
      !!Line.intersect(
        p1.x, p1.y, p2.x - p1.x, p2.y - p1.y,
        p3.x, p3.y, p4.x - p3.x, p4.y - p3.y,
        true
      )
    if (
      !isCrossing(from1, to1, from2, to2) &&
      !isCrossing(from1, from2, to1, to2)
    ) {
      return getPathArea(region.paths[0]) < 0
        ? createRegion(joinSides(side2, side1))
        : region
    }
  }
  return uniteRegions([region])
}

function createPart(
  v: CurveValues,
  offset: number,
  length: number
): PenPart {
  return { v, offset, length, curveLength: getCurveLength(v), slivers: [] }
}

// Returns about how far the sides move along the path as the pen changes, or
// how far they jump where it changes at other rates than the one before, by
// the pen's size:
function getRate(
  { a, b, da, db, dAngle }: Pen,
  before = { da: 0, db: 0, dAngle: 0 }
): number {
  const size = max(a, b)
  return (
    size * (
      abs(da - before.da) +
      abs(db - before.db) +
      size * abs(dAngle - before.dAngle)
    )
  )
}

// Checks whether two of the pens' offsets lie at the offset, as a step:
function isStep(offsets: number[], offset: number): boolean {
  return offsets.indexOf(offset) !== offsets.lastIndexOf(offset)
}

// Checks whether the ends of the strips meet those of the strips after them:
function isMeeting(strips1: Strip[], strips2: Strip[]): boolean {
  return (
    strips1.length === strips2.length &&
    strips1.every(
      ({ from, to }, i) => (
        from.point.isClose(strips2[i].from.point, GEOMETRIC_EPSILON) &&
        to.point.isClose(strips2[i].to.point, GEOMETRIC_EPSILON)
      )
    )
  )
}

// Checks whether the pens have the same size and angle:
function isSamePen(pen1: Pen, pen2: Pen): boolean {
  return pen1.a === pen2.a && pen1.b === pen2.b && pen1.angle === pen2.angle
}

// Checks whether the pen is the same at two offsets and doesn't change at
// either, and so not between them:
function isConstant(pen1: Pen, pen2: Pen): boolean {
  const isSteady = (pen: Pen) => (
    !pen.da &&
    !pen.db &&
    !pen.dAngle &&
    !pen.dda &&
    !pen.ddb &&
    !pen.ddAngle
  )
  return isSamePen(pen1, pen2) && isSteady(pen1) && isSteady(pen2)
}

// Returns the motions of the strip's ends across the line between them:
function getMotions(strip: Strip): [number, number] {
  const vector = strip.to.point.subtract(strip.from.point)
  const normal = new Point(-vector.y, vector.x)
  return [
    strip.from.derivative.dot(normal),
    strip.to.derivative.dot(normal)
  ]
}

// Checks whether the fitted side moves away from where it starts by
// more than the tolerance, with the handles that bound it:
function isMoving(side: Side, tolerance: number): boolean {
  const point = new Point(side[0][0])
  return side.some(
    ([other, handleIn, handleOut]) => (
      point.getDistance(other) > tolerance ||
      point.getDistance(new Point(other).add(handleIn)) > tolerance ||
      point.getDistance(new Point(other).add(handleOut)) > tolerance
    )
  )
}

// Checks whether the strips are the same ones as before, in the same
// order, by the angles on the pen where they start:
function isSame(strips: Strip[], before: Strip[]): boolean {
  return (
    strips.length === before.length &&
    strips.every(({ from: { phi } }, i) =>
      before.every(
        (other, j) => (
          j === i ||
          getAngle(phi, other.from.phi) >= getAngle(phi, before[i].from.phi)
        )
      )
    )
  )
}

// Checks whether the ends of the same strips moved less than maxStripMove on
// the pen, and less than half the width of narrow strips, which can jump
// without moving that far:
function isClose(strips: Strip[], before: Strip[]): boolean {
  return strips.every((strip, i) => {
    const other = before[i]
    const limit = min(
      maxStripMove,
      max(getStripWidth(strip), getStripWidth(other)) / 2
    )
    return (
      getAngle(strip.from.phi, other.from.phi) < limit &&
      getAngle(strip.to.phi, other.to.phi) < limit
    )
  })
}

// Returns the point that stands still across the strip, where its ends'
// motions cancel. It moves along the strip once it `hasStarted`, except at
// the ends, which it leaves in a turn:
function getStillPoint(strip: Strip, hasStarted: boolean): SidePoint {
  const motions = getMotions(strip)
  const { point } = strip.from
  const vector = strip.to.point.subtract(point)
  // Within the strip, also where its motions vary more than the samples tell:
  const factor = clamp(motions[0] / (motions[0] - motions[1]), 0, 1)
  return {
    point: point.add(vector.multiply(factor)),
    derivative: hasStarted && factor > 0 && factor < 1 ? vector : new Point()
  }
}

// Returns the pieces of the arcs that lie within the arc:
function intersectArcs(arcs: PenArc[], arc: PenArc): PenArc[] {
  const pieces: PenArc[] = []
  for (const { phi, sweep, from, to } of arcs) {
    const shift = modulo(arc.phi - phi, full)
    for (const start of [shift - full, shift]) {
      const begin = max(start, 0)
      const end = min(start + arc.sweep, sweep)
      if (end > begin) {
        pieces.push({
          phi: phi + begin,
          sweep: end - begin,
          from: start > 0 ? arc.from : from,
          to: start + arc.sweep < sweep ? arc.to : to
        })
      }
    }
  }
  return pieces
}
