import { View, Rectangle } from '../internal.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { SizeLike } from '../basic/Size.ts';
import type { Project } from '../item/Project.ts';
/**
 * @private
 */
export declare class CanvasView extends View {
    #private;
    _element: HTMLCanvasElement;
    _context: CanvasRenderingContext2D;
    _overlay: HTMLCanvasElement | null;
    /**
     * Creates a view object that wraps a canvas element.
     *
     * @param canvas the Canvas object that this view should wrap
     */
    constructor(project: Project, canvas: HTMLCanvasElement);
    /**
     * Creates a view object that wraps a newly created canvas element.
     *
     * @param size the size of the canvas to be created
     */
    constructor(project: Project, size: SizeLike);
    remove(): boolean;
    _setElementSize(width: number, height: number): void;
    get context(): CanvasRenderingContext2D;
    /**
     * Updates the view if there are changes. Note that when using built-in
     * event handlers for interaction, animation and load events, this method is
     * invoked for you automatically at the end.
     *
     * @param [force=false] whether to redraw the view even if nothing
     * has changed, e.g. after a web font used by text items has finished
     * loading, also in buffered groups, see {@link Group#buffered}
     * @return {@true if the view was updated}
     */
    update(force?: boolean): boolean;
    _movePicture(matrix: Matrix, drawn: Matrix): Rectangle[] | null;
}
