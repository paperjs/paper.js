/*
 * Paper.js - The Swiss Army Knife of Vector Graphics Scripting.
 * http://paperjs.org/
 *
 * Copyright (c) 2011 - 2026, Jürg Lehni & Jonathan Puckey
 * http://juerglehni.com/ & https://puckey.studio/
 *
 * Distributed under the MIT license. See LICENSE file for details.
 *
 * All rights reserved.
 */
import { registerBackend } from "./backends.js";
const features = {};
// The entry that exports each feature where it isn't named after it, for the
// error when one is missing, see getFeature():
const entries = {
    effects: 'core',
    tween: 'core',
    raster: 'core',
    hosted: 'hosted'
};
/**
 * Adds the features to the library that `paper/core` leaves out, e.g.
 * `use(boolean)` with `boolean` from `paper/boolean` for the boolean
 * operations of path items, or `use(canvas)` / `use(webgpu)` for rendering
 * backends. The `paper` entry adds all built-ins except `hosted` and GPU
 * backends.
 *
 * @param list the features to add
 */
export function use(...list) {
    for (const { feature } of list) {
        features[feature.name] = feature;
        if ('backend' in feature && feature.backend) {
            registerBackend(feature.backend);
        }
    }
}
/**
 * Returns the feature, or throws if it wasn't added through use().
 *
 * @private
 */
export function getFeature(name) {
    const feature = features[name];
    if (!feature) {
        throw new Error(`Unable to use ${name} without use(${name}) from 'paper/${entries[name] ?? name}'.`);
    }
    return feature;
}
/**
 * Returns the feature if it was added through use(), for what works without
 * it too.
 *
 * @private
 */
export function findFeature(name) {
    return features[name];
}
