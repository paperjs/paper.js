/**
 * Pushes a large amount of items to an array.
 */
export declare function push<T>(list: T[], items: T[]): T[];
/**
 * Adds and removes items from a list of which each
 * entry keeps a reference to its index in the list in the private _index
 * property. Used for PaperScope#projects and Item#children.
 */
export declare function splice<T extends {
    _index: number | null;
}>(list: T[], items?: T[] | null, index?: number, remove?: number): T[];
/**
 * Looks up items of a list by name, as in
 * `list[name]`. The first item with a name wins, the others wait in the
 * `named` lookup to take over when it is removed. Used for Item#children and
 * Path#segments. The lookup has no prototype, so that names like 'constructor'
 * don't find the properties of objects in it.
 */
export declare function addNamed<T>(list: Record<string, any>, named: Record<string, T[]>, name: string, item: T): void;
/**
 * Rejects names consisting only of numbers, which would clash with the indices
 * of the list that addNamed() adds them to.
 */
export declare function checkName(name: string | null): void;
/**
 * Removes the named reference to an item added by addNamed().
 */
export declare function removeNamed<T>(list: Record<string, any>, named: Record<string, T[]>, name: any, item: T): void;
