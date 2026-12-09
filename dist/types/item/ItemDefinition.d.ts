import { Definition, Item } from '../internal.ts';
export declare class ItemDefinition extends Definition {
    _boundsCache?: Set<Item>;
    _bounds: Item['_bounds'];
    _position: Item['_position'];
    _item: Item;
    _changed(flags: number): void;
    get item(): Item;
    set item(item: Item);
    _setItem(item: Item): void;
}
