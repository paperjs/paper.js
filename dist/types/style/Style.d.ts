import { Base, Color, Point } from '../internal.ts';
import type { PointLike } from '../basic/Point.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { TransformOptions } from '../item/Item.ts';
import type { ColorLike } from './Color.ts';
import type { Project } from '../item/Project.ts';
import type { Props } from '../item/props.ts';
import type { View } from '../view/View.ts';
import type { FillRule } from '../values/region.ts';
import type { DashAlignment, StrokeAlignment, StrokeCap, StrokeJoin } from '../values/path.ts';
export type PaintOrder = 'fill' | 'stroke';
export type FontStyle = 'normal' | 'italic' | 'oblique';
export type BaselinePosition = 'normal' | 'superscript' | 'subscript';
export type LetterCase = 'normal' | 'uppercase' | 'small-caps';
export type Justification = 'left' | 'right' | 'center' | 'start' | 'end' | 'justify';
export type LineWrap = 'normal' | 'balance' | 'paragraph';
export type Hyphenation = 'none' | 'manual' | 'auto';
export type Direction = 'ltr' | 'rtl';
export type Paint = {
    fill: Color | null;
    fillRule: FillRule;
    paintOrder: PaintOrder;
    stroke: {
        color: Color;
        width: number;
        join: StrokeJoin;
        cap: StrokeCap;
        miterLimit: number;
        dashArray: readonly number[] | null;
        dashOffset: number;
        dashAlignment: DashAlignment;
        scaling: boolean;
    } | null;
    shadow: {
        color: Color;
        blur: number;
        offset: Point;
    } | null;
};
export type JustificationRange = {
    min?: number;
    desired?: number;
    max?: number;
};
export type TabStop = {
    position: number;
    alignment?: 'left' | 'center' | 'right' | 'decimal';
    leader?: string;
};
export declare const itemStyleDefaults: {
    fillColor: null;
    fillRule: string;
    strokeColor: null;
    strokeWidth: number;
    strokeCap: string;
    strokeJoin: string;
    strokeAlignment: string;
    strokeScaling: boolean;
    miterLimit: number;
    dashOffset: number;
    dashArray: readonly never[];
    dashAlignment: string;
    paintOrder: string;
    shadowColor: null;
    shadowBlur: number;
    shadowOffset: Point;
    selectedColor: null;
};
export declare const groupStyleDefaults: {
    fontFamily: string;
    fontWeight: string;
    fontStyle: string;
    fontSize: number;
    fontVariations: null;
    lineHeight: string;
    letterTracking: number;
    letterKerning: null;
    baselineShift: number;
    baselinePosition: string;
    letterScaling: number;
    letterRotation: number;
    letterCase: string;
    underline: boolean;
    strikethrough: boolean;
    fontFeatures: null;
    justification: string;
    justificationLast: string;
    justificationRanges: null;
    indentStart: number;
    indentEnd: number;
    indentFirstLine: number;
    spaceBefore: number;
    spaceAfter: number;
    hyphenation: string;
    lineWrap: string;
    tabStops: null;
    direction: string;
    fillColor: null;
    fillRule: string;
    strokeColor: null;
    strokeWidth: number;
    strokeCap: string;
    strokeJoin: string;
    strokeAlignment: string;
    strokeScaling: boolean;
    miterLimit: number;
    dashOffset: number;
    dashArray: readonly never[];
    dashAlignment: string;
    paintOrder: string;
    shadowColor: null;
    shadowBlur: number;
    shadowOffset: Point;
    selectedColor: null;
};
export declare const textStyleDefaults: {
    fillColor: Color;
    fontFamily: string;
    fontWeight: string;
    fontStyle: string;
    fontSize: number;
    fontVariations: null;
    lineHeight: string;
    letterTracking: number;
    letterKerning: null;
    baselineShift: number;
    baselinePosition: string;
    letterScaling: number;
    letterRotation: number;
    letterCase: string;
    underline: boolean;
    strikethrough: boolean;
    fontFeatures: null;
    justification: string;
    justificationLast: string;
    justificationRanges: null;
    indentStart: number;
    indentEnd: number;
    indentFirstLine: number;
    spaceBefore: number;
    spaceAfter: number;
    hyphenation: string;
    lineWrap: string;
    tabStops: null;
    direction: string;
    fillRule: string;
    strokeColor: null;
    strokeWidth: number;
    strokeCap: string;
    strokeJoin: string;
    strokeAlignment: string;
    strokeScaling: boolean;
    miterLimit: number;
    dashOffset: number;
    dashArray: readonly never[];
    dashAlignment: string;
    paintOrder: string;
    shadowColor: null;
    shadowBlur: number;
    shadowOffset: Point;
    selectedColor: null;
};
export declare const baselinePositions: {
    normal: {
        size: number;
        position: number;
    };
    superscript: {
        size: number;
        position: number;
    };
    subscript: {
        size: number;
        position: number;
    };
};
export declare const strokeKeys: (keyof ItemStyleProperties | keyof TextStyleProperties)[];
export declare const itemStyleKeys: StyleKey[];
interface StyleOwner {
    _project?: Project;
    _changed(flags: number): void;
    _getStyles(key: StyleKey): Style[] | null;
    _getStylesToSet?(key: StyleKey): Style[];
    _getStyleDefaults(): StyleValues;
}
export declare function defineStyleAccessors(ctor: {
    prototype: {
        style: Style;
    };
}): void;
/**
 * Calls the callback with the style providing the values that the styles read
 * meanwhile leave unset, and returns its result.
 *
 * @private
 */
