import { Rectangle } from '../basic/Rectangle.ts';
import type { Operator } from './graph.ts';
import type { RegionValues } from '../values/index.ts';
export declare const booleanOperators: Record<'unite' | 'intersect' | 'subtract' | 'exclude', Operator>;
export declare function uniteRegions(regions: RegionValues[]): RegionValues;
export declare function excludeRegions(regions: RegionValues[]): RegionValues;
export declare function combineBalanced<T>(values: T[], combine: (value1: T, value2: T) => T, getBounds?: (value: T) => Rectangle): T;
export declare function subtractRegions(region1: RegionValues, region2: RegionValues): RegionValues;
export declare function traceRegions(region1: RegionValues, region2: RegionValues | null, operator: Operator): RegionValues;
