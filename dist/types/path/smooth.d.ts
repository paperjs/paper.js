import { Curve, Segment } from '../internal.ts';
import type { Path } from './Path.ts';
import type { SmoothType } from '../values/smooth.ts';
type RangeOption = number | Segment | Curve | null;
export type PathSimplifyOptions = {
    tolerance?: number;
    from?: RangeOption;
    to?: RangeOption;
};
export type PathSmoothOptions = {
    type?: SmoothType;
    factor?: number;
    from?: RangeOption;
    to?: RangeOption;
};
export declare function simplifyPath(path: Path, options?: PathSimplifyOptions | number): boolean;
export declare function smoothPath(path: Path, options?: PathSmoothOptions): void;
export {};
