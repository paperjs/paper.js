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
  penKeys,
  registerClasses,
  serialize
} from '../internal.ts'
import type { Path } from './Path.ts'
import type { StrokeProfile } from './StrokeProfile.ts'
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts'

/**
 * The properties that a stroke profile stop can be created from.
 */
export type StrokeProfileStopProps = {
  offset?: number
  width?: number | null
  aspect?: number | null
  angle?: number | null
  smooth?: boolean
  // JSON stores the index of stops on paths instead of their offset, see
  // Path#strokeProfile:
  index?: number | null
}

/**
 * A stop of the stroke profile of a path, see {@link Path#strokeProfile}: the
 * pen that draws its stroke at an offset along the path, an ellipse with a
 * width, an aspect and an angle. Between the stops, each of them changes along
 * the path, in curves through smooth stops and in straight lines from the
 * others, see {@link #smooth}. A stop can set only some of them, and leave the
 * others to the stops around it.
 */
export class StrokeProfileStop extends Base {
  // Read and written by StrokeProfile:
  _path: Path | null
  // The index of the segment before the stop plus the fraction of the arc
  // length to the next segment, once the stop is on a path. JSON stores it
  // instead of the offset, see Path#strokeProfile:
  _index: number | null
  #offset: number
  // The values that the stop doesn't set are null:
  #width: number | null
  #aspect: number | null
  #angle: number | null
  #smooth: boolean
  declare _compactSerialize: boolean

  /**
   * Creates a stroke profile stop.
   *
   * @param object the properties of the stop, its `offset`, `width`,
   *     `aspect`, `angle` and `smooth`
   *
   * @example
   * var path = Path.line([20, 50], [180, 50]);
   * path.strokeColor = 'black';
   * path.strokeWidth = 10;
   * path.strokeProfile = [
   *     new StrokeProfileStop({ offset: 0, width: 0.5 }),
   *     new StrokeProfileStop({ offset: 160, width: 2 })
   * ];
   */
  constructor(object?: StrokeProfileStopProps) {
    super()
    const { index, offset, width, aspect, angle, smooth } = object ?? {}
    this._path = null
    this._index = index ?? null
    this.#offset = offset ?? 0
    this.#width = width ?? null
    this.#aspect = aspect ?? null
    this.#angle = angle ?? null
    this.#smooth = smooth !== false
  }

  /**
   * Returns a copy of the stop, without a path.
   *
   * @return a copy of the stop, without a path
   */
  clone(): StrokeProfileStop {
    return new StrokeProfileStop({
      offset: this.offset,
      width: this.#width,
      aspect: this.#aspect,
      angle: this.#angle,
      smooth: this.#smooth
    })
  }

  _serialize(options: JSONOptions, dictionary: JSONDictionary) {
    const props: StrokeProfileStopProps = this._path
      ? { index: this._index }
      : { offset: this.#offset }
    for (const key of penKeys) {
      const value = this[key]
      if (value != null) {
        props[key] = value
      }
    }
    if (!this.#smooth) {
      props.smooth = false
    }
    return serialize(props, options, true, dictionary)
  }

  // Attaches the stop to the profile of the path, at the index of its offset
  // if it has none yet, see StrokeProfile:
  _attach(path: Path, profile: StrokeProfile) {
    this._index ??= profile.getIndexAt(this.#offset)
    this._path = path
  }

  // Detaches the stop from its path, keeping its offset:
  _detach() {
    this.#offset = this.offset
    this._index = this._path = null
  }

  #changed() {
    this._path?._changed(ChangeFlag.STROKE)
  }

  /**
   * The path whose stroke profile the stop is part of.
   */
  get path(): Path | null {
    return this._path
  }

  /**
   * The offset of the stop along its path, as in
   * {@link Path#getPointAt(offset)}. Unlike the offset of gradient stops, it
   * is a length, not a fraction. The stop stays between the same segments
   * when they move, so its offset changes with the lengths of the curves
   * before it.
   */
  get offset(): number {
    // Stops on paths are in their profiles, with an index:
    const profile = this._path?._strokeProfile
    return profile ? profile.getOffsetAt(this._index!) : this.#offset
  }

  set offset(offset: number) {
    const profile = this._path?._strokeProfile
    if (profile) {
      this._index = profile.getIndexAt(offset)
      profile.sort()
      this.#changed()
    } else {
      this.#offset = offset
    }
  }

  /**
   * The width of the pen at the stop, as a factor of the path's
   * {@link Style#strokeWidth}: `1` for the stroke width, `2` for twice
   * as wide. Stops without a width leave it to the stops around them, and
   * without any, it is `1`.
   */
  get width(): number | null {
    return this.#width
  }

  set width(width: number | null) {
    this.#width = width
    this.#changed()
  }

  /**
   * The aspect of the pen at the stop: its height as a factor of its width,
   * `1` for a round pen, less for a flat nib. Stops without an aspect leave
   * it to the stops around them, and without any, it is `1`.
   */
  get aspect(): number | null {
    return this.#aspect
  }

  set aspect(aspect: number | null) {
    this.#aspect = aspect
    this.#changed()
  }

  /**
   * The angle of the pen at the stop, in degrees, in the path's coordinates.
   * Angles aren't wrapped: from `0` at one stop to `720` at the next, the
   * pen turns twice. Stops without an angle leave it to the stops around
   * them, and without any, it is `0`.
   */
  get angle(): number | null {
    return this.#angle
  }

  set angle(angle: number | null) {
    this.#angle = angle
    this.#changed()
  }

  /**
   * Specifies whether the values pass through the stop in a curve. Where a
   * value rises or falls through the stop, between a smaller and a larger
   * one, it passes it at a slant. Where it turns at the stop, as at a peak, and
   * at the first and the last stop of an open path, it arrives and leaves
   * flat. Between two smooth stops, a value follows a cubic from one to the
   * other, without overshooting them. Without smoothing, the values change in
   * straight lines to the stops on either side.
   *
   * @default true
   */
  get smooth(): boolean {
    return this.#smooth
  }

  set smooth(smooth: boolean) {
    this.#smooth = !!smooth
    this.#changed()
  }

  /**
   * Checks whether the stop is equal to the supplied one.
   *
   * @param stop the stop to compare with
   * @return {@true if they are equal}
   */
  equals(stop: StrokeProfileStop): boolean {
    return (
      stop === this || (
        stop instanceof StrokeProfileStop &&
        this.#width === stop.#width &&
        this.#aspect === stop.#aspect &&
        this.#angle === stop.#angle &&
        this.#smooth === stop.#smooth && (
          this._path
            ? this._index === stop._index
            : this.#offset === stop.#offset
        )
      )
    )
  }

  static {
    registerClasses({ StrokeProfileStop: this })
    // JSON writes the stops of paths as plain objects:
    this.prototype._compactSerialize = true
  }
}
