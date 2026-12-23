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
import { Matrix, PatternDefinition, Point, Rectangle, Size, getCanvas } from "../internal.js";
const { abs, ceil, hypot, max, min, sqrt } = Math;
// The number of pixels along the longer side of the images, and of those for
// areas that are longer than `largeArea`. Those with lines take too long there
// to be drawn on each frame:
const pixels = 128;
const largePixels = 256;
const largeArea = 512;
// The straight pieces that each curve of a line is drawn as:
const piecesPerCurve = 16;
// The numbers that describe a source, see addSource():
const sourceLength = 16;
// How close to a source its color is taken as it is, in pixels:
const tolerance = 1e-6;
/**
 * The image of a freeform gradient, which renderers draw as they do patterns,
 * stretched smoothly over the item. It covers more than the item, so its
 * repetitions never show. See Color#_toPaint().
 *
 * @private
 */
export class FreeformImage extends PatternDefinition {
    #canvas = null;
    #size = new Size();
    #sources = [];
    // Draws the gradient for the area and returns the matrix that places the
    // image there. The box is what the spread of the points is a part of. The
    // image is kept while it stays the same, e.g. when its item moves:
    _draw(points, lines, alpha, box, area) {
        const length = max(area.width, area.height);
        const isLarge = length > largeArea && !lines.length;
        const scale = length / (isLarge ? largePixels : pixels) || 1;
        // Leave a pixel around the area, for smooth edges:
        const size = new Size(ceil(area.width / scale - tolerance) + 2, ceil(area.height / scale - tolerance) + 2);
        const matrix = new Matrix()
            .translate(area.point.subtract(scale))
            .scale(scale);
        const sources = getFreeformSources(points, lines, alpha, max(box.width, box.height) / 2 / scale, matrix.inverted());
        if (!this.#canvas ||
            !this.#size.equals(size) ||
            !isSame(this.#sources, sources)) {
            this.#size = size;
            this.#sources = sources;
            // Renderers know by the canvas that the image changed, so use a new one:
            this.#canvas = getCanvas(size);
            const ctx = this.#canvas?.getContext('2d');
            if (ctx && sources.length) {
                const image = ctx.createImageData(size.width, size.height);
                mixSources(new Float64Array(sources), image);
                ctx.putImageData(image, 0, 0);
            }
        }
        return matrix;
    }
    // @override
    _getRepeat() {
        const { width, height } = this.#size;
        return {
            bounds: new Rectangle(0, 0, width, height),
            matrix: new Matrix().scale(width, height)
        };
    }
    // @override
    _getOffsets() {
        return [new Point()];
    }
    // The image has the same pixels at every scale:
    // @override
    _getTileCanvas() {
        const canvas = this.#canvas;
        return (canvas && {
            canvas,
            bounds: this._getRepeat().bounds,
            size: this.#size
        });
    }
    // The color draws the image, and doesn't hear of its changes:
    // @override
    _addOwner() { }
}
// Points of the same place in the image differ slightly once their item moved:
function isSame(values1, values2) {
    return (values1.length === values2.length &&
        values1.every((value, i) => abs(value - values2[i]) < 1e-6));
}
// Returns the points and the pieces of the lines as a flat list of numbers, see
// addSource(), in the coordinates that the matrix leads to:
export function getFreeformSources(points, lines, alpha, maxRadius, matrix = new Matrix()) {
    const sources = [];
    const nodes = points.map(({ point, color, spread }) => {
        const { x, y } = matrix._transformPoint(point);
        // Colors that later became a gradient or pattern have no components:
        const [red = 0, green = 0, blue = 0] = color._convert('rgb');
        return [x, y, red, green, blue, color.alpha * alpha, spread * maxRadius];
    });
    for (const node of nodes) {
        addSource(sources, node, node, 1);
    }
    for (const line of lines) {
        if (line.every(index => nodes[index])) {
            const vertices = getVertices(line.map(index => nodes[index]));
            const lengths = vertices.map(([x, y], i) => {
                const [nextX, nextY] = vertices[i + 1] ?? [x, y];
                return hypot(nextX - x, nextY - y);
            });
            const length = lengths.reduce((sum, value) => sum + value, 0);
            for (let i = 0; i < vertices.length - 1; i++) {
                if (lengths[i] > 0) {
                    addSource(sources, vertices[i], vertices[i + 1], lengths[i] / length);
                }
            }
        }
    }
    return sources;
}
// Returns the ends of the pieces of the smooth curve through the nodes, a
// Catmull-Rom spline, with colors and radii that change evenly between them:
function getVertices(nodes) {
    const vertices = nodes.slice(0, 1);
    for (let i = 1; i < nodes.length; i++) {
        const node1 = nodes[i - 1];
        const node2 = nodes[i];
        const before = nodes[i - 2] ?? node1;
        const after = nodes[i + 1] ?? node2;
        for (let j = 1; j <= piecesPerCurve; j++) {
            const t = j / piecesPerCurve;
            vertices.push(node1.map((value1, k) => {
                const value2 = node2[k];
                const linear = value1 + (value2 - value1) * t;
                if (k > 1) {
                    return linear;
                }
                // The x and y of the curve:
                const slope1 = (value2 - before[k]) / 2;
                const slope2 = (after[k] - value1) / 2;
                const change = value2 - value1;
                return (linear +
                    t * (1 - t) * ((1 - t) * (slope1 - change) -
                        t * (slope2 - change)));
            }));
        }
    }
    return vertices;
}
// Adds a straight piece between two nodes, or a point if they are the same: its
// start, vector and inverse squared length, its share, the radius of the disc
// at its start with the change to its end, and the same for the color. WebGPU
// reads them in this order, see mixFreeform() in its shaders:
function addSource(sources, start, end, share) {
    const [x, y, red, green, blue, alpha, radius] = start;
    const [dx, dy, dRed, dGreen, dBlue, dAlpha, dRadius] = end.map((value, i) => value - start[i]);
    const length = dx * dx + dy * dy;
    sources.push(x, y, dx, dy, length && 1 / length, share, radius, dRadius, red, green, blue, alpha, dRed, dGreen, dBlue, dAlpha);
}
// Mixes the colors of the sources for each pixel, by the inverse square of the
// distance from their discs. Inside of discs, only these count. This creates no
// objects, as it runs for each pixel and source:
function mixSources(sources, image) {
    const { width, height, data } = image;
    for (let y = 0, offset = 0; y < height; y++) {
        for (let x = 0; x < width; x++, offset += 4) {
            let isInside = false;
            let sum = 0;
            let red = 0;
            let green = 0;
            let blue = 0;
            let alpha = 0;
            for (let i = 0; i < sources.length; i += sourceLength) {
                const px = x + 0.5 - sources[i];
                const py = y + 0.5 - sources[i + 1];
                const dx = sources[i + 2];
                const dy = sources[i + 3];
                // The spot on the piece that is nearest to the pixel:
                const t = max(0, min(1, (px * dx + py * dy) * sources[i + 4]));
                const ex = px - t * dx;
                const ey = py - t * dy;
                const squared = ex * ex + ey * ey;
                const share = sources[i + 5];
                const radius = sources[i + 6] + t * sources[i + 7];
                let weight;
                let isDisc = false;
                if (radius > 0 || squared <= tolerance * tolerance) {
                    const distance = sqrt(squared) - radius;
                    isDisc = distance <= 0 || squared <= tolerance * tolerance;
                    weight = isDisc
                        ? (tolerance - distance) * share
                        : share / (distance * distance);
                }
                else {
                    weight = share / squared;
                }
                if (isDisc && !isInside) {
                    isInside = true;
                    sum = red = green = blue = alpha = 0;
                }
                if (isDisc === isInside) {
                    sum += weight;
                    red += weight * (sources[i + 8] + t * sources[i + 12]);
                    green += weight * (sources[i + 9] + t * sources[i + 13]);
                    blue += weight * (sources[i + 10] + t * sources[i + 14]);
                    alpha += weight * (sources[i + 11] + t * sources[i + 15]);
                }
            }
            // The data is clamped and rounded as it is set:
            const factor = 255 / sum;
            data[offset] = red * factor;
            data[offset + 1] = green * factor;
            data[offset + 2] = blue * factor;
            data[offset + 3] = alpha * factor;
        }
    }
}
