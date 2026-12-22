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
import { CompoundPath, Curve, CurveLocation, Formatter, GEOMETRIC_EPSILON, Group, Item, Path, Point, closePaths, compareCurves, containsPoint, createPathItem, createResult, expandStroke, findItemBoundsCollisions, findNearestCurve, getAppliedCopy, getCurveValues, getCurvesIntersections, getCurvesValues, getEpsilon, getFeature, getInheritedKey, getLocalCopy, getOperands, getPathDashes, getPathValues, getRegion, getScope, getStrokeOutline, isPlainObject, keepInherited, offsetPathItem, outlinePathItem, placeResult, readSvgPath, registerClasses, reorientPaths, setStrokeProfileRuns, splitBoolean, strokeKeys, takeStrokeProfile, traceBoolean, tracePaths, writeSvgPath, transformItem } from "../internal.js";
const { abs, max } = Math;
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
                getCurvesValues(path.curves, matrix, curves);
                const segments = path._segments;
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
     * @option [options.insert=true] {Boolean} whether the resulting item
     *     should be inserted back into the scene graph, above all paths
     *     involved in the operation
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
     * @option [options.insert=true] {Boolean} whether the resulting item
     *     should be inserted back into the scene graph, above all paths
     *     involved in the operation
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
     * @option [options.insert=true] {Boolean} whether the resulting item
     *     should be inserted back into the scene graph, above all paths
     *     involved in the operation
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
     * @option [options.insert=true] {Boolean} whether the resulting item
     *     should be inserted back into the scene graph, above all paths
     *     involved in the operation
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
     * @option [options.insert=true] {Boolean} whether the resulting item
     *     should be inserted back into the scene graph, above both paths
     *     involved in the operation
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
     * @option [options.insert=true] {Boolean} whether the resulting item
     *     should be inserted back into the scene graph, above this path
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
     * @option [options.insert=true] {Boolean} whether the resulting item
     *     should be inserted back into the scene graph, above this path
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
     * @option [options.insert=true] {Boolean} whether the resulting group
     *     should be inserted back into the scene graph, above this path
     *     item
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
        : (matrix ?? path2._matrix)._orNullIfIdentity();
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
// Returns the values of the item's curves, in the order of PathItem#curves:
function getItemCurveValues(item, matrix) {
    const values = [];
    for (const path of item._getPaths()) {
        getCurvesValues(path.curves, item._getChildMatrix(path, matrix), values);
    }
    return values;
}
