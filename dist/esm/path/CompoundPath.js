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
import { ChangeFlag, Item, Path, PathItem, Point, drawGeometry, getCommandPoints, getStrokeOutline, isPlainObject, paintItem, push, registerClasses } from "../internal.js";
/**
 * A compound path is a complex path that is made up of one or more
 * simple sub-paths. It can have the `nonzero` fill rule, or the `evenodd` rule
 * applied. Both rules use mathematical equations to determine if any region is
 * outside or inside the final shape. The `evenodd` rule is more predictable:
 * Every other region within a such a compound path is a hole, regardless of
 * path direction.
 *
 * All the paths in a compound path take on the style of the compound path and
 * can be accessed through its {@link Item#children} list.
 */
export class CompoundPath extends PathItem {
    constructor(...args) {
        const [arg] = args;
        super(!args.length || isPlainObject(arg)
            ? arg
            : typeof arg === 'string'
                ? { pathData: arg }
                : { children: Array.isArray(arg) ? arg : args });
    }
    _initializeContent(project) {
        // CompoundPath has children and supports named children. They're its
        // content, which loading resets, unlike a group's, and which the style
        // that it takes from the project changes already, see #_changed():
        this._children = [];
        this._namedChildren = {};
        super._initializeContent(project);
    }
    _transformContent(matrix, options) {
        if (options?.strokes) {
            this._scaleStroke(matrix);
        }
        return super._transformContent(matrix, options);
    }
    // @override
    _getPaths() {
        return this._children;
    }
    insertChildren(index, items) {
        // If we're passed a segment array describing a simple path instead of a
        // compound-path, wrap it in another array to turn it into the array
        // notation for compound-paths.
        let list = items;
        const [first] = list;
        if (first && typeof first[0] === 'number') {
            list = [list];
        }
        // Perform some conversions depending on the type of item passed:
        // Convert array-notation to paths, and expand compound-paths in the
        // items list by adding their children to the list, replacing their parent.
        for (let i = list.length - 1; i >= 0; i--) {
            const item = list[i];
            // Clone the list array before modifying it, as it may be a passed
            // children array from another item.
            if (list === items && !(item instanceof Path)) {
                list = list.slice();
            }
            if (Array.isArray(item)) {
                list[i] = new Path({ segments: item, insert: false });
            }
            else if (item instanceof CompoundPath) {
                // Compound paths always have children:
                list.splice(i, 1, ...item.removeChildren());
                item.remove();
            }
        }
        return super.insertChildren(index, list);
    }
    /**
     * Reduces the compound path: reduces its paths, see
     * {@link Path#reduce(options)}, and removes the empty ones. A compound path
     * left with one path is replaced by that path, and one left with none by an
     * empty path, both with the compound path's attributes.
     *
     * @param [options] the options passed on to {@link Path#reduce(options)}
     * @return the reduced item
     */
    reduce(options) {
        const children = this._children;
        for (let i = children.length - 1; i >= 0; i--) {
            const path = children[i].reduce(options);
            if (path.isEmpty()) {
                path.remove();
            }
        }
        if (children.length) {
            const item = super.reduce();
            // A single child takes on the attributes that it was drawn with:
            if (item !== this) {
                item.copyAttributes(this, true);
            }
            return item;
        }
        else {
            // Replace with a simple empty Path
            const path = new Path(Item.NO_INSERT);
            path.copyAttributes(this);
            path.insertAbove(this);
            this.remove();
            return path;
        }
    }
    /**
     * Specifies whether the compound-path is fully closed, meaning all its
     * contained sub-paths are closed.
     *
     * @see Path#closed
     */
    get closed() {
        return this._children.every(child => child._closed);
    }
    set closed(closed) {
        for (const child of this._children) {
            child.closed = closed;
        }
    }
    /**
     * The first Segment contained within the compound-path, a short-cut to
     * calling {@link Path#firstSegment} on {@link Item#firstChild}.
     */
    get firstSegment() {
        return this._children[0]?.firstSegment ?? null;
    }
    /**
     * The last Segment contained within the compound-path, a short-cut to
     * calling {@link Path#lastSegment} on {@link Item#lastChild}.
     */
    get lastSegment() {
        return this._children.at(-1)?.lastSegment ?? null;
    }
    /**
     * All the curves contained within the compound-path, from all its child
     * {@link Path} items.
     */
    get curves() {
        const curves = [];
        for (const child of this._children) {
            push(curves, child.curves);
        }
        return curves;
    }
    /**
     * The first Curve contained within the compound-path, a short-cut to
     * calling {@link Path#firstCurve} on {@link Item#firstChild}.
     */
    get firstCurve() {
        return this._children[0]?.firstCurve ?? null;
    }
    /**
     * The last Curve contained within the compound-path, a short-cut to
     * calling {@link Path#lastCurve} on {@link Item#lastChild}.
     */
    get lastCurve() {
        return this._children.at(-1)?.lastCurve ?? null;
    }
    /**
     * The area that the compound-path's geometry is covering, calculated by
     * getting the {@link Path#area} of each sub-path and adding them up.
     * Note that self-intersecting paths and sub-paths of different orientation
     * can result in areas that cancel each other out.
     */
    get area() {
        let area = 0;
        for (const child of this._children) {
            area += child.area;
        }
        return area;
    }
    /**
     * The total length of all sub-paths in this compound-path, calculated by
     * getting the {@link Path#length} of each sub-path and adding them up.
     */
    get length() {
        let length = 0;
        for (const child of this._children) {
            length += child.length;
        }
        return length;
    }
    _changed(flags) {
        super._changed(flags);
        // The children have their strokes in the compound path's style, so
        // their bounds and outlines change with it:
        if (flags & ChangeFlag.STROKE) {
            for (const child of this._children) {
                child._bounds = child._strokeOutline = undefined;
            }
        }
    }
    // @override
    _hasStrokeProfile() {
        return (this.hasStroke() &&
            this._children.some(child => child._strokeProfile));
    }
    // @override
    _getStrokeOutline() {
        return getStrokeOutline(this);
    }
    _hitTestChildren(point, options, viewMatrix) {
        return super._hitTestChildren(point, 
        // If we're not specifically asked to return paths through
        // options.class == Path, do not test children for fill, since a
        // compound path forms one shape.
        options.class === Path
            ? options
            : Object.assign(Object.create(options), { fill: false }), viewMatrix);
    }
    _draw(ctx, param, viewMatrix, strokeMatrix) {
        if (this._children.length) {
            ctx.beginPath();
            this._drawGeometry(ctx, strokeMatrix ?? null);
            paintItem(this, ctx, param, viewMatrix, strokeMatrix);
        }
    }
    _drawGeometry(ctx, matrix) {
        for (const child of this._children) {
            drawGeometry(child, ctx, matrix);
        }
    }
    _drawSelected(ctx, matrix, selectionItems) {
        for (const child of this._children) {
            const childMatrix = child._matrix;
            // Do not draw this child now if it's separately marked as selected,
            // as it would be drawn twice otherwise.
            if (!selectionItems[child.id]) {
                child._drawSelected(ctx, childMatrix.isIdentity() ? matrix : matrix.appended(childMatrix));
            }
        }
    }
    // NOTE: Documentation for these methods is found in PathItem, as they are
    // considered abstract methods of PathItem and need to be defined in all
    // implementing classes.
    moveTo(point, y) {
        const current = this._children.at(-1);
        // Reuse current path if nothing was added yet
        const path = current?.isEmpty() ? current : new Path(Item.NO_INSERT);
        if (path !== current) {
            this.addChild(path);
        }
        path.moveTo(point, y);
        return this;
    }
    moveBy(point, y) {
        const last = getCurrentPath(this).lastSegment;
        const vector = Point.from(point, y);
        return this.moveTo(last ? vector.add(last._point) : vector);
    }
    closePath(tolerance) {
        getCurrentPath(this).closePath(tolerance);
        return this;
    }
    // Redirect all other drawing commands to the current path:
    lineTo(point, y) {
        getCurrentPath(this).lineTo(point, y);
        return this;
    }
    cubicCurveTo(...args) {
        const [handle1, handle2, to] = getCommandPoints(args, 3);
        getCurrentPath(this).cubicCurveTo(handle1, handle2, to);
        return this;
    }
    quadraticCurveTo(...args) {
        const [handle, to] = getCommandPoints(args, 2);
        getCurrentPath(this).quadraticCurveTo(handle, to);
        return this;
    }
    curveTo(through, to, time) {
        getCurrentPath(this).curveTo(through, to, time);
        return this;
    }
    arcTo(...args) {
        // The arguments fit one of the forms, which TypeScript can't pick:
        getCurrentPath(this).arcTo(...args);
        return this;
    }
    arcAround(center, angle) {
        getCurrentPath(this).arcAround(center, angle);
        return this;
    }
    arcTowards(point, y) {
        getCurrentPath(this).arcTowards(point, y);
        return this;
    }
    lineBy(point, y) {
        getCurrentPath(this).lineBy(point, y);
        return this;
    }
    curveBy(through, to, time) {
        getCurrentPath(this).curveBy(through, to, time);
        return this;
    }
    cubicCurveBy(...args) {
        const [handle1, handle2, to] = getCommandPoints(args, 3);
        getCurrentPath(this).cubicCurveBy(handle1, handle2, to);
        return this;
    }
    quadraticCurveBy(...args) {
        const [handle, to] = getCommandPoints(args, 2);
        getCurrentPath(this).quadraticCurveBy(handle, to);
        return this;
    }
    arcBy(...args) {
        // The arguments fit one of the forms, which TypeScript can't pick:
        getCurrentPath(this).arcBy(...args);
        return this;
    }
    // NOTE: Documentation is in PathItem#interpolate()
    interpolate(from, to, factor) {
        const children = this._children;
        const childrenFrom = from._children;
        const childrenTo = to._children;
        if (!childrenFrom ||
            !childrenTo ||
            childrenFrom.length !== childrenTo.length) {
            throw new Error(`Invalid operands in interpolate() call: '${from}', '${to}'.`);
        }
        const current = children.length;
        const { length } = childrenTo;
        if (current < length) {
            for (let i = current; i < length; i++) {
                this.addChild(new Path(Item.NO_INSERT));
            }
        }
        else if (current > length) {
            this.removeChildren(length, current);
        }
        for (let i = 0; i < length; i++) {
            children[i].interpolate(childrenFrom[i], childrenTo[i], factor);
        }
    }
    // Forward these methods to the child paths:
    reverse() {
        for (const child of this._children) {
            child.reverse();
        }
        return this;
    }
    flatten(flatness) {
        for (const child of this._children) {
            child.flatten(flatness);
        }
        return this;
    }
    smooth(options) {
        for (const child of this._children) {
            child.smooth(options);
        }
        return this;
    }
    // NOTE: Documentation is in PathItem
    simplify(options) {
        let result = false;
        for (const child of this._children) {
            result = child.simplify(options) || result;
        }
        return result;
    }
    static {
        registerClasses({ CompoundPath: this });
        Object.assign(this.prototype, {
            _serializeFields: {
                ...PathItem.prototype._serializeFields,
                children: []
            }
        });
    }
}
// Returns the current path, which needs a moveTo() command first:
function getCurrentPath(compoundPath) {
    const path = compoundPath._children.at(-1);
    if (!path) {
        throw new Error('Unable to draw without a moveTo() command first.');
    }
    return path;
}
