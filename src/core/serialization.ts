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

// Holds the definitions that are shared by reference, e.g. symbols and
// gradients, by their ids:
export type JsonDictionary = {
  definitions: Record<string, unknown[]>
  references: Record<string, [string]>
  add(
    item: { _id: number; className: string },
    create: () => unknown[]
  ): [string]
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
 * `JSON.stringify()` for JSON serialization.
 */
export function serialize(
  object: any,
  options?: Partial<JsonOptions> | null,
  compact?: boolean,
  dictionary?: JsonDictionary
): any {
  const isRoot = !dictionary
  const formatter = options?.formatter ?? new Formatter(options?.precision)
  let result: any
  if (!dictionary) {
    // Leave the caller's options untouched:
    options = { ...options, formatter }
    // Create a simple dictionary object that handles all the storing and
    // retrieving of dictionary definitions and references, e.g. for symbols
    // and gradients. Items that want to support this need to define globally
    // unique _id attribute.
    dictionary = {
      definitions: {},
      references: {},
      add(item, create) {
        // See if we have reference entry with the given id already. If not,
        // call create() to let the item create the definition, then
        // store the reference to it and return it.
        const id = '#' + item._id
        let reference = this.references[id]
        if (!reference) {
          const definition = create()
          const name = item.className
          // Also automatically insert class for dictionary entries.
          if (name && definition[0] !== name) {
            definition.unshift(name)
          }
          this.definitions[id] = definition
          reference = this.references[id] = [id]
        }
        return reference
      }
    }
  }
  if (object?._serialize) {
    result = object._serialize(options, dictionary)
    // If we don't serialize to compact form (meaning no type identifier), see
    // if _serialize didn't already add the class, e.g. for classes that do not
    // support compact form.
    const name = object.className
    // Enforce class names on root level, except if the class explicitly asks
    // to be serialized in compact form (Project).
    if (
      name &&
      !object._compactSerialize &&
      (isRoot || !compact) &&
      result[0] !== name
    ) {
      result.unshift(name)
    }
  } else if (Array.isArray(object)) {
    result = object.map(value => serialize(value, options, compact, dictionary))
    // Mark lists that would otherwise import as types or references:
    const name = object[0]
    if (
      typeof name === 'string' && (
        name === 'Array' ||
        name in classes ||
        object.length === 1 && /^[#@]/.test(name)
      )
    ) {
      result.unshift('Array')
    }
  } else if (isPlainObject(object)) {
    result = {}
    for (const [key, value] of Object.entries(object)) {
      result[key] = serialize(value, options, compact, dictionary)
    }
  } else if (typeof object === 'number') {
    result = formatter.number(object)
  } else {
    result = object
  }
  return isRoot && Object.keys(dictionary.definitions).length > 0
    ? [['dictionary', dictionary.definitions], result]
    : result
}

/**
 * Deserializes from parsed JSON data. A simple convention is followed: Array
 * values with a string at the first position are links to deserializable
 * types through the registered classes, and the values following in the array
 * are the arguments to their constructor. Lists of data that would read as such
 * links start with `'Array'`, which is left out. Any other value is passed on
 * unmodified. The passed json data is recursively traversed and converted,
 * leaves first. References of the form `['@key']` are passed to the optional
 * `resolve(key)`, for definitions that the importer provides.
 */
export function deserialize(
  json: any,
  create?: (ctor: any, args: any[], isRoot: boolean) => any,
  resolve?: ((key: string) => any) | null
): any {
  // The definitions of a dictionary fill a lookup table for the references:
  const { definitions, root } = splitDictionary(json)
  const dictionary: Record<string, any> = {}

  function convert(json: any): any {
    let res = json
    if (Array.isArray(json)) {
      // See if it's a serialized type. If so, the rest of the array are the
      // arguments to the constructor. Either way, deserialize all elements of
      // the array.
      const name = json[0]
      // First see if this is perhaps a dictionary reference, and if so return
      // its definition instead.
      if (json.length === 1 && typeof name === 'string') {
        if (name.startsWith('#')) {
          return dictionary[name]
        }
        if (resolve && name.startsWith('@')) {
          return resolve(name.slice(1))
        }
      }
      const ctor = classes[name]
      // Skip first type entry for arguments, and the mark of lists.
      res = (ctor || name === 'Array' ? json.slice(1) : json).map(convert)
      if (ctor) {
        // Create serialized type and pass collected arguments to
        // constructor(). If a create method is provided, handle our own
        // creation. This is used in importJsonInto() to pass on insert =
        // false to all items.
        res = create ? create(ctor, res, json === root) : new ctor(...res)
      }
    } else if (isPlainObject(json)) {
      res = {}
      for (const [key, value] of Object.entries(json)) {
        res[key] = convert(value)
      }
    }
    return res
  }

  // Fill the dictionary as we go, since serialized symbols may contain
  // references to serialized gradients:
  if (definitions) {
    for (const [key, value] of Object.entries(definitions)) {
      dictionary[key] = convert(value)
    }
  }
  return convert(root)
}

// Splits JSON data into the definitions of its dictionary, if it starts with
// one, and its root:
export function splitDictionary(json: any): {
  definitions?: Record<string, any>
  root: any
} {
  return Array.isArray(json) && json[0]?.[0] === 'dictionary'
    ? { definitions: json[0][1], root: json[1] }
    : { root: json }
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
