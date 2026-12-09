import { Base, Style, TextRange } from '../internal.ts';
import type { TextItem } from './TextItem.ts';
import type { StyleKey, StyleValues } from '../style/Style.ts';
import type { TextRangeProps } from './TextRange.ts';
export declare const lineBreak: RegExp;
export declare const paragraphKeys: Set<keyof import("../internal.ts").ItemStyleProperties | keyof import("../internal.ts").TextStyleProperties>;
export declare const itemKeys: Set<keyof import("../internal.ts").ItemStyleProperties | keyof import("../internal.ts").TextStyleProperties>;
export type TextRun = {
    length: number;
    style: Style;
};
export type StyledRange = {
    style: Style;
    start: number;
    end: number;
};
/**
 * The text of one or more linked {@link TextItem}s, which it flows through in
 * order: its content, kept in runs of characters that share a style, and the
 * styles of its paragraphs. A text item that isn't linked has a story of its
 * own.
 */
export declare class TextStory extends Base {
    #private;
    _content: string;
    _runs: TextRun[];
    _paragraphs: Style[];
    _items: TextItem[];
    constructor(items?: TextItem[]);
    /**
     * The text items that the story flows through, in order.
     */
    get textItems(): TextItem[];
    _clone(items: TextItem[]): TextStory;
    _append(other: TextStory): void;
    _extract(start: number, items: TextItem[]): TextStory;
    _getStyleDefaults(): StyleValues;
    _getStyles(): null;
    _changed(flags: number): void;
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
    get content(): string;
    set content(content: string);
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
    replace(content: string, start: number | {
        start: number;
        end: number;
    }, end?: number): void;
    _getParagraph(pos: number): StyledRange;
    _getRangeStyles(key: StyleKey, start: number, end: number): Style[];
    _getRangeStylesToSet(key: StyleKey, start: number, end: number): Style[];
    /**
     * Returns the range of the text from `start` to `end`.
     *
     * @param start the index of its first character
     * @param end the index after its last character
     * @return the range of the text
     */
    getRange(start: number, end: number): TextRange;
    /**
     * The runs of the text: its ranges that each have one style throughout.
     * Set it to plain objects with a `content` and style properties, which
     * then make the whole text.
     */
    get runs(): TextRange[];
    set runs(runs: (TextRange | TextRangeProps)[]);
    _getRuns(): StyledRange[];
    /**
     * The paragraphs of the text, without their line breaks. Set it to plain
     * objects with paragraph style properties, one per paragraph.
     */
    get paragraphs(): TextRange[];
    set paragraphs(paragraphs: (TextRange | TextRangeProps)[]);
    /**
     * The words of the text, as the browser finds them (Intl.Segmenter), or
     * else separated by white space.
     */
    get words(): TextRange[];
    /**
     * The letters of the text, each as readers see one (a grapheme: an emoji,
     * or a letter with its accents), spaces and punctuation included.
     */
    get letters(): TextRange[];
    _getLetters(): TextRange[];
}
