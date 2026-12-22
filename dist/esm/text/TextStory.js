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
import { Base, ChangeFlag, Style, TextRange, clamp, registerClasses, textStyleDefaults } from "../internal.js";
const { min, max } = Math;
// The line breaks that end paragraphs:
export const lineBreak = /\r\n|\n|\r/;
// The style properties of whole paragraphs, and of the text items themselves.
// All others are those of the characters, kept in runs:
export const paragraphKeys = new Set([
    'justification', 'justificationLast', 'justificationRanges', 'indentStart',
    'indentEnd', 'indentFirstLine', 'spaceBefore', 'spaceAfter', 'hyphenation',
    'lineWrap', 'tabStops', 'direction'
]);
export const itemKeys = new Set([
    'fillRule', 'strokeScaling', 'shadowColor', 'shadowBlur', 'shadowOffset',
    'selectedColor'
]);
/**
 * The text of one or more linked {@link TextItem}s, which it flows through in
 * order: its content, kept in runs of characters that share a style, and the
 * styles of its paragraphs. A text item that isn't linked has a story of its
 * own.
 */
export class TextStory extends Base {
    _content;
    _runs;
    _paragraphs;
    _items;
    // The letters, cached for the content that they are of:
    #letters = [];
    #lettersOf;
    constructor(items) {
        super();
        this._content = '';
        this._runs = [{ length: 0, style: Style._create(null, this) }];
        this._paragraphs = [Style._create(null, this)];
        this._items = items ?? [];
    }
    /**
     * The text items that the story flows through, in order.
     */
    get textItems() {
        return this._items.slice();
    }
    // Returns a copy of the story's content and styles, for the text items
    // `items`:
    _clone(items) {
        const story = new TextStory(items);
        story._content = this._content;
        story._runs = this._runs.map(run => ({
            length: run.length,
            style: Style._create(run.style, story)
        }));
        story._paragraphs = this._paragraphs.map(style => Style._create(style, story));
        return story;
    }
    // Joins the content and styles of the story `other` onto the end of this
    // one. The paragraph they meet in keeps this one's style:
    _append(other) {
        const runs = other._runs.map(run => ({
            length: run.length,
            style: Style._create(run.style, this)
        }));
        this._content += other._content;
        this.#setRuns(this._runs.concat(runs), runs[0]);
        this._paragraphs = this._paragraphs.concat(other._paragraphs.slice(1).map(style => Style._create(style, this)));
    }
    // Takes the content from `start` on out of the story, into a new one for
    // the text items `items`. The paragraph it breaks continues in both:
    _extract(start, items) {
        const rest = this._clone(items);
        const content = this._content;
        const paragraph = this._paragraphs[this.#countBreaks(content.slice(0, start))];
        rest.replace('', 0, start);
        rest._paragraphs[0] = Style._create(paragraph, rest);
        this.replace('', start, content.length);
        return rest;
    }
    _getStyleDefaults() {
        return textStyleDefaults;
    }
    // The styles of the runs and paragraphs are their own:
    _getStyles() {
        return null;
    }
    // Changes to the story change the text items it flows through, and colors
    // that change in place the paint of its runs:
    _changed(flags) {
        if (flags & ChangeFlag.PAINT) {
            for (const run of this._runs) {
                run.style._paint = undefined;
            }
        }
        for (const item of this._items) {
            item._changed(flags);
        }
    }
    /**
     * The text of the story, from the first of its text items to the last.
     *
     * @example {@paperscript}
     * // Setting the content of a PointText item:
     *
     * // Create a point-text item at {x: 30, y: 30}:
     * var text = new PointText(new Point(30, 30));
     * text.fillColor = 'black';
     *
     * // Set the content of the text item:
     * text.content = 'Hello world';
     *
     * @example {@paperscript}
     * // Interactive example, move your mouse over the view below:
     *
     * // Create a point-text item at {x: 30, y: 30}:
     * var text = new PointText(new Point(30, 30));
     * text.fillColor = 'black';
     *
     * text.content = 'Move your mouse over the view, to see its position';
     *
     * function onMouseMove(event) {
     *     // Each time the mouse is moved, set the content of
     *     // the point text to describe the position of the mouse:
     *     text.content = 'Your position is: ' + event.point.toString();
     * }
     */
    get content() {
        return this._content;
    }
    set content(content) {
        this.replace(content, 0, this._content.length);
    }
    /**
     * Replaces the content from `start` to `end`, or of a range, with new
     * content, which takes the style of the content it replaces, or of the
     * character before it when it's inserted.
     *
     * @param content the new content
     * @param start the index of the first character to replace, or the range
     *     to replace
     * @param end the index after the last character to replace, or none to
     *     insert at `start`
     */
    replace(content, start, end) {
        const range = typeof start === 'number' ? { start, end: end ?? start } : start;
        const old = this._content;
        const { length } = old;
        const runs = this._runs;
        const paragraphs = this._paragraphs;
        const text = String(content);
        const from = clamp(range.start, 0, length);
        const to = clamp(range.end, from, length);
        // 1. The runs: the new content becomes one, between the split runs.
        const i = this.#split(from);
        const j = this.#split(to);
        const source = (i < j ? runs[i] : runs[i - 1] || runs[i]).style;
        runs.splice(i, j - i, {
            length: text.length,
            style: Style._create(source, this)
        });
        this.#setRuns(runs, runs[i]);
        // 2. The paragraphs: those whose breaks are replaced merge into the
        // first, and new breaks split it, keeping its style.
        const first = this.#countBreaks(old.slice(0, from));
        const removed = this.#countBreaks(old.slice(from, to));
        const added = this.#countBreaks(text);
        const style = paragraphs[first];
        const inserted = Array.from({ length: added }, () => Style._create(style, this));
        paragraphs.splice(first + 1, removed, ...inserted);
        this._content = old.slice(0, from) + text + old.slice(to);
        this._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY);
    }
    // Returns the paragraph that `pos` is in: its style, and where it starts and
    // ends, before its line break:
    _getParagraph(pos) {
        const content = this._content;
        const before = content.slice(0, pos);
        const parts = before.split(lineBreak);
        const end = content.slice(pos).search(lineBreak);
        return {
            style: this._paragraphs[parts.length - 1],
            start: before.length - parts.at(-1).length,
            end: end >= 0 ? pos + end : content.length
        };
    }
    // Returns the number of line breaks in content, where its paragraphs end:
    #countBreaks(content) {
        return content.split(lineBreak).length - 1;
    }
    // Drops the empty runs, but keeps `fallback` when all of them are:
    #setRuns(runs, fallback) {
        runs = runs.filter(run => run.length > 0);
        this._runs = runs.length ? runs : [fallback];
    }
    // Splits the run at `index`, and returns the index of the run that starts
    // there:
    #split(index) {
        const runs = this._runs;
        let start = 0;
        for (const [i, run] of runs.entries()) {
            if (start === index)
                return i;
            if (index < start + run.length) {
                runs.splice(i + 1, 0, {
                    length: start + run.length - index,
                    style: Style._create(run.style, this)
                });
                run.length = index - start;
                return i + 1;
            }
            start += run.length;
        }
        return runs.length;
    }
    // Returns the styles that the range from start to end stands for: those of
    // the paragraphs it touches, or of its runs:
    _getRangeStyles(key, start, end) {
        const runs = this._runs;
        if (itemKeys.has(key)) {
            return [];
        }
        else if (paragraphKeys.has(key)) {
            const content = this._content;
            const first = this.#countBreaks(content.slice(0, start));
            const last = this.#countBreaks(content.slice(0, max(start, end - 1)));
            return this._paragraphs.slice(first, last + 1);
        }
        else {
            // An empty range has the style of the character before it, as
            // content typed there would:
            const from = start < end ? start : max(0, start - 1);
            const to = start < end ? end : from + 1;
            const styles = [];
            let pos = 0;
            for (const run of runs) {
                const next = pos + run.length;
                if (from < next && to > pos) {
                    styles.push(run.style);
                }
                pos = next;
            }
            // An empty text has the style of its one empty run:
            return styles.length ? styles : [runs[0].style];
        }
    }
    // Returns the styles that setting the range from start to end sets, as
    // _getRangeStyles() does, but with the runs split at its ends:
    _getRangeStylesToSet(key, start, end) {
        if (itemKeys.has(key) || paragraphKeys.has(key)) {
            return this._getRangeStyles(key, start, end);
        }
        else {
            const i = this.#split(start);
            return this._runs.slice(i, this.#split(end)).map(run => run.style);
        }
    }
    /**
     * Returns the range of the text from `start` to `end`.
     *
     * @param start the index of its first character
     * @param end the index after its last character
     * @return the range of the text
     */
    getRange(start, end) {
        return new TextRange(this, start, end);
    }
    /**
     * The runs of the text: its ranges that each have one style throughout.
     * Set it to plain objects with a `content` and style properties, which
     * then make the whole text.
     */
    get runs() {
        return this._getRuns().map(run => new TextRange(this, run.start, run.end));
    }
    set runs(runs) {
        // Ranges leave out their default values, see TextRange#toJSON(), so their
        // styles start from the defaults, and those of plain objects from the
        // text's first run. Style#set() takes only the style properties:
        const base = this._runs[0].style;
        const styled = runs.map(run => {
            const isRange = run instanceof TextRange;
            const object = isRange ? run.toJSON() : run;
            const style = Style._create(isRange ? null : base, this).set(object);
            return { content: object.content || '', style };
        });
        this.content = styled.map(run => run.content).join('');
        this.#setRuns(styled.map(({ content, style }) => ({ length: content.length, style })), { length: 0, style: Style._create(null, this) });
        this._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY);
    }
    // Returns the runs, with the neighbors that share a style joined:
    _getRuns() {
        const runs = this._runs;
        const joined = [];
        let start = 0;
        let end = 0;
        for (const [i, run] of runs.entries()) {
            const next = runs[i + 1];
            end += run.length;
            if (!next || !run.style.equals(next.style)) {
                joined.push({ start, end, style: run.style });
                start = end;
            }
        }
        return joined;
    }
    /**
     * The paragraphs of the text, without their line breaks. Set it to plain
     * objects with paragraph style properties, one per paragraph.
     */
    get paragraphs() {
        const ranges = [];
        const content = this._content;
        let start = 0;
        for (const match of content.matchAll(new RegExp(lineBreak, 'g'))) {
            ranges.push(new TextRange(this, start, match.index));
            start = match.index + match[0].length;
        }
        ranges.push(new TextRange(this, start, content.length));
        return ranges;
    }
    set paragraphs(paragraphs) {
        const styles = this._paragraphs;
        for (let i = 0, l = min(paragraphs.length, styles.length); i < l; i++) {
            const paragraph = paragraphs[i];
            const style = styles[i];
            for (const key of paragraphKeys) {
                const value = paragraph[key];
                if (value !== undefined) {
                    style._set(key, value);
                }
            }
        }
    }
    /**
     * The words of the text, as the browser finds them (Intl.Segmenter), or
     * else separated by white space.
     */
    get words() {
        return this.#segment('word', /\S+/g);
    }
    /**
     * The letters of the text, each as readers see one (a grapheme: an emoji,
     * or a letter with its accents), spaces and punctuation included.
     */
    get letters() {
        return this.#segment('grapheme', /[\s\S]/g);
    }
    // Returns the letters for laying out, kept until the content changes:
    _getLetters() {
        if (this.#lettersOf !== this._content) {
            this.#letters = this.letters;
            this.#lettersOf = this._content;
        }
        return this.#letters;
    }
    #segment(granularity, pattern) {
        const content = this._content;
        const ranges = [];
        const Segmenter = typeof Intl !== 'undefined' && Intl.Segmenter;
        if (Segmenter) {
            const segments = new Segmenter(undefined, { granularity }).segment(content);
            for (const segment of segments) {
                if (granularity !== 'word' || segment.isWordLike) {
                    ranges.push(new TextRange(this, segment.index, segment.index + segment.segment.length));
                }
            }
        }
        else {
            let match;
            while ((match = pattern.exec(content))) {
                ranges.push(new TextRange(this, match.index, match.index + match[0].length));
            }
        }
        return ranges;
    }
    static {
        registerClasses({ TextStory: this });
    }
}
