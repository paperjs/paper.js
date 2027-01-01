import { Base, ColorUsers } from '../internal.ts';
import type { Color } from '../style/Color.ts';
import type { Project } from './Project.ts';
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts';
export declare class Definition extends Base {
    _name: string | null;
    _compactSerialize: boolean;
    _key: string | null | undefined;
    _id: number;
    readonly project: Project;
    _users?: ColorUsers;
    constructor();
    /**
     * Sets the properties of the passed object on the definition.
     *
     * @param props the properties to set
     */
    set(props?: object): this;
    _changed(flags?: number): void;
    _addUser(color: Color): void;
    _removeUser(color: Color): void;
    _notifyUsers(notify: () => void): void;
    get name(): string | null;
    set name(name: string | null);
    _serialize(options: JsonOptions, dictionary: JsonDictionary): any;
    _serializeDefinition(options: JsonOptions, dictionary: JsonDictionary): any;
}
