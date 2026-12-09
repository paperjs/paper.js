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
  Style,
  clamp,
  defineStyleAccessors,
  equals,
  registerClasses,
  serialize,
  textStyleDefaults
} from '../internal.ts'
import type { Line } from '../basic/Line.ts'
import type { Rectangle } from '../basic/Rectangle.ts'
import type { TextStory } from './TextStory.ts'
import type { Props } from '../item/props.ts'
import type {
  ItemStyleProperties,
  StyleKey,
  StyleValues,
  TextStyleProperties
} from '../style/Style.ts'

const { min, max } = Math

// What TextStory#runs and TextStory#paragraphs take: the style properties of
// a range, with its place and content:
export type TextRangeProps = Props<Style> & {
  start?: number
  end?: number
  content?: string
}

/**
 * A part of a {@link TextStory}'s content, from its {@link #start} to its
 * {@link #end}, whose style is that of its letters and paragraphs: read, a
 * property is the one they share, or `undefined`; set, it changes them. It
 * has the style properties of text and items, except those of the text item
 * itself, such as its shadow, e.g. `text.words[0].fontSize = 24`.
 * A range is a snapshot of two indices: changing styles never moves it, but
 * changing the content leaves ranges taken before out of date, as indices
 * into any string.
 *
 * @classexample {@paperscript}
 * var text = new PointText({
 *     point: [20, 50],
 *     content: 'Every word its size',
 *     fillColor: 'black'
 * });
 * text.words.forEach(function(word) {
 *     word.fontSize = 8 + word.content.length * 3;
 * });
 */
export class TextRange extends Base {
  _story: TextStory
  _start: number
  _end: number
  _style: Style
  // The lines of a text item have these too, see TextItem#lines:
  declare baseline?: Line
  declare bounds?: Rectangle

  constructor(story: TextStory, start: number, end: number) {
    super()
    const { length } = story._content
    this._story = story
    this._start = clamp(start, 0, length)
    this._end = clamp(end, this._start, length)
    this._style = Style._create(null, this)
  }

  /**
   * Sets the properties of the passed object literal on the range, e.g. its
   * style properties.
   *
   * @param props an object describing the properties to set
   */
  set(props: Props<TextRange>): this {
    Object.assign(this, props)
    return this
  }

  /**
   * The story the range is part of.
   */
  get story(): TextStory {
    return this._story
  }

  /**
   * The index of the range's first character.
   */
  get start(): number {
    return this._start
  }

  /**
   * The index after the range's last character.
   */
  get end(): number {
    return this._end
  }

  /**
   * The content of the range.
   */
  get content(): string {
    return this._story._content.slice(this._start, this._end)
  }

  /**
   * The style of the range: of its characters, and of the paragraphs it
   * touches.
   */
  get style(): Style {
    return this._style
  }

  set style(style: Style | object) {
    this._style.set(style)
  }

  _getStyleDefaults(): StyleValues {
    return textStyleDefaults
  }

  // The range's style stands for those of the text's runs and paragraphs
  // that it covers, see Style#_get() and Style#_set():
  _getStyles(key: StyleKey): Style[] {
    return this._story._getRangeStyles(key, this._start, this._end)
  }

  _getStylesToSet(key: StyleKey): Style[] {
    return this._story._getRangeStylesToSet(key, this._start, this._end)
  }

  _changed(flags: number) {
    this._story._changed(flags)
  }

  // Returns the range's content and its style properties that differ from the
  // defaults, and that it has throughout:
  toJSON(): Record<string, any> {
    const style = this._style
    const defaults = style._defaults
    const json: Record<string, any> = {
      start: this._start,
      end: this._end,
      content: this.content
    }
    for (const key of Style.keys) {
      const value = style._get(key)
      if (value !== undefined && !equals(value, defaults[key])) {
        json[key] = serialize(value)
      }
    }
    return json
  }

  /**
   * Returns the content of the range, as {@link #content}.
   *
   * @return the content of the range
   */
  toString(): string {
    return this.content
  }

  /**
   * The runs of the story within the range, clipped to it.
   */
  get runs(): TextRange[] {
    return this.#getWithin(this._story.runs)
  }

  /**
   * The paragraphs of the story within the range, clipped to it. An empty
   * paragraph is within it where the range holds its place.
   */
  get paragraphs(): TextRange[] {
    return this.#getWithin(this._story.paragraphs)
  }

  /**
   * The words of the story within the range, clipped to it.
   */
  get words(): TextRange[] {
    return this.#getWithin(this._story.words)
  }

  /**
   * The letters of the story within the range, clipped to it.
   */
  get letters(): TextRange[] {
    return this.#getWithin(this._story.letters)
  }

  // Returns the ranges of the story within this range, clipped to it. An
  // empty range is within it where this range holds its place:
  #getWithin(ranges: TextRange[]): TextRange[] {
    const start = this._start
    const end = this._end
    return ranges
      .filter(
        range => (
          range._start < end && range._end > start || (
            range._start === range._end &&
            range._start >= start &&
            range._start <= end
          )
        )
      )
      .map(
        range =>
          new TextRange(
            this._story,
            max(range._start, start),
            min(range._end, end)
          )
      )
  }

  static {
    registerClasses({ TextRange: this })
    // Text ranges have the same style accessors as items:
    defineStyleAccessors(this)
  }
}

// The style properties, generated from Style's keys, see
// defineStyleAccessors():
export interface TextRange
  extends ItemStyleProperties, TextStyleProperties {}
