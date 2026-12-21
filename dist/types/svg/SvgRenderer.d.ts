import type { ViewRenderer, ViewRendererFactory } from '../core/renderers.ts';
import type { Item } from '../item/Item.ts';
import type { Project } from '../item/Project.ts';
import type { View } from '../view/View.ts';
/**
 * Live SVG renderer for {@link View}. Keeps one SVG element per item
 * in a sibling `<svg>` placed over the view's canvas and updates changed items
 * in place. Selection, item `onDraw` handlers, and the tool's `draw` handler
 * render on a 2D overlay canvas above the `<svg>`.
 *
 * Blend modes outside CSS `mix-blend-mode` draw as `'normal'` with a single
 * warning. Best suited for scenes up to ~10,000 elements.
 */
export declare class SvgRenderer implements ViewRenderer {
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
export declare function createSvgRenderer(): ViewRendererFactory;
export declare const svgRendererFactory: ViewRendererFactory;
