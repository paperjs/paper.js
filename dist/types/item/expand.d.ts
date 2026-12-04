import type { Item } from './Item.ts';
export type ExpandOptions = {
    strokes?: boolean;
    fills?: boolean;
};
export declare function expandItem(item: Item, options: ExpandOptions): Item;
export declare function getEffectReplacement(item: Item): Item | null;
