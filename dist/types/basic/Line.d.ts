import { Base } from '../core/Base.ts';
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts';
import { Point } from './Point.ts';
import type { PointLike } from './Point.ts';
export type LineOptions = {
    from?: PointLike;
    to?: PointLike;
    point?: PointLike;
    vector?: PointLike;
    infinite?: boolean;
};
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
export declare class Line extends Base {
    #private;
    /**
     * Creates a line from a point to a second point.
     *
     * @param from the line's point
     * @param to the line's second point
     */
    constructor(from: PointLike, to: PointLike);
    /**
     * Creates a line from an object literal, with either `from` and `to`, or
     * `point` and `vector`.
     *
     * @param object an object containing the line's properties
     * @option object.from {Point} the line's point
     * @option object.to {Point} the line's second point
     * @option object.point {Point} the line's point, with `vector`
     * @option object.vector {Point} the line's direction and length, from its
     *     point
     * @option [object.infinite=false] {Boolean} whether the line runs on
     *     through its points in both directions
     *
     * @example
     * var line = new Line({ from: [0, 0], to: [100, 50] });
     *
     * @example
     * var ray = new Line({ point: [0, 0], vector: [10, 5], infinite: true });
     */
    constructor(object: LineOptions);
    /**
     * The line's point, where it starts.
     */
    get point(): Point;
    /**
     * The line's vector, from its point to its second point.
     */
    get vector(): Point;
    /**
     * The length of the line, from its point to its second point.
     */
    get length(): number;
    /**
     * Specifies whether the line runs on through its points in both
     * directions, instead of ending at them.
     */
    get infinite(): boolean;
    /**
     * Returns the point where the line intersects the other line, within the
     * ends of each line that isn't infinite.
     *
     * @param line the other line
     * @return the point of intersection, or `undefined` if the lines don't
     *     intersect or are collinear
     */
    intersect(line: Line): Point | undefined;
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
    getSide(point: PointLike | number, y?: number): number;
    /**
     * Returns the distance of the point from the line, which is the distance
     * from its nearest end for points beyond the ends of a line that isn't
     * infinite.
     *
     * @param point the point to measure the distance of, or its x-coordinate
     * @param y the y-coordinate, with a number as the first argument
     * @return the distance of the point from the line
     */
    getDistance(point: PointLike | number, y?: number): number;
    /**
     * Returns the distance of the point from the line as
     * {@link #getDistance(point)} measures it, positive on the side where
     * {@link #getSide(point)} returns `1` and negative where it returns `-1`.
     *
     * @param point the point to measure the distance of, or its x-coordinate
     * @param y the y-coordinate, with a number as the first argument
     * @return the signed distance of the point from the line
     */
    getSignedDistance(point: PointLike | number, y?: number): number;
    /**
     * Checks whether the line runs in the same or the opposite direction as
     * the other line, which it then lies on or runs parallel to.
     *
     * @param line the other line
     * @return {@true if the lines are collinear}
     */
    isCollinear(line: Line): boolean;
    /**
     * Checks whether the line is perpendicular to the other line.
     *
     * @param line the other line
     * @return {@true if the lines are orthogonal}
     */
    isOrthogonal(line: Line): boolean;
    /**
     * @return a string representation of the line
     */
    toString(): string;
    _serialize(options: JSONOptions, dictionary: JSONDictionary): any;
    /** @private */
    static intersect(p1x: number, p1y: number, v1x: number, v1y: number, p2x: number, p2y: number, v2x: number, v2y: number, asVector?: boolean, isInfinite1?: boolean, isInfinite2?: boolean): Point | undefined;
    /** @private */
    static getSide(px: number, py: number, vx: number, vy: number, x: number, y: number, asVector?: boolean, isInfinite?: boolean): number;
    /** @private */
    static getSignedDistance(px: number, py: number, vx: number, vy: number, x: number, y: number, asVector?: boolean): number;
    /** @private */
    static getDistance(px: number, py: number, vx: number, vy: number, x: number, y: number, asVector?: boolean): number;
}
