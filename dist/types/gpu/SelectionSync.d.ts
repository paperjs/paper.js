import type { Item } from '../item/Item.ts';
import type { Project } from '../item/Project.ts';
export declare const CURVE_STRIDE = 14;
export declare const MARKER_STRIDE = 10;
export declare const SIZE_CLASS_COUNT = 36;
export declare const MarkerShape: {
    POINT: number;
    SELECTED_POINT: number;
    CORNER: number;
    HANDLE: number;
    POSITION: number;
    FIRST: number;
};
/**
 * A selection in the coordinates of its project. The curves are sorted by their
 * size class, to draw all of a class at once in the pieces that they need.
 */
export interface PackedSelection {
    curves: Float32Array<ArrayBuffer>;
    classCounts: Uint32Array;
    markers: Float32Array<ArrayBuffer>;
    handleSize: number;
    segmentSize: number;
}
/**
 * Packs the selection of a project for renderers that draw it on the graphics
 * card, only when it changes, and not when the view does.
 */
export declare class SelectionSync {
    #private;
    selection: PackedSelection | null;
    invalidate(item?: Item, flags?: number): void;
    /**
     * Updates the selection, and returns whether there is something new to draw.
     */
    sync(project: Project, hasDrawHandlers: boolean): boolean;
}
/**
 * Returns in how many pieces to draw the curves of a size class at this scale,
 * for lines that are at most a tenth of a pixel off.
 */
export declare function getCurvePieces(sizeClass: number, scale: number): number;
