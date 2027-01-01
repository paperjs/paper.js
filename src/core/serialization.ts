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

import { isPlainObject } from '../util/object.ts'
import { Formatter } from '../util/Formatter.ts'

export type ExportJsonOptions = { asString?: boolean; precision?: number }

// The options of exportJson(), with the formatter that serialize() adds,
// whether an item exports its own content only, without the children that
// are items of their own, see Project#exportContent() of paper/hosted, and
// whether it is part of a definition, see Style#_overridesInherited():
export type JsonOptions = ExportJsonOptions & {
  formatter: Formatter
  content?: boolean
  isInDefinition?: boolean
}

// A reference to a shared definition: its index in the `$definitions` of the
// JSON, or the key of a definition of the host:
export type JsonReference = { $: number | string }

// Collects the definitions that are shared by reference, e.g. symbols and
// gradients, each after those that it uses:
export type JsonDictionary = {
  definitions: object[]
  add(
    item: { _id: number; className: string },
    create: () => unknown
  ): JsonReference
}

// The registered classes by name, for deserialization, without the members of
// Object.prototype:
const classes: Record<string, any> = Object.create(null)

/**
 * Registers classes with the library under their keys: Each key becomes the
 * `className` of its class, which its objects report, queries match and JSON
 * stores, and which `importJson()` creates the class from again. Keys survive
 * minification, while class names don't.
 *
 * @param classesByName the classes to register, by name
 */
export function registerClasses(
  classesByName: Record<string, abstract new (...args: any[]) => any>
) {
  for (const [name, ctor] of Object.entries(classesByName)) {
    // These have another meaning after the `$` in JSON:
    if (/^($|\$|(definitions|root)$)/.test(name)) {
      throw new Error(`Invalid class name: '${name}'.`)
    }
    Object.defineProperty(ctor.prototype, 'className', { value: name })
    classes[name] = ctor
  }
}

export function getClass(
  name: string
): (new (...args: any[]) => any) | undefined {
  return classes[name]
}

/**
 * Serializes the passed object into a format that can be passed to
 * `JSON.stringify()` for JSON serialization. Objects of registered classes
 * become `{ $Name: value }`, with the arguments of the constructor as a list,
 * or its only argument if that is a plain object. In compact form, only the
 * value is written, where the importer knows the class. Keys of plain objects
 * that start with `$` get another one.
 */
export function serialize(
  object: any,
  options?: Partial<JsonOptions> | null,
  compact?: boolean,
  dictionary?: JsonDictionary
): any {
  const isRoot = !dictionary
  const formatter = options?.formatter ?? new Formatter(options?.precision)
  if (!dictionary) {
    // Leave the caller's options untouched:
    options = { ...options, formatter }
    dictionary = createDictionary()
  }
  let result: any
  if (object?._serialize) {
    result = object._serialize(options, dictionary)
    // Classes can decide themselves if they are always compact, or never:
    if (!(object._compactSerialize ?? (compact && !isRoot))) {
      result = { ['$' + object.className]: result }
    }
  } else if (Array.isArray(object)) {
    result = object.map(value => serialize(value, options, compact, dictionary))
  } else if (isPlainObject(object)) {
    result = {}
    for (const [key, value] of Object.entries(object)) {
      result[key.startsWith('$') ? '$' + key : key] = serialize(
        value,
        options,
        compact,
        dictionary
      )
    }
  } else if (typeof object === 'number') {
    result = formatter.number(object)
  } else {
    result = object
  }
  const { definitions } = dictionary
  return isRoot && definitions.length
    ? { $definitions: definitions, $root: result }
    : result
}

function createDictionary(): JsonDictionary {
  const definitions: object[] = []
  const indices: Record<number, number> = {}
  return {
    definitions,
    add({ _id: id, className }, create) {
      // Creating a definition first adds the ones that it uses:
      indices[id] ??= definitions.push({ ['$' + className]: create() }) - 1
      return { $: indices[id] }
    }
  }
}

/**
 * Deserializes from parsed JSON data, as described in {@link serialize()}: The
 * data is recursively traversed and converted, leaves first. References to
 * `$definitions` count within the closest ones around them, and those to keys
 * are passed to the optional `resolve(key)`, for definitions that the importer
 * provides.
 */
export function deserialize(
  json: any,
  create?: (ctor: any, args: any[], isRoot: boolean) => any,
  resolve?: ((key: string) => any) | null
): any {
  const root = getJsonRoot(json)

  function convert(json: any, definitions: unknown[]): any {
    if (Array.isArray(json)) {
      return json.map(value => convert(value, definitions))
    }
    if (!isPlainObject(json)) {
      return json
    }
    const result: Record<string, any> = {}
    for (const key of Object.keys(json)) {
      const isMarked = key.startsWith('$')
      if (isMarked && key[1] !== '$') {
        return convertMarked(json, key, definitions)
      }
      result[isMarked ? key.slice(1) : key] = convert(json[key], definitions)
    }
    return result
  }

  // Converts an object with a key that isn't one of plain data:
  function convertMarked(json: any, key: string, definitions: unknown[]): any {
    if ('$definitions' in json) {
      // Fill the list as we go, since definitions can refer to the ones before:
      const converted: unknown[] = []
      for (const definition of json.$definitions) {
        converted.push(convert(definition, converted))
      }
      return convert(json.$root, converted)
    }
    const value = json[key]
    const isOnlyKey = Object.keys(json).length === 1
    if (isOnlyKey && key === '$') {
      const definition =
        typeof value === 'number' ? definitions[value] : resolve?.(value)
      if (!definition) {
        throw new Error(`Unknown definition in JSON: '${value}'.`)
      }
      return definition
    }
    const ctor = classes[key.slice(1)]
    if (!isOnlyKey || !ctor) {
      throw new Error(`Unknown type in JSON: '${key}'.`)
    }
    const args = [value].flat().map(value => convert(value, definitions))
    // If a create method is provided, handle our own creation. This is used in
    // importJsonInto() to pass on insert = false to all items.
    return create ? create(ctor, args, json === root) : new ctor(...args)
  }

  return convert(json, [])
}

function getJsonRoot(json: any): any {
  return json?.$definitions ? json.$root : json
}

// Returns the properties that the JSON data holds for an object of the class,
// or undefined if it describes something else:
export function getJsonProps(
  json: any,
  className: string
): Record<string, any> | undefined {
  return getJsonRoot(json)?.['$' + className]
}

/**
 * Exports (serializes) a value to a JSON data object or string: a Paper.js
 * object, or a value that holds them, such as a plain object or an array.
 *
 * @option [options.asString=true] {Boolean} whether the JSON is returned as
 *     an `Object` or a `String`
 * @option [options.precision=5] {Number} the amount of fractional digits in
 *     numbers used in JSON data
 *
 * @param value the value to export
 * @param [options] the serialization options
 * @return the exported JSON data
 */
export function exportJson(
  value: unknown,
  options?: ExportJsonOptions & { asString?: true }
): string
export function exportJson(
  value: unknown,
  options?: ExportJsonOptions
): unknown
export function exportJson(value: unknown, options?: ExportJsonOptions) {
  const json = serialize(value, options)
  return options?.asString === false ? json : JSON.stringify(json)
}
