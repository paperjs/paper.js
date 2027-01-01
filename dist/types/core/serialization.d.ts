import { Formatter } from '../util/Formatter.ts';
export type ExportJsonOptions = {
    asString?: boolean;
    precision?: number;
};
export type JsonOptions = ExportJsonOptions & {
    formatter: Formatter;
    content?: boolean;
    isInDefinition?: boolean;
};
export type JsonDictionary = {
    definitions: Record<string, unknown[]>;
    references: Record<string, [string]>;
    add(item: {
        _id: number;
        className: string;
    }, create: () => unknown[]): [string];
};
/**
 * Registers classes with the library under their keys: Each key becomes the
 * `className` of its class, which its objects report, queries match and JSON
 * stores, and which `importJson()` creates the class from again. Keys survive
 * minification, while class names don't.
 *
 * @param classesByName the classes to register, by name
 */
export declare function registerClasses(classesByName: Record<string, abstract new (...args: any[]) => any>): void;
export declare function getClass(name: string): (new (...args: any[]) => any) | undefined;
/**
 * Serializes the passed object into a format that can be passed to
 * `JSON.stringify()` for JSON serialization.
 */
export declare function serialize(object: any, options?: Partial<JsonOptions> | null, compact?: boolean, dictionary?: JsonDictionary): any;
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
export declare function deserialize(json: any, create?: (ctor: any, args: any[], isRoot: boolean) => any, resolve?: ((key: string) => any) | null): any;
export declare function splitDictionary(json: any): {
    definitions?: Record<string, any>;
    root: any;
};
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
export declare function exportJson(value: unknown, options?: ExportJsonOptions & {
    asString?: true;
}): string;
export declare function exportJson(value: unknown, options?: ExportJsonOptions): unknown;
