import { Base } from '../core/Base.ts';
import { Point } from './Point.ts';
import { Rectangle } from './Rectangle.ts';
import type { PointLike } from './Point.ts';
import type { MatrixValues } from '../values/matrix.ts';
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts';
interface MatrixOwner {
    _matrixChanged(): void;
    _bakeMatrix?(recursively: boolean, setApplyMatrix?: boolean): boolean;
}
/**
 * An affine transformation matrix performs a linear mapping from 2D
 * coordinates to other 2D coordinates that preserves the "straightness" and
 * "parallelness" of lines.
 *
 * Such a coordinate transformation can be represented by a 3 row by 3
 * column matrix with an implied last row of `[ 0 0 1 ]`. This matrix
 * transforms source coordinates `(x, y)` into destination coordinates `(x',y')`
 * by considering them to be a column vector and multiplying the coordinate
 * vector by the matrix according to the following process:
 *
 *     [ x ]   [ a  c  tx ] [ x ]   [ a * x + c * y + tx ]
 *     [ y ] = [ b  d  ty ] [ y ] = [ b * x + d * y + ty ]
 *     [ 1 ]   [ 0  0  1  ] [ 1 ]   [         1          ]
 *
 * Note the locations of b and c.
 *
 * This class is optimized for speed and minimizes calculations based on its
 * knowledge of the underlying matrix (as opposed to say simply performing
 * matrix multiplication).
 */
