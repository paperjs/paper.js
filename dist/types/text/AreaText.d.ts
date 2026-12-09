import { PathItem, Rectangle, TextItem } from '../internal.ts';
import type { ItemProps } from '../item/props.ts';
import type { TextLine } from './layout.ts';
import type { Project } from '../item/Project.ts';
import type { TextOrientation } from './TextItem.ts';
export type VerticalAlign = 'top' | 'center' | 'bottom';
/**
 * An AreaText item represents text that flows inside an area, its
 * {@link #textPath}: any path, with holes too, divided into {@link #columns}
 * and {@link #rows}. Its lines break between words to fit the area's width
 * where they sit. What doesn't fit flows on into the next linked text item.
 */
export declare class AreaText extends TextItem {
    _columns: number;
    _rows: number;
    _gutter: number;
    _inset: number;
    _verticalAlign: VerticalAlign;
    _textWrapVersion: number | undefined;
    /**
     * Creates a text item that flows inside an area.
     *
     * @param area the path that the text flows inside
     * @param [orientation='horizontal'] the orientation of the text, see
     *     {@link #orientation}
     */
    constructor(area: PathItem, orientation?: TextOrientation);
    /**
     * Creates a text item that flows inside a rectangle.
     *
     * @param rectangle the rectangle that the text flows inside
     * @param [orientation='horizontal'] the orientation of the text, see
     *     {@link #orientation}
     *
     * @example {@paperscript}
     * var text = new AreaText(new Rectangle(20, 20, 160, 100));
     * text.content = 'Text in an area breaks into lines that fit it.';
     */
    constructor(rectangle: Rectangle | number[] | {
        x: number;
        y: number;
        width: number;
        height: number;
    }, orientation?: TextOrientation);
    /**
     * Creates a text item that flows inside an area, from the properties
     * described by an object literal.
     *
     * @param object an object containing properties describing the text's
     *     attributes
     */
    constructor(object: ItemProps<AreaText>);
    _initializeContent(project: Project): void;
    _installEvents(install: boolean): void;
    /**
     * Sets the area's height to the smallest that holds all of its text,
     * scaling its {@link #textPath} vertically from its top. An area without
     * a height, which holds nothing, becomes a rectangle as wide as it.
     *
     * @return this area text
     *
     * @example {@paperscript}
     * var text = new AreaText(new Rectangle(20, 20, 160, 0));
     * text.content = 'The area grows to hold all of its text.';
     * text.fitHeight();
     */
    fitHeight(): this;
    _getLayout(): TextLine[];
    _layOut(): TextLine[];
    /**
     * The number of columns that the area is divided into, from left to
     * right, which the text fills one after the other.
     *
     * @default 1
     */
    get columns(): number;
    set columns(columns: number);
    /**
     * The number of rows that the area is divided into, from top to bottom,
     * each with its columns.
     *
     * @default 1
     */
    get rows(): number;
    set rows(rows: number);
    /**
     * The space between the columns and between the rows.
     *
     * @default 18
     */
    get gutter(): number;
    set gutter(gutter: number);
    /**
     * The space between the area's edges and the text.
     *
     * @default 0
     */
    get inset(): number;
    set inset(inset: number);
    /**
     * Where the lines sit in each column, from top to bottom.
     *
     * @values 'top', 'center', 'bottom'
     * @default 'top'
     */
    get verticalAlign(): VerticalAlign;
    set verticalAlign(verticalAlign: VerticalAlign);
}
