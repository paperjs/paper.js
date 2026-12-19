import { Base, EffectInstance } from '../internal.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { Item } from './Item.ts';
type EffectParameter = Record<string, unknown>;
type EffectEvent = {
    art: Item;
    item: Item;
    matrix?: Matrix | null;
};
type EffectProps = {
    type: string;
    label?: string;
    parameters?: Record<string, EffectParameter>;
    interactive?: boolean;
    onApply?: (this: EffectInstance | Effect, event: EffectEvent) => Item | void;
    onEditParameters?: (this: EffectInstance) => void;
};
/**
 * A live effect, which derives what is drawn from an item without changing
 * the item itself, as the effects in Illustrator do. Creating one registers it
 * under its type, replacing any effect registered there before, and items use
 * it by that type, see {@link Item#effects}, each through an
 * {@link EffectInstance} with its own parameters. Hosts read from
 * {@link #interactive} whether to draw it during interactions too.
 *
 * @example
 * new Effect({
 *     type: 'shrink',
 *     label: 'Shrink',
 *     parameters: {
 *         amount: { label: 'Amount', type: 'number', value: 0.5 }
 *     },
 *     onApply: function(event) {
 *         return event.art.scale(this.amount);
 *     }
 * });
 * path.addEffect({ type: 'shrink', parameters: { amount: 0.8 } });
 */
export declare class Effect extends Base {
    #private;
    static _version: number;
    _defaults: Record<string, unknown>;
    _accessors: PropertyDescriptorMap;
    /**
     * The function that applies the effect, called with the instance as
     * `this`. The art that it gets is a copy that it may change, and it
     * returns what the effect makes of it, or nothing to keep the changed art.
     * The function receives an event object with these fields:
     *
     * @option event.art {Item} the item to apply the effect to, or what the
     *     effect before it returned
     * @option event.item {Item} the item that the instance is part of
     */
    onApply: EffectProps['onApply'] | null;
    /**
     * The function that hosts call when the user edits the parameters of an
     * instance, with the instance as `this`, to set its properties. Paper.js
     * itself doesn't call it.
     */
    onEditParameters: EffectProps['onEditParameters'] | null;
    /**
     * Creates an effect and registers it under its type.
     *
     * @param props the {@link #type} of the effect, its {@link #label},
     *     {@link #parameters} and {@link #interactive}, and {@link #onApply}
     *     and {@link #onEditParameters}
     */
    constructor(props: EffectProps);
    /**
     * The type that the effect is registered under, and that items use it by.
     */
    get type(): string;
    /**
     * The label of the effect, for hosts to show to users.
     *
     * @default the type
     */
    get label(): string;
    /**
     * The declared parameters of the effect by their names, as objects that
     * describe them for hosts to build their settings from, with the default
     * as their `value`, e.g.
     * `{ label: 'Amount', type: 'number', range: [0, 100], value: 10 }`.
     * The instances of the effect have them as properties.
     */
    get parameters(): Record<string, EffectParameter>;
    /**
     * Specifies whether the effect is quick enough for hosts to draw it during
     * interactions, while the user drags or edits an item with the host's own
     * tools, and not only once they end. Paper.js itself doesn't read it.
     *
     * @default false
     */
    get interactive(): boolean;
    /**
     * Removes the effect from the registered effects.
     *
     * @return {@true if the effect was registered}
     */
    remove(): boolean;
    /**
     * Registers the effect under its type, replacing any effect registered
     * there before. Effects register themselves when they are created.
     *
     * @param effect the effect to register
     * @return the effect
     */
    static add(effect: Effect): Effect;
    /**
     * Returns the effect registered under the type.
     *
     * @param type the type of the effect
     * @return the effect, or `null`
     */
    static get(type: string): Effect | null;
    /**
     * Returns all registered effects.
     *
     * @return the effects
     */
    static getAll(): Effect[];
    /**
     * Removes the effect from the registered effects.
     *
     * @param effect the effect to remove
     * @return {@true if the effect was registered}
     */
    static remove(effect: Effect): boolean;
}
export {};
