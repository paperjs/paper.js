import { Group, HitResult, Item, Matrix, Point, Style, TextRange, TextStory } from '../internal.ts';
import type { Project } from '../item/Project.ts';
import type { BoundsOptions, TransformOptions } from '../item/Item.ts';
import type { InsertOptions } from '../item/props.ts';
import type { CompoundPath } from '../path/CompoundPath.ts';
import type { Path } from '../path/Path.ts';
import type { PathItem } from '../path/PathItem.ts';
import type { StyleKey, StyleValues, TextStyleProperties } from '../style/Style.ts';
import type { DrawParam } from '../item/draw.ts';
import type { HitTestOptions } from '../item/HitResult.ts';
import type { TextLine } from './layout.ts';
import type { TextRangeProps } from './TextRange.ts';
import type { BuiltPath } from '../values/svg.ts';
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts';
type PlacedOutline = {
    outline: BuiltPath[];
    matrix: Matrix;
};
export type TextOutline = {
    style: Style;
    glyphs: PlacedOutline[];
    fillOnly: boolean;
    path?: Path | CompoundPath;
};
export type TextOrientation = 'horizontal' | 'vertical';
/**
 * The TextItem type allows you to create typography. Its functionality is
 * inherited by different text item types such as {@link PointText},
 * {@link PathText} and {@link AreaText}. They each add a layer of
 * functionality that is unique to their type, but share the underlying
 * properties and functions that they inherit from TextItem.
 */
export declare class TextItem extends Item {
    _layoutFields: Record<string, unknown> | undefined;
    _orientation: TextOrientation;
    _story: TextStory;
    _layout: TextLine[] | null;
    _fontMetrics: Record<string, {
        ascent: number;
        descent: number;
    }> | null;
    _visibleEnd: number;
    _outlines: TextOutline[] | null;
    _initializeContent(project: Project): void;
    _serialize(options: JsonOptions, dictionary: JsonDictionary): any[];
    _equals(item: TextItem): boolean;
    _changed(flags: number): void;
    _getCurrentStyle(project: Project): Style | null;
    copyContent(source: this): void;
    _getStyleDefaults(): StyleValues;
    _getStyles(key: StyleKey): Style[] | null;
    _transformColors(matrix: Matrix, options?: TransformOptions): void;
    /**
     * The direction the text's lines run in: `'horizontal'`, or `'vertical'`
     * from top to bottom, with the lines from right to left. Only a host lays
     * out vertical text: Paper.js itself draws it horizontally.
     *
     * @values 'horizontal', 'vertical'
     * @default 'horizontal'
     */
    get orientation(): TextOrientation;
    set orientation(orientation: TextOrientation);
    /**
     * The path that the text flows in ({@link AreaText}) or along
     * ({@link PathText}). It guides the text and isn't drawn itself.
     */
    get textPath(): PathItem | null;
    set textPath(path: PathItem | null);
    get children(): Item[] | null;
    set children(items: Item[]);
    get firstChild(): Item | null;
    get lastChild(): Item | null;
    _hitTestChildren(): HitResult | null;
    /**
     * {@grouptitle Linking}
     *
     * The story the text item shows: the text of all the text items linked
     * with it.
     */
    get story(): TextStory;
    /**
     * Links the text item `next` after this one, so the story flows on into
     * it. Its own story joins the end of this one.
     *
     * @param next the text item to link
     * @return {@true if the text item was linked}
     */
    link(next: TextItem): boolean;
    /**
     * Checks whether the text item is linked with others.
     *
     * @return {@true if the text item is linked with others}
     */
    isLinked(): boolean;
    /**
     * Unlinks the text item: `'both'` takes it out of its story, which flows
     * on through the others, `'before'` and `'after'` break the story into
     * two there.
     *
     * @param [which='both'] `'both'`, `'before'` or `'after'`
     * @return {@true if the text item was unlinked}
     */
    unlink(which?: 'both' | 'before' | 'after' | null): boolean;
    /**
     * The text item after this one in its story, if any.
     */
    get nextTextItem(): TextItem | null;
    /**
     * The text item before this one in its story, if any.
     */
    get previousTextItem(): TextItem | null;
    /**
     * The range of the story that this text item shows, as its layout flows
     * the story through the linked text items: without the overflow, and
     * without what the ones before it show.
     */
    get visibleRange(): TextRange;
    _getVisibleRange(): [number, number];
    _getLayout(): TextLine[];
    _layOut(): TextLine[];
    _getStart(): number;
    _getStrokeWidth(options: BoundsOptions): number;
    isEmpty(): boolean;
    /**
     * The lines of the text, as its layout breaks them: each a range of its
     * story, with its `baseline`, a {@link Line} along it, and its `bounds`,
     * in the text item's own coordinates. A {@link PathText}'s one line
     * follows its path: these describe it laid out straight.
     */
    get lines(): TextRange[];
    /**
     * Creates the outlines of the text's letters as paths, a compound path for
     * each run of its lines in the run's style, in a group with the text's
     * attributes. The letters' outlines are known for text in the fonts that
     * fontkit shapes, see `paper/fontkit`, so all its runs need to be set in
     * them, and none can mix directions, such as Hebrew with numbers.
     *
     * @option [options.insert=settings.insertItems] {Boolean} specifies
     *     whether the group should be inserted into the scene graph. When set
     *     to `true`, it is inserted above the text item
     *
     * @param [options] the options, or a boolean for `options.insert`
     * @return the group of the outlines
     */
    createOutlines(options?: InsertOptions): Group;
    _isOutlined(): boolean;
    _getOutlines(): TextOutline[];
    _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null): void;
    _draw(ctx: CanvasRenderingContext2D, param: DrawParam): void;
    _hitTestSelf(point: Point, options: HitTestOptions): HitResult | null;
    /**
     * {@grouptitle Content}
     *
     * The text of the item's story, see {@link TextStory#content}.
     */
    get content(): string;
    set content(content: string);
    /**
     * Replaces the content from `start` to `end`, or of a range, of the item's
     * story, see {@link TextStory#replace(content, start, end)}.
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
    /**
     * Returns the range of the item's story from `start` to `end`.
     *
     * @param start the index of its first character
     * @param end the index after its last character
     * @return the range of the item's story
     */
    getRange(start: number, end: number): TextRange;
    /**
     * The runs of the item's story, see {@link TextStory#runs}.
     */
    get runs(): TextRange[];
    set runs(runs: (TextRange | TextRangeProps)[]);
    /**
     * The paragraphs of the item's story, see {@link TextStory#paragraphs}.
     */
    get paragraphs(): TextRange[];
    set paragraphs(paragraphs: (TextRange | TextRangeProps)[]);
    /**
     * The words of the item's story, see {@link TextStory#words}.
     */
    get words(): TextRange[];
    /**
     * The letters of the item's story, see {@link TextStory#letters}.
     */
    get letters(): TextRange[];
    _setLayoutField<K extends keyof this>(key: K, value: this[K]): void;
}
export interface TextItem extends TextStyleProperties {
}
export declare function defineLayoutFields(ctor: {
    prototype: TextItem;
}, fields: Record<string, unknown>): void;
export declare function createOutlinePath({ style, glyphs, fillOnly }: TextOutline, text: TextItem): Path | CompoundPath;
export {};
