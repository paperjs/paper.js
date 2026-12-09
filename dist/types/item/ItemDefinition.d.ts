import { Base, Item } from '../internal.ts';
import type { Project } from './Project.ts';
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts';
export declare class ItemDefinition extends Base {
    _name: string | null;
    _key: string | null | undefined;
    _boundsCache?: Set<Item>;
    _bounds: Item['_bounds'];
    _position: Item['_position'];
    _id: number;
    _item: Item;
    readonly project: Project;
    constructor();
    /**
     * Sets the properties of the passed object on the definition.
     *
     * @param props the properties to set
     */
    set(props?: object): this;
    _changed(flags: number): void;
    get name(): string | null;
    set name(name: string | null);
    _serialize(options: JSONOptions, dictionary: JSONDictionary): any;
    _serializeDefinition(options: JSONOptions, dictionary: JSONDictionary): any;
    get item(): Item;
    set item(item: Item);
    _setItem(item: Item): void;
}
