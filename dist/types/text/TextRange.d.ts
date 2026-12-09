import { Base, Style } from '../internal.ts';
import type { Line } from '../basic/Line.ts';
import type { Rectangle } from '../basic/Rectangle.ts';
import type { TextStory } from './TextStory.ts';
import type { Props } from '../item/props.ts';
import type { ItemStyleProperties, StyleKey, StyleValues, TextStyleProperties } from '../style/Style.ts';
export type TextRangeProps = Props<Style> & {
    start?: number;
    end?: number;
    content?: string;
};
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
export declare class TextRange extends Base {
    #private;
    _story: TextStory;
    _start: number;
    _end: number;
    _style: Style;
    baseline?: Line;
    bounds?: Rectangle;
    constructor(story: TextStory, start: number, end: number);
    /**
     * Sets the properties of the passed object literal on the range, e.g. its
     * style properties.
     *
     * @param props an object describing the properties to set
     */
    set(props: Props<TextRange>): this;
    /**
     * The story the range is part of.
     */
    get story(): TextStory;
    /**
     * The index of the range's first character.
     */
    get start(): number;
    /**
     * The index after the range's last character.
     */
    get end(): number;
    /**
     * The content of the range.
     */
    get content(): string;
    /**
     * The style of the range: of its characters, and of the paragraphs it
     * touches.
     */
    get style(): Style;
    set style(style: Style | object);
    _getStyleDefaults(): StyleValues;
    _getStyles(key: StyleKey): Style[];
    _getStylesToSet(key: StyleKey): Style[];
    _changed(flags: number): void;
    toJSON(): Record<string, any>;
    /**
     * Returns the content of the range, as {@link #content}.
     *
     * @return the content of the range
     */
    toString(): string;
    /**
     * The runs of the story within the range, clipped to it.
     */
    get runs(): TextRange[];
    /**
     * The paragraphs of the story within the range, clipped to it. An empty
     * paragraph is within it where the range holds its place.
     */
    get paragraphs(): TextRange[];
    /**
     * The words of the story within the range, clipped to it.
     */
    get words(): TextRange[];
    /**
     * The letters of the story within the range, clipped to it.
     */
    get letters(): TextRange[];
}
export interface TextRange extends ItemStyleProperties, TextStyleProperties {
}
