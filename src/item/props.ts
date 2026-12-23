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

import type { Point, PointLike } from '../basic/Point.ts'
import type { Size, SizeLike } from '../basic/Size.ts'
import type { Rectangle, RectangleLike } from '../basic/Rectangle.ts'
import type { Color, ColorLike } from '../style/Color.ts'
import type { Style } from '../style/Style.ts'
import type { Segment, SegmentLike } from '../path/Segment.ts'
import type { Item } from './Item.ts'
import type { Project } from './Project.ts'

type IfEquals<X, Y, A, B> =
  (<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2 ? A : B

// The names of the properties of an object that can be set: not its methods,
// its read-only properties or its internals.
type WritableKeys<T> = {
  [K in keyof T]-?: K extends `_${string}`
    ? never
    : T[K] extends (...args: any[]) => any
      ? never
      : IfEquals<{ [Q in K]: T[K] }, { -readonly [Q in K]: T[K] }, K, never>
}[keyof T]

// The forms that the setters take for the values that the getters return:
type Like<T> = T extends Point
  ? PointLike
  : T extends Size
    ? SizeLike
    : T extends Rectangle
      ? RectangleLike
      : T extends Color
        ? ColorLike
        : T extends Style
          ? Style | Props<Style>
          : T extends Segment[]
            ? SegmentLike[]
            : T

/**
 * The properties of an object that can be set, in the forms that its setters
 * take, as `set()` takes them.
 */
export type Props<T> = { [K in WritableKeys<T>]?: Like<T[K]> }

/**
 * Where the methods that create an item from another one put it: above the
 * other item, or not in the scene graph. A boolean stands for `insert`, which
 * is `settings.insertItems` by default.
 */
export type InsertOptions = { insert?: boolean } | boolean

/**
 * The properties that an item can be created with, see
 * {@link Item#set(props)}, and where it goes: `insert: false` keeps it out
 * of the scene graph, `parent` and `project` insert it there.
 */
export type ItemProps<T> = Props<T> & {
  insert?: boolean
  parent?: Item
  project?: Project
  /** @internal */
  internal?: boolean
}
