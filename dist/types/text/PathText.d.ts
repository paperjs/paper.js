import { Matrix, Rectangle, TextItem } from '../internal.ts';
import type { ItemProps } from '../item/props.ts';
import type { TextLine } from './layout.ts';
import type { PathItem } from '../path/PathItem.ts';
import type { Project } from '../item/Project.ts';
import type { BoundsOptions } from '../item/Item.ts';
import type { TextOrientation } from './TextItem.ts';
export type PathTextAlignment = 'baseline' | 'ascender' | 'descender' | 'center';
/**
 * A PathText item represents text that runs along a path, its
 * {@link #textPath}, each letter turned to the path's direction where it
 * sits. On a compound path, the text runs along one of its paths after the
 * other. What doesn't fit between {@link #startOffset} and
 * {@link #endOffset} flows on into the next linked text item. When its first
 * paragraph runs right to left, its letters follow each other backwards
 * along the path. Each letter is drawn on its own, so scripts that join their
 * letters, as Arabic, lose their joined forms.
 */
export declare class PathText extends TextItem {
    _startOffset: number;
    _endOffset: number | null;
    _alignment: PathTextAlignment;
    _spacing: number;
    /**
     * Creates a text item that runs along a path.
     *
     * @param path the path that the text runs along
     * @param [orientation='horizontal'] the orientation of the text, see
     *     {@link #orientation}
     *
     * @example {@paperscript}
     * var path = Path.circle({ center: [80, 80], radius: 60 });
     * var text = new PathText(path);
     * text.content = 'Around and around and around';
     * text.fontSize = 16;
     */
    constructor(path: PathItem, orientation?: TextOrientation);
    /**
     * Creates a text item that runs along a path, from the properties
     * described by an object literal.
     *
     * @param object an object containing properties describing the text's
     *     attributes
     */
    constructor(object: ItemProps<PathText>);
    _initializeContent(project: Project): void;
    _layOut(): TextLine[];
    _getBounds(matrix: Matrix | null, options: BoundsOptions): Rectangle;
    /**
     * The length along the path where the text starts.
     *
     * @default 0
     */
    get startOffset(): number;
    set startOffset(startOffset: number);
    /**
     * The length along the path where the text ends, or `null` for its end.
     *
     * @default null
     */
    get endOffset(): number | null;
    set endOffset(endOffset: number | null);
    /**
     * Which part of the letters sits on the path.
     *
     * @values 'baseline', 'ascender', 'descender', 'center'
     * @default 'baseline'
     */
    get alignment(): PathTextAlignment;
    set alignment(alignment: PathTextAlignment);
    /**
     * The space added between the letters, which keeps them apart where the
     * path bends tightly.
     *
     * @default 0
     */
    get spacing(): number;
    set spacing(spacing: number);
}
