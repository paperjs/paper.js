import type { SizeLike } from '../basic/Size.ts';
import type { Item } from '../item/Item.ts';
import type { Project } from '../item/Project.ts';
import type { View } from '../view/View.ts';
export type BackendName = 'canvas' | 'webgpu' | 'svg';
export type BackendPreference = BackendName | (string & {}) | (BackendName | (string & {}) | ViewBackendFactory)[] | ViewBackendFactory;
/**
 * A pluggable rendering backend owned by a {@link View}. Backends handle
 * drawing, dirty tracking, resizing, and overlay rendering while {@link View}
 * owns layout, transforms, input, and animation.
 */
export interface ViewBackend {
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
 * {@link ViewBackend} instances for a {@link View}.
 */
export interface ViewBackendFactory {
    readonly name: string;
    isSupported(): boolean;
    create(view: View, target: HTMLCanvasElement | OffscreenCanvas | SizeLike | null): ViewBackend;
}
export declare function registerBackend(factory: ViewBackendFactory): void;
/**
 * Returns the registered backend factory for the given name, if any.
 *
 * @private
 */
export declare function getBackendFactory(name: string): ViewBackendFactory | undefined;
/**
 * Resolves a backend preference (name, fallback list, or factory) to the
 * first supported {@link ViewBackendFactory} in it, or without a preference to
 * the canvas backend or else any registered one, and to `null` if there is none
 * (headless `paper/core`).
 *
 * @private
 */
export declare function resolveBackendFactory(preference?: BackendPreference | null): ViewBackendFactory | null;
