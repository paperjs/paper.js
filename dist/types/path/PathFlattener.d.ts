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
     * @param [options] the options of the flattener
     * @option [options.flatness=0.25] {Number} the maximum error allowed for
     *     the straight lines to deviate from the original curves
     * @option [options.maxRecursion=32] {Number} the maximum amount of
     *     recursion in curve subdivision when mapping offsets to curve
     *     parameters
     * @option [options.ignoreStraight=false] {Boolean} if only interested in
     *     the result of the sub-division (e.g. for path flattening), passing
     *     `true` will protect straight curves from being subdivided for
     *     curve-time translation
     * @option [options.matrix] {Matrix} the matrix by which to transform the
     *     path's coordinates without modifying the actual path
     */
    constructor(path: Path, { flatness, maxRecursion, ignoreStraight, matrix }?: {
        flatness?: number;
        maxRecursion?: number;
        ignoreStraight?: boolean;
        matrix?: Matrix | null;
    });
    getPointAt(offset: number): Point | null;
    getTangentAt(offset: number): Point | null;
    getNormalAt(offset: number): Point | null;
    getWeightedTangentAt(offset: number): Point | null;
    getWeightedNormalAt(offset: number): Point | null;
    getCurvatureAt(offset: number): number | null;
}
export {};
