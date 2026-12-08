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
import { getCurveLength } from "../values/index.js";
import { createGraph, isFilled, joinPieces } from "./graph.js";
/**
 * Splits the paths where they cross the outline of the region, into pieces
 * inside of it and outside, in their order along the paths. The graph cuts
 * the paths as it does for the boolean operations, so it decides as they do
 * where paths touch the outline or run along it. The pieces along it count
 * as inside, but are split from the pieces next to them.
 *
 * @param paths the paths to split, open or closed
 * @param region the region to split them by
 * @return the pieces of the paths
 */
export function splitGraph(paths, region) {
    const graph = createGraph([{ paths }, region]);
    const { curves, values, pieces, halfEdges } = graph;
    // Returns the side of the outline that a piece lies on, by how many of its
    // sides are inside the region: 2 inside, 0 outside, or 1 along it:
    const getSide = ({ edge }) => [2 * edge, 2 * edge + 1].filter(index => 
    // The faces of the graph have their windings:
    isFilled(graph, halfEdges[index].face.windings, 1)).length;
    const result = [];
    let index = 0;
    for (const [source, path] of paths.entries()) {
        // The pieces of the path's curves in their order, joined into stretches
        // on the same side, also around the end of closed paths:
        const first = index;
        while (curves[index]?.operand === 0 && curves[index].path === source) {
            index++;
        }
        const offsets = [];
        let length = 0;
        for (let i = first; i < index; i++) {
            offsets[i] = length;
            length += getCurveLength(values[i]);
        }
        const stretches = [];
        for (let i = first; i < index; i++) {
            for (const piece of pieces[i]) {
                const side = getSide(piece);
                const last = stretches.at(-1);
                if (last?.side === side) {
                    last.pieces.push(piece);
                }
                else {
                    stretches.push({ side, pieces: [piece] });
                }
            }
        }
        const last = stretches.at(-1);
        if (path.closed &&
            last &&
            stretches.length > 1 &&
            stretches[0].side === last.side) {
            stretches[0].pieces.unshift(...last.pieces);
            stretches.pop();
        }
        const isWhole = stretches.length === 1;
        for (const { side, pieces } of stretches) {
            const [{ curve, time1 }] = pieces;
            result.push({
                ...(isWhole
                    ? path
                    : {
                        segments: joinPieces(graph, pieces).segments,
                        closed: false
                    }),
                isInside: side > 0,
                source,
                offset: isWhole
                    ? 0
                    : offsets[curve] + getCurveLength(values[curve], 0, time1),
                isWhole
            });
        }
    }
    return result;
}
