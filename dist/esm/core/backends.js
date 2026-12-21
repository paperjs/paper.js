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
const backends = new Map();
// Registers the backend of a feature, see use():
export function registerBackend(factory) {
    backends.set(factory.name, factory);
}
/**
 * Returns the registered backend factory for the given name, if any.
 *
 * @private
 */
export function getBackendFactory(name) {
    return backends.get(name);
}
/**
 * Resolves a backend preference (name, fallback list, or factory) to the
 * first supported {@link ViewBackendFactory} in it, or without a preference to
 * the canvas backend or else any registered one, and to `null` if there is none
 * (headless `paper/core`).
 *
 * @private
 */
export function resolveBackendFactory(preference) {
    const entries = !preference
        ? ['canvas', ...backends.keys()]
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
        const factory = typeof entry === 'string' ? backends.get(entry) : entry;
        if (factory?.isSupported()) {
            return factory;
        }
        missing ??= factory ? undefined : entry;
    }
    if (!preference) {
        return null;
    }
    else if (missing) {
        throw new Error(`Unable to use ${missing} without use(${missing}) from 'paper/${missing}'.`);
    }
    else {
        const names = entries.map(entry => typeof entry === 'string' ? entry : entry.name);
        throw new Error(`Unsupported backend: '${names.join(', ')}'.`);
    }
}
