import { Formatter } from '../util/Formatter.ts';
export type ExportJSONOptions = {
    asString?: boolean;
    precision?: number;
};
export type JSONOptions = ExportJSONOptions & {
    formatter: Formatter;
};
export type JSONDictionary = {
    length: number;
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
 * stores, and which `importJSON()` creates the class from again. Keys survive
 * minification, while class names don't.
 *
 * @param classesByName the classes to register, by name
 */
export declare function registerClasses(classesByName: Record<string, abstract new (...args: any[]) => any>): void;
export declare function getClass(name: string): new (...args: any[]) => any;
/**
 * Serializes the passed object into a format that can be passed to
 * `JSON.stringify()` for JSON serialization.
 */
export declare function serialize(obj: any, options?: Partial<JSONOptions> | null, compact?: boolean, dictionary?: JSONDictionary): any;
/**
 * Deserializes from parsed JSON data. A simple convention is followed: Array
 * values with a string at the first position are links to deserializable
 * types through the registered classes, and the values following in the array
 * are the arguments to their constructor. Any other value is passed on
 * unmodified. The passed json data is recursively traversed and converted,
 * leaves first. References of the form `['@key']` are passed to the optional
 * `resolve(key)`, for definitions that the importer provides.
 */
export declare function deserialize(json: any, create?: (ctor: any, args: any[], isRoot: boolean) => any, resolve?: ((key: string) => any) | null, _data?: any, _setDictionary?: boolean, _isRoot?: boolean): any;
export declare function exportJSON(obj: any, options?: ExportJSONOptions): any;
