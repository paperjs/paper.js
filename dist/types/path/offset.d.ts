import type { Matrix } from '../basic/Matrix.ts';
import type { Item } from '../item/Item.ts';
import type { PathItem } from './PathItem.ts';
import type { OffsetOptions } from '../offset/offset.ts';
import type { OutlineOptions } from '../offset/outline.ts';
export type PathOffsetOptions = OffsetOptions & {
    insert?: boolean;
};
export type PathOutlineOptions = OutlineOptions & {
    insert?: boolean;
};
export declare function offsetPathItem(item: PathItem, distance: number, options?: PathOffsetOptions | null): PathItem;
export declare function outlinePathItem(item: PathItem, options?: PathOutlineOptions | null): PathItem;
export declare function expandStroke(path: PathItem, matrix?: Matrix | null, source?: PathItem): Item;
export declare function getStrokeOutline(item: PathItem, matrix?: Matrix | null): PathItem;
