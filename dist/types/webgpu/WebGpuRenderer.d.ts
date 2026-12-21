import type { ViewRenderer, ViewRendererFactory } from '../core/renderers.ts';
import type { Item } from '../item/Item.ts';
import type { Project } from '../item/Project.ts';
import type { View } from '../view/View.ts';
/**
 * Pure-JS + WGSL WebGPU renderer for {@link View}. Automatically
 * falls back to the Canvas 2D renderer if adapter acquisition or the GPU device
 * fails. Item `onDraw` handlers run on the 2D overlay above WebGPU geometry
 * and honour `event.preventDefault()`.
 */
export declare class WebGpuRenderer implements ViewRenderer {
    #private;
    readonly name = "webgpu";
    readonly element: HTMLCanvasElement;
    readonly context: null;
    readonly ready: Promise<void>;
    constructor(view: View, element: HTMLCanvasElement);
    resize(width: number, height: number, pixelRatio: number): void;
    invalidate(item?: Item, flags?: number): void;
    update(project: Project | null, force?: boolean): boolean;
    /**
     * Waits for WebGPU initialization and completion of all submitted GPU work.
     */
    flush(): Promise<void>;
    remove(): void;
}
export declare function createWebGpuRenderer(): ViewRendererFactory;
export declare const webGpuRendererFactory: ViewRendererFactory;
