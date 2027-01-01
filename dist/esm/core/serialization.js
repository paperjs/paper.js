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
import { isPlainObject } from "../util/object.js";
import { Formatter } from "../util/Formatter.js";
// The registered classes by name, for deserialization, without the members of
// Object.prototype:
const classes = Object.create(null);
/**
 * Registers classes with the library under their keys: Each key becomes the
 * `className` of its class, which its objects report, queries match and JSON
 * stores, and which `importJson()` creates the class from again. Keys survive
 * minification, while class names don't.
 *
 * @param classesByName the classes to register, by name
 */
export function registerClasses(classesByName) {
    for (const [name, ctor] of Object.entries(classesByName)) {
        // These have another meaning after the `$` in JSON:
        if (/^($|\$|(definitions|root)$)/.test(name)) {
            throw new Error(`Invalid class name: '${name}'.`);
        }
        Object.defineProperty(ctor.prototype, 'className', { value: name });
        classes[name] = ctor;
    }
}
export function getClass(name) {
    return classes[name];
}
/**
 * Serializes the passed object into a format that can be passed to
 * `JSON.stringify()` for JSON serialization. Objects of registered classes
 * become `{ $Name: value }`, with the arguments of the constructor as a list,
 * or its only argument if that is a plain object. In compact form, only the
 * value is written, where the importer knows the class. Keys of plain objects
 * that start with `$` get another one.
 */
export function serialize(object, options, compact, dictionary) {
    const isRoot = !dictionary;
    const formatter = options?.formatter ?? new Formatter(options?.precision);
    if (!dictionary) {
        // Leave the caller's options untouched:
        options = { ...options, formatter };
        dictionary = createDictionary();
    }
    let result;
    if (object?._serialize) {
        result = object._serialize(options, dictionary);
        // Classes can decide themselves if they are always compact, or never:
        if (!(object._compactSerialize ?? (compact && !isRoot))) {
            result = { ['$' + object.className]: result };
        }
    }
    else if (Array.isArray(object)) {
        result = object.map(value => serialize(value, options, compact, dictionary));
    }
    else if (isPlainObject(object)) {
        result = {};
        for (const [key, value] of Object.entries(object)) {
            result[key.startsWith('$') ? '$' + key : key] = serialize(value, options, compact, dictionary);
        }
    }
    else if (typeof object === 'number') {
        result = formatter.number(object);
    }
    else {
        result = object;
    }
    const { definitions } = dictionary;
    return isRoot && definitions.length
        ? { $definitions: definitions, $root: result }
        : result;
}
function createDictionary() {
    const definitions = [];
    const indices = {};
    return {
        definitions,
        add({ _id: id, className }, create) {
            // Creating a definition first adds the ones that it uses:
            indices[id] ??= definitions.push({ ['$' + className]: create() }) - 1;
            return { $: indices[id] };
        }
    };
}
/**
 * Deserializes from parsed JSON data, as described in {@link serialize()}: The
 * data is recursively traversed and converted, leaves first. References to
 * `$definitions` count within the closest ones around them, and those to keys
 * are passed to the optional `resolve(key)`, for definitions that the importer
 * provides.
 */
export function deserialize(json, create, resolve) {
    const root = getJsonRoot(json);
    function convert(json, definitions) {
        if (Array.isArray(json)) {
            return json.map(value => convert(value, definitions));
        }
        if (!isPlainObject(json)) {
            return json;
        }
        const result = {};
        for (const key of Object.keys(json)) {
            const isMarked = key.startsWith('$');
            if (isMarked && key[1] !== '$') {
                return convertMarked(json, key, definitions);
            }
            result[isMarked ? key.slice(1) : key] = convert(json[key], definitions);
        }
        return result;
    }
    // Converts an object with a key that isn't one of plain data:
    function convertMarked(json, key, definitions) {
        if ('$definitions' in json) {
            // Fill the list as we go, since definitions can refer to the ones before:
            const converted = [];
            for (const definition of json.$definitions) {
                converted.push(convert(definition, converted));
            }
            return convert(json.$root, converted);
        }
        const value = json[key];
        const isOnlyKey = Object.keys(json).length === 1;
        if (isOnlyKey && key === '$') {
            const definition = typeof value === 'number' ? definitions[value] : resolve?.(value);
            if (!definition) {
                throw new Error(`Unknown definition in JSON: '${value}'.`);
            }
            return definition;
        }
        const ctor = classes[key.slice(1)];
        if (!isOnlyKey || !ctor) {
            throw new Error(`Unknown type in JSON: '${key}'.`);
        }
        const args = [value].flat().map(value => convert(value, definitions));
        // If a create method is provided, handle our own creation. This is used in
        // importJsonInto() to pass on insert = false to all items.
        return create ? create(ctor, args, json === root) : new ctor(...args);
    }
    return convert(json, []);
}
function getJsonRoot(json) {
    return json?.$definitions ? json.$root : json;
}
// Returns the properties that the JSON data holds for an object of the class,
// or undefined if it describes something else:
export function getJsonProps(json, className) {
    return getJsonRoot(json)?.['$' + className];
}
export function exportJson(value, options) {
    const json = serialize(value, options);
    return options?.asString === false ? json : JSON.stringify(json);
}
