/*
 * Paper.js - The Swiss Army Knife of Vector Graphics Scripting.
 * http://paperjs.org/
 *
 * Copyright (c) 2011 - 2026, Jürg Lehni & Jonathan Puckey
 * http://juerglehni.com/ & https://puckey.studio/
 *
 * Distributed under the MIT license. See LICENSE file for details.
 *
 * All rights reserved.
 */
// Based on goog.graphics.AffineTransform, as part of the Closure Library.
// Copyright 2008 The Closure Library Authors. All Rights Reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
import { clamp } from "../util/numerical.js";
import { Formatter } from "../util/Formatter.js";
import { registerClasses, serialize } from "../core/serialization.js";
import { Base } from "../core/Base.js";
import { Point } from "./Point.js";
import { Rectangle } from "./Rectangle.js";
import { appendMatrix, createMatrix, inverseTransformPoint, invertMatrix, prependMatrix, resetMatrix, rotateMatrix, scaleMatrix, setMatrix, shearMatrix, transformPoint, translateMatrix } from "../values/matrix.js";
const { abs, acos, atan2, min, max, PI, sqrt, tan } = Math;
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
export class Matrix extends Base {
    constructor(a, b, c, d, tx, ty) {
        super();
        // Most matrices are created without values, or with all six: Create
        // their array as it is, where set() would write it a second time:
        if (typeof a === 'number' && ty !== undefined) {
            this._values = [a, b, c, d, tx, ty];
        }
        else {
            this._values = createMatrix();
            if (a !== undefined) {
                this.set(a, b, c, d, tx, ty);
            }
        }
    }
    /**
     * Sets the matrix to the passed values. Note that any sequence of
     * parameters that is supported by the various {@link Matrix()} constructors
     * also work for calls of `set()`.
     *
     * @param a the matrix or its values to copy, or its `a` value, followed
     *     by `b`, `c`, `d`, `tx` and `ty`
     */
    set(a, b, c, d, tx, ty) {
        if (typeof a === 'number' && ty !== undefined) {
            this._set(a, b, c, d, tx, ty);
        }
        else if (a === undefined) {
            this.reset();
        }
        else if (a instanceof Matrix) {
            const v = a._values;
            this._set(v[0], v[1], v[2], v[3], v[4], v[5]);
        }
        else if (Array.isArray(a)) {
            this._set(a[0], a[1], a[2], a[3], a[4], a[5]);
        }
        else {
            const values = [a, b, c, d, tx, ty].filter(value => value !== undefined);
            throw new TypeError(`Invalid matrix: '${values.join(', ')}'. Pass [a, b, c, d, tx, ty].`);
        }
        return this;
    }
    // See Point#_set() for an explanation of _set():
    _set(a, b, c, d, tx, ty) {
        setMatrix(this._values, a, b, c, d, tx, ty);
        this.#changed();
        return this;
    }
    _serialize(options, dictionary) {
        return serialize(this.values, options, true, dictionary);
    }
    #changed() {
        this._owner?._matrixChanged();
    }
    /**
     * @return a copy of this transform
     */
    clone() {
        const v = this._values;
        return new Matrix(v[0], v[1], v[2], v[3], v[4], v[5]);
    }
    /**
     * Checks whether the two matrices describe the same transformation.
     *
     * @param matrix the matrix to compare this matrix to
     * @return {@true if the matrices are equal}
     */
    equals(matrix) {
        const v = this._values;
        const m = matrix?._values;
        return !!(matrix === this || (m &&
            v[0] === m[0] &&
            v[1] === m[1] &&
            v[2] === m[2] &&
            v[3] === m[3] &&
            v[4] === m[4] &&
            v[5] === m[5]));
    }
    /**
     * @return a string representation of this transform
     */
    toString() {
        const { instance } = Formatter;
        const format = (...values) => values.map(value => instance.number(value)).join(', ');
        const v = this._values;
        return `[[${format(v[0], v[2], v[4])}], [${format(v[1], v[3], v[5])}]]`;
    }
    /**
     * Resets the matrix by setting its values to the ones of the identity
     * matrix that results in no transformation.
     */
    reset() {
        resetMatrix(this._values);
        this.#changed();
        return this;
    }
    /**
     * Attempts to apply the matrix to the content of the item that it belongs
     * to, meaning its transformation is baked into the item's content, and so
     * on through all its children, setting {@link Item#applyMatrix} to `true`
     * on each item it is applied to. To apply it to the item alone, set its
     * {@link Item#applyMatrix} instead.
     *
     * @return {@true if the matrix was applied}
     */
    apply() {
        return !!this._owner?._bakeMatrix?.();
    }
    translate(arg0, arg1) {
        const { x, y } = Point.coerce(arg0, arg1);
        translateMatrix(this._values, x, y);
        this.#changed();
        return this;
    }
    scale(arg0, arg1, arg2) {
        const [scale, center] = getFactors(arg0, arg1, arg2);
        const { x, y } = Point.from(center);
        scaleMatrix(this._values, scale.x, scale.y, x, y);
        this.#changed();
        return this;
    }
    /**
     * Concatenates this matrix with a rotation transformation around an
     * anchor point.
     *
     * @param angle the angle of rotation measured in degrees
     * @param center the anchor point to rotate around
     * @return this affine transform
     */
    rotate(angle, center) {
        const { x, y } = Point.from(center);
        rotateMatrix(this._values, angle, x, y);
        this.#changed();
        return this;
    }
    shear(arg0, arg1, arg2) {
        const [shear, center] = getFactors(arg0, arg1, arg2);
        const { x, y } = Point.from(center);
        shearMatrix(this._values, shear.x, shear.y, x, y);
        this.#changed();
        return this;
    }
    skew(arg0, arg1, arg2) {
        const [skew, center] = getFactors(arg0, arg1, arg2);
        const toRadians = PI / 180;
        const shear = new Point(tan(skew.x * toRadians), tan(skew.y * toRadians));
        return this.shear(shear, center);
    }
    /**
     * Appends the specified matrix to this matrix. This is the equivalent of
     * multiplying `(this matrix) * (specified matrix)`.
     *
     * @param matrix the matrix to append
     * @return this matrix, modified
     */
    append(matrix) {
        if (matrix) {
            appendMatrix(this._values, matrix._values);
            this.#changed();
        }
        return this;
    }
    /**
     * Prepends the specified matrix to this matrix. This is the equivalent of
     * multiplying `(specified matrix) * (this matrix)`.
     *
     * @param matrix the matrix to prepend
     * @return this matrix, modified
     */
    prepend(matrix) {
        if (matrix) {
            prependMatrix(this._values, matrix._values);
            this.#changed();
        }
        return this;
    }
    /**
     * Returns a new matrix as the result of appending the specified matrix to
     * this matrix. This is the equivalent of multiplying
     * `(this matrix) * (specified matrix)`.
     *
     * @param matrix the matrix to append
     * @return the newly created matrix
     */
    appended(matrix) {
        return this.clone().append(matrix);
    }
    /**
     * Returns a new matrix as the result of prepending the specified matrix
     * to this matrix. This is the equivalent of multiplying
     * `(specified matrix) * (this matrix)`.
     *
     * @param matrix the matrix to prepend
     * @return the newly created matrix
     */
    prepended(matrix) {
        return this.clone().prepend(matrix);
    }
    /**
     * Inverts the matrix, causing it to perform the opposite transformation.
     * If the matrix is not invertible (in which case {@link #isSingular()}
     * returns true), `null` is returned.
     *
     * @return this matrix, or `null`, if the matrix is singular.
     */
    invert() {
        if (this.isInvertible()) {
            invertMatrix(this._values);
            this.#changed();
            return this;
        }
        else {
            return null;
        }
    }
    /**
     * Creates a new matrix that is the inversion of this matrix, causing it to
     * perform the opposite transformation. If the matrix is not invertible (in
     * which case {@link #isSingular()} returns true), `null` is returned.
     *
     * @return the inverted matrix, or `null`, if the matrix is singular
     */
    inverted() {
        return this.clone().invert();
    }
    /**
     * Creates a clone of this matrix, without the translation factored in.
     *
     * @return a clone of this matrix, with {@link #tx} and {@link #ty}
     * set to `0`.
     */
    _shiftless() {
        const v = this._values;
        return new Matrix(v[0], v[1], v[2], v[3], 0, 0);
    }
    _orNullIfIdentity() {
        return this.isIdentity() ? null : this;
    }
    /**
     * @return whether this matrix is the identity matrix
     */
    isIdentity() {
        const v = this._values;
        return (v[0] === 1 &&
            v[1] === 0 &&
            v[2] === 0 &&
            v[3] === 1 &&
            v[4] === 0 &&
            v[5] === 0);
    }
    /**
     * Checks whether the matrix is invertible. A matrix is not invertible if
     * the determinant is 0 or any value is infinite or NaN.
     *
     * @return whether the matrix is invertible
     */
    isInvertible() {
        const v = this._values;
        const det = v[0] * v[3] - v[2] * v[1];
        return !!det && isFinite(det) && isFinite(v[4]) && isFinite(v[5]);
    }
    // Returns the geometric mean of the scale factors, as used for strokes:
    _getMeanScale() {
        const v = this._values;
        return sqrt(abs(v[0] * v[3] - v[1] * v[2]));
    }
    /**
     * Checks whether the matrix is singular or not. Singular matrices cannot be
     * inverted.
     *
     * @return whether the matrix is singular
     */
    isSingular() {
        return !this.isInvertible();
    }
    transform(src, dst, count) {
        return count === undefined
            ? this._transformPoint(Point.from(src, dst))
            : this._transformCoordinates(src, dst, count);
    }
    /**
     * Transforms one point, faster than transform(), without attempting to
     * convert it.
     */
    _transformPoint(point, dest) {
        return transformPoint(this._values, point, dest);
    }
    _transformCoordinates(src, dst, count) {
        const v = this._values;
        for (let i = 0, max = 2 * count; i < max; i += 2) {
            const x = src[i];
            const y = src[i + 1];
            dst[i] = x * v[0] + y * v[2] + v[4];
            dst[i + 1] = x * v[1] + y * v[3] + v[5];
        }
        return dst;
    }
    _transformCorners(rect) {
        const x1 = rect.x;
        const y1 = rect.y;
        const x2 = x1 + rect.width;
        const y2 = y1 + rect.height;
        const coords = [x1, y1, x2, y1, x2, y2, x1, y2];
        return this._transformCoordinates(coords, coords, 4);
    }
    /**
     * Returns the 'transformed' bounds rectangle by transforming each corner
     * point and finding the new bounding box to these points. This is not
     * really the transformed rectangle!
     */
    _transformBounds(bounds, dest) {
        const { x, y, width, height } = bounds;
        // Read values by index rather than destructuring for speed, as elsewhere
        // here:
        const v = this._values;
        const a = v[0];
        const b = v[1];
        const c = v[2];
        const d = v[3];
        const tx = v[4];
        const ty = v[5];
        let minX;
        let minY;
        let maxX;
        let maxY;
        if (b === 0 && c === 0) {
            const x1 = x * a + tx;
            const x2 = (x + width) * a + tx;
            const y1 = y * d + ty;
            const y2 = (y + height) * d + ty;
            minX = min(x1, x2);
            maxX = max(x1, x2);
            minY = min(y1, y2);
            maxY = max(y1, y2);
        }
        else {
            const coords = this._transformCorners(bounds);
            minX = maxX = coords[0];
            minY = maxY = coords[1];
            for (let i = 2; i < 8; i += 2) {
                minX = min(minX, coords[i]);
                maxX = max(maxX, coords[i]);
                minY = min(minY, coords[i + 1]);
                maxY = max(maxY, coords[i + 1]);
            }
        }
        return (dest ?? new Rectangle())._set(minX, minY, maxX - minX, maxY - minY);
    }
    /**
     * Inverse transforms a point and returns the result.
     *
     * @param point the point to be transformed
     */
    inverseTransform(point, y) {
        return this._inverseTransform(Point.from(point, y));
    }
    _inverseTransform(point) {
        return this.isInvertible()
            ? inverseTransformPoint(this._values, point)
            : null;
    }
    /**
     * Decomposes the affine transformation described by this matrix into
     * `scaling`, `rotation` and `skewing`, and returns an object with
     * these properties.
     *
     * @return the decomposed matrix
     */
    decompose() {
        // http://dev.w3.org/csswg/css3-2d-transforms/#matrix-decomposition
        // http://www.maths-informatique-jeux.com/blog/frederic/?post/2013/12/01/Decomposition-of-2D-transform-matrices
        // https://github.com/wisec/DOMinator/blob/master/layout/style/nsStyleAnimation.cpp#L946
        const v = this._values;
        const a = v[0];
        const b = v[1];
        const c = v[2];
        const d = v[3];
        const det = a * d - b * c;
        const degrees = 180 / PI;
        let rotate;
        let scale;
        let skew;
        if (a !== 0 || b !== 0) {
            const r = sqrt(a * a + b * b);
            rotate = acos(clamp(a / r, -1, 1)) * (b > 0 ? 1 : -1);
            // Without rotation, det / r is d with the sign of a, which the
            // division could round off:
            scale = [r, b === 0 ? (a > 0 ? d : -d) : det / r];
            skew = [atan2(a * c + b * d, r * r), 0];
        }
        else if (c !== 0 || d !== 0) {
            const s = sqrt(c * c + d * d);
            rotate = atan2(-c, d);
            scale = [det / s, s];
            skew = [0, atan2(a * c + b * d, s * s)];
        }
        else {
            // a = b = c = d = 0
            rotate = 0;
            skew = scale = [0, 0];
        }
        return {
            translation: this.translation,
            rotation: rotate * degrees,
            scaling: new Point(scale),
            skewing: new Point(skew[0] * degrees, skew[1] * degrees)
        };
    }
    /**
     * The matrix values as an array, in the same sequence as they are passed
     * to {@link Matrix()}.
     */
    get values() {
        return [...this._values];
    }
    /**
     * The translation of the matrix as a vector.
     */
    get translation() {
        // No decomposition is required to extract translation.
        const v = this._values;
        return new Point(v[4], v[5]);
    }
    /**
     * The scaling values of the matrix, if it can be decomposed.
     *
     * @see #decompose()
     */
    get scaling() {
        return this.decompose().scaling;
    }
    /**
     * The rotation angle of the matrix, if it can be decomposed.
     *
     * @see #decompose()
     */
    get rotation() {
        return this.decompose().rotation;
    }
    /**
     * Applies this matrix to the specified Canvas Context.
     *
     * @param ctx
     */
    applyToContext(ctx) {
        if (!this.isIdentity()) {
            const v = this._values;
            ctx.transform(v[0], v[1], v[2], v[3], v[4], v[5]);
        }
    }
    /**
     * Returns the horizontal and vertical half-extents of a circle of the
     * given radius, transformed by the matrix, if any.
     */
    static _getCircleExtents(radius, matrix) {
        if (!matrix)
            return [radius, radius];
        // x = radius * (a * cos(t) + c * sin(t)) is at most
        // radius * sqrt(a² + c²), and y the same with b and d:
        const v = matrix._values;
        const a = v[0];
        const b = v[1];
        const c = v[2];
        const d = v[3];
        return [radius * sqrt(a * a + c * c), radius * sqrt(b * b + d * d)];
    }
    /**
     * The value that affects the transformation along the x axis when scaling
     * or rotating, positioned at (0, 0) in the transformation matrix.
     */
    get a() {
        return this._values[0];
    }
    set a(a) {
        this._values[0] = a;
        this.#changed();
    }
    /**
     * The value that affects the transformation along the y axis when rotating
     * or skewing, positioned at (1, 0) in the transformation matrix.
     */
    get b() {
        return this._values[1];
    }
    set b(b) {
        this._values[1] = b;
        this.#changed();
    }
    /**
     * The value that affects the transformation along the x axis when rotating
     * or skewing, positioned at (0, 1) in the transformation matrix.
     */
    get c() {
        return this._values[2];
    }
    set c(c) {
        this._values[2] = c;
        this.#changed();
    }
    /**
     * The value that affects the transformation along the y axis when scaling
     * or rotating, positioned at (1, 1) in the transformation matrix.
     */
    get d() {
        return this._values[3];
    }
    set d(d) {
        this._values[3] = d;
        this.#changed();
    }
    /**
     * The distance by which to translate along the x axis, positioned at (2, 0)
     * in the transformation matrix.
     */
    get tx() {
        return this._values[4];
    }
    set tx(tx) {
        this._values[4] = tx;
        this.#changed();
    }
    /**
     * The distance by which to translate along the y axis, positioned at (2, 1)
     * in the transformation matrix.
     */
    get ty() {
        return this._values[5];
    }
    set ty(ty) {
        this._values[5] = ty;
        this.#changed();
    }
    static {
        registerClasses({ Matrix: this });
    }
}
// Returns a new matrix, scaled, sheared or skewed around the center, or else
// the origin. The methods also take their two factors as numbers:
export function createTransform(key, value, ver, center, origin) {
    const [factors, at] = getFactors(value, ver, center);
    return new Matrix()[key](factors, at ?? origin);
}
// Returns the factors of a scale, shear or skew, given as a point or as two
// numbers, and the center that follows them:
export function getFactors(arg0, arg1, arg2) {
    return typeof arg1 === 'number'
        ? [Point.coerce(arg0, arg1), arg2]
        : [Point.coerce(arg0), arg1];
}
