import { Base, Effect } from '../internal.ts';
import type { Item } from './Item.ts';
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts';
type EffectInstanceProps = {
    type: string;
    parameters?: Record<string, unknown>;
    visible?: boolean;
};
/**
 * The use of an {@link Effect} on an item, see {@link Item#effects}, with its
 * parameters. The parameters that the effect declares are also its
 * properties. Instances of effects that aren't registered keep their
 * parameters and leave what they get as it is, so that they still round-trip.
 */
export declare class EffectInstance extends Base {
    #private;
    [key: string]: any;
    _visible: boolean;
    _item: Item | null;
    _index: number | null;
    _parameters: Record<string, unknown>;
    constructor(props: EffectInstanceProps);
    _getProps(): EffectInstanceProps;
    _serialize(options: JSONOptions, dictionary: JSONDictionary): any;
    _changed(): void;
    /**
     * The type of the effect that the instance uses, also when it isn't
     * registered.
     */
    get type(): string;
    /**
     * The effect that the instance uses, registered under its {@link #type},
     * or `null` if there is none.
     */
    get effect(): Effect | null;
    /**
     * Whether the effect applies. Effects that aren't visible are skipped.
     *
     * @default true
     */
    get visible(): boolean;
    set visible(visible: boolean);
    /**
     * The parameters of the instance. Changing them on the returned object
     * updates it, as setting them as its properties does. Parameters that it
     * doesn't have yet are added by setting them all, as are changes within
     * values such as arrays.
     *
     * @example
     * var instance = path.addEffect({
     *     type: 'offset',
     *     parameters: { distance: 10 }
     * });
     * instance.parameters.distance = 20; // Redraws.
     * instance.parameters = { distance: 5, join: 'round' };
     */
    get parameters(): Record<string, unknown>;
    set parameters(parameters: Record<string, unknown>);
    /**
     * The item that the instance is part of.
     */
    get item(): Item | null;
    /**
     * The index of the instance in the {@link Item#effects} of its item.
     */
    get index(): number | null;
    /**
     * Removes the instance from its item.
     *
     * @return {@true if the instance was removed}
     */
    remove(): boolean;
    /**
     * Checks whether the instance is equal to the supplied one.
     *
     * @param instance the instance to compare with
     * @return {@true if they are equal}
     */
    equals(instance: EffectInstance): boolean;
}
export {};
