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
const features = {};
// The entries of the features that `paper/core` exports itself, for the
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
 * operations of path items. The `paper` entry adds all of them.
 *
 * @param list the features to add
 */
export function use(...list) {
    for (const { feature } of list) {
        Object.assign(features, { [feature.name]: feature });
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
