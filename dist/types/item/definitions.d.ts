import type { Item } from './Item.ts';
import type { HostDefinition } from './hosting.ts';
import type { Color } from '../style/Color.ts';
export declare function addDefinitions(definitions: Set<HostDefinition>, item: Item, shouldAddChildren?: (item: Item) => boolean): void;
export declare function getColors(item: Item, includeLinked?: boolean): Color[];
export declare function checkCycle(owner: Item, items: Item[], placed?: HostDefinition): void;
