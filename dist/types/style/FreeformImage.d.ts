import { Matrix, PatternDefinition, Point, Rectangle, Size } from '../internal.ts';
import type { Color } from './Color.ts';
/**
 * A color of a freeform gradient, see {@link Color#points}.
 *
 * @private
 */
export interface FreeformPoint {
    readonly point: Point;
    readonly color: Color;
    readonly spread: number;
}
/**
 * The image of a freeform gradient, which renderers draw as they do patterns,
 * stretched smoothly over the item. It covers more than the item, so its
 * repetitions never show. See Color#_toPaint().
 *
 * @private
 */
export declare class FreeformImage extends PatternDefinition {
    #private;
    _draw(points: readonly FreeformPoint[], lines: readonly (readonly number[])[], alpha: number, box: Rectangle, area: Rectangle): Matrix;
    _getRepeat(): {
        bounds: Rectangle;
        matrix: Matrix;
    };
    _getOffsets(): Point[];
    _getTileCanvas(): {
        canvas: HTMLCanvasElement;
        bounds: Rectangle;
        size: Size;
    } | null;
    _addOwner(): void;
}
export declare function getFreeformSources(points: readonly FreeformPoint[], lines: readonly (readonly number[])[], alpha: number, maxRadius: number, matrix?: Matrix): number[];
