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
  Point,
  getCurvature,
  getCurveNormal,
  getCurvePoint,
  getCurveTangent,
  getCurveTimeOf,
  getCurveValues,
  getWeightedCurveNormal,
  getWeightedCurveTangent,
  isFlatCurve,
  isStraightCurve,
  registerClasses,
  subdivideCurve
} from '../internal.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { Path } from './Path.ts'
import type { Segment } from './Segment.ts'
import type { CurveValues } from '../values/curve.ts'

interface Part {
  offset: number
  curve: CurveValues
  index: number
  time: number
  isStraight: boolean
}

// After quite a bit of testing, a flatness of 0.25 appears to offer a good
// trade-off between speed and precision for display purposes, with curves
// subdivided at most 32 times:
const defaultFlatness = 0.25
const defaultRecursion = 32

const { sqrt } = Math

/**
 * @private
 */
export class PathFlattener extends Base {
  #curves: CurveValues[]
  parts: Part[]
  length: number
  #index: number

  /**
   * Creates a path flattener for the given path. The flattener converts
   * curves into a sequence of straight lines by the use of curve-subdivision
   * with an allowed maximum error to create a lookup table that maps curve-
   * time to path offsets, and can be used for efficient iteration over the
   * full length of the path, and getting points / tangents / normals and
   * curvature in path offset space.
   *
   * @param path the path to create the flattener for
   * @param [options] the options of the flattener
   * @option [options.flatness=0.25] {Number} the maximum error allowed for
   *     the straight lines to deviate from the original curves
   * @option [options.maxRecursion=32] {Number} the maximum amount of
   *     recursion in curve subdivision when mapping offsets to curve
   *     parameters
   * @option [options.ignoreStraight=false] {Boolean} if only interested in
   *     the result of the sub-division (e.g. for path flattening), passing
   *     `true` will protect straight curves from being subdivided for
   *     curve-time translation
   * @option [options.matrix] {Matrix} the matrix by which to transform the
   *     path's coordinates without modifying the actual path
   */
  constructor(
    path: Path,
    {
      flatness,
      maxRecursion = defaultRecursion,
      ignoreStraight = false,
      matrix
    }: {
      flatness?: number
      maxRecursion?: number
      ignoreStraight?: boolean
      matrix?: Matrix | null
    } = {}
  ) {
    super()
    // Instead of relying on path.curves, we only use segments here and
    // get the curve values from them.
    // The curve values as Curve#values holds them:
    const curves: CurveValues[] = []
    const parts: Part[] = [] // The calculated, subdivided parts of the path
    let length = 0 // The total length of the path
    // A flatness of 0 takes the default too, as no curve is ever that flat:
    const tolerance = flatness || defaultFlatness
    const minSpan = 1 / maxRecursion
    const segments = path._segments

    // Adds the values of the curve between the segments and its parts:
    function addCurve(segment1: Segment, segment2: Segment) {
      const curve = getCurveValues(segment1, segment2, matrix)
      curves.push(curve)
      computeParts(curve, segment1._index!, 0, 1)
    }

    function computeParts(
      curve: CurveValues, index: number,
      t1: number, t2: number
    ) {
      // Check if the t-span is big enough for subdivision.
      if (
        (t2 - t1) > minSpan &&
        !(ignoreStraight && isStraightCurve(curve)) &&
        !isFlatCurve(curve, tolerance)
      ) {
        const halves = subdivideCurve(curve, 0.5)
        const tMid = (t1 + t2) / 2
        // Recursively subdivide and compute parts again.
        computeParts(halves[0], index, t1, tMid)
        computeParts(halves[1], index, tMid, t2)
      } else {
        // The length of the curve as a line, with sqrt() as hypot() is slower:
        const dx = curve[6] - curve[0]
        const dy = curve[7] - curve[1]
        const distance = sqrt(dx * dx + dy * dy)
        if (distance > 0) {
          length += distance
          parts.push({
            offset: length,
            curve,
            index,
            time: t2,
            // On straight parts, curve-time doesn't follow their
            // length, see #get():
            isStraight: isStraightCurve(curve)
          })
        }
      }
    }

    for (let i = 1, l = segments.length; i < l; i++) {
      addCurve(segments[i - 1], segments[i])
    }
    if (path._closed && segments.length) {
      addCurve(segments.at(-1)!, segments[0])
    }
    this.#curves = curves
    this.parts = parts
    this.length = length
    // Keep the index of the part where #get() last was, to optimize for
    // iterator-like use of the flattener:
    this.#index = 0
  }

  #get(offset: number): { index: number; time: number } {
    // Make sure we're not beyond the requested offset already. Search the
    // start position backwards from where to then process the loop below.
    const { parts } = this
    const { length } = parts
    let i: number
    let j = this.#index
    for (;;) {
      i = j
      if (!j || parts[--j].offset < offset) break
    }
    // Find the part that succeeds the given offset, then interpolate
    // with the previous part
    for (; i < length; i++) {
      const part = parts[i]
      if (part.offset >= offset) {
        // Found the right part, remember current position
        this.#index = i
        // Get the previous part to linearly interpolate the curve parameter
        const previous = parts[i - 1]
        // Make sure we only use the previous parameter value if it's
        // for the same curve, by checking index. Use 0 otherwise.
        const previousTime = previous?.index === part.index ? previous.time : 0
        const previousOffset = previous?.offset ?? 0
        let factor = (offset - previousOffset) / (part.offset - previousOffset)
        if (part.isStraight) {
          // The part's time at the point on its line:
          const v = part.curve
          factor = getCurveTimeOf(
            v,
            new Point(
              v[0] + (v[6] - v[0]) * factor,
              v[1] + (v[7] - v[1]) * factor
            )
          )!
        }
        return {
          index: part.index,
          // Interpolate
          time: previousTime + (part.time - previousTime) * factor
        }
      }
    }
    // If we're still here, return last one (or start if zero-length)
    return length
      ? { index: parts[length - 1].index, time: 1 }
      : { index: 0, time: 0 }
  }

  // Returns the point of the path at the offset:
  getPointAt(offset: number): Point | null {
    return this.#evaluate(offset, getCurvePoint)
  }

  // Returns the normalized tangent of the path at the offset:
  getTangentAt(offset: number): Point | null {
    return this.#evaluate(offset, getCurveTangent)
  }

  // Returns the normal of the path at the offset:
  getNormalAt(offset: number): Point | null {
    return this.#evaluate(offset, getCurveNormal)
  }

  // Returns the weighted tangent of the path at the offset:
  getWeightedTangentAt(offset: number): Point | null {
    return this.#evaluate(offset, getWeightedCurveTangent)
  }

  // Returns the weighted normal of the path at the offset:
  getWeightedNormalAt(offset: number): Point | null {
    return this.#evaluate(offset, getWeightedCurveNormal)
  }

  // Returns the curvature of the path at the offset:
  getCurvatureAt(offset: number): number | null {
    return this.#evaluate(offset, getCurvature)
  }

  #evaluate<T>(
    offset: number,
    evaluate: (values: CurveValues, time: number) => T
  ): T | null {
    if (!this.#curves.length) return null
    const { index, time } = this.#get(offset)
    return evaluate(this.#curves[index], time)
  }

  static {
    registerClasses({ PathFlattener: this })
  }
}
