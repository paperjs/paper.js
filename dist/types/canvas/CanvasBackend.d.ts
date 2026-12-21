import type { ViewBackend, ViewBackendFactory } from '../core/backends.ts';
import type { SizeLike } from '../basic/Size.ts';
import type { Item } from '../item/Item.ts';
import type { Project } from '../item/Project.ts';
import type { Picture, View } from '../view/View.ts';
/**
 * The Canvas 2D rendering backend for {@link View}. Owns the 2D rendering
 * context, partial dirty-rect updates, fast-zoom picture caching, and tool
 * overlay canvas.
 */
export declare class CanvasBackend implements ViewBackend {
    #private;
    readonly name = "canvas";
    readonly element: HTMLCanvasElement;
    readonly context: CanvasRenderingContext2D;
    constructor(view: View, element: HTMLCanvasElement);
    get kept(): Picture | null;
    resize(width: number, height: number, pixelRatio: number): void;
    invalidate(item?: Item, flags?: number): void;
    onFastZoomChange(fastZoom: boolean): void;
    update(project: Project | null, force?: boolean): boolean;
    remove(): void;
}
export declare function resolveCanvasElement(target: HTMLCanvasElement | OffscreenCanvas | Element | SizeLike | null): HTMLCanvasElement;
export declare const canvasBackendFactory: ViewBackendFactory;
