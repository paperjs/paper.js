import { Color } from '../internal.ts';
import type { Rectangle } from '../basic/Rectangle.ts';
import type { PathItem } from '../path/PathItem.ts';
import type { Raster } from './Raster.ts';
export declare function getAverageColor(raster: Raster, bounds: Rectangle, path?: PathItem): Color | null;
