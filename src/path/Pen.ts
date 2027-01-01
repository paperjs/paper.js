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
  equals,
  getPlainPen,
  penOptions,
  registerClasses,
  serialize
} from '../internal.ts'
import type { PenOption, PlainPen } from '../values/profile.ts'
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts'

/**
 * The properties that a pen can be created from, as an object.
 */
export type PenProps = {
  scale?: number | null
  ratio?: number | null
  angle?: number | null
  smooth?: boolean | null
}

// The side of a segment that a pen is on, or both:
export type PenSide = 'in' | 'out' | null

// What the pens of segments and path items read from and write to:
export interface PenOwner {
  _getPenValue(key: PenOption, side: PenSide): any
  _setPenValue(key: PenOption, value: unknown, side: PenSide): void
}

/**
 * The pen that draws the stroke of a path, an ellipse. Its size is a factor of
 * the path's {@link Style#strokeWidth}, and it can be flat and turned, as a
 * broad nib.
 *
 * The pens of a path's segments form its stroke profile: each value of a
 * {@link Segment#pen} that is set is a keyframe. Between two of them, the value
 * changes along the path, and before the first and after the last one, it stays
 * as it is there. So a single pen anywhere on the path draws all of it, see
 * {@link PathItem#pen}. On closed paths, the values change from the last one
 * back to the first.
 *
 * The pens of segments and paths are linked to them: changing their values
 * changes the path. Values that aren't set are `null`. Where a pen stands for
 * several ones that differ in a value, such as {@link PathItem#pen} for those
 * of all segments, that value is `undefined`, and setting it sets it on all.
 *
 * @example {@paperscript}
 * var path = new Path([20, 70], [80, 30], [140, 70]);
 * path.strokeColor = 'black';
 * path.strokeWidth = 10;
 *
 * // From thin to thick, and back:
 * path.firstSegment.pen.scale = 0.2;
 * path.segments[1].pen.scale = 2;
 * path.lastSegment.pen.scale = 0.2;
 */
export class Pen extends Base {
  #pen: PlainPen | null
  #owner: PenOwner | null
  #side: PenSide

  /**
   * Creates a pen.
   *
   * @param [pen] the `scale`, `ratio`, `angle` and `smooth` of the pen
   *
   * @example
   * var nib = new Pen({ ratio: 0.3, angle: -35 });
   * path.pen = nib;
   */
  constructor(pen?: PenProps | null)
  /** @internal */
  constructor(pen: null, owner: PenOwner, side?: PenSide)
  constructor(
    pen?: PenProps | null, owner: PenOwner | null = null, side: PenSide = null
  ) {
    super()
    this.#pen = getPlainPen(pen)
    this.#owner = owner
    this.#side = side
  }

  /**
   * The size of the pen as a factor of the path's {@link Style#strokeWidth}:
   * `1` for the stroke width, `2` for twice as wide. Where no segment of a path
   * sets it, it is `1`.
   */
  get scale(): number | null {
    return this.#get('scale')
  }

  set scale(scale: number | null) {
    this.#set('scale', scale)
  }

  /**
   * The ratio of the pen's height to its width: `1` for a round pen, less for a
   * flat nib. Where no segment of a path sets it, it is `1`.
   */
  get ratio(): number | null {
    return this.#get('ratio')
  }

  set ratio(ratio: number | null) {
    this.#set('ratio', ratio)
  }

  /**
   * The angle of the pen in degrees, in the path's coordinates. Angles aren't
   * wrapped: from `0` at one segment to `720` at the next, the pen turns twice,
   * and for a short turn from `-80` across the vertical, go on to `-100`, not
   * to `80`. Where no segment of a path sets it, it is `0`.
   */
  get angle(): number | null {
    return this.#get('angle')
  }

  set angle(angle: number | null) {
    this.#set('angle', angle)
  }

  /**
   * Specifies whether the values ease into the segment and out of it. By
   * default, when it is `null`, they do where the path runs through the segment
   * without a corner, and change in straight lines at corners and at the ends
   * of open paths.
   *
   * Where a value rises or falls through an eased segment, it passes it at a
   * slant, and where it turns there, as at a peak, it is flat.
   *
   * @default null
   */
  get smooth(): boolean | null {
    return this.#get('smooth')
  }

  set smooth(smooth: boolean | null) {
    this.#set('smooth', smooth)
  }

  #get(key: PenOption): any {
    return this.#owner
      ? this.#owner._getPenValue(key, this.#side)
      : (this.#pen?.[key] ?? null)
  }

  #set(key: PenOption, value: unknown) {
    if (this.#owner) {
      this.#owner._setPenValue(key, value, this.#side)
    } else {
      this.#pen = getPlainPen({ ...this.#pen, [key]: value })
    }
  }

  /**
   * Returns a copy of the pen that isn't linked to a segment or path.
   *
   * @return a copy of the pen
   */
  clone(): Pen {
    return new Pen(this)
  }

  /**
   * Checks whether the pen has the same values as the supplied one. Pens that
   * stand for several ones with different values aren't equal to any.
   *
   * @param pen the pen to compare with
   * @return {@true if they are equal}
   */
  equals(pen: Pen): boolean {
    return (
      pen instanceof Pen &&
      penOptions.every(
        key => this[key] !== undefined && equals(this[key], pen[key])
      )
    )
  }

  _serialize(options: JsonOptions, dictionary: JsonDictionary) {
    return serialize([getPlainPen(this) ?? {}], options, true, dictionary)
  }

  static {
    registerClasses({ Pen: this })
  }
}

// Returns the value that the pens share, or undefined if they differ in it:
export function getSharedPenValue(
  pens: (PlainPen | null)[],
  key: PenOption
): number | boolean | null | undefined {
  const value = pens[0]?.[key] ?? null
  return pens.every(pen => (pen?.[key] ?? null) === value) ? value : undefined
}
