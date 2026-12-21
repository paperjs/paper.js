import { View } from '../internal.ts';
import type { SizeLike } from '../basic/Size.ts';
import type { Project } from '../item/Project.ts';
/**
 * A {@link View} backed by the Canvas 2D rendering backend.
 *
 * @private
 */
export declare class CanvasView extends View {
    _element: HTMLCanvasElement;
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
}
