import type { Matrix } from '../basic/Matrix.ts';
import type { InternalTransformOptions, Item } from './Item.ts';
export declare function transformItem<T extends Item>(item: T, matrix: Matrix | null, options?: InternalTransformOptions): T;