export declare function withInheritedStyle<T>(style: Style, callback: () => T): T;
/**
 * Returns whether styles read now may take unset values from a symbol item,
 * see {@link withInheritedStyle()}: any values, or only those whose changes
 * have one of the flags. What depends on these can't be kept on the items, as
 * all placements of a symbol share them.
 *
 * @private
 */
export declare function isInheritingStyle(flags?: number): boolean;
/**
 * Returns a key for what depends on the style of an item, which tells apart
 * the values that symbol items provide for the style keys. It is empty if
 * there are none, and `null` if a gradient or pattern is among them, as these
 * can change in place.
 *
 * @private
 */
export declare function getInheritedKey(keys: readonly StyleKey[]): string | null;
/**
 * Adds a result to those that an item keeps by their inherited values, see
 * {@link getInheritedKey()}, and returns it.
 *
 * @private
 */
export declare function keepInherited<T>(results: Map<string, T>, key: string, result: T): T;
/**
 * Style is used for changing the visual styles of items
 * contained within a Paper.js project and is returned by
 * {@link Item#style} and {@link Project#currentStyle}.
 *
 * All properties of Style are also reflected directly in {@link Item},
 * i.e.: {@link Item#fillColor}.
 *
 * Styles set on a {@link Group} or {@link Layer} are applied to the children
 * that it contains at that moment. Items added to it later do not receive them.
 *
 * To set multiple style properties in one go, you can pass an object to
 * {@link Item#style}. This is a convenient way to define a style once and
 * apply it to a series of items:
 *
 * @classexample {@paperscript} // Styling paths
 *
 * var path = Path.circle(new Point(80, 50), 30);
 * path.style = {
 *     fillColor: new Color(1, 0, 0),
 *     strokeColor: 'black',
 *     strokeWidth: 5
 * };
 *
 * @classexample {@paperscript} // Styling text items
 * var text = new PointText(view.center);
 * text.content = 'Hello world.';
 * text.style = {
 *     fontFamily: 'Courier New',
 *     fontWeight: 'bold',
 *     fontSize: 20,
 *     fillColor: 'red',
 *     justification: 'center'
 * };
 *
 * @classexample {@paperscript} // Styling groups
 * var path1 = Path.circle({
 *     center: [100, 50],
 *     radius: 30
 * });
 *
 * var path2 = Path.rectangle({
 *     from: [170, 20],
 *     to: [230, 80]
 * });
 *
 * var group = new Group(path1, path2);
 *
 * // All styles set on a group are automatically
 * // set on the current children of the group:
 * group.style = {
 *     strokeColor: 'black',
 *     dashArray: [4, 10],
 *     strokeWidth: 4,
 *     strokeCap: 'round'
 * };
 */
