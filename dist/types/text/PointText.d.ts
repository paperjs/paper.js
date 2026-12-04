import { Point, Rectangle, TextItem } from '../internal.ts';
import type { ItemProps } from '../item/props.ts';
import type { TextLine } from './layout.ts';
import type { BoundsOptions } from '../item/Item.ts';
import type { PointLike } from '../basic/Point.ts';
import type { Matrix } from '../basic/Matrix.ts';
/**
 * A PointText item represents a piece of typography in your Paper.js project
 * which starts from a certain point and extends by the amount of characters
 * contained in it.
 */
export declare class PointText extends TextItem {
    /**
     * Creates a point text item.
     *
     * @param point the position where the text will start
     *
     * @example {@paperscript}
     * var text = new PointText(new Point(200, 50));
     * text.justification = 'center';
     * text.fillColor = 'black';
     * text.content = 'The contents of the point text';
     */
    constructor(point: PointLike);
    /**
     * Creates a point text item from the properties described by an object
     * literal.
     *
     * @param object an object containing properties describing the text
     *     item's attributes
     *
     * @example {@paperscript}
     * var text = new PointText({
     *     point: [50, 50],
     *     content: 'The contents of the point text',
     *     fillColor: 'black',
     *     fontFamily: 'Courier New',
     *     fontWeight: 'bold',
     *     fontSize: 25
     * });
     */
    constructor(object: ItemProps<PointText>);
    /**
     * The PointText's anchor point.
     */
    get point(): Point;
    set point(point: PointLike);
    _layOut(): TextLine[];
    _getBounds(matrix: Matrix | null, options: BoundsOptions): Rectangle;
}
