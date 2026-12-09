import { Formatter } from '../util/Formatter.ts';
import { Point } from '../basic/Point.ts';
import { Size } from '../basic/Size.ts';
import type { PathValues } from './path.ts';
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
 *     parseSVGPath()
 */
export declare function readSVGPath(data: string, builder: PathBuilder): void;
/**
 * Returns the SVG path data as plain descriptions of its paths, one for each
 * move command, as the children of a compound path with this data.
 *
 * @param data the path data
 * @return the paths, with their segments as [point, handleIn, handleOut]
 */
export declare function parseSVGPath(data: string): PathValues[];
/**
 * Returns the plain descriptions of paths as SVG path data.
 *
 * @param paths the paths
 * @param precision the amount of fractional digits
 * @return the path data
 */
export declare function formatSVGPath(paths: PathValues[], precision?: number): string;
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
export declare function writeSVGPath(count: number, closed: boolean, getCoordinates: (index: number, coordinates: number[]) => void, formatter: Formatter): string;