export declare class Style extends Base {
    #private;
    /**
     * The names of all style properties.
     *
     * @private
     */
    static keys: (keyof ItemStyleProperties | keyof TextStyleProperties)[];
    _values: StyleValues;
    _defaults: StyleValues;
    _paint: Paint | undefined;
    /**
     * Style objects don't need to be created directly. Just pass an object to
     * {@link Item#style} or {@link Project#currentStyle}, it will be converted
     * to a Style object internally.
     *
     * @param style
     */
    constructor(style?: Style | Props<Style> | null);
    static _create(style: Style | null, owner: StyleOwner | null, project?: Project): Style;
    set(style: Style | Props<Style>): this;
    _copy(style: Style): void;
    _set(key: StyleKey, value: unknown): void;
    _get<K extends StyleKey>(key: K): StyleProperties[K];
    _getOwn<K extends StyleKey>(key: K): StyleProperties[K];
    _getPaint(): Paint;
    _transformColors(matrix: Matrix, options?: TransformOptions): void;
    equals(style: Style | null | undefined): boolean;
    _dispose(): void;
    /**
     * Checks whether the style has a visible fill: a fill color that isn't
     * fully transparent.
     *
     * @return {@true if the style has a visible fill}
     */
    hasFill(): boolean;
    /**
     * Checks whether the style has a visible stroke: a stroke color that isn't
     * fully transparent, and a stroke width above 0.
     *
     * @return {@true if the style has a visible stroke}
     */
    hasStroke(): boolean;
    /**
     * Checks whether the style has a visible shadow: a shadow color that isn't
     * fully transparent, with a blur or an offset.
     *
     * @return {@true if the style has a visible shadow}
     */
    hasShadow(): boolean;
    /**
     * The view that this style belongs to.
     */
    get view(): View;
    _getCanvasFont(fontSize: number): string;
    _getCanvasLetterSpacing(): string;
    _getFontSize(): number;
    _getLineHeight(fontSize: number): number;
}
/**
 * The style properties of all items, which Style, Item and TextRange have as
 * accessors, see defineStyleAccessors().
 */
