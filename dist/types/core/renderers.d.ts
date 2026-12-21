import type { SizeLike } from '../basic/Size.ts';
import type { Item } from '../item/Item.ts';
import type { Project } from '../item/Project.ts';
import type { View } from '../view/View.ts';
export type RendererName = 'canvas' | 'webgpu' | 'svg';
export type RendererPreference = RendererName | (string & {}) | (RendererName | (string & {}) | ViewRendererFactory)[] | ViewRendererFactory;
/**
 * A pluggable renderer owned by a {@link View}. Renderers handle
 * drawing, dirty tracking, resizing, and overlay rendering while {@link View}
 * owns layout, transforms, input, and animation.
 */
export interface ViewRenderer {
    readonly name: string;
    readonly element: HTMLCanvasElement | null;
    readonly context?: CanvasRenderingContext2D | null;
    resize(width: number, height: number, pixelRatio: number): void;
    invalidate(item?: Item, flags?: number): void;
    update(project: Project | null, force?: boolean): boolean;
    remove(): void;
}
/**
 * A factory added through `use(...)` that creates
 * {@link ViewRenderer} instances for a {@link View}.
 */
export interface ViewRendererFactory {
    readonly name: string;
    isSupported(): boolean;
    create(view: View, target: HTMLCanvasElement | OffscreenCanvas | SizeLike | null): ViewRenderer;
}
export declare function registerRenderer(factory: ViewRendererFactory): void;
/**
 * Returns the registered renderer factory for the given name, if any.
 *
 * @private
 */
export declare function getRendererFactory(name: string): ViewRendererFactory | undefined;
/**
 * Resolves a renderer preference (name, fallback list, or factory) to the
 * first supported {@link ViewRendererFactory} in it, or without a preference to
 * the canvas renderer or else any registered one, and to `null` if there is none
 * (headless `paper/core`).
 *
 * @private
 */
export declare function resolveRendererFactory(preference?: RendererPreference | null): ViewRendererFactory | null;
