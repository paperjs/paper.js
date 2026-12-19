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
import { EPSILON, clamp, isMachineZero } from "../util/numerical.js";
import { Base } from "../core/Base.js";
import { registerClasses, serialize } from "../core/serialization.js";
import { Point } from "./Point.js";
const { abs, hypot, sqrt } = Math;
/**
 * The Line object represents a straight line from a point to a second point,
 * or from a point in the direction of a vector. It ends at its two points,
 * unless it's {@link #infinite}, and then runs on through them in both
 * directions. {@link TextRange#baseline} returns a line.
 *
 * @example
 * var line = new Line([0, 0], [100, 0]);
 * console.log(line.getDistance([50, 20])); // 20
 * console.log(line.getDistance([130, 40])); // 50
 * console.log(line.intersect(new Line([50, -10], [50, 10]))); // { x: 50, y: 0 }
 *
 * var axis = new Line({ point: [0, 0], vector: [1, 0], infinite: true });
 * console.log(axis.getDistance([130, 40])); // 40
 */
export class Line extends Base {
    static {
        registerClasses({ Line: this });
    }
    #px;
    #py;
    #vx;
    #vy;
    #infinite;
    constructor(arg0, arg1) {
        super();
        const { from, to, point = from, vector, infinite = false } = (arg1 === undefined ? arg0 : { from: arg0, to: arg1 });
        const { x, y } = Point.from(point);
        const { x: vx, y: vy } = vector
            ? Point.from(vector)
            : Point.from(to).subtract(x, y);
        this.#px = x;
        this.#py = y;
        this.#vx = vx;
        this.#vy = vy;
        this.#infinite = infinite;
    }
    /**
     * The line's point, where it starts.
     */
    get point() {
        return new Point(this.#px, this.#py);
    }
    /**
     * The line's vector, from its point to its second point.
     */
    get vector() {
        return new Point(this.#vx, this.#vy);
    }
    /**
     * The length of the line, from its point to its second point.
     */
    get length() {
        return hypot(this.#vx, this.#vy);
    }
    /**
     * Specifies whether the line runs on through its points in both
     * directions, instead of ending at them.
     */
    get infinite() {
        return this.#infinite;
    }
    /**
     * Returns the point where the line intersects the other line, within the
     * ends of each line that isn't infinite.
     *
     * @param line the other line
     * @return the point of intersection, or `undefined` if the lines don't
     *     intersect or are collinear
     */
    intersect(line) {
        return Line.intersect(this.#px, this.#py, this.#vx, this.#vy, line.#px, line.#py, line.#vx, line.#vy, true, this.#infinite, line.#infinite);
    }
    /**
     * Returns on which side of the line the point lies, seen along its vector:
     * `1` to the left, `-1` to the right, and `0` on the line. A point on the
     * extension of a line that isn't infinite, beyond its ends, gets the side
     * of the end it's beyond: `-1` before its point and `1` after its second
     * point.
     *
     * @param point the point to check, or its x-coordinate
     * @param y the y-coordinate, with a number as the first argument
     * @return `-1`, `0` or `1`
     */
    getSide(point, y) {
        const other = Point.from(point, y);
        return Line.getSide(this.#px, this.#py, this.#vx, this.#vy, other.x, other.y, true, this.#infinite);
    }
    /**
     * Returns the distance of the point from the line, which is the distance
     * from its nearest end for points beyond the ends of a line that isn't
     * infinite.
     *
     * @param point the point to measure the distance of, or its x-coordinate
     * @param y the y-coordinate, with a number as the first argument
     * @return the distance of the point from the line
     */
    getDistance(point, y) {
        const other = Point.from(point, y);
        const px = this.#px;
        const py = this.#py;
        const vx = this.#vx;
        const vy = this.#vy;
        if (this.#infinite) {
            return Line.getDistance(px, py, vx, vy, other.x, other.y, true);
        }
        else {
            const dx = other.x - px;
            const dy = other.y - py;
            // The position of the nearest point along the line, held within it:
            const u = clamp((dx * vx + dy * vy) / (vx * vx + vy * vy) || 0, 0, 1);
            return hypot(dx - u * vx, dy - u * vy);
        }
    }
    /**
     * Returns the distance of the point from the line as
     * {@link #getDistance(point)} measures it, positive on the side where
     * {@link #getSide(point)} returns `1` and negative where it returns `-1`.
     *
     * @param point the point to measure the distance of, or its x-coordinate
     * @param y the y-coordinate, with a number as the first argument
     * @return the signed distance of the point from the line
     */
    getSignedDistance(point, y) {
        const other = Point.from(point, y);
        return this.#infinite
            ? Line.getSignedDistance(this.#px, this.#py, this.#vx, this.#vy, other.x, other.y, true)
            : this.getSide(other) * this.getDistance(other);
    }
    /**
     * Checks whether the line runs in the same or the opposite direction as
     * the other line, which it then lies on or runs parallel to.
     *
     * @param line the other line
     * @return {@true if the lines are collinear}
     */
    isCollinear(line) {
        return Point.isCollinear(this.#vx, this.#vy, line.#vx, line.#vy);
    }
    /**
     * Checks whether the line is perpendicular to the other line.
     *
     * @param line the other line
     * @return {@true if the lines are orthogonal}
     */
    isOrthogonal(line) {
        return Point.isOrthogonal(this.#vx, this.#vy, line.#vx, line.#vy);
    }
    /**
     * @return a string representation of the line
     */
    toString() {
        return `{ point: ${this.point}, vector: ${this.vector}${this.#infinite ? ', infinite: true' : ''} }`;
    }
    _serialize(options, dictionary) {
        const { point, vector, infinite } = this;
        return serialize([{ point, vector, infinite }], options, true, dictionary);
    }
    /** @private */
    static intersect(p1x, p1y, v1x, v1y, p2x, p2y, v2x, v2y, asVector, isInfinite1, isInfinite2) {
        // Convert 2nd points to vectors if they are not specified as such.
        if (!asVector) {
            v1x -= p1x;
            v1y -= p1y;
            v2x -= p2x;
            v2y -= p2y;
        }
        const cross = v1x * v2y - v1y * v2x;
        // Avoid divisions by 0, and errors when getting too close to 0
        if (!isMachineZero(cross)) {
            const dx = p1x - p2x;
            const dy = p1y - p2y;
            let u1 = (v2x * dy - v2y * dx) / cross;
            const u2 = (v1x * dy - v1y * dx) / cross;
            // Check the ranges of the u parameters of the lines that don't extend
            // beyond their definition points, but compare with EPSILON tolerance
            // over the [0, 1] bounds.
            const uMin = -EPSILON;
            const uMax = 1 + EPSILON;
            if ((isInfinite1 || uMin < u1 && u1 < uMax) &&
                (isInfinite2 || uMin < u2 && u2 < uMax)) {
                if (!isInfinite1) {
                    // Address the tolerance at the bounds by clipping to
                    // the actual range.
                    u1 = clamp(u1, 0, 1);
                }
                return new Point(p1x + u1 * v1x, p1y + u1 * v1y);
            }
        }
    }
    /** @private */
    static getSide(px, py, vx, vy, x, y, asVector, isInfinite) {
        if (!asVector) {
            vx -= px;
            vy -= py;
        }
        const v2x = x - px;
        const v2y = y - py;
        // ccw = v2.cross(v1);
        let ccw = v2x * vy - v2y * vx;
        if (!isInfinite && isMachineZero(ccw)) {
            // If the point is on the infinite line, check if it's on the
            // finite line too: Project v2 onto v1 and determine ccw based
            // on which side of the finite line the point lies. Calculate
            // the 'u' value of the point on the line, and use it for ccw:
            // u = v2.dot(v1) / v1.dot(v1)
            ccw = (v2x * vx + v2y * vy) / (vx * vx + vy * vy);
            // If the 'u' value is within the line range, set ccw to 0,
            // otherwise its already correct sign is all we need.
            if (ccw >= 0 && ccw <= 1) {
                ccw = 0;
            }
        }
        return ccw < 0 ? -1 : ccw > 0 ? 1 : 0;
    }
    /** @private */
    static getSignedDistance(px, py, vx, vy, x, y, asVector) {
        if (!asVector) {
            vx -= px;
            vy -= py;
        }
        // Based on the error analysis by @iconexperience outlined in #799
        return vx === 0
            ? vy > 0
                ? x - px
                : px - x
            : vy === 0
                ? vx < 0
                    ? y - py
                    : py - y
                : ((x - px) * vy - (y - py) * vx) /
                    // NOTE: Comparing vy > vx rather than their absolute
                    // values keeps the results of fat-line clipping in
                    // curve intersections unchanged.
                    (vy > vx
                        ? abs(vy) *
                            sqrt(1 + vx * vx / (vy * vy))
                        : abs(vx) *
                            sqrt(1 + vy * vy / (vx * vx)));
    }
    /** @private */
    static getDistance(px, py, vx, vy, x, y, asVector) {
        return abs(Line.getSignedDistance(px, py, vx, vy, x, y, asVector));
    }
}