export interface ItemStyleProperties {
    /**
     * {@grouptitle Stroke Style}
     *
     * The color of the stroke.
     *
     * @example {@paperscript}
     * // Setting the stroke color of a path:
     *
     * // Create a circle shaped path at { x: 80, y: 50 }
     * // with a radius of 35:
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     *
     * // Set its stroke color to RGB red:
     * circle.strokeColor = new Color(1, 0, 0);
     */
    get strokeColor(): Color | null;
    set strokeColor(color: ColorLike | null);
    /**
     * The width of the stroke.
     *
     * @default 1
     *
     * @example {@paperscript}
     * // Setting an item's stroke width:
     *
     * // Create a circle shaped path at { x: 80, y: 50 }
     * // with a radius of 35:
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 35,
     *     strokeColor: 'red'
     * });
     *
     * // Set its stroke width to 10:
     * circle.strokeWidth = 10;
     */
    strokeWidth: number;
    /**
     * The shape to be used at the beginning and end of open {@link Path} items,
     * when they have a stroke.
     *
     * @values 'round', 'square', 'butt'
     * @default 'butt'
     *
     * @example {@paperscript height=200}
     * // A look at the different stroke caps:
     *
     * var line = new Path({
     *     segments: [[80, 50], [420, 50]],
     *     strokeColor: 'black',
     *     strokeWidth: 20,
     *     selected: true
     * });
     *
     * // Set the stroke cap of the line to be round:
     * line.strokeCap = 'round';
     *
     * // Copy the path and set its stroke cap to be square:
     * var line2 = line.clone();
     * line2.position.y += 50;
     * line2.strokeCap = 'square';
     *
     * // Make another copy and set its stroke cap to be butt:
     * var line3 = line.clone();
     * line3.position.y += 100;
     * line3.strokeCap = 'butt';
     */
    strokeCap: StrokeCap;
    /**
     * The shape to be used at the segments and corners of {@link Path} items
     * when they have a stroke.
     *
     * @values 'miter', 'round', 'bevel'
     * @default 'miter'
     *
     * @example {@paperscript height=120}
     * // A look at the different stroke joins:
     * var path = new Path({
     *     segments: [[80, 100], [120, 40], [160, 100]],
     *     strokeColor: 'black',
     *     strokeWidth: 20,
     *     // Select the path, in order to see where the stroke is formed:
     *     selected: true
     * });
     *
     * var path2 = path.clone();
     * path2.position.x += path2.bounds.width * 1.5;
     * path2.strokeJoin = 'round';
     *
     * var path3 = path2.clone();
     * path3.position.x += path3.bounds.width * 1.5;
     * path3.strokeJoin = 'bevel';
     */
    strokeJoin: StrokeJoin;
    /**
     * Where the stroke sits on closed paths, compound paths and shapes:
     * `'center'` centres it on the path, `'inside'` and `'outside'` place its
     * whole width inside or outside the area the fill covers, following the
     * {@link #fillRule}. Strokes of open paths and of text are always centred.
     *
     * Outside strokes are drawn clipped to the outside of the path under the
     * `'evenodd'` rule, also in SVG, so on `'nonzero'` paths that overlap
     * themselves, they also show inside the areas that the path winds around
     * twice. Their outlines are exact.
     *
     * @values 'center', 'inside', 'outside'
     * @default 'center'
     *
     * @example {@paperscript height=120}
     * // A look at the different stroke alignments:
     * var path = Path.rectangle({
     *     point: [40, 30],
     *     size: [60, 60],
     *     strokeColor: 'black',
     *     strokeWidth: 10,
     *     selected: true
     * });
     *
     * var path2 = path.clone();
     * path2.position.x += 100;
     * path2.strokeAlignment = 'inside';
     *
     * var path3 = path2.clone();
     * path3.position.x += 100;
     * path3.strokeAlignment = 'outside';
     */
    strokeAlignment: StrokeAlignment;
    /**
     * The dash offset of the stroke.
     *
     * @default 0
     */
    dashOffset: number;
    /**
     * Specifies whether the stroke is to be drawn taking the current affine
     * transformation into account (the default behavior), or whether it should
     * appear as a non-scaling stroke. On text, non-scaling strokes are exact for
     * uniform scaling only, as the glyphs are always stroked through the
     * transformation.
     *
     * @default true
     */
    strokeScaling: boolean;
    /**
     * Specifies an array containing the dash and gap lengths of the stroke.
     * The array is read-only: to change it, set a new one.
     *
     * @example {@paperscript}
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 40,
     *     strokeWidth: 2,
     *     strokeColor: 'black'
     * });
     *
     * // Set the dashed stroke to [10pt dash, 4pt gap]:
     * path.dashArray = [10, 4];
     *
     * @default []
     */
    dashArray: readonly number[];
    /**
     * How the dashes sit along the stroke: `'exact'` draws the dash array as
     * it is, from the {@link #dashOffset}. `'corners'` aligns the dashes to
     * the corners and ends of each path: it stretches the dash array slightly,
     * so that each run between them holds a whole number of its lengths, and
     * centres a dash on each corner and end, ignoring the dash offset. Text
     * draws its dashes as they are.
     *
     * Compound paths stroke each of their paths on its own then, so their
     * shadows fall on each other's strokes. In SVG, one element can't fit
     * the dashes to each of its paths, so compound paths of several paths are
     * exported with the dash array as it is.
     *
     * @example {@paperscript}
     * var path = Path.rectangle({
     *     point: [20, 20],
     *     size: [120, 60],
     *     strokeColor: 'black',
     *     strokeWidth: 4,
     *     dashArray: [16, 8]
     * });
     *
     * // Centre a dash on each corner:
     * path.dashAlignment = 'corners';
     *
     * @default 'exact'
     */
    dashAlignment: DashAlignment;
    /**
     * The miter limit of the stroke.
     * When two line segments meet at a sharp angle and miter joins have been
     * specified for {@link Item#strokeJoin}, it is possible for the miter to
     * extend far beyond the {@link Item#strokeWidth} of the path. The
     * miterLimit imposes a limit on the ratio of the miter length to the
     * {@link Item#strokeWidth}.
     *
     * @default 10
     */
    miterLimit: number;
    /**
     * The order in which the fill and the stroke are painted, as in SVG's
     * `paint-order`, named after what is painted first: `'fill'` paints the
     * fill first, `'stroke'` paints the stroke first, so the fill covers its
     * inner half.
     *
     * @values 'fill', 'stroke'
     * @default 'fill'
     */
    paintOrder: PaintOrder;
    /**
     * {@grouptitle Fill Style}
     *
     * The fill color of the item.
     *
     * @example {@paperscript}
     * // Setting the fill color of a path to red:
     *
     * // Create a circle shaped path at { x: 80, y: 50 }
     * // with a radius of 35:
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     *
     * // Set the fill color of the circle to RGB red:
     * circle.fillColor = new Color(1, 0, 0);
     */
    get fillColor(): Color | null;
    set fillColor(color: ColorLike | null);
    /**
     * The fill-rule with which the shape gets filled.
     *
     * @values 'nonzero', 'evenodd'
     * @default 'nonzero'
     */
    fillRule: FillRule;
    /**
     * {@grouptitle Shadow Style}
     *
     * The shadow color.
     *
     * @example {@paperscript}
     * // Creating a circle with a black shadow:
     *
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 35,
     *     fillColor: 'white',
     *     // Set the shadow color of the circle to RGB black:
     *     shadowColor: new Color(0, 0, 0),
     *     // Set the shadow blur radius to 12:
     *     shadowBlur: 12,
     *     // Offset the shadow by { x: 5, y: 5 }
     *     shadowOffset: new Point(5, 5)
     * });
     */
    get shadowColor(): Color | null;
    set shadowColor(color: ColorLike | null);
    /**
     * The shadow's blur radius.
     *
     * @default 0
     */
    shadowBlur: number;
    /**
     * The shadow's offset.
     *
     * @default [0, 0]
     */
    get shadowOffset(): Point;
    set shadowOffset(point: PointLike);
    /**
     * {@grouptitle Selection Style}
     *
     * The color the item is highlighted with when selected. If the item does
     * not specify its own color, the color defined by its layer is used instead.
     */
    get selectedColor(): Color | null;
    set selectedColor(color: ColorLike | null);
}
/**
 * The style properties of text, which Style, TextItem, Group and TextRange
 * have as accessors, see defineStyleAccessors().
 */
