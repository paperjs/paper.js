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
/**
 * The conversion of JSON that versions before 1.0 exported, imported as
 * `paper/legacy`.
 *
 * @example
 * import { convertJson } from 'paper/legacy'
 * project.importJson(convertJson(json))
 *
 * @module paper/legacy
 */
import { getClass, isPlainObject } from "../internal.js";
/**
 * Converts JSON that `exportJson()` of a version before 1.0 gave, or of one of
 * the prereleases of 1.0, to the JSON that `importJson()` takes now. Only pass
 * it JSON of these versions, as it doesn't recognize what is converted
 * already. Classes of your own need to be registered first, see
 * `registerClasses()`.
 *
 * Files of your own that hold several exported values need each of them
 * converted on its own, as each can have definitions.
 *
 * In these versions, `['Path', {…}]` always described a path, also where it was
 * meant as a list in {@link Item#data}, so that becomes one too.
 *
 * @param json the JSON data to convert, as a string or parsed
 * @return the converted JSON data
 */
export function convertJson(json) {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    const [entries, root] = data?.[0]?.[0] === 'dictionary' ? [data[0][1], data[1]] : [{}, data];
    const ids = Object.keys(entries);
    // The prereleases refer to the definitions of a host as `['@key']`, which is
    // plain data anywhere else than where these definitions go:
    function convert(value, isDefinition = false) {
        if (Array.isArray(value)) {
            const [name, ...args] = value;
            if (isDefinition && !args.length && /^@/.test(name)) {
                return { $: name.slice(1) };
            }
            const index = args.length ? -1 : ids.indexOf(name);
            if (index !== -1) {
                return { $: index };
            }
            if (typeof name === 'string' && getClass(name)) {
                const converted = convertList(args);
                return {
                    ['$' + name]: args.length === 1 && isPlainObject(args[0])
                        ? converted[0]
                        : converted
                };
            }
            return convertList(value);
        }
        return isPlainObject(value)
            ? Object.fromEntries(Object.entries(value).map(([key, value]) => [
                key.startsWith('$') ? '$' + key : key,
                convert(value, key === 'definition')
            ]))
            : value;
    }
    // In colors, the definition follows the type:
    function convertList(list) {
        const isColor = /^(swatch|pattern)$/.test(list[0]);
        return list.map((value, i) => convert(value, isColor && i === 1));
    }
    const converted = convert(root);
    return ids.length
        ? { $definitions: convertList(Object.values(entries)), $root: converted }
        : converted;
}
