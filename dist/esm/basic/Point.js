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
import { ItemSelection } from "../constants.js";
import { TRIGONOMETRIC_EPSILON, clamp, isZero } from "../util/numerical.js";
import { Formatter } from "../util/Formatter.js";
import { Base } from "../core/Base.js";
import { registerClasses } from "../core/serialization.js";
import { Rectangle } from "./Rectangle.js";
/**
 * The Point object represents a point in the two dimensional space
 * of the Paper.js project. It is also used to represent two dimensional
 * vector objects.
 *
 * Wherever a point is the only argument of a function, it can also be passed
 * as two numbers, e.g. `point.add(10, 20)` or `item.translate(10, 20)`.
 *
 * @classexample
 * // Create a point at x: 10, y: 5
 * var point = new Point(10, 5);
 * console.log(point.x); // 10
 * console.log(point.y); // 5
 */
export class Point extends Base {
    // The angle that the vector keeps when its length is set to 0:
    #angle;
    constructor(x, y) {
        super();
        this.set(x, y);
    }
    /**
     * Sets the point to the passed values. Note that any sequence of parameters
     * that is supported by the various {@link Point()} constructors also work
     * for calls of `set()`.
     *
     * @param point the point, or its x-coordinate
     * @param y the y-coordinate, with a number as the first argument
     */
    set(point, y) {
        if (typeof point === 'number') {
            this._set(point, typeof y === 'number' ? y : point);
        }
        else if (point === undefined || point === null) {
            this._set(0, 0);
        }
        else {
            const obj = point;
            if (Array.isArray(obj)) {
                this._set(+obj[0], +(obj.length > 1 ? obj[1] : obj[0]));
            }
            else if ('x' in obj) {
                this._set(obj.x || 0, obj.y || 0);
            }
            else if ('width' in obj) {
                this._set(obj.width || 0, obj.height || 0);
            }
            else if ('angle' in obj) {
                this._set(obj.length || 0, 0);
                this.angle = obj.angle || 0;
            }
            else if ('angleInRadians' in obj) {
                this._set(obj.length || 0, 0);
                this.angleInRadians = obj.angleInRadians || 0;
            }
            else {
                this._set(0, 0);
            }
        }
        return this;
    }
    /**
     * Internal helper function to directly set the underlying properties.
     *
     * Convention regarding {@link #set()} VS {@link #_set()}:
     *
     * - {@link #_set()} is for actually setting properties, e.g. on Point,
     *   Size, so that derived classes can reuse other parts (e.g. SegmentPoint)
     * - {@link #set()} takes the same arguments as the constructor on all
     *   basic types, to offer the same amount of flexibility when setting
     *   values.
     */
    _set(x, y) {
        this.x = x;
        this.y = y;
        return this;
    }
    equals(point) {
        return (this === point || (point && (this.x === point.x && this.y === point.y || (Array.isArray(point) &&
            this.x === point[0] &&
            this.y === point[1]))) ||
            false);
    }
    /**
     * Returns a copy of the point.
     *
     * @example
     * var point1 = new Point();
     * var point2 = point1;
     * point2.x = 1; // also changes point1.x
     *
     * var point2 = point1.clone();
     * point2.x = 1; // doesn't change point1.x
     *
     * @return the cloned point
     */
    clone() {
        return new Point(this.x, this.y);
    }
    /**
     * @return a string representation of the point
     */
    toString() {
        const { instance } = Formatter;
        return `{ x: ${instance.number(this.x)}, y: ${instance.number(this.y)} }`;
    }
    _serialize(options) {
        const { formatter } = options;
        // For speed reasons, we directly call formatter.number() here, instead
        // of converting array through serialize() which makes a copy.
        return [formatter.number(this.x), formatter.number(this.y)];
    }
    /**
     * The point's coordinates as an array, `[x, y]`, as
     * {@link Matrix#values} gives those of a matrix.
     */
    get values() {
        return [this.x, this.y];
    }
    /**
     * The length of the vector that is represented by this point's coordinates.
     * Each point can be interpreted as a vector that points from the origin (`x
     * = 0`, `y = 0`) to the point's location. Setting the length changes the
     * location but keeps the vector's angle.
     */
    get length() {
        return Math.sqrt(this.x * this.x + this.y * this.y);
    }
    set length(length) {
        // Whenever chaining both x & y, use #_set() instead of direct
        // assignment, so LinkedPoint does not report changes twice.
        if (this.isZero()) {
            const angle = this.#angle || 0;
            this._set(Math.cos(angle) * length, Math.sin(angle) * length);
        }
        else {
            const scale = length / this.length;
            // Force calculation of angle now, so it will be preserved even when
            // x and y are 0
            if (isZero(scale)) {
                this.angle;
            }
            this._set(this.x * scale, this.y * scale);
        }
    }
    /**
     * The vector's angle in degrees, measured from the x-axis to the vector.
     */
    get angle() {
        return this.angleInRadians * 180 / Math.PI;
    }
    set angle(angle) {
        this.angleInRadians = angle * Math.PI / 180;
    }
    /**
     * The vector's angle in radians, measured from the x-axis to the vector.
     */
    get angleInRadians() {
        // Return the preserved angle in case the vector has no length, and
        // update the internal #angle in case the vector has a length, see the
        // setter:
        return this.isZero()
            ? this.#angle || 0
            : (this.#angle = Math.atan2(this.y, this.x));
    }
    set angleInRadians(angle) {
        // We store a reference to #angle internally so we still preserve it
        // when the vector's length is set to zero, and then anything else.
        // Note that we cannot rely on it if x and y are something else than 0,
        // since updating x / y does not automatically change #angle!
        this.#angle = angle;
        if (!this.isZero()) {
            const { length } = this;
            // Use #_set() instead of direct assignment of x/y, so LinkedPoint
            // does not report changes twice.
            this._set(Math.cos(angle) * length, Math.sin(angle) * length);
        }
    }
    /**
     * Returns the smaller angle between two vectors. The angle is unsigned, no
     * information about rotational direction is given.
     *
     * @param point
     * @return the angle in degrees
     */
    getAngle(point, y) {
        return this.getAngleInRadians(point, y) * 180 / Math.PI;
    }
    /**
     * Returns the smaller angle between two vectors in radians. The angle is
     * unsigned, no information about rotational direction is given.
     *
     * @param point
     * @return the angle in radians
     */
    getAngleInRadians(point, y) {
        const other = Point.from(point, y);
        const div = this.length * other.length;
        if (isZero(div)) {
            return NaN;
        }
        else {
            const a = this.dot(other) / div;
            return Math.acos(a < -1 ? -1 : a > 1 ? 1 : a);
        }
    }
    /**
     * The quadrant of the {@link #angle} of the point.
     *
     * Angles between 0 and 90 degrees are in quadrant `1`. Angles between 90
     * and 180 degrees are in quadrant `2`, angles between 180 and 270 degrees
     * are in quadrant `3` and angles between 270 and 360 degrees are in
     * quadrant `4`.
     *
     *
     * @example
     * var point = new Point({
     *     angle: 10,
     *     length: 20
     * });
     * console.log(point.quadrant); // 1
     *
     * point.angle = 100;
     * console.log(point.quadrant); // 2
     *
     * point.angle = 190;
     * console.log(point.quadrant); // 3
     *
     * point.angle = 280;
     * console.log(point.quadrant); // 4
     */
    get quadrant() {
        return this.x >= 0 ? (this.y >= 0 ? 1 : 4) : this.y >= 0 ? 2 : 3;
    }
    /**
     * Returns the angle between two vectors. The angle is directional and
     * signed, giving information about the rotational direction.
     *
     * Read more about angle units and orientation in the description of the
     * {@link #angle} property.
     *
     * @param point
     * @return the angle between the two vectors
     */
    getDirectedAngle(point, y) {
        const other = Point.from(point, y);
        return Math.atan2(this.cross(other), this.dot(other)) * 180 / Math.PI;
    }
    /**
     * Returns the distance between the point and another point.
     *
     * @param point
     * @param [squared=false] controls whether the distance should remain
     *     squared, or its square root should be calculated
     */
    getDistance(point, squared) {
        const other = Point.from(point);
        const x = other.x - this.x;
        const y = other.y - this.y;
        const d = x * x + y * y;
        return squared ? d : Math.sqrt(d);
    }
    /**
     * Normalize modifies the {@link #length} of the vector to `1` without
     * changing its angle and returns it as a new point. The optional `length`
     * parameter defines the length to normalize to. The object itself is not
     * modified!
     *
     * @param length The length of the normalized vector
     * @return the normalized vector of the vector that is represented
     *     by this point's coordinates
     */
    normalize(length = 1) {
        const current = this.length;
        const scale = current !== 0 ? length / current : 0;
        const point = new Point(this.x * scale, this.y * scale);
        // Preserve angle.
        if (scale >= 0) {
            point.#angle = this.#angle;
        }
        return point;
    }
    /**
     * Rotates the point by the given angle around an optional center point.
     * The object itself is not modified.
     *
     * Read more about angle units and orientation in the description of the
     * {@link #angle} property.
     *
     * @param angle the rotation angle
     * @param center the center point of the rotation
     * @return the rotated point
     */
    rotate(angle, center) {
        if (angle === 0)
            return this.clone();
        angle = angle * Math.PI / 180;
        let point = center ? this.subtract(center) : this;
        const sin = Math.sin(angle);
        const cos = Math.cos(angle);
        point = new Point(point.x * cos - point.y * sin, point.x * sin + point.y * cos);
        return center ? point.add(center) : point;
    }
    /**
     * Transforms the point by the matrix as a new point. The object itself is
     * not modified!
     *
     * @param matrix
     * @return the transformed point
     */
    transform(matrix) {
        return matrix ? matrix._transformPoint(this) : this;
    }
    add(point, y) {
        const other = Point.coerce(point, y);
        return new Point(this.x + other.x, this.y + other.y);
    }
    subtract(point, y) {
        const other = Point.coerce(point, y);
        return new Point(this.x - other.x, this.y - other.y);
    }
    multiply(point, y) {
        const other = Point.coerce(point, y);
        return new Point(this.x * other.x, this.y * other.y);
    }
    divide(point, y) {
        const other = Point.coerce(point, y);
        return new Point(this.x / other.x, this.y / other.y);
    }
    modulo(point, y) {
        const other = Point.coerce(point, y);
        return new Point(this.x % other.x, this.y % other.y);
    }
    /**
     * Returns a new point with both coordinates negated.
     * PaperScript uses it for the unary minus operator.
     * The object itself is not modified!
     *
     * @return the negation of the point as a new point
     *
     * @example
     * var point = new Point(12, -6);
     * var result = -point; // PaperScript
     * var result = point.negate(); // JavaScript
     * console.log(result); // {x: -12, y: 6}
     */
    negate() {
        return new Point(-this.x, -this.y);
    }
    /**
     * {@grouptitle Tests}
     *
     * Checks whether the point is inside the boundaries of the rectangle.
     *
     * @param rect the rectangle to check against
     * @return {@true if the point is inside the rectangle}
     */
    isInside(rect) {
        return Rectangle.from(rect).contains(this);
    }
    /**
     * Checks if the point is within a given distance of another point.
     *
     * @param point the point to check against
     * @param tolerance the maximum distance allowed
     * @return {@true if it is within the given distance}
     */
    isClose(point, tolerance) {
        return this.getDistance(point) <= tolerance;
    }
    /**
     * Checks if the vector represented by this point is collinear (parallel) to
     * another vector, within a tolerance of 1e-8 for the sine of the angle
     * between them.
     *
     * @param point the vector to check against
     * @return {@true if it is collinear}
     */
    isCollinear(point, y) {
        const other = Point.from(point, y);
        return Point.isCollinear(this.x, this.y, other.x, other.y);
    }
    /**
     * Checks if the vector represented by this point is orthogonal
     * (perpendicular) to another vector, within a tolerance of 1e-8 for the
     * cosine of the angle between them.
     *
     * @param point the vector to check against
     * @return {@true if it is orthogonal}
     */
    isOrthogonal(point, y) {
        const other = Point.from(point, y);
        return Point.isOrthogonal(this.x, this.y, other.x, other.y);
    }
    /**
     * Checks if this point has both the x and y coordinate set to 0, within
     * a tolerance of 1e-12, unlike {@link #equals(point)}, which compares
     * exactly.
     *
     * @return {@true if both x and y are 0, within the tolerance}
     */
    isZero() {
        return isZero(this.x) && isZero(this.y);
    }
    /**
     * Checks if this point has an undefined value for at least one of its
     * coordinates.
     *
     * @return {@true if either x or y are not a number}
     */
    isNaN() {
        return isNaN(this.x) || isNaN(this.y);
    }
    /**
     * Checks if the vector is within the specified quadrant. Note that if the
     * vector lies on the boundary between two quadrants, `true` will be
     * returned for both quadrants.
     *
     * @param quadrant the quadrant to check against
     * @return {@true if the vector is within the quadrant}
     * @see #quadrant
     */
    isInQuadrant(quadrant) {
        // Map quadrant to x & y coordinate pairs and multiply with coordinates,
        // then check sign:
        // 1: [ 1,  1]
        // 2: [-1,  1]
        // 3: [-1, -1]
        // 4: [ 1, -1]
        return (this.x * (quadrant > 1 && quadrant < 4 ? -1 : 1) >= 0 &&
            this.y * (quadrant > 2 ? -1 : 1) >= 0);
    }
    /**
     * {@grouptitle Vector Math Functions}
     * Returns the dot product of the point and another point.
     *
     * @param point
     * @return the dot product of the two points
     */
    dot(point, y) {
        const other = Point.from(point, y);
        return this.x * other.x + this.y * other.y;
    }
    /**
     * Returns the cross product of the point and another point.
     *
     * @param point
     * @return the cross product of the two points
     */
    cross(point, y) {
        const other = Point.from(point, y);
        return this.x * other.y - this.y * other.x;
    }
    /**
     * Returns the projection of the point onto another point.
     * Both points are interpreted as vectors.
     *
     * @param point
     * @return the projection of the point onto another point
     */
    project(point, y) {
        const other = Point.from(point, y);
        const scale = other.isZero() ? 0 : this.dot(other) / other.dot(other);
        return new Point(other.x * scale, other.y * scale);
    }
    /**
     * Returns a new point with the {@link #x} and {@link #y} values clamped to
     * the range between the given minimum and maximum points. The object
     * itself is not modified!
     *
     * @param min the point with the smallest values
     * @param max the point with the largest values
     * @return the clamped point as a new point
     *
     * @example
     * var point = new Point(-5, 150);
     * var clampPoint = point.clamp(new Point(0, 0), new Point(100, 100));
     * console.log(clampPoint); // {x: 0, y: 100}
     *
     * @example
     * // Keep a point inside a rectangle:
     * var rect = new Rectangle(10, 20, 100, 50);
     * var point = new Point(200, 40);
     * var clampPoint = point.clamp(rect.topLeft, rect.bottomRight);
     * console.log(clampPoint); // {x: 110, y: 40}
     */
    clamp(min, max) {
        const { x: minX, y: minY } = Point.from(min);
        const { x: maxX, y: maxY } = Point.from(max);
        return new Point(clamp(this.x, minX, maxX), clamp(this.y, minY, maxY));
    }
    /**
     * Returns the passed point if it is one already, or else a new point
     * created from the passed values, as {@link Point()} reads them. A number
     * makes a point only together with its y-coordinate.
     *
     * @param point
     * @param y
     */
    static from(point, y) {
        if (point instanceof Point) {
            return point;
        }
        else if (typeof point === 'number' && typeof y !== 'number') {
            throw new TypeError(`Invalid point: ${point}. Pass [x, y].`);
        }
        else {
            return new Point(point, y);
        }
    }
    /**
     * Returns the passed point if it is one already, or else a new point
     * created from the passed values, where a single number stands for both
     * coordinates, as in `point.multiply(2)`, translations and scale factors.
     *
     * @param point
     * @param y
     */
    static coerce(point, y) {
        return typeof point === 'number' && y === undefined
            ? new Point(point, point)
            : Point.from(point, y);
    }
    /**
     * Returns a new point object with the smallest {@link #x} and
     * {@link #y} of the supplied points.
     *
     * @param point1
     * @param point2
     * @return the newly created point object
     *
     * @example
     * var point1 = new Point(10, 100);
     * var point2 = new Point(200, 5);
     * var minPoint = Point.min(point1, point2);
     * console.log(minPoint); // {x: 10, y: 5}
     *
     * @example
     * // Find the minimum of multiple points:
     * var point1 = new Point(60, 100);
     * var point2 = new Point(200, 5);
     * var point3 = new Point(250, 35);
     * [point1, point2, point3].reduce(Point.min) // {x: 60, y: 5}
     */
    static min(point1, point2) {
        const first = Point.from(point1);
        const second = Point.from(point2);
        return new Point(Math.min(first.x, second.x), Math.min(first.y, second.y));
    }
    /**
     * Returns a new point object with the largest {@link #x} and
     * {@link #y} of the supplied points.
     *
     * @param point1
     * @param point2
     * @return the newly created point object
     *
     * @example
     * var point1 = new Point(10, 100);
     * var point2 = new Point(200, 5);
     * var maxPoint = Point.max(point1, point2);
     * console.log(maxPoint); // {x: 200, y: 100}
     *
     * @example
     * // Find the maximum of multiple points:
     * var point1 = new Point(60, 100);
     * var point2 = new Point(200, 5);
     * var point3 = new Point(250, 35);
     * [point1, point2, point3].reduce(Point.max) // {x: 250, y: 100}
     */
    static max(point1, point2) {
        const first = Point.from(point1);
        const second = Point.from(point2);
        return new Point(Math.max(first.x, second.x), Math.max(first.y, second.y));
    }
    /**
     * Returns a point object with random {@link #x} and {@link #y} values
     * between `0` and `1`.
     *
     * @return the newly created point object
     *
     * @example
     * var maxPoint = new Point(100, 100);
     * var randomPoint = Point.random();
     *
     * // A point between {x:0, y:0} and {x:100, y:100}:
     * var point = maxPoint * randomPoint;
     */
    static random() {
        return new Point(Math.random(), Math.random());
    }
    static isCollinear(x1, y1, x2, y2) {
        // NOTE: We use normalized vectors so that the epsilon comparison is
        // reliable. We could instead scale the epsilon based on the vector
        // length. But instead of normalizing the vectors before calculating
        // the cross product, we can scale the epsilon accordingly.
        return (Math.abs(x1 * y2 - y1 * x2) <=
            Math.sqrt((x1 * x1 + y1 * y1) * (x2 * x2 + y2 * y2)) *
                TRIGONOMETRIC_EPSILON);
    }
    static isOrthogonal(x1, y1, x2, y2) {
        // See Point.isCollinear()
        return (Math.abs(x1 * x2 + y1 * y2) <=
            Math.sqrt((x1 * x1 + y1 * y1) * (x2 * x2 + y2 * y2)) *
                TRIGONOMETRIC_EPSILON);
    }
    /**
     * {@grouptitle Math Functions}
     *
     * Returns a new point with rounded {@link #x} and {@link #y} values. The
     * object itself is not modified!
     *
     *
     * @example
     * var point = new Point(10.2, 10.9);
     * var roundPoint = point.round();
     * console.log(roundPoint); // {x: 10, y: 11}
     */
    round() {
        return new Point(Math.round(this.x), Math.round(this.y));
    }
    /**
     * Returns a new point with the nearest greater non-fractional values to the
     * specified {@link #x} and {@link #y} values. The object itself is not
     * modified!
     *
     *
     * @example
     * var point = new Point(10.2, 10.9);
     * var ceilPoint = point.ceil();
     * console.log(ceilPoint); // {x: 11, y: 11}
     */
    ceil() {
        return new Point(Math.ceil(this.x), Math.ceil(this.y));
    }
    /**
     * Returns a new point with the nearest smaller non-fractional values to the
     * specified {@link #x} and {@link #y} values. The object itself is not
     * modified!
     *
     *
     * @example
     * var point = new Point(10.2, 10.9);
     * var floorPoint = point.floor();
     * console.log(floorPoint); // {x: 10, y: 10}
     */
    floor() {
        return new Point(Math.floor(this.x), Math.floor(this.y));
    }
    /**
     * Returns a new point with the absolute values of the specified {@link #x}
     * and {@link #y} values. The object itself is not modified!
     *
     *
     * @example
     * var point = new Point(-5, 10);
     * var absPoint = point.abs();
     * console.log(absPoint); // {x: 5, y: 10}
     */
    abs() {
        return new Point(Math.abs(this.x), Math.abs(this.y));
    }
    static {
        registerClasses({ Point: this });
    }
}
/**
 * An internal version of Point that notifies its owner of each change
 * through setting itself again on the property that produced it.
 *
 * @private
 * @internal
 */
export class LinkedPoint extends Point {
    #x;
    #y;
    #owner;
    #key;
    constructor(x, y, owner, key) {
        super();
        this.#x = x;
        this.#y = y;
        this.#owner = owner;
        this.#key = key;
    }
    // See Point#_set() for an explanation of _set():
    _set(x, y) {
        // Point's constructor calls this before the private fields exist:
        if (#x in this) {
            this.#x = x;
            this.#y = y;
            this.#owner[this.#key] = this;
        }
        return this;
    }
    // @ts-expect-error: Point declares x as a field, LinkedPoint reads #x
    get x() {
        return this.#x;
    }
    set x(x) {
        this.#x = x;
        this.#owner[this.#key] = this;
    }
    // @ts-expect-error: See x
    get y() {
        return this.#y;
    }
    set y(y) {
        this.#y = y;
        this.#owner[this.#key] = this;
    }
    get selected() {
        return !!(this.#owner._selection & this.#getSelection());
    }
    set selected(selected) {
        this.#owner._changeSelection(this.#getSelection(), selected);
    }
    #getSelection() {
        return this.#key === 'position' ? ItemSelection.POSITION : 0;
    }
}
