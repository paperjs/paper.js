import type { boolean } from '../boolean/index.ts';
import type { offset } from '../offset/index.ts';
import type { svg } from '../svg/index.ts';
import type { effects } from '../item/effects.ts';
import type { raster } from '../item/Raster.ts';
import type { tween } from '../anim/Tween.ts';
import type { hosted } from '../hosted/Hosting.ts';
type Features = {
    boolean: typeof boolean.feature;
    offset: typeof offset.feature;
    svg: typeof svg.feature;
    effects: typeof effects.feature;
    tween: typeof tween.feature;
    raster: typeof raster.feature;
    hosted: typeof hosted.feature;
};
type Feature = Features[keyof Features];
/**
 * Adds the features to the library that `paper/core` leaves out, e.g.
 * `use(boolean)` with `boolean` from `paper/boolean` for the boolean
 * operations of path items. The `paper` entry adds all but `hosted`.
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
