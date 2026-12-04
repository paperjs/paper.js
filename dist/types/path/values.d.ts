import { Path } from '../internal.ts';
import type { PathItem } from './PathItem.ts';
import type { PathValues, SegmentValues } from '../values/path.ts';
import type { RegionValues } from '../values/region.ts';
export declare function getSegmentValues(path: Path): SegmentValues[];
export declare function getPathValues(path: Path): PathValues;
export declare function getRegion(item: PathItem): RegionValues;
export declare function createPathItem({ paths, fillRule }: RegionValues): PathItem;
