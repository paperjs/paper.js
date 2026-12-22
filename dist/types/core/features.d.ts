import type { ViewRendererFactory } from './renderers.ts';
import type { boolean } from '../boolean/index.ts';
import type { offset } from '../offset/index.ts';
import type { svg } from '../svg/index.ts';
import type { canvasRenderer } from '../renderers/canvas.ts';
import type { effects } from '../item/effects.ts';
import type { raster } from '../item/Raster.ts';
import type { tween } from '../anim/Tween.ts';
import type { hosted } from '../hosted/Hosting.ts';
import type { fontkit } from '../fontkit/index.ts';
type Features = {
    boolean: typeof boolean.feature;
    offset: typeof offset.feature;
    svg: typeof svg.feature;
    canvasRenderer: typeof canvasRenderer.feature;
    effects: typeof effects.feature;
    tween: typeof tween.feature;
    raster: typeof raster.feature;
    hosted: typeof hosted.feature;
    fontkit: typeof fontkit.feature;
};
type RendererFeature = {
    readonly name: string;
    readonly renderer: ViewRendererFactory;
};
type Feature = Features[keyof Features] | RendererFeature;
/**
 * Adds the features to the library that `paper/core` leaves out, e.g.
 * `use(boolean)` with `boolean` from `paper/boolean` for the boolean
 * operations of path items, or `use(webGpuRenderer)` with `webGpuRenderer`
 * from `paper/renderers/webgpu` for a renderer. The `paper` entry adds all
 * built-ins except `hosted`, and of the renderers the canvas renderer.
 *
 * @param list the features to add
 */
export declare function use(...list: {
    feature: Feature;
}[]): void;
/**
 * Returns the feature, or throws if it wasn't added through use().
 *
 * @private
 */
export declare function getFeature<K extends keyof Features>(name: K): Features[K];
/**
 * Returns the feature if it was added through use(), for what works without
 * it too.
 *
 * @private
 */
export declare function findFeature<K extends keyof Features>(name: K): Features[K] | undefined;
export {};
