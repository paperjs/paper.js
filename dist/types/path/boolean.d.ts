import { Item, Path } from '../internal.ts';
import type { Operator } from '../boolean/graph.ts';
import type { PathItem } from './PathItem.ts';
import type { FillRule } from '../values/region.ts';
export type BooleanOperation = 'unite' | 'intersect' | 'subtract' | 'exclude' | 'divide';
export type BooleanOptions = {
    insert?: boolean;
    trace?: boolean;
    stroke?: boolean;
};
export declare function getLocalCopy(item: PathItem): PathItem;
export declare function getAppliedCopy(item: PathItem, options?: {
    simplify?: boolean;
}, target?: PathItem): PathItem;
export declare function closePaths<T extends PathItem>(item: T): T;
export declare function tracePaths(operands: PathItem[], operator: Operator): Path[];
export declare function createResult(paths: PathItem[], reduceOptions: {
    simplify: boolean;
}, path1: PathItem, path2: PathItem | PathItem[] | null | undefined, options?: BooleanOptions): PathItem;
export declare function placeResult<T extends Item>(item: PathItem, result: T, options?: {
    insert?: boolean;
} | null, others?: PathItem[]): T;
export declare function traceBoolean(path1: PathItem, path2: PathItem | PathItem[] | null | undefined, operation: Exclude<BooleanOperation, 'divide'>, options?: BooleanOptions): PathItem;
export declare function splitBoolean(path1: PathItem, path2: PathItem | PathItem[] | null | undefined, operation: BooleanOperation, options?: BooleanOptions): PathItem;
export declare function reorientPaths(paths: Path[], fillRule: FillRule, clockwise?: boolean): Path[];
export declare function getOperands(path1: PathItem, path2?: PathItem | null): PathItem[];
