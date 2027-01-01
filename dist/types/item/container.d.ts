import { Item, Project } from '../internal.ts';
import type { InsertOptions } from './props.ts';
/**
 * Inserts the items that the owner takes as its children. Those that it
 * doesn't take stay where they are, as does what would contain itself. Throws if
 * a definition would contain itself through its symbol items or patterns.
 *
 * @private
 */
export declare function insertItems<T extends Item>(owner: Item | Project, index: number | undefined, items: (T | null)[]): T[] | null;
/**
 * Inserts one item as insertItems() does, where there is an owner. Projects
 * only hold layers, so other items go into their active one.
 *
 * @private
 */
export declare function insertItem<T extends Item>(owner: Item | Project | null, index: number | undefined, item: T): T | null;
/**
 * Tells whether an item that is created from another one is inserted.
 *
 * @private
 */
export declare function shouldInsert(options?: InsertOptions | null): boolean;
/**
 * Moves the items into the owner, without asking whether it takes them.
 *
 * @private
 */
export declare function moveItems<T extends Item>(owner: Item | Project, index: number | undefined, items: T[]): T[] | null;
/**
 * Removes the children from `start` up to and excluding `end`.
 *
 * @private
 */
export declare function removeItems(owner: Item | Project, start?: number, end?: number | null): Item[];
/**
 * Hands the active state on after the children at the index were removed, if
 * the active layer was among them or inside them: to the next layer beside
 * them, the previous one, or the one around them.
 *
 * @private
 */
export declare function updateActiveLayer(owner: Item | Project, index: number): void;
