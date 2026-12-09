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
var _a;
import { Base, Style, clamp, defineStyleAccessors, equals, registerClasses, serialize, textStyleDefaults } from "../internal.js";
const { min, max } = Math;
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
    _story;
    _start;
    _end;
    _style;
    constructor(story, start, end) {
        super();
        const { length } = story._content;
        this._story = story;
        this._start = clamp(start, 0, length);
        this._end = clamp(end, this._start, length);
        this._style = Style._create(null, this);
    }
    /**
     * Sets the properties of the passed object literal on the range, e.g. its
     * style properties.
     *
     * @param props an object describing the properties to set
     */
    set(props) {
        Object.assign(this, props);
        return this;
    }
    /**
     * The story the range is part of.
     */
    get story() {
        return this._story;
    }
    /**
     * The index of the range's first character.
     */
    get start() {
        return this._start;
    }
    /**
     * The index after the range's last character.
     */
    get end() {
        return this._end;
    }
    /**
     * The content of the range.
     */
    get content() {
        return this._story._content.slice(this._start, this._end);
    }
    /**
     * The style of the range: of its characters, and of the paragraphs it
     * touches.
     */
    get style() {
        return this._style;
    }
    set style(style) {
        this._style.set(style);
    }
    _getStyleDefaults() {
        return textStyleDefaults;
    }
    // The range's style stands for those of the text's runs and paragraphs
    // that it covers, see Style#_get() and Style#_set():
    _getStyles(key) {
        return this._story._getRangeStyles(key, this._start, this._end);
    }
    _getStylesToSet(key) {
        return this._story._getRangeStylesToSet(key, this._start, this._end);
    }
    _changed(flags) {
        this._story._changed(flags);
    }
    // Returns the range's content and its style properties that differ from the
    // defaults, and that it has throughout:
    toJSON() {
        const style = this._style;
        const defaults = style._defaults;
        const json = {
            start: this._start,
            end: this._end,
            content: this.content
        };
        for (const key of Style.keys) {
            const value = style._get(key);
            if (value !== undefined && !equals(value, defaults[key])) {
                json[key] = serialize(value);
            }
        }
        return json;
    }
    /**
     * Returns the content of the range, as {@link #content}.
     *
     * @return the content of the range
     */
    toString() {
        return this.content;
    }
    /**
     * The runs of the story within the range, clipped to it.
     */
    get runs() {
        return this.#getWithin(this._story.runs);
    }
    /**
     * The paragraphs of the story within the range, clipped to it. An empty
     * paragraph is within it where the range holds its place.
     */
    get paragraphs() {
        return this.#getWithin(this._story.paragraphs);
    }
    /**
     * The words of the story within the range, clipped to it.
     */
    get words() {
        return this.#getWithin(this._story.words);
    }
    /**
     * The letters of the story within the range, clipped to it.
     */
    get letters() {
        return this.#getWithin(this._story.letters);
    }
    // Returns the ranges of the story within this range, clipped to it. An
    // empty range is within it where this range holds its place:
    #getWithin(ranges) {
        const start = this._start;
        const end = this._end;
        return ranges
            .filter(range => (range._start < end && range._end > start || (range._start === range._end &&
            range._start >= start &&
            range._start <= end)))
            .map(range => new _a(this._story, max(range._start, start), min(range._end, end)));
    }
    static {
        registerClasses({ TextRange: this });
        // Text ranges have the same style accessors as items:
        defineStyleAccessors(this);
    }
}
_a = TextRange;
