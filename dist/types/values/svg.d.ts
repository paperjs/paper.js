import { Formatter } from '../util/Formatter.ts';
import { Point } from '../basic/Point.ts';
import { Size } from '../basic/Size.ts';
import type { PathValues, SegmentValues } from './path.ts';
export type PathBuilder = {
    moveTo(point: Point): void;
    lineTo(point: Point): void;
    cubicCurveTo(handle1: Point, handle2: Point, to: Point): void;
    quadraticCurveTo(handle: Point, to: Point): void;
    arcTo(to: Point, radius: Size, rotation: number, clockwise: boolean, large: boolean): void;
    closePath(tolerance: number): void;
};
/**
 * Reads the SVG path data into the commands of the builder.
 *
 * @param data the path data
 * @param builder receives the commands, a path item or the builder of
 *     parseSvgPath()
 */
export declare function readSvgPath(data: string, builder: PathBuilder): void;
export type BuiltPath = {
    segments: SegmentValues[];
    closed: boolean;
};
/**
 * Returns the SVG path data as plain descriptions of its paths, one for each
 * move command, as the children of a compound path with this data.
 *
 * @param data the path data
 * @return the paths, with their segments as [point, handleIn, handleOut]
 */
export declare function parseSvgPath(data: string): BuiltPath[];
/**
 * Returns the handles of the cubic curve that is exactly the quadratic curve,
 * two thirds of the way from its ends to its handle.
 *
 * @param from the start of the quadratic curve
 * @param handle its handle
 * @param to its end
 * @return the cubic curve's two handles, in absolute coordinates
 */
export declare function getCubicHandles(from: Point, handle: Point, to: Point): [Point, Point];
/**
 * Returns a builder that adds the paths that its commands draw to the plain
 * descriptions of paths, one for each move command.
 *
 * @param paths receives the paths, with their segments as
 *     [point, handleIn, handleOut]
 * @return the builder
 */
export declare function createPathBuilder(paths: BuiltPath[]): PathBuilder;
/**
 * Returns the plain descriptions of paths as SVG path data.
 *
 * @param paths the paths
 * @param precision the amount of fractional digits
 * @return the path data
 */
export declare function formatSvgPath(paths: PathValues[], precision?: number): string;
/**
 * Writes a path as SVG path data, from the absolute coordinates of its
 * segments, which the path items transform first.
 *
 * @param count the amount of segments
 * @param closed whether the path is closed
 * @param getCoordinates fills the array with the coordinates of the segment at
 *     the index: its point, its incoming and its outgoing handle
 * @param formatter formats the numbers
 * @return the path data
 */
export declare function writeSvgPath(count: number, closed: boolean, getCoordinates: (index: number, coordinates: number[]) => void, formatter: Formatter): string;
