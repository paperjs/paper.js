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
import { CompoundPath, Curve, CurveLocation, Formatter, GEOMETRIC_EPSILON, Group, Item, Path, Point, closePaths, compareCurves, containsPoint, createPathItem, createResult, expandStroke, findItemBoundsCollisions, findNearestCurve, getAppliedCopy, getCurveControlBoundsDistanceSquared, getCurveIntersections, getCurvePoint, getCurveValues, getCurvesIntersections, getCurvesValues, getEpsilon, getFeature, getInheritedKey, getLocalCopy, getOperands, getPathDashes, getPathValues, getRegion, getScope, getStrokeOutline, isCurveBesideLine, isPlainObject, keepInherited, offsetPathItem, outlinePathItem, placeResult, readSvgPath, registerClasses, reorientPaths, setStrokeProfileRuns, splitBoolean, strokeKeys, takeStrokeProfile, traceBoolean, tracePaths, writeSvgPath, transformItem } from "../internal.js";
const { abs, hypot, max, min } = Math;
/**
 * The PathItem class is the base for any items that describe paths and
 * offer standardized methods for drawing and path manipulation, such as
 * {@link Path} and {@link CompoundPath}.
 */
export class PathItem extends Item {
    // Scales the stroke and its dashes with the matrix that is applied to the
    // content, see Item#transform(). Non-scaling strokes keep their width:
    _scaleStroke(matrix) {
        const style = this._style;
        if (style.strokeScaling) {
            const scale = matrix._getMeanScale();
            style.strokeWidth *= scale;
            style.dashOffset *= scale;
            style.dashArray = style.dashArray.map(length => length * scale);
        }
    }
    static create(arg) {
        if (isPlainObject(arg) && arg.paths) {
            const item = createPathItem(arg);
            const { project, settings } = getScope();
            if (settings.insertItems) {
                // The item was created in the project:
                item.addTo(project);
            }
            return item;
        }
        let data;
        let segments;
        let compound = false;
        if (isPlainObject(arg)) {
            segments = arg.segments;
            data = arg.pathData;
            compound = !!arg.children;
        }
        else if (Array.isArray(arg)) {
            segments = arg;
        }
        else if (typeof arg === 'string') {
            data = arg;
        }
        if (segments) {
            const first = segments[0];
            compound = first && Array.isArray(first[0]);
        }
        else if (data) {
            // If there are multiple moveTo commands or a closePath command
            // followed by other commands, we have a CompoundPath.
            compound = ((data.match(/m/gi) ?? []).length > 1 ||
                /z\s*\S+/i.test(data));
        }
        return compound ? new CompoundPath(arg) : new Path(arg);
    }
    _asPathItem() {
        // See Item#_asPathItem()
        return this;
    }
    /**
     * Specifies whether the path as a whole is oriented clock-wise, by looking
     * at the path's area.
     * Note that self-intersecting paths and sub-paths of different orientation
     * can result in areas that cancel each other out.
     *
     * @see Path#area
     * @see CompoundPath#area
     */
    get clockwise() {
        return this.area >= 0;
    }
    set clockwise(clockwise) {
        // Only reverse the path if its orientation differs from the demanded one:
        if (this.clockwise !== !!clockwise) {
            this.reverse();
        }
    }
    /**
     * The path's geometry, formatted as SVG style path data.
     */
    get pathData() {
        return getPathData(this);
    }
    set pathData(data) {
        // First clear the previous content, then read the path data into the
        // drawing commands of the path item, see readSvgPath():
        this.clear();
        if (data) {
            readSvgPath(data, this);
        }
    }
    /**
     * Returns the geometry of the path item as a region: the plain description
     * `{ paths, fillRule }` that the functions of `paper/boolean` and
     * `paper/offset` work on, with each path as `{ segments, closed }` and
     * its segments as `[point, handleIn, handleOut]`. As with the boolean
     * operations, the path item's matrix is applied. Regions are plain values
     * that can be sent to workers, see {@link PathItem.create(region)} for the
     * way back.
     *
     * @return the region of the path item
     *
     * @example
     * import { unite } from 'paper/boolean'
     * var region = unite([path1.toRegion(), path2.toRegion()]);
     * var result = PathItem.create(region);
     */
    toRegion() {
        const matrix = this._matrix;
        return {
            paths: this._getPathValues(matrix.isIdentity() ? null : matrix),
            fillRule: this.fillRule
        };
    }
    // Returns the outline of the path item's stroke in its own coordinates, with
    // its dashes, outlined in the coordinates of `matrix` when given (see
    // Style#strokeScaling). With a stroke profile, the stroke is drawn, bound
    // and hit-tested with it:
    _getStrokeOutline(matrix) {
        const mx = matrix?._orNullIfIdentity()?._shiftless() ?? null;
        const key = getInheritedKey(strokeKeys);
        const results = (this._strokeOutlines ??= new Map());
        let cached = results.get(key);
        if (!cached ||
            (mx ? !mx.equals(cached.matrix) : cached.matrix !== null)) {
            cached = keepInherited(results, key, {
                outline: getStrokeOutline(this, mx),
                matrix: mx?.clone() ?? null
            });
        }
        return cached.outline;
    }
    // Path items with a stroke profile draw their stroke as its outline, filled
    // with the stroke color, after their effects. Compound paths draw the
    // strokes of their children as one:
    _hasEffects() {
        return (super._hasEffects() ||
            this._hasStrokeProfile() && !(this._parent instanceof CompoundPath));
    }
    _applyEffects(art, matrix) {
        let output = super._applyEffects(art, matrix);
        if (this._hasStrokeProfile()) {
            if (output) {
                const effect = getFeature('effects').Effect.get('outline');
                output = (effect?.onApply?.({
                    art: output,
                    item: this,
                    matrix
                }) || output);
            }
            else {
                // Without prior effects, reuse the path item's cached outline:
                output = expandStroke(art, matrix, this);
            }
        }
        return output;
    }
    _canComposite() {
        // A path with only a fill or a stroke can be directly blended, but if
        // it has both, it needs to be drawn into a separate canvas first.
        return !(this.hasFill() && this.hasStroke());
    }
    _contains(point) {
        // NOTE: point is reverse transformed by _matrix, so we don't need to
        // apply the matrix here.
        // Check the transformed point against the untransformed (internal)
        // handle bounds, which is the fastest rough bounding box to calculate
        // for a quick check before calculating the actual winding.
        if (point.isInside(this.getBounds({ internal: true, handle: true }))) {
            // With the lines that close open paths, as filling them does:
            const curves = [];
            for (const path of this._getPaths()) {
                const matrix = this._getChildMatrix(path);
                const segments = path._segments;
                for (const { _segment1, _segment2 } of path.curves) {
                    // Only curves at the height of the point can hold it or count:
                    if (matrix || isCurveAtHeight(_segment1, _segment2, point.y)) {
                        curves.push(getCurveValues(_segment1, _segment2, matrix));
                    }
                }
                if (!path._closed && segments.length > 1) {
                    curves.push(getCurveValues(segments.at(-1), segments[0], matrix, true));
                }
            }
            return containsPoint(curves, this.fillRule, point);
        }
        else {
            return false;
        }
    }
    /**
     * {@grouptitle Path Intersections and Locations}
     *
     * Returns all intersections between two {@link PathItem} items as an array
     * of {@link CurveLocation} objects. {@link CompoundPath} items are also
     * supported.
     *
     * The paths are intersected as they appear in the project, also if their
     * parents are transformed. Paths without a parent are taken in the
     * coordinates of the other path's parent.
     *
     * @param path the other item to find the intersections with
     * @param include a callback function that can be used to
     *     filter out undesired locations right while they are collected. When
     *     defined, it shall return {@true to include a location}.
     * @return the locations of all intersection between the
     *     paths
     * @see #getCrossings(path)
     * @example {@paperscript} // Finding the intersections between two paths
     * var path = Path.rectangle(new Point(30, 25), new Size(50, 50));
     * path.strokeColor = 'black';
     *
     * var secondPath = path.clone();
     * var intersectionGroup = new Group();
     *
     * function onFrame(event) {
     *     secondPath.rotate(1);
     *
     *     var intersections = path.getIntersections(secondPath);
     *     intersectionGroup.removeChildren();
     *
     *     for (var i = 0; i < intersections.length; i++) {
     *         var intersectionPath = Path.circle({
     *             center: intersections[i].point,
     *             radius: 4,
     *             fillColor: 'red',
     *             parent: intersectionGroup
     *         });
     *     }
     * }
     */
    getIntersections(path, include) {
        // Without a path, or with itself, return the path's self-intersections:
        return getPathIntersections(this, path, include);
    }
    /**
     * Returns all crossings between two {@link PathItem} items as an array of
     * {@link CurveLocation} objects. {@link CompoundPath} items are also
     * supported. Crossings are intersections where the paths actually are
     * crossing each other, as opposed to simply touching.
     *
     * @param path the other item to find the crossings with
     * @return the locations of all crossings between the
     *     paths
     * @see #getIntersections(path)
     */
    getCrossings(path) {
        return this.getIntersections(path, location => location.isCrossing());
    }
    /**
     * Returns the first intersection of the path item with a line, seen from the
     * line's {@link Line#point}, for example to cast a ray against it. This is
     * much faster than finding all intersections with a path along the line.
     *
     * Lines end at their second point, unless they're {@link Line#infinite}.
     * These run in both directions, and the intersection nearest to their point
     * is returned.
     *
     * @param line the line to find the first intersection with
     * @return the location of the first intersection, with its
     *     {@link CurveLocation#distance} from the line's point, or `null` if the
     *     line doesn't intersect the path item
     * @see #getIntersections(path)
     *
     * @example {@paperscript}
     * // Casting a ray from the center to the mouse
     * var path = Path.star({
     *     center: view.center,
     *     points: 7,
     *     radius1: 20,
     *     radius2: 40,
     *     strokeColor: 'black'
     * });
     * var circle = Path.circle({ radius: 4, fillColor: 'red' });
     *
     * function onMouseMove(event) {
     *     var ray = new Line({
     *         point: view.center,
     *         vector: (event.point - view.center).normalize(100)
     *     });
     *     var location = path.getFirstIntersection(ray);
     *     if (location) {
     *         circle.position = location.point;
     *     }
     * }
     */
    getFirstIntersection(line) {
        const { point, vector, infinite } = line;
        let from = point;
        let to = point.add(vector);
        if (infinite) {
            // Let the line reach beyond the path in both directions:
            const { center, width, height } = this.bounds;
            const reach = vector.normalize(point.getDistance(center) + hypot(width, height));
            from = point.subtract(reach);
            to = point.add(reach);
        }
        const { x, y } = point;
        const { x: x1, y: y1 } = from;
        const { x: x2, y: y2 } = to;
        const lineValues = [x1, y1, x1, y1, x2, y2, x2, y2];
        const matrix = this._matrix._orNullIfIdentity();
        let first = null;
        let distance = Infinity;
        for (const path of this._getPaths()) {
            const childMatrix = this._getChildMatrix(path, matrix);
            for (const curve of path.curves) {
                const { _segment1, _segment2 } = curve;
                const values = getCurveValues(_segment1, _segment2, childMatrix);
                if (!isCurveBesideLine(values, lineValues) &&
                    getCurveControlBoundsDistanceSquared(values, x, y) <=
                        distance * distance) {
                    for (const [time, , overlap] of getCurveIntersections(values, lineValues)) {
                        const other = getCurvePoint(values, time).getDistance(point);
                        if (other < distance) {
                            distance = other;
                            first = new CurveLocation(curve, time);
                            first._distance = distance;
                            first._overlap = overlap;
                        }
                    }
                }
            }
        }
        return first;
    }
    /**
     * Returns the nearest location on the path item to the specified point.
     *
     * @param point the point for which we search the nearest location
     * @return the location on the path that's the closest to
     * the specified point
     */
    getNearestLocation(point, y) {
        const target = Point.from(point, y);
        const best = {
            curve: null,
            time: 0,
            point: null,
            matrix: null,
            distance: Infinity,
            distanceSq: Infinity
        };
        for (const path of this._getPaths()) {
            findNearestCurve(path.curves, target, this._getChildMatrix(path), best);
        }
        if (!best.curve)
            return null;
        const location = new CurveLocation(best.curve, best.time, best.matrix ? null : best.point);
        location._distance = best.distance;
        return location;
    }
    /**
     * Returns the nearest point on the path item to the specified point.
     *
     * @param point the point for which we search the nearest point
     * @return the point on the path that's the closest to the specified
     * point
     *
     * @example {@paperscript height=200}
     * var star = Path.star({
     *     center: view.center,
     *     points: 10,
     *     radius1: 30,
     *     radius2: 60,
     *     strokeColor: 'black'
     * });
     *
     * var circle = Path.circle({
     *     center: view.center,
     *     radius: 3,
     *     fillColor: 'red'
     * });
     *
     * function onMouseMove(event) {
     *     // Get the nearest point from the mouse position
     *     // to the star shaped path:
     *     var nearestPoint = star.getNearestPoint(event.point);
     *
     *     // Move the red circle to the nearest point:
     *     circle.position = nearestPoint;
     * }
     */
    getNearestPoint(point, y) {
        const location = this.getNearestLocation(point, y);
        if (location) {
            // Locations are in the coordinates of their path:
            const matrix = this._getChildMatrix(location.path);
            return matrix ? location.point.transform(matrix) : location.point;
        }
        else {
            return null;
        }
    }
    /**
     * {@grouptitle Path Manipulation}
     *
     * Reverses the orientation of the path item. When called on
     * {@link CompoundPath} items, each of the nested paths is reversed. On
     * {@link Path} items, the sequence of {@link Path#segments} is reversed.
     *
     * @return this path itself, so calls can be chained
     * @chainable
     */
    reverse() {
        for (const path of this._getPaths()) {
            path.reverse();
        }
        return this;
    }
    /**
     * Flattens the curves in path items to a sequence of straight lines, by
     * subdividing them enough times until the specified maximum error is met.
     *
     * @param flatness the maximum error between the flattened
     *     lines and the original curves
     * @return this path itself, so calls can be chained
     * @chainable
     *
     * @example {@paperscript}
     * // Flattening a circle shaped path:
     *
     * // Create a circle shaped path at { x: 80, y: 50 }
     * // with a radius of 35:
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     *
     * // Select the path, so we can inspect its segments:
     * path.selected = true;
     *
     * // Create a copy of the path and move it by 150 points:
     * var copy = path.clone();
     * copy.position.x += 150;
     *
     * // Flatten the copied path, with a maximum error of 4 points:
     * copy.flatten(4);
     */
    flatten(flatness) {
        for (const path of this._getPaths()) {
            path.flatten(flatness);
        }
        return this;
    }
    /**
     * Smooths the path item without changing the amount of segments in the path
     * or moving the segments' locations, by smoothing and adjusting the angle
     * and length of the segments' handles based on the position and distance of
     * neighboring segments.
     *
     * Smoothing works both for open paths and closed paths, and can be applied
     * to the full path, as well as a sub-range of it. If a range is defined
     * using the `options.from` and `options.to` properties, only the curve
     * handles inside that range are touched. If one or both limits of the range
     * are specified in negative indices, the indices are wrapped around the end
     * of the curve. That way, a smoothing range in a close path can even wrap
     * around the connection between the last and the first segment.
     *
     * Four different smoothing methods are available:
     *
     * - `'continuous'` smooths the path item by adjusting its curve handles so
     *     that the first and second derivatives of all involved curves are
     *     continuous across their boundaries.
     *
     *     This method tends to result in the smoothest results, but does not
     *     allow for further parametrization of the handles.
     *
     * - `'asymmetric'` is based on the same principle as `'continuous'` but
     *     uses different factors so that the result is asymmetric. This used to
     *     be the only method available until v0.10.0, and is currently still
     *     the default when no method is specified, for reasons of backward
     *     compatibility. It will eventually be removed.
     *
     * - `'catmull-rom'` uses the Catmull-Rom spline to smooth the segment.
     *
     *     The optionally passed factor controls the knot parametrization of the
     *     algorithm:
     *
     *     - `0.0`: the standard, uniform Catmull-Rom spline
     *     - `0.5`: the centripetal Catmull-Rom spline, guaranteeing no
     *         self-intersections
     *     - `1.0`: the chordal Catmull-Rom spline
     *
     * - `'geometric'` use a simple heuristic and empiric geometric method to
     *     smooth the segment's handles. The handles were weighted, meaning that
     *     big differences in distances between the segments will lead to
     *     probably undesired results.
     *
     *     The optionally passed factor defines the tension parameter (`0...1`),
     *     controlling the amount of smoothing as a factor by which to scale
     *     each handle.
     *
     * @option [options.type='asymmetric'] {String} the type of smoothing
     *     method: {@values 'continuous', 'asymmetric', 'catmull-rom',
     *     'geometric'}
     * @option options.factor {Number} the factor parameterizing the smoothing
     *     method — default: `0.5` for `'catmull-rom'`, `0.4` for `'geometric'`
     * @option options.from {Number|Segment|Curve} the segment or curve at which
     *     to start smoothing, if not the full path shall be smoothed
     *     (inclusive). This can either be a segment index, or a segment or
     *     curve object that is part of the path. If the passed number is
     *     negative, the index is wrapped around the end of the path.
     * @option options.to {Number|Segment|Curve} the segment or curve to which
     *     the handles of the path shall be processed (inclusive). This can
     *     either be a segment index, or a segment or curve object that is part
     *     of the path. If the passed number is negative, the index is wrapped
     *     around the end of the path.
     *
     * @param options the smoothing options
     * @see Segment#smooth([options])
     * @return this path itself, so calls can be chained
     * @chainable
     *
     * @example {@paperscript}
     * // Smoothing a closed shape:
     *
     * // Create a rectangular path with its top-left point at
     * // {x: 30, y: 25} and a size of {width: 50, height: 50}:
     * var path = Path.rectangle({
     *     point: [30, 25],
     *     size: [50, 50],
     *     strokeColor: 'black',
     * });
     *
     * // Select the path, so we can see its handles:
     * path.fullySelected = true;
     *
     * // Create a copy of the path and move it 100 to the right:
     * var copy = path.clone();
     * copy.position.x += 100;
     *
     * // Smooth the segments of the copy:
     * copy.smooth({ type: 'continuous' });
     *
     * @example {@paperscript height=220}
     * var path = new Path();
     * path.strokeColor = 'black';
     *
     * path.add(new Point(30, 50));
     *
     * var y = 5;
     * var x = 3;
     *
     * for (var i = 0; i < 28; i++) {
     *     y *= -1.1;
     *     x *= 1.1;
     *     path.lineBy(x, y);
     * }
     *
     * // Create a copy of the path and move it 100 down:
     * var copy = path.clone();
     * copy.position.y += 120;
     *
     * // Select the path, so we can see its handles:
     * copy.fullySelected = true;
     *
     * // Smooth the path using centripetal Catmull-Rom splines:
     * copy.smooth({ type: 'catmull-rom', factor: 0.5 });
     *
     * @example {@paperscript height=110}
     * // Smoothing ranges of paths, using segments, curves or indices:
     *
     * // Create 5 rectangles, next to each other:
     * var paths = [];
     * for (var i = 0; i < 5; i++) {
     *     paths.push(Path.rectangle({
     *         point: [30 + i * 100, 30],
     *         size: [50, 50],
     *         fullySelected: true
     *     }));
     * }
     * // Smooth a range, using segments:
     * paths[1].smooth({
     *     type: 'continuous',
     *     from: paths[1].segments[0],
     *     to: paths[1].segments[2]
     * });
     *
     * // Smooth a range, using curves:
     * paths[2].smooth({
     *     type: 'continuous',
     *     from: paths[2].curves[0],
     *     to: paths[2].curves[1]
     * });
     *
     * // Smooth a range, using indices:
     * paths[3].smooth({ type: 'continuous', from: 0, to: 2 });
     *
     * // Smooth a range, using negative indices:
     * paths[4].smooth({ type: 'continuous', from: -1, to: 1 });
     */
    smooth(options) {
        for (const path of this._getPaths()) {
            path.smooth(options);
        }
        return this;
    }
    /**
     * Fits a sequence of as few curves as possible through the path's anchor
     * points, ignoring the path item's curve-handles, with an allowed maximum
     * error. When called on {@link CompoundPath} items, each of the nested
     * paths is simplified. On {@link Path} items, the {@link Path#segments}
     * array is processed and replaced by the resulting sequence of fitted
     * curves.
     *
     * This method can be used to process and simplify the point data received
     * from a mouse or touch device.
     *
     * With `options.from` and `options.to`, only the segments in that range
     * are replaced. The fitted curves join the curves outside of the range
     * tangentially where these have handles.
     *
     * @option [options.tolerance=2.5] {Number} the allowed maximum error when
     *     fitting the curves through the segment points
     * @option options.from {Number|Segment|Curve} the segment or curve at which
     *     to start simplifying, if not the full path shall be simplified
     *     (inclusive). This can either be a segment index, or a segment or
     *     curve object that is part of the path. If the passed number is
     *     negative, the index is wrapped around the end of the path.
     * @option options.to {Number|Segment|Curve} the segment or curve up to
     *     which to simplify (inclusive). This can either be a segment index,
     *     or a segment or curve object that is part of the path. If the passed
     *     number is negative, the index is wrapped around the end of the path.
     *
     * @param options the simplification options, or the
     *     tolerance as a number
     * @return {@true if the method was capable of fitting curves
     *     through the path's segment points}
     *
     * @example {@paperscript height=300}
     * // Click and drag below to draw a line. When you release the mouse,
     * // the path is made smooth using path.simplify():
     *
     * var path;
     * function onMouseDown(event) {
     *     // If we already made a path before, deselect it:
     *     if (path) {
     *         path.selected = false;
     *     }
     *
     *     // Create a new path and add the position of the mouse
     *     // as its first segment. Select it, so we can see the
     *     // segment points:
     *     path = new Path({
     *         segments: [event.point],
     *         strokeColor: 'black',
     *         selected: true
     *     });
     * }
     *
     * function onMouseDrag(event) {
     *     // On every drag event, add a segment to the path
     *     // at the position of the mouse:
     *     path.add(event.point);
     * }
     *
     * function onMouseUp(event) {
     *     // When the mouse is released, simplify the path:
     *     path.simplify();
     *     path.selected = true;
     * }
     */
    simplify(options) {
        let result = false;
        for (const path of this._getPaths()) {
            result = path.simplify(options) || result;
        }
        return result;
    }
    /**
     * Compares the geometry of two paths to see if they describe the same
     * shape, detecting cases where paths start in different segments or even
     * use different amounts of curves to describe the same shape, as long as
     * their orientation is the same, and their segments and handles really
     * result in the same visual appearance of curves.
     *
     * @param path the path to compare this path's geometry with
     * @return {@true if two paths describe the same shape}
     */
    compare(path) {
        if (path) {
            const paths1 = this._getPaths();
            const paths2 = path._getPaths();
            const overlaps = findItemBoundsCollisions(paths1, paths2, GEOMETRIC_EPSILON);
            const matched = new Set();
            // Each path in paths1 needs to match one in paths2, and each path in
            // paths2 needs to be matched at least once:
            return (paths1.every((path1, i) => {
                const index = overlaps[i]?.find(j => compareCurves(getCurvesValues(path1.curves, this._getChildMatrix(path1)), getCurvesValues(paths2[j].curves, path._getChildMatrix(paths2[j]))));
                if (index !== undefined) {
                    matched.add(index);
                }
                return index !== undefined;
            }) &&
                matched.size === paths2.length);
        }
        return false;
    }
    /**
     * Adds a straight curve to the path, from the last segment in the path
     * to the specified point.
     *
     * @param point the destination point of the newly added straight
     *     curve
     * @return this path itself, so calls can be chained
     * @chainable
     */
    lineTo(point, y) {
        getCurrentPath(this).lineTo(point, y);
        return this;
    }
    arcTo(...args) {
        // The arguments fit one of the forms, which TypeScript can't pick:
        getCurrentPath(this).arcTo(...args);
        return this;
    }
    /**
     * Adds an arc that sweeps the specified angle around the specified
     * `center` point, from the position of the last segment in the path, by
     * adding one or more segments to the path. Positive angles draw the arc in
     * clockwise direction, negative ones in anticlockwise direction.
     *
     * @param center the center of the arc
     * @param angle the angle in degrees that the arc sweeps over
     * @return this path itself, so calls can be chained
     * @chainable
     *
     * @example {@paperscript}
     * var path = new Path();
     * path.strokeColor = 'black';
     * path.add(new Point(30, 75));
     * path.lineTo(new Point(80, 75));
     *
     * // Draw a half circle around (105, 75) and continue on the other side:
     * path.arcAround(new Point(105, 75), 180);
     * path.lineTo(new Point(180, 75));
     *
     * // Draw a full circle around (230, 75):
     * var circle = new Path();
     * circle.strokeColor = 'red';
     * circle.add(new Point(250, 75));
     * circle.arcAround(new Point(230, 75), 360);
     */
    arcAround(center, angle) {
        getCurrentPath(this).arcAround(center, angle);
        return this;
    }
    /**
     * Adds an arc from the position of the last segment in the path to the
     * specified point, by adding one or more segments to the path. The arc
     * continues in the direction in which the path ends, without a corner.
     *
     * @param to the point where the arc should end
     * @return this path itself, so calls can be chained
     * @chainable
     *
     * @example {@paperscript}
     * var path = new Path();
     * path.strokeColor = 'black';
     * path.add(new Point(30, 125));
     * path.lineTo(new Point(80, 125));
     *
     * // Each arc continues smoothly from where the path ends:
     * path.arcTowards(new Point(130, 75));
     * path.arcTowards(new Point(230, 75));
     * path.lineTo(new Point(230, 125));
     *
     * @example {@paperscript height=300}
     * // Interactive example. Click and drag in the view below:
     * var myPath;
     *
     * // The mouse has to move at least 20 points before
     * // the next mouse drag event is fired:
     * tool.minDistance = 20;
     *
     * // When the user clicks, create a new path that starts
     * // with a horizontal line ending at the mouse position:
     * function onMouseDown(event) {
     *     myPath = new Path();
     *     myPath.strokeColor = 'black';
     *     myPath.add(event.point - [20, 0], event.point);
     * }
     *
     * // On each mouse drag event, continue the path smoothly
     * // with an arc to the current position of the mouse:
     * function onMouseDrag(event) {
     *     myPath.arcTowards(event.point);
     * }
     */
    arcTowards(to, y) {
        getCurrentPath(this).arcTowards(to, y);
        return this;
    }
    /**
     * Adds a curve from the last segment in the path through the specified
     * `through` point, to the specified destination point by adding one segment
     * to the path.
     *
     * @param through the point through which the curve should pass
     * @param to the destination point of the newly added curve
     * @param time the curve-time parameter at which the
     *     `through` point is to be located
     * @return this path itself, so calls can be chained
     * @chainable
     *
     * @example {@paperscript height=300}
     * // Interactive example. Move your mouse around the view below:
     *
     * var myPath;
     * function onMouseMove(event) {
     *     // If we created a path before, remove it:
     *     if (myPath) {
     *         myPath.remove();
     *     }
     *
     *     // Create a new path and add a segment point to it
     *     // at {x: 150, y: 150):
     *     myPath = new Path();
     *     myPath.add(new Point(150, 150));
     *
     *     // Draw a curve through the position of the mouse to 'toPoint'
     *     var toPoint = new Point(350, 150);
     *     myPath.curveTo(event.point, toPoint);
     *
     *     // Select the path, so we can see its segments:
     *     myPath.selected = true;
     * }
     */
    curveTo(through, to, time) {
        getCurrentPath(this).curveTo(through, to, time);
        return this;
    }
    cubicCurveTo(...args) {
        getCurrentPath(this).cubicCurveTo(...args);
        return this;
    }
    quadraticCurveTo(...args) {
        getCurrentPath(this).quadraticCurveTo(...args);
        return this;
    }
    /**
     * Closes the path. When closed, Paper.js connects the first and last
     * segment of the path with an additional curve. The difference to setting
     * {@link Path#closed} to `true` is that this will also merge the first
     * segment with the last if they lie in the same location.
     *
     * @param [tolerance=0] the tolerance with which to decide if the first
     *     and last segments are to be considered the same location
     * @see Path#closed
     * @return this path itself, so calls can be chained
     * @chainable
     */
    closePath(tolerance) {
        getCurrentPath(this).closePath(tolerance);
        return this;
    }
    /**
     * Adds a straight curve to the path, from the last segment in the path
     * to the `point` vector specified relatively to it.
     *
     * @param point the vector describing the destination of the newly
     *     added straight curve
     * @return this path itself, so calls can be chained
     * @chainable
     *
     * @example {@paperscript}
     * var path = new Path();
     * path.strokeColor = 'black';
     *
     * // Add a segment at {x: 25, y: 25}
     * path.add(new Point(25, 25));
     *
     * // Add a segment relative to the last segment of the path.
     * // 50 in x direction and 0 in y direction, becomes {x: 75, y: 25}
     * path.lineBy(50, 0);
     *
     * // 0 in x direction and 50 in y direction, becomes {x: 75, y: 75}
     * path.lineBy(0, 50);
     *
     * @example {@paperscript height=300}
     * // Drawing a spiral using lineBy:
     * var path = new Path();
     * path.strokeColor = 'black';
     *
     * // Add the first segment at {x: 50, y: 50}
     * path.add(view.center);
     *
     * // Loop 500 times:
     * for (var i = 0; i < 500; i++) {
     *     // Create a vector with an ever increasing length
     *     // and an angle in increments of 45 degrees
     *     var vector = new Point({
     *         angle: i * 45,
     *         length: i / 2
     *     });
     *     // Add the vector relatively to the last segment point:
     *     path.lineBy(vector);
     * }
     *
     * // Smooth the handles of the path:
     * path.smooth();
     *
     * // Uncomment the following line and click on 'run' to see
     * // the construction of the path:
     * // path.selected = true;
     */
    lineBy(point, y) {
        const current = getCurrentSegment(this)._point;
        this.lineTo(current.add(Point.from(point, y)));
        return this;
    }
    arcBy(...args) {
        const [point, direction = true] = args;
        const current = getCurrentSegment(this)._point;
        const to = current.add(point);
        // The second argument is clockwise, or a point:
        if (typeof direction === 'boolean') {
            this.arcTo(to, direction);
        }
        else {
            this.arcTo(to, current.add(direction));
        }
        return this;
    }
    /**
     * Adds a curve from the last segment in the path through the specified
     * `through` vector, to the specified `to` vector, all specified relatively
     * to it by these given vectors, by adding one segment to the path.
     *
     * @param through the vector through which the curve should pass
     * @param to the destination vector of the newly added curve
     * @param time the curve-time parameter at which the
     *     `through` point is to be located
     * @return this path itself, so calls can be chained
     * @chainable
     */
    curveBy(through, to, time) {
        const current = getCurrentSegment(this)._point;
        this.curveTo(current.add(through), current.add(to), time);
        return this;
    }
    cubicCurveBy(...args) {
        const current = getCurrentSegment(this)._point;
        const [handle1, handle2, to] = getCommandPoints(args, 3);
        this.cubicCurveTo(current.add(handle1), current.add(handle2), current.add(to));
        return this;
    }
    quadraticCurveBy(...args) {
        const current = getCurrentSegment(this)._point;
        const [handle, to] = getCommandPoints(args, 2);
        this.quadraticCurveTo(current.add(handle), current.add(to));
        return this;
    }
    // Returns the matrix that brings the path from _getPaths() into the
    // coordinates of this item, appended to the given one if any, or null if
    // there is nothing to transform. Only the children of compound paths that
    // don't apply their matrix have one:
    _getChildMatrix(path, matrix = null) {
        if (this._children && !path._applyMatrix) {
            const childMatrix = path._matrix;
            return (matrix?.appended(childMatrix) ?? childMatrix)._orNullIfIdentity();
        }
        else {
            return matrix;
        }
    }
    // Returns the paths of the item as values, as _drawGeometry() draws them,
    // also through the matrices that the children of compound paths keep. See
    // strokeItem():
    _getPathValues(matrix) {
        return this._getPaths().map(path => getPathValues(path, this._getChildMatrix(path, matrix)));
    }
    // Returns the graph of a boolean operation, to check its planarity in the
    // tests:
    static _createGraph(path1, path2) {
        const { createGraph } = getFeature('boolean');
        return createGraph(getOperands(path1, path2).map(getRegion));
    }
    /**
     * {@grouptitle Boolean Path Operations}
     *
     * Unites the geometry of the specified path with this path's geometry
     * and returns the result as a new path item. With an array of paths,
     * the result covers the areas inside any of them or this path. Each
     * path keeps its own fill rule.
     *
     * As in all boolean operations, the paths are combined as they appear in
     * the project, also if their parents are transformed, and the result is in
     * the coordinates of this path's parent. Paths without a parent are taken
     * in the coordinates of the first path that has one.
     *
     * @option [options.insert=settings.insertItems] {Boolean} whether the
     *     resulting item should be inserted into the scene graph. It is placed
     *     in the parent of this path, right above the topmost of the involved
     *     paths in that parent, and below any items further up. If this path
     *     has no parent, the result isn't inserted either. Use
     *     {@link Item#bringToFront()} to move it to the top
     *
     * @param path the path or paths to unite with
     * @param options the boolean operation options
     * @return the resulting path item
     *
     * @example {@paperscript}
     * var result = Path.regularPolygon([50, 50], 3, 40)
     *     .unite(Path.circle([50, 50], 25));
     * result.fillColor = 'red';
     *
     * @example {@paperscript}
     * // Uniting many paths at once:
     * var circles = [];
     * for (var i = 0; i < 6; i++) {
     *     circles.push(Path.circle([30 + i * 20, 50], 20));
     * }
     * var result = circles[0].unite(circles.slice(1));
     * result.fillColor = 'red';
     *
     * @example {@paperscript}
     * // Chaining operations: As the united path isn't inserted, neither is the
     * // final result, until we add it to the layer:
     * var circle1 = Path.circle([40, 50], 25);
     * var circle2 = Path.circle([70, 50], 25);
     * var hole = Path.circle([55, 50], 10);
     * var result = circle1.unite(circle2, { insert: false }).subtract(hole);
     * result.fillColor = 'red';
     * project.activeLayer.addChild(result);
     */
    unite(path, options) {
        return traceBoolean(this, path, 'unite', options);
    }
    /**
     * Intersects the geometry of the specified path with this path's
     * geometry and returns the result as a new path item. With an array of
     * paths, the result covers the areas inside all of them and this path.
     * Each path keeps its own fill rule.
     *
     * @option [options.insert=settings.insertItems] {Boolean} whether the
     *     resulting item should be inserted into the scene graph. It is placed
     *     in the parent of this path, right above the topmost of the involved
     *     paths in that parent, and below any items further up. If this path
     *     has no parent, the result isn't inserted either. Use
     *     {@link Item#bringToFront()} to move it to the top
     * @option [options.trace=true] {Boolean} whether the tracing method is
     *     used, treating all paths as areas when determining which parts
     *     of the paths are to be kept in the result, or whether the first
     *     path is only to be split at intersections, keeping the parts of
     *     the curves that intersect with the areas of all other paths.
     *
     * @param path the path or paths to intersect
     *     with
     * @param options the boolean operation options
     * @return the resulting path item
     *
     * @example {@paperscript}
     * var result = Path.regularPolygon([50, 50], 3, 40)
     *     .intersect(Path.circle([50, 50], 25));
     * result.fillColor = 'red';
     */
    intersect(path, options) {
        return traceBoolean(this, path, 'intersect', options);
    }
    /**
     * Subtracts the geometry of the specified path from this path's
     * geometry and returns the result as a new path item. With an array of
     * paths, the result covers the areas inside this path and outside all
     * of them. Each path keeps its own fill rule.
     *
     * @option [options.insert=settings.insertItems] {Boolean} whether the
     *     resulting item should be inserted into the scene graph. It is placed
     *     in the parent of this path, right above the topmost of the involved
     *     paths in that parent, and below any items further up. If this path
     *     has no parent, the result isn't inserted either. Use
     *     {@link Item#bringToFront()} to move it to the top
     * @option [options.trace=true] {Boolean} whether the tracing method is
     *     used, treating all paths as areas when determining which parts
     *     of the paths are to be kept in the result, or whether the first
     *     path is only to be split at intersections, removing the parts of
     *     the curves that intersect with the area of any other path.
     *
     * @param path the path or paths to subtract
     * @param options the boolean operation options
     * @return the resulting path item
     *
     * @example {@paperscript}
     * var result = Path.regularPolygon([50, 50], 3, 40)
     *     .subtract(Path.circle([50, 50], 25));
     * result.fillColor = 'red';
     */
    subtract(path, options) {
        return traceBoolean(this, path, 'subtract', options);
    }
    /**
     * Excludes the intersection of the geometry of the specified path with
     * this path's geometry and returns the result as a new path item. With
     * an array of paths, the result covers the areas inside an odd number
     * of the paths, this one included. Each path keeps its own fill rule.
     *
     * @option [options.insert=settings.insertItems] {Boolean} whether the
     *     resulting item should be inserted into the scene graph. It is placed
     *     in the parent of this path, right above the topmost of the involved
     *     paths in that parent, and below any items further up. If this path
     *     has no parent, the result isn't inserted either. Use
     *     {@link Item#bringToFront()} to move it to the top
     *
     * @param path the path or paths to exclude the
     *     intersection of
     * @param options the boolean operation options
     * @return the resulting path item
     *
     * @example {@paperscript}
     * var result = Path.regularPolygon([50, 50], 3, 40)
     *     .exclude(Path.circle([50, 50], 25));
     * result.fillColor = 'red';
     */
    exclude(path, options) {
        return traceBoolean(this, path, 'exclude', options);
    }
    /**
     * Splits the geometry of this path along the geometry of the specified
     * path and returns the result as a new path item: the parts of this path
     * outside and inside the other one, as {@link #subtract(path)} and
     * {@link #intersect(path)} return them.
     *
     * @option [options.insert=settings.insertItems] {Boolean} whether the
     *     resulting item should be inserted into the scene graph. It is placed
     *     in the parent of this path, right above the topmost of the involved
     *     paths in that parent, and below any items further up. If this path
     *     has no parent, the result isn't inserted either. Use
     *     {@link Item#bringToFront()} to move it to the top
     * @option [options.trace=true] {Boolean} whether the tracing method is
     *     used, treating both paths as areas when determining which parts
     *     of the paths are to be kept in the result, or whether the first
     *     path is only to be split at intersections.
     *
     * @param path the path to divide by
     * @param options the boolean operation options
     * @return the resulting path item
     */
    divide(path, options) {
        return options && (options.trace === false || options.stroke)
            ? splitBoolean(this, path, 'divide', options)
            : createResult([this.subtract(path, options), this.intersect(path, options)], { simplify: true }, this, path, options);
    }
    /**
     * Resolves all crossings of a path item by splitting the path or
     * compound-path in each self-intersection and tracing the result.
     * It traces the area that the path item fills, so open paths come out
     * closed. If possible, the existing path / compound-path is modified if the
     * amount of resulting paths allows so, otherwise a new path /
     * compound-path is created, replacing the current one.
     *
     * @return the resulting path item
     */
    resolveCrossings() {
        // Trace the outline of the area that the path item fills
        // according to its fill rule, without the curves inside it:
        const paths = tracePaths([closePaths(this.clone(false))], inside => inside);
        // Determine how to return the paths: First try to recycle the
        // current path / compound-path, if the amount of paths does not
        // require a conversion.
        const { length } = paths;
        if (length > 1 && this instanceof CompoundPath) {
            this.children = paths;
            return this;
        }
        else if (length === 1 && this instanceof Path) {
            // With the stroke profile as traced, by its offsets:
            const { entries } = takeStrokeProfile(paths[0]);
            this.closed = true;
            this.segments = paths[0].removeSegments();
            this.strokeProfile = entries;
            return this;
        }
        else {
            // Create a new compound-path, see if we can reduce it, and replace
            // this item with it:
            const compoundPath = new CompoundPath(Item.NO_INSERT);
            compoundPath.addChildren(paths);
            const item = compoundPath.reduce();
            item.copyAttributes(this);
            this.replaceWith(item);
            return item;
        }
    }
    /**
     * Fixes the orientation of the sub-paths of a compound-path, by
     * reorienting them so that they are of different winding direction than
     * their containing paths, except for disjoint sub-paths, i.e. islands,
     * which are oriented so that they have the same winding direction as the
     * biggest path. Sub-paths that touch or cross each other are replaced by
     * the outlines of the area that they fill.
     *
     * @option [options.fillRule=item.fillRule] {String} the fill rule that
     *     decides the area the sub-paths fill: with `'nonzero'`, sub-paths
     *     that do not add to the area are discarded
     *     {@values 'nonzero', 'evenodd'}
     * @option options.clockwise {Boolean} if provided, the orientation of the
     *     root paths, otherwise the orientation of the largest root child is
     *     used
     *
     * @param [options] the options of the reorientation
     * @return a reference to the item itself, reoriented
     */
    reorient({ fillRule = this.fillRule, clockwise } = {}) {
        const children = this._children;
        if (children?.length) {
            this.children = reorientPaths(this.removeChildren(), fillRule, clockwise);
        }
        else if (clockwise !== undefined) {
            this.clockwise = clockwise;
        }
        return this;
    }
    /**
     * {@grouptitle Offsetting and Outlining}
     *
     * Offsets the path item by the given distance and returns the result
     * as a new path item. Closed paths and compound paths grow by positive
     * distances and shrink by negative ones, open paths are offset along
     * their normals for positive distances, and against them for negative
     * ones. As with the boolean operations, the path item's matrix is
     * applied first.
     *
     * @option [options.join='miter'] {String} the shape of the corners
     *     that the offset adds where the path turns away from it:
     *     {@values 'miter', 'round', 'bevel'}
     * @option [options.miterLimit=10] {Number} the limit of miter corners,
     *     see {@link Style#miterLimit}
     * @option [options.insert=settings.insertItems] {Boolean} whether the
     *     resulting item should be inserted into the scene graph, right above
     *     this path
     *
     * @param distance the distance to offset the path item by
     * @param options the offset options
     * @return the resulting path item
     *
     * @example {@paperscript}
     * var path = Path.star([50, 50], 5, 20, 40);
     * path.strokeColor = 'black';
     * var result = path.offset(10, { join: 'round' });
     * result.strokeColor = 'red';
     */
    offset(distance, options) {
        return offsetPathItem(this, distance, options);
    }
    /**
     * Outlines the stroke of the path item, and returns the area that it
     * covers as a new path item, filled with the stroke's color. As with
     * the boolean operations, the path item's matrix is applied first.
     * Dashed strokes are outlined as their dashes, each with the stroke's
     * caps, as the canvas draws them, see {@link #dash(options)}.
     *
     * Paths with a {@link Path#strokeProfile} are outlined as the area
     * that its pens sweep. Their round joins and caps are the pens
     * themselves, and their other joins and caps connect the points where
     * the pens touch the sides of the stroke. Steps in the profile end
     * the parts of the stroke straight across, as butt caps do.
     *
     * @option [options.width=this.strokeWidth] {Number} the width of the
     *     stroke
     * @option [options.join=this.strokeJoin] {String} the shape of the
     *     stroke's corners: {@values 'miter', 'round', 'bevel'}
     * @option [options.cap=this.strokeCap] {String} the shape of the
     *     stroke's ends: {@values 'round', 'square', 'butt'}
     * @option [options.miterLimit=this.miterLimit] {Number} the limit of
     *     miter corners, see {@link Style#miterLimit}
     * @option [options.dashArray=this.dashArray] {Number[]} the lengths of
     *     the stroke's dashes and gaps
     * @option [options.dashOffset=this.dashOffset] {Number} the offset of
     *     the dashes
     * @option [options.dashAlignment=this.dashAlignment] {String} how the
     *     dashes sit along the stroke: {@values 'exact', 'corners'}
     * @option [options.insert=settings.insertItems] {Boolean} whether the
     *     resulting item should be inserted into the scene graph, right above
     *     this path
     *
     * @param options the outline options
     * @return the resulting path item
     *
     * @example {@paperscript}
     * var path = Path.arc([20, 70], [50, 20], [80, 70]);
     * path.strokeColor = 'black';
     * path.strokeWidth = 20;
     * path.strokeCap = 'round';
     * var result = path.outline();
     * result.strokeColor = 'red';
     * result.strokeWidth = 1;
     * path.remove();
     */
    outline(options) {
        return outlinePathItem(this, options);
    }
    /**
     * Cuts the stroke of the path item into its dashes, as the canvas draws
     * them with the {@link Style#dashArray}, {@link Style#dashOffset} and
     * {@link Style#dashAlignment} of the path item or those of the options, and
     * returns them as a new group of open paths with the path item's style,
     * without its dash pattern. The pattern starts over on each path of a
     * compound path, a dash that runs through the start of a closed path is
     * one dash, as the canvas joins it there, and the dashes keep the parts
     * of the paths' stroke profiles. As with
     * the boolean operations, the path item's matrix is applied first.
     *
     * @option [options.dashArray=this.dashArray] {Number[]} the lengths of
     *     the dashes and the gaps between them
     * @option [options.dashOffset=this.dashOffset] {Number} the offset
     *     into the pattern at which the dashes start
     * @option [options.dashAlignment=this.dashAlignment] {String} how the
     *     dashes sit along the stroke: {@values 'exact', 'corners'}
     * @option [options.insert=settings.insertItems] {Boolean} whether the
     *     resulting group should be inserted into the scene graph, right above
     *     this path item
     *
     * @param options the dash options
     * @return the dashes, as a new group of paths
     *
     * @example {@paperscript}
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 35,
     *     strokeColor: 'black',
     *     strokeWidth: 4,
     *     dashArray: [12, 6]
     * });
     * // Turn every other dash red:
     * var dashes = path.dash();
     * dashes.children.forEach(function(dash, i) {
     *     if (i % 2)
     *         dash.strokeColor = 'red';
     * });
     * path.remove();
     */
    dash(options) {
        // As in outline(), dashes that scale are cut in the item's own
        // coordinates, and the group keeps the item's matrix, as the item does:
        const isScaling = this.strokeScaling;
        const path = isScaling ? getLocalCopy(this) : getAppliedCopy(this);
        const result = placeResult(this, new Group({
            children: getDashes(path._getPaths(), options?.dashArray ?? this.dashArray, options?.dashOffset ?? this.dashOffset, options?.dashAlignment ?? this.dashAlignment),
            insert: false
        }), options);
        result.dashArray = [];
        if (isScaling) {
            transformItem(result, this._matrix);
        }
        return result;
    }
    static {
        registerClasses({ PathItem: this });
        Object.assign(this.prototype, {
            _selectBounds: false,
            _canScaleStroke: true
        });
    }
}
// Returns the path data of the item's paths, at the precision that SVG export
// writes it with:
export function getPathData(item, precision) {
    const formatter = new Formatter(precision);
    const paths = item._getPaths();
    return paths
        .map(path => {
        const { _segments: segments, _closed: closed } = path;
        const matrix = item._getChildMatrix(path);
        return writeSvgPath(segments.length, closed, (index, coordinates) => segments[index]._getCoordinates(matrix, coordinates), formatter);
    })
        .join('');
}
// Interpolates the parts of path items, the segments of paths or the children
// of compound paths, after adding or removing parts of the item to match the
// number of the others':
export function interpolateParts(from, to, factor, [parts, partsFrom, partsTo], add, remove) {
    if (!partsFrom || !partsTo || partsFrom.length !== partsTo.length) {
        throw new Error(`Invalid operands in interpolate() call: '${from}', '${to}'.`);
    }
    const { length } = partsTo;
    if (parts.length > length) {
        remove(length);
    }
    while (parts.length < length) {
        add();
    }
    for (let i = 0; i < length; i++) {
        parts[i].interpolate(partsFrom[i], partsTo[i], factor);
    }
}
// Returns the dashes of the paths as open paths, see getPathDashes(), or the
// paths themselves if the pattern leaves them as they are. The dashes keep
// the parts of the stroke profiles of their paths:
function getDashes(paths, dashArray, dashOffset, dashAlignment) {
    return paths.flatMap(path => {
        const dashes = getPathDashes(getPathValues(path), dashArray, dashOffset, dashAlignment);
        if (!dashes)
            return path;
        const profile = path._strokeProfile && takeStrokeProfile(path);
        return dashes.map(({ path: { segments }, from, to }) => {
            const dash = new Path({ segments, insert: false });
            if (profile) {
                setStrokeProfileRuns(dash, [
                    { part: profile, start: from, length: to - from }
                ]);
            }
            return dash;
        });
    });
}
// Returns the intersections of the two path items, or the self-intersections
// of the first one. Hit-testing overrides the second item's matrix with
// `matrix`, and stops at the first intersection with `returnFirst`:
export function getPathIntersections(path1, path2, include, matrix, returnFirst) {
    const self = !path2 || path1 === path2;
    const matrix1 = path1._matrix._orNullIfIdentity();
    const matrix2 = self
        ? matrix1
        : (matrix ?? path2._getMatrixIn(path1))._orNullIfIdentity();
    if (!self) {
        // First check the bounds of the two paths. If they don't intersect,
        // we don't need to iterate through their curves. Bounds that only
        // touch need a tolerance, also at large coordinates:
        const bounds1 = path1.getBounds(matrix1);
        const bounds2 = path2.getBounds(matrix2);
        const epsilon = getEpsilon(max(abs(bounds1.left), abs(bounds1.right), abs(bounds1.top), abs(bounds1.bottom), abs(bounds2.left), abs(bounds2.right), abs(bounds2.top), abs(bounds2.bottom)));
        if (!bounds1.intersects(bounds2, epsilon))
            return [];
    }
    return getCurvesIntersections(path1.curves, getItemCurveValues(path1, matrix1), self ? null : path2.curves, self ? null : getItemCurveValues(path2, matrix2), include, returnFirst);
}
// Checks whether the control points of the curve between two segments reach the
// height, with the same calculation as in getCurveValues(), but without
// creating the values:
function isCurveAtHeight(segment1, segment2, y) {
    const y0 = segment1._point._y;
    const y1 = y0 + segment1._handleOut._y;
    const y3 = segment2._point._y;
    const y2 = y3 + segment2._handleIn._y;
    return y >= min(y0, y1, y2, y3) && y <= max(y0, y1, y2, y3);
}
// Returns the values of the item's curves, in the order of PathItem#curves:
function getItemCurveValues(item, matrix) {
    const values = [];
    for (const path of item._getPaths()) {
        getCurvesValues(path.curves, item._getChildMatrix(path, matrix), values);
    }
    return values;
}
// Returns the current path, which needs a moveTo() command first:
export function getCurrentPath(item) {
    const path = item._children ? item._children.at(-1) : item;
    if (!path) {
        throw new Error('Unable to draw without a moveTo() command first.');
    }
    return path;
}
// Returns the current segment, which needs a moveTo() command first:
export function getCurrentSegment(item) {
    const segment = getCurrentPath(item)._segments.at(-1);
    if (!segment) {
        throw new Error('Unable to draw without a moveTo() command first.');
    }
    return segment;
}
// Returns the points of a curve command, passed as points, or as their
// coordinates as canvas takes them, e.g. cubicCurveTo(x1, y1, x2, y2, x, y):
export function getCommandPoints(args, count) {
    if (typeof args[0] === 'number') {
        if (args.length !== count * 2) {
            throw new TypeError(`Invalid coordinates: expected ${count * 2} numbers.`);
        }
        const points = [];
        for (let i = 0; i < args.length; i += 2) {
            points.push(Point.from(args[i], args[i + 1]));
        }
        return points;
    }
    return args.map(arg => Point.from(arg));
}
