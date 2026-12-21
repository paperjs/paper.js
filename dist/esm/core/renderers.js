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
const renderers = new Map();
// Registers the renderer of a feature, see use():
export function registerRenderer(factory) {
    renderers.set(factory.name, factory);
}
/**
 * Returns the registered renderer factory for the given name, if any.
 *
 * @private
 */
export function getRendererFactory(name) {
    return renderers.get(name);
}
/**
 * Resolves a renderer preference (name, fallback list, or factory) to the
 * first supported {@link ViewRendererFactory} in it, or without a preference to
 * the canvas renderer or else any registered one, and to `null` if there is none
 * (headless `paper/core`).
 *
 * @private
 */
export function resolveRendererFactory(preference) {
    const entries = !preference
        ? ['canvas', ...renderers.keys()]
        : Array.isArray(preference)
            ? preference
            : typeof preference === 'string'
                ? preference
                    .split(',')
                    .map(name => name.trim())
                    .filter(Boolean)
                : [preference];
    let missing;
    for (const entry of entries) {
        const factory = typeof entry === 'string' ? renderers.get(entry) : entry;
        if (factory?.isSupported()) {
            return factory;
        }
        missing ??= factory ? undefined : entry;
    }
    if (!preference) {
        return null;
    }
    else if (missing) {
        throw new Error(`Unable to use the ${missing} renderer without use() of 'paper/renderers/${missing}'.`);
    }
    else {
        const names = entries.map(entry => typeof entry === 'string' ? entry : entry.name);
        throw new Error(`Unsupported renderer: '${names.join(', ')}'.`);
    }
}
