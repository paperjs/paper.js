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
// The areas that strokes sweep along paths: the parts of their curves, the
// turns where curves reverse along their lines, the joins between curves and
// the caps of open paths, or the dots of paths without length. Subclasses
// sweep them with their kind of pen.
import { GEOMETRIC_EPSILON } from "../util/numerical.js";
import { Point } from "../basic/Point.js";
import { createRegion, getCurveLength, getCurvePoint, getCurveReversals, getPathSegments, getStrokeCurves } from "../values/index.js";
import { handleRatio, regularize } from "./curves.js";
export class Sweep {
    path;
    stroke;
    areas = [];
    #curves = [];
    parts = [];
    length = 0;
    constructor(path, stroke) {
        this.path = path;
        this.stroke = stroke;
    }
    // Returns the areas that the stroke sweeps along the path:
    sweep() {
        const { closed } = this.path;
        const { tolerance, cap } = this.stroke;
        const segments = this.readSegments();
        for (const curve of getStrokeCurves({ segments, closed })) {
            const length = getCurveLength(curve);
            if (length > GEOMETRIC_EPSILON) {
                const v = regularize(curve, tolerance * handleRatio);
                // The ends of the curve, and the points where a curve along a line
                // reverses along it, between straight runs:
                const points = [new Point(v[0], v[1])];
                for (const t of getCurveReversals(v, tolerance)) {
                    points.push(getCurvePoint(v, t));
                }
                points.push(new Point(v[6], v[7]));
                const ends = this.splitCurve(v, points, this.length, length);
                this.#curves.push({ curve, reverses: points.length > 2, ...ends });
                this.parts.push(...ends.parts);
            }
            this.length += length;
        }
        const curves = this.#curves;
        if (!this.length) {
            // A dot, as caps only apply to open paths:
            if (segments.length && !closed && cap !== 'butt') {
                this.addDot(new Point(segments[0][0]));
            }
        }
        else {
            for (const { parts, reverses } of curves) {
                for (const part of parts) {
                    this.addPart(part);
                }
                if (reverses) {
                    for (let i = 1, l = parts.length; i < l; i++) {
                        this.addTurn(parts[i - 1], parts[i]);
                    }
                }
            }
            this.addStops();
            for (let i = 1, l = curves.length; i <= l; i++) {
                if (i < l || closed) {
                    this.addJoin(curves[i - 1], curves[i % l]);
                }
            }
            if (!closed && curves.length) {
                const first = curves[0];
                const last = curves.at(-1);
                this.addCap(first, false, first.start.negate());
                this.addCap(last, true, last.end);
            }
        }
        return this.areas;
    }
    // @overridable
    readSegments() {
        return getPathSegments(this.path);
    }
    // @overridable
    addStops() {
        // Only pens that change along the path have stops.
    }
    addArea(segments) {
        this.areas.push(createRegion(segments));
    }
    addPolygon(points) {
        this.addArea(points.map(({ x, y }) => [x, y]));
    }
}
