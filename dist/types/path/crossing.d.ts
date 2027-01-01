import { Curve } from '../internal.ts';
import type { CurveLocation } from './CurveLocation.ts';
export declare function isCrossing(location: CurveLocation): boolean;
export declare function getPlacedCurve<T extends Curve | null>(curve: T, other?: Curve): Curve | T;
