import { Point } from '../basic/Point.ts';
import type { CurveValues, PathValues, RegionValues, SegmentValues } from '../values/index.ts';
import type { FillRule } from '../values/region.ts';
export type TracedPath = {
    segments: [number[], number[], number[]][];
    sources: Source[];
};
export type Source = {
    operand: number;
    path: number;
    curve: number;
    time1: number;
    time2: number;
};
export type Operator = (inside1: boolean, inside2: boolean) => boolean;
export type Operand = {
    paths: PathValues[];
    fillRule?: FillRule;
};
type Vertex = {
    x: number;
    y: number;
    isEnd: boolean;
    point: number;
    outgoing: number[];
};
export type Piece = {
    curve: number;
    edge: number;
    time1: number;
    time2: number;
    values: CurveValues;
};
type Edge = {
    values: CurveValues;
    from: number;
    to: number;
    isStraight: boolean;
    windings: number[];
    curve: number;
    time1: number;
    time2: number;
    length?: number;
};
type HalfEdge = {
    edge: Edge;
    values: CurveValues;
    from: number;
    to: number;
    directions: {
        start: number;
        width: number;
    } | null;
    point: Point;
    angle: number;
    position: number;
    next: number;
    face: Face;
};
type Face = {
    halfEdges: number[];
    area: number;
    windings: number[] | null;
    component: Component | null;
    isInside?: boolean;
};
type Component = {
    edges: Edge[];
    bounds: number[];
    outside: Face;
};
type GraphCurve = {
    next: GraphCurve | null;
    previous: GraphCurve | null;
    index: number;
    operand: number;
    path: number;
    curve: number;
    hasHandles: boolean;
};
export type Graph = {
    curves: GraphCurve[];
    values: CurveValues[];
    pieces: Piece[][];
    vertices: Vertex[];
    edges: Edge[];
    halfEdges: HalfEdge[];
    faces: Face[];
    nonZeros: boolean[];
    epsilon: number;
};
/**
 * Creates a planar graph of the operands' curves: All intersections become
 * vertices, the pieces of curves between them edges, and the edges bound
 * faces with a known winding for each operand.
 *
 * @param operands one or two operands
 * @return the graph's vertices, edges, half-edges and faces
 */
export declare function createGraph(operands: Operand[]): Graph;
/**
 * Traces the outlines of the areas that the operator includes, along the
 * edges of the operands' graph that have the result on their left and not
 * on their right. At each vertex, we turn through the result until the
 * next of them, which keeps contours apart that only touch.
 *
 * @param operands one or two regions, whose open paths are closed by
 *     straight lines
 * @param operator decides if a face is part of the result, from
 *     whether it is inside each of the operands
 * @return the traced paths
 */
export declare function traceGraph(operands: RegionValues[], operator: Operator): TracedPath[];
export declare function isFilled(graph: Graph, windings: number[], operand: number): boolean;
export declare function joinPieces(graph: Graph, pieces: Piece[]): {
    segments: SegmentValues[];
    parts: {
        curve: number;
        time1: number;
        time2: number;
    }[];
};
export declare function getOperandsEpsilon(operands: Operand[]): number;
export {};
