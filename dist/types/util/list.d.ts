/**
 * Utility function for pushing a large amount of items to an array.
 */
export declare function push<T>(list: T[], items: T[]): T[];
/**
 * Utility function for adding and removing items from a list of which each
 * entry keeps a reference to its index in the list in the private _index
 * property. Used for PaperScope#projects and Item#children.
 */
export declare function splice<T extends {
    _index?: number | null;
}>(list: T[], items?: T[] | null, index?: number, remove?: number): T[];
/**
 * Utility function for looking up items of a list by name, as in
 * `list[name]`. The first item with a name wins, the others wait in the
 * `named` lookup to take over when it is removed. Used for Item#children and
 * Path#segments.
 */
export declare function addNamed<T>(list: Record<string, any>, named: Record<string, T[]>, name: string, item: T): void;
/**
 * Removes the named reference to an item added by addNamed().
 */
export declare function removeNamed<T>(list: Record<string, any>, named: Record<string, T[]>, name: any, item: T): void;
