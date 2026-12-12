import type { Item } from '../item/Item.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { Color } from '../style/Color.ts';
import type { View } from '../view/View.ts';
/**
 * The DrawEvent object is received by the {@link Item}'s drawing
 * handlers {@link Item#onDraw} and {@link Item#onDrawSelection}, and by
 * {@link Tool#onDraw}, which describe its fields.
 */
export declare class DrawEvent {
    item: Item | null;
    context: CanvasRenderingContext2D;
    matrix: Matrix;
    view: View | null;
    pixelRatio: number;
    size: number;
    color: Color;
    prevented: boolean;
    constructor(props: Partial<DrawEvent>);
    /**
     * Skips the item's default drawing, as returning `false` from the handler
     * does.
     */
    preventDefault(): void;
    stop(): void;
}
