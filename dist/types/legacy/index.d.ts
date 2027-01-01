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
export declare function convertJson(json: string | object): object;
