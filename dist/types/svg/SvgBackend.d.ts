import { Item } from '../internal.ts';
import type { ViewBackend, ViewBackendFactory } from '../core/backends.ts';
import type { Project } from '../item/Project.ts';
import type { View } from '../view/View.ts';
/**
 * Live SVG rendering backend for {@link View}. Keeps one SVG element per item
 * in a sibling `<svg>` placed over the view's canvas and updates changed items
 * in place. Selection, item `onDraw` handlers, and the tool's `draw` handler
 * render on a 2D overlay canvas above the `<svg>`.
 *
 * Blend modes outside CSS `mix-blend-mode` draw as `'normal'` with a single
 * warning. Best suited for scenes up to ~10,000 elements.
 */
export declare class SvgBackend implements ViewBackend {
    #private;
    readonly name = "svg";
    readonly element: HTMLCanvasElement;
    readonly context: null;
    readonly svg: SVGSVGElement;
    constructor(view: View, element: HTMLCanvasElement);
    resize(width: number, height: number, pixelRatio: number): void;
    invalidate(item?: Item, flags?: number): void;
    update(project: Project | null, force?: boolean): boolean;
    remove(): void;
}
export declare function createSvgBackend(): ViewBackendFactory;
export declare const svgBackendFactory: ViewBackendFactory;
