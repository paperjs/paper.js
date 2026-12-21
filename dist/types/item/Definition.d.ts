import { Base } from '../internal.ts';
import type { Project } from './Project.ts';
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts';
export declare class Definition extends Base {
    _name: string | null;
    _key: string | null | undefined;
    _id: number;
    readonly project: Project;
    constructor();
    /**
     * Sets the properties of the passed object on the definition.
     *
     * @param props the properties to set
     */
    set(props?: object): this;
    _changed(flags: number): void;
    _notifyUsers(notify: () => void): void;
    get name(): string | null;
    set name(name: string | null);
    _serialize(options: JSONOptions, dictionary: JSONDictionary): any;
    _serializeDefinition(options: JSONOptions, dictionary: JSONDictionary): any;
}
