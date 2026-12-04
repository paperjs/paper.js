import { Base, Point } from '../internal.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { Path } from './Path.ts';
import type { CurveValues } from '../values/curve.ts';
interface Part {
    offset: number;
    curve: CurveValues;
    index: number;
    time: number;
    isStraight: boolean;
}
/**
 * @private
 */
export declare class PathFlattener extends Base {
    #private;
    parts: Part[];
    length: number;
    /**
     * Creates a path flattener for the given path. The flattener converts
     * curves into a sequence of straight lines by the use of curve-subdivision
     * with an allowed maximum error to create a lookup table that maps curve-
     * time to path offsets, and can be used for efficient iteration over the
     * full length of the path, and getting points / tangents / normals and
     * curvature in path offset space.
     *
     * @param path the path to create the flattener for
     * @param [flatness=0.25] the maximum error allowed for the
     *     straight lines to deviate from the original curves
     * @param [maxRecursion=32] the maximum amount of recursion in
     *     curve subdivision when mapping offsets to curve parameters
     * @param [ignoreStraight=false] if only interested in the result
     *     of the sub-division (e.g. for path flattening), passing `true` will
     *     protect straight curves from being subdivided for curve-time
     *     translation
     * @param [matrix] the matrix by which to transform the path's
     *     coordinates without modifying the actual path.
     * @return the newly created path flattener
     */
    constructor(path: Path, flatness?: number, maxRecursion?: number, ignoreStraight?: boolean, matrix?: Matrix | null);
    getPointAt(offset: number): Point;
    getTangentAt(offset: number): Point;
    getNormalAt(offset: number): Point;
    getWeightedTangentAt(offset: number): Point;
    getWeightedNormalAt(offset: number): Point;
    getCurvatureAt(offset: number): number;
}
export {};
