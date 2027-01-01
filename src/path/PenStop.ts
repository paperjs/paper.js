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
  registerClasses,
  serialize
} from '../internal.ts'
import type { Path } from './Path.ts'
import type { PenProfile } from './PenProfile.ts'
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts'

/**
 * The properties that a pen stop can be created from.
 */
export type PenStopProps = {
  offset?: number
  scale?: number | null
  ratio?: number | null
  angle?: number | null
  smooth?: boolean | null
  // JSON stores the index of stops on paths instead of their offset, see
  // Path#penProfile:
  index?: number | null
}

/**
 * What a pen can be passed as, where a function takes one.
 */
export type PenStopLike = PenStop | PenStopProps

// A stop of a stroke profile in JSON of 0.17:
export type LegacyStop = {
  index: number
  width?: number | null
  aspect?: number | null
  angle?: number | null
  smooth?: boolean
}

/**
 * A stop of the pen profile of a path, see {@link Path#penProfile}: the
 * pen that draws its stroke at an offset along the path, an ellipse with a
 * scale, a ratio and an angle. Between the stops, each of them changes along
 * the path, in curves through smooth stops and in straight lines from the
 * others, see {@link #smooth}. A stop can set only some of them, and leave the
 * others to the stops around it.
 */
export class PenStop extends Base {
  // Read and written by PenProfile:
  _path: Path | null
  // The index of the segment before the stop plus the fraction of the arc
  // length to the next segment, once the stop is on a path. JSON stores it
  // instead of the offset, see Path#penProfile:
  _index: number | null
  #offset: number
  // The values that the stop doesn't set are null:
  #scale: number | null
  #ratio: number | null
  #angle: number | null
  #smooth: boolean | null
  declare _compactSerialize: boolean

  /**
   * Creates a pen stop.
   *
   * @param object the properties of the stop, its `offset`, `scale`,
   *     `ratio`, `angle` and `smooth`
   *
   * @example
   * var path = Path.line([20, 50], [180, 50]);
   * path.strokeColor = 'black';
   * path.strokeWidth = 10;
   * path.penProfile = [
   *     new PenStop({ offset: 0, scale: 0.5 }),
   *     new PenStop({ offset: 160, scale: 2 })
   * ];
   */
  constructor(object?: PenStopProps) {
    super()
    const { index, offset, scale, ratio, angle, smooth } = object ?? {}
    this._path = null
    this._index = index ?? null
    this.#offset = offset ?? 0
    this.#scale = scale ?? null
    this.#ratio = ratio ?? null
    this.#angle = angle ?? null
    this.#smooth = smooth ?? null
  }

  /**
   * Returns a copy of the stop, without a path.
   *
   * @return a copy of the stop, without a path
   */
  clone(): PenStop {
    return new PenStop(this)
  }

  _serialize(options: JsonOptions, dictionary: JsonDictionary) {
    return serialize(this._getProps(), options, true, dictionary)
  }

  // Returns the place of the stop and the values that it sets:
  _getProps(): PenStopProps {
    const { _index: index, scale, ratio, angle, smooth } = this
    const props = {
      ...(this._path ? { index } : { offset: this.#offset }),
      scale,
      ratio,
      angle,
      smooth
    }
    return Object.fromEntries(
      Object.entries(props).filter(([, value]) => value != null)
    )
  }

  // Attaches the stop to the profile of the path, at the index of its offset
  // if it has none yet, see PenProfile:
  _attach(path: Path, profile: PenProfile) {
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
   * The path whose pen profile the stop is part of.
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
    const profile = this._path?._penProfile
    return profile ? profile.getOffsetAt(this._index!) : this.#offset
  }

  set offset(offset: number) {
    const profile = this._path?._penProfile
    if (profile) {
      this._index = profile.getIndexAt(offset)
      profile.sort()
      this.#changed()
    } else {
      this.#offset = offset
    }
  }

  /**
   * The scale of the pen at the stop, as a factor of the path's
   * {@link Style#strokeWidth}: `1` for the stroke width, `2` for twice
   * as wide. Stops without a scale leave it to the stops around them, and
   * without any, it is `1`.
   */
  get scale(): number | null {
    return this.#scale
  }

  set scale(scale: number | null) {
    this.#scale = scale
    this.#changed()
  }

  /**
   * The ratio of the pen at the stop: its height as a factor of its scale,
   * `1` for a round pen, less for a flat nib. Stops without a ratio leave
   * it to the stops around them, and without any, it is `1`.
   */
  get ratio(): number | null {
    return this.#ratio
  }

  set ratio(ratio: number | null) {
    this.#ratio = ratio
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
   * Specifies whether the values pass through the stop in a curve. By default,
   * with `null`, they do so where the path runs through the stop without a
   * corner, and change in straight lines at corners and at the ends of open
   * paths.
   *
   * Where a value rises or falls through a smooth stop, between a smaller and a
   * larger one, it passes it at a slant. Where it turns at the stop, as at a
   * peak, and at the first and the last stop, it arrives and leaves flat.
   * Between two smooth stops, a value follows a cubic from one to the other,
   * without overshooting them. Without smoothing, the values change in straight
   * lines to the stops on either side.
   *
   * @default null
   */
  get smooth(): boolean | null {
    return this.#smooth
  }

  set smooth(smooth: boolean | null) {
    this.#smooth = smooth
    this.#changed()
  }

  /**
   * Checks whether the stop is equal to the supplied one.
   *
   * @param stop the stop to compare with
   * @return {@true if they are equal}
   */
  equals(stop: PenStop): boolean {
    return (
      stop === this || (
        stop instanceof PenStop &&
        this.#scale === stop.#scale &&
        this.#ratio === stop.#ratio &&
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
    registerClasses({ PenStop: this })
    // JSON writes the stops of paths as plain objects:
    this.prototype._compactSerialize = true
  }
}
