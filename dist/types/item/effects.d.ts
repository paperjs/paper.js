import { Effect, EffectInstance, Matrix } from '../internal.ts';
import type { Rectangle } from '../basic/Rectangle.ts';
import type { EffectInstanceProps } from './EffectInstance.ts';
import type { Item } from './Item.ts';
/**
 * The live effects of items, for `use(effects)` with `paper/core`, see the
 * `use()` function there.
 */
export declare const effects: {
    feature: {
        name: "effects";
        Effect: typeof Effect;
        insertEffects: typeof insertEffects;
        removeEffects: typeof removeEffects;
        getEffectOutput: typeof getEffectOutput;
        getPreviewBounds: typeof getPreviewBounds;
    };
};
export declare function insertEffects(item: Item, index: number, effects: EffectInstanceProps[]): EffectInstance[];
export declare function removeEffects(item: Item, start?: number, end?: number): EffectInstance[];
export declare function getEffectOutput(item: Item, matrix?: Matrix | null): Item | null;
export declare function getEffectArt(item: Item, matrix?: Matrix | null): Item;
export declare function getPreviewBounds(item: Item, matrix?: Matrix | null): Rectangle;