export declare class Matrix extends Base {
    #private;
    _backup: number[];
    _values: MatrixValues;
    _owner: MatrixOwner | null | undefined;
    /**
     * Creates a 2D affine transformation matrix that describes the identity
     * transformation.
     */
    constructor();
    /**
     * Creates a 2D affine transformation matrix.
     *
     * @param a the a property of the transform
     * @param b the b property of the transform
     * @param c the c property of the transform
     * @param d the d property of the transform
     * @param tx the tx property of the transform
     * @param ty the ty property of the transform
     */
    constructor(a: number, b: number, c: number, d: number, tx: number, ty: number);
    /**
     * Creates a 2D affine transformation matrix from the values in the given
     * array.
     *
     * @param values the matrix values to initialize this matrix with
     */
    constructor(values: number[]);
    /**
     * Creates a 2D affine transformation matrix with the values of the given
     * matrix.
     *
     * @param matrix the matrix to copy the values from
     */
    constructor(matrix: Matrix);
    /**
     * Sets the matrix to the passed values. Note that any sequence of
     * parameters that is supported by the various {@link Matrix()} constructors
     * also work for calls of `set()`.
     *
     * @param a the matrix or its values to copy, or its `a` value, followed
     *     by `b`, `c`, `d`, `tx` and `ty`
     */
    set(a?: Matrix | number[] | number, b?: number, c?: number, d?: number, tx?: number, ty?: number): this;
    _set(a: number, b: number, c: number, d: number, tx: number, ty: number): this;
    _serialize(options: JSONOptions, dictionary: JSONDictionary): any;
    /**
     * @return a copy of this transform
     */
    clone(): Matrix;
    /**
     * Checks whether the two matrices describe the same transformation.
     *
     * @param matrix the matrix to compare this matrix to
     * @return {@true if the matrices are equal}
     */
    equals(matrix?: Matrix | null): boolean;
    /**
     * @return a string representation of this transform
     */
    toString(): string;
    /**
     * Resets the matrix by setting its values to the ones of the identity
     * matrix that results in no transformation.
     */
    reset(): this;
    /**
     * Attempts to apply the matrix to the content of item that it belongs to,
     * meaning its transformation is baked into the item's content or children.
     *
     * @param recursively controls whether to apply
     *     transformations recursively on children
     * @param setApplyMatrix controls whether to also set
     *     {@link Item#applyMatrix} to `true` on the items it is applied to
     * @return {@true if the matrix was applied}
     */
    apply(recursively?: boolean, setApplyMatrix?: boolean): boolean;
    /**
     * Concatenates this matrix with a translate transformation.
     *
     * @param point the vector to translate by, or one distance for both
     *     directions
     * @return this affine transform
     */
    translate(point: PointLike | number): this;
    /**
     * Concatenates this matrix with a translate transformation by the given
     * horizontal and vertical distances.
     *
     * @param dx the distance to translate in the x direction
     * @param dy the distance to translate in the y direction
     * @return this affine transform
     */
    translate(dx: number, dy: number): this;
    /**
     * Concatenates this matrix with a scaling transformation.
     *
     * @param scale the scaling factor
     * @param center the center for the scaling transformation
     * @return this affine transform
     */
    scale(scale: PointLike | number, center?: PointLike): this;
    /**
     * Concatenates this matrix with a scaling transformation by separate
     * horizontal and vertical factors.
     *
     * @param hor the horizontal scaling factor
     * @param ver the vertical scaling factor
     * @param center the center for the scaling transformation
     * @return this affine transform
     */
    scale(hor: number, ver: number, center?: PointLike): this;
    /**
     * Concatenates this matrix with a rotation transformation around an
     * anchor point.
     *
     * @param angle the angle of rotation measured in degrees
     * @param center the anchor point to rotate around
     * @return this affine transform
     */
    rotate(angle: number, center?: PointLike): this;
    /**
     * Concatenates this matrix with a shear transformation.
     *
     * @param shear the shear factor in x and y direction
     * @param center the center for the shear transformation
     * @return this affine transform
     */
    shear(shear: PointLike | number, center?: PointLike): this;
    /**
     * Concatenates this matrix with a shear transformation by separate
     * horizontal and vertical factors.
     *
     * @param hor the horizontal shear factor
     * @param ver the vertical shear factor
     * @param center the center for the shear transformation
     * @return this affine transform
     */
    shear(hor: number, ver: number, center?: PointLike): this;
    /**
     * Concatenates this matrix with a skew transformation.
     *
     * @param skew the skew angles in x and y direction in degrees
     * @param center the center for the skew transformation
     * @return this affine transform
     */
    skew(skew: PointLike | number, center?: PointLike): this;
    /**
     * Concatenates this matrix with a skew transformation by separate
     * horizontal and vertical angles.
     *
     * @param hor the horizontal skew angle in degrees
     * @param ver the vertical skew angle in degrees
     * @param center the center for the skew transformation
     * @return this affine transform
     */
    skew(hor: number, ver: number, center?: PointLike): this;
    /**
     * Appends the specified matrix to this matrix. This is the equivalent of
     * multiplying `(this matrix) * (specified matrix)`.
     *
     * @param matrix the matrix to append
     * @return this matrix, modified
     */
    append(matrix?: Matrix | null): this;
    /**
     * Prepends the specified matrix to this matrix. This is the equivalent of
     * multiplying `(specified matrix) * (this matrix)`.
     *
     * @param matrix the matrix to prepend
     * @return this matrix, modified
     */
    prepend(matrix?: Matrix | null): this;
    /**
     * Returns a new matrix as the result of appending the specified matrix to
     * this matrix. This is the equivalent of multiplying
     * `(this matrix) * (specified matrix)`.
     *
     * @param matrix the matrix to append
     * @return the newly created matrix
     */
    appended(matrix?: Matrix | null): Matrix;
    /**
     * Returns a new matrix as the result of prepending the specified matrix
     * to this matrix. This is the equivalent of multiplying
     * `(specified matrix) * (this matrix)`.
     *
     * @param matrix the matrix to prepend
     * @return the newly created matrix
     */
    prepended(matrix?: Matrix | null): Matrix;
    /**
     * Inverts the matrix, causing it to perform the opposite transformation.
     * If the matrix is not invertible (in which case {@link #isSingular()}
     * returns true), `null` is returned.
     *
     * @return this matrix, or `null`, if the matrix is singular.
     */
    invert(): this | null;
    /**
     * Creates a new matrix that is the inversion of this matrix, causing it to
     * perform the opposite transformation. If the matrix is not invertible (in
     * which case {@link #isSingular()} returns true), `null` is returned.
     *
     * @return the inverted matrix, or `null`, if the matrix is singular
     */
    inverted(): Matrix | null;
    /**
     * Creates a clone of this matrix, without the translation factored in.
     *
     * @return a clone of this matrix, with {@link #tx} and {@link #ty}
     * set to `0`.
     */
    _shiftless(): Matrix;
    _orNullIfIdentity(): this | null;
    /**
     * @return whether this matrix is the identity matrix
     */
    isIdentity(): boolean;
    /**
     * Checks whether the matrix is invertible. A matrix is not invertible if
     * the determinant is 0 or any value is infinite or NaN.
     *
     * @return whether the matrix is invertible
     */
    isInvertible(): boolean;
    _getMeanScale(): number;
    /**
     * Checks whether the matrix is singular or not. Singular matrices cannot be
     * inverted.
     *
     * @return whether the matrix is singular
     */
    isSingular(): boolean;
    /**
     * Transforms a point and returns the result.
     *
     * @param point the point to be transformed
     * @return the transformed point
     */
    transform(point: PointLike | number, y?: number): Point;
    /**
     * Transforms an array of coordinates by this matrix and stores the results
     * into the destination array, which is also returned.
     *
     * @param src the array containing the source points
     * as x, y value pairs
     * @param dst the array into which to store the transformed
     * point pairs
     * @param count the number of points to transform
     * @return the dst array, containing the transformed coordinates
     */
    transform(src: number[], dst: number[], count: number): number[];
    /**
     * Transforms one point, faster than transform(), without attempting to
     * convert it.
     */
    _transformPoint(point: Point, dest?: Point): Point;
    _transformCoordinates(src: number[], dst: number[], count: number): number[];
    _transformCorners(rect: Rectangle): number[];
    /**
     * Returns the 'transformed' bounds rectangle by transforming each corner
     * point and finding the new bounding box to these points. This is not
     * really the transformed rectangle!
     */
    _transformBounds(bounds: Rectangle, dest?: Rectangle): Rectangle;
    /**
     * Inverse transforms a point and returns the result.
     *
     * @param point the point to be transformed
     */
    inverseTransform(point: PointLike | number, y?: number): Point | null;
    _inverseTransform(point: Point): Point | null;
    /**
     * Decomposes the affine transformation described by this matrix into
     * `scaling`, `rotation` and `skewing`, and returns an object with
     * these properties.
     *
     * @return the decomposed matrix
     */
    decompose(): {
        translation: Point;
        rotation: number;
        scaling: Point;
        skewing: Point;
    };
    /**
     * The matrix values as an array, in the same sequence as they are passed
     * to {@link Matrix()}.
     */
    get values(): MatrixValues;
    /**
     * The translation of the matrix as a vector.
     */
    get translation(): Point;
    /**
     * The scaling values of the matrix, if it can be decomposed.
     *
     * @see #decompose()
     */
    get scaling(): Point;
    /**
     * The rotation angle of the matrix, if it can be decomposed.
     *
     * @see #decompose()
     */
    get rotation(): number;
    /**
     * Applies this matrix to the specified Canvas Context.
     *
     * @param ctx
     */
    applyToContext(ctx: CanvasRenderingContext2D): void;
    /**
     * Returns the horizontal and vertical half-extents of a circle of the
     * given radius, transformed by the matrix, if any.
     */
    static _getCircleExtents(radius: number, matrix?: Matrix | null): number[];
    /**
     * The value that affects the transformation along the x axis when scaling
     * or rotating, positioned at (0, 0) in the transformation matrix.
     */
    get a(): number;
    set a(a: number);
    /**
     * The value that affects the transformation along the y axis when rotating
     * or skewing, positioned at (1, 0) in the transformation matrix.
     */
    get b(): number;
    set b(b: number);
    /**
     * The value that affects the transformation along the x axis when rotating
     * or skewing, positioned at (0, 1) in the transformation matrix.
     */
    get c(): number;
    set c(c: number);
    /**
     * The value that affects the transformation along the y axis when scaling
     * or rotating, positioned at (1, 1) in the transformation matrix.
     */
    get d(): number;
    set d(d: number);
    /**
     * The distance by which to translate along the x axis, positioned at (2, 0)
     * in the transformation matrix.
     */
    get tx(): number;
    set tx(tx: number);
    /**
     * The distance by which to translate along the y axis, positioned at (2, 1)
     * in the transformation matrix.
     */
    get ty(): number;
    set ty(ty: number);
}
export declare function createTransform(key: 'scale' | 'shear' | 'skew', value: PointLike | number, ver: PointLike | number | undefined, center: PointLike | undefined, origin: PointLike): Matrix;
export declare function getFactors(arg0: PointLike | number, arg1: PointLike | number | undefined, arg2: PointLike | undefined): [Point, PointLike | undefined];
export {};