export interface TextStyleProperties {
    /**
     * {@grouptitle Character Style}
     *
     * The font-family to be used in text content.
     *
     * @default 'sans-serif'
     */
    fontFamily: string;
    /**
     * The font-weight to be used in text content.
     *
     * @default 'normal'
     */
    fontWeight: string | number;
    /**
     * The font size of text content, as a number in pixels, or as a string with
     * optional units `'px'`, `'pt'` and `'em'`.
     *
     * @default 12
     */
    fontSize: number | string;
    /**
     * The line height of text content: the distance from one line's baseline
     * to the next. Automatic, as `'auto'` (1.2) or another factor of the
     * letters' font size, each line moving down by its largest letters'; or
     * fixed, as a length with units as the font size takes them (`'18px'`,
     * `'12pt'`).
     *
     * @default 'auto'
     */
    lineHeight: number | string;
    /**
     * The letter tracking of text content: the space added after each letter,
     * along the line, in thousandths of an em, as in Adobe Illustrator and
     * InDesign. A tracking of 100 adds a tenth of the font size.
     *
     * @default 0
     */
    letterTracking: number;
    /**
     * The letter kerning of text content: the space added after a letter,
     * along the line, in thousandths of an em, in place of the font's own
     * kerning pair; `null` for the font's kerning.
     *
     * @default null
     */
    letterKerning: number | null;
    /**
     * The font style of text content, as in CSS: upright or slanted. Together
     * with the {@link #fontWeight}, it says what a font's style name says, e.g.
     * `'Bold Italic'`.
     *
     * @values 'normal', 'italic', 'oblique'
     * @default 'normal'
     */
    fontStyle: FontStyle;
    /**
     * The settings of a variable font's axes, by their tags: `{ wght: 600,
     * wdth: 80 }`. Kept for hosts that lay text out with its fonts; canvas
     * doesn't draw them.
     *
     * @default null
     */
    fontVariations: Readonly<Record<string, number>> | null;
    /**
     * How far the letters move up from the baseline, in pixels.
     *
     * @default 0
     */
    baselineShift: number;
    /**
     * Whether the letters are set as superscripts or subscripts: smaller, and
     * above or below the baseline.
     *
     * @values 'normal', 'superscript', 'subscript'
     * @default 'normal'
     */
    baselinePosition: BaselinePosition;
    /**
     * How much the letters are scaled, as {@link Item#scaling}: one factor for
     * both directions, or a point with the horizontal and vertical ones.
     *
     * @default 1
     */
    get letterScaling(): number | Point;
    set letterScaling(scaling: number | PointLike);
    /**
     * The rotation of each letter about its origin on the baseline, in degrees.
     *
     * @default 0
     */
    letterRotation: number;
    /**
     * The case the letters are drawn in: as written, as capitals, or with the
     * lowercase letters as small capitals, the font's own where it has them
     * (`fontFeatures: { smcp: true }`). The text itself keeps its case.
     *
     * @values 'normal', 'uppercase', 'small-caps'
     * @default 'normal'
     */
    letterCase: LetterCase;
    /**
     * Whether the letters are underlined.
     *
     * @default false
     */
    underline: boolean;
    /**
     * Whether the letters are struck through.
     *
     * @default false
     */
    strikethrough: boolean;
    /**
     * The font's OpenType features, by their tags: `true` or `false` to turn
     * one on or off, a number to choose among alternates: `{ dlig: true, liga:
     * false, salt: 2 }`. Canvas doesn't draw them yet.
     *
     * @default null
     */
    fontFeatures: Readonly<Record<string, boolean | number>> | null;
    /**
     * {@grouptitle Paragraph Style}
     *
     * The justification of text paragraphs.
     *
     * @values 'left', 'right', 'center', 'start', 'end', 'justify'
     * @default 'start'
     */
    justification: Justification;
    /**
     * How the last line of a justified paragraph is aligned; `'justify'`
     * justifies it too.
     *
     * @values 'left', 'right', 'center', 'start', 'end', 'justify'
     * @default 'start'
     */
    justificationLast: Justification;
    /**
     * How far justification may change the word spacing, the letter spacing
     * and the scaling of the glyphs, each as `{ min, desired, max }` in
     * percent: `{ wordSpacing: { min: 80, desired: 100, max: 133 } }`. Canvas
     * justifies by the word spacing alone.
     *
     * @default null
     */
    justificationRanges: Readonly<{
        wordSpacing?: Readonly<JustificationRange>;
        letterSpacing?: Readonly<JustificationRange>;
        glyphScaling?: Readonly<JustificationRange>;
    }> | null;
    /**
     * The indent where the paragraph's lines start: left in left-to-right text,
     * right in right-to-left text.
     *
     * @default 0
     */
    indentStart: number;
    /**
     * The indent where the paragraph's lines end.
     *
     * @default 0
     */
    indentEnd: number;
    /**
     * The indent of the paragraph's first line, added to its start indent.
     *
     * @default 0
     */
    indentFirstLine: number;
    /**
     * The space above the paragraph. Between two paragraphs, the larger of this
     * one's and the space after the one before it is used.
     *
     * @default 0
     */
    spaceBefore: number;
    /**
     * The space below the paragraph.
     *
     * @default 0
     */
    spaceAfter: number;
    /**
     * Whether words are hyphenated at the ends of lines, as CSS `hyphens`:
     * `'none'` never, `'manual'` only at soft hyphens, `'auto'` wherever the
     * language allows, which canvas doesn't do yet. An object hyphenates
     * automatically with its options: the shortest word to hyphenate, the
     * fewest letters before and after a hyphen, whether words that mix capitals
     * and lowercase letters are hyphenated, the most hyphenated lines in a row,
     * and the zone at the end of ragged lines: `{ minWordLength, minBefore,
     * minAfter, mixedCase, maxLines, zone }`.
     *
     * @values 'none', 'manual', 'auto'
     * @default 'manual'
     */
    hyphenation: Hyphenation | {
        minWordLength?: number;
        minBefore?: number;
        minAfter?: number;
        mixedCase?: boolean;
        maxLines?: number;
        zone?: number;
    };
    /**
     * How the lines of a paragraph in an area are broken: `'normal'` fills
     * each line as far as it goes, `'balance'` makes them all about as long,
     * and `'paragraph'` chooses the breaks over the whole paragraph, for the
     * most even lines. `'balance'` and `'paragraph'` keep the paragraph's
     * number of lines. Canvas does `'paragraph'` by evening out the last four
     * lines, when the last one is shorter than a third of the one before.
     *
     * @values 'normal', 'balance', 'paragraph'
     * @default 'normal'
     */
    lineWrap: LineWrap;
    /**
     * The paragraph's tab stops: `[{ position, alignment, leader }]`, with
     * `alignment` one of `'left'`, `'center'`, `'right'` and `'decimal'`.
     * Canvas doesn't set tabs yet.
     *
     * @default null
     */
    tabStops: readonly Readonly<TabStop>[] | null;
    /**
     * The direction the paragraph's lines run in, which `'start'` and `'end'`
     * follow, and from which side their pieces are placed. Lines that mix
     * directions across styles aren't reordered by the Unicode bidirectional
     * algorithm: their pieces follow the paragraph's direction, and canvas
     * orders only the letters within each piece.
     *
     * @values 'ltr', 'rtl'
     * @default 'ltr'
     */
    direction: Direction;
}
export interface Style extends ItemStyleProperties, TextStyleProperties {
}
export type StyleProperties = ItemStyleProperties & TextStyleProperties;
export type StyleKey = keyof StyleProperties;
export type StyleValues<T = unknown> = Partial<Record<StyleKey, T>>;
export declare function getChangeFlags(key: StyleKey): number;
export {};
