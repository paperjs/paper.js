import { Definition, Item } from '../internal.ts';
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts';
export declare class ItemDefinition extends Definition {
    _boundsCache?: Set<Item>;
    _bounds: Item['_bounds'];
    _position: Item['_position'];
    _item: Item;
    _changed(flags: number): void;
    get item(): Item;
    set item(item: Item);
    _setItem(item: Item): void;
    _getOptions(): Record<string, unknown>;
    _serializeDefinition(options: JsonOptions, dictionary: JsonDictionary): import("../internal.ts").JsonReference;
    clone(): ItemDefinition;
    equals(definition: ItemDefinition): boolean;
}
