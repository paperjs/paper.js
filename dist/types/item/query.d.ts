import { Matrix } from '../internal.ts';
import type { Item } from './Item.ts';
import type { Project } from './Project.ts';
import type { RectangleLike } from '../basic/Rectangle.ts';
export type MatchOptions = {
    recursive?: boolean;
    match?: (item: Item) => boolean;
    class?: string | (abstract new (...args: any[]) => Item);
    inside?: RectangleLike;
    overlapping?: RectangleLike;
    [name: string]: unknown;
};
export declare function matchItem(item: Item, name: string | MatchOptions | ((item: Item) => boolean), compare?: any): boolean;
export declare function getItems(owner: Item | Project, options: MatchOptions | ((item: Item) => boolean), matrix?: Matrix | null, firstOnly?: boolean): Item[];
