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
import { Change, HitResult, Item, LinkedSize, Matrix, Path, Point, Rectangle, Size, createEllipse, createRectangle, equals, getScope, getStrokeMatrix, isPlainObject, isRectangle, paintItem, readEllipse, readRectangle, registerClasses } from "../internal.js";
const { PI } = Math;
/**
 * The Shape item represents a rectangle, with optionally rounded corners, a
 * circle or an ellipse, described by its {@link #type}, {@link #size} and
 * {@link #radius} instead of by segments as a {@link Path} is. Use
 * {@link #toPath(insert)} to convert it to a path.
 */
export class Shape extends Item {
    static circle(center, radius) {
        const { center: point, radius: circleRadius, ...props } = isPlainObject(center) && radius === undefined
            ? center
            : { center, radius };
        return createShape('circle', point, new Size(circleRadius * 2), circleRadius, props);
    }
    static rectangle(rectangle, radius) {
        // A second argument is either the radius, or the size or the second point
        // if the first one is a point, not a rectangle:
        const { radius: cornerRadius, ...object } = isPlainObject(rectangle) && radius === undefined
            ? rectangle
            : radius === undefined || isRectangle(rectangle)
                ? { rectangle, radius }
                : { rectangle: new Rectangle(rectangle, radius) };
        const { rectangle: rect, props } = readRectangle(object);
        const size = new Size(rect.width, rect.height);
        return createShape('rectangle', rect.center.clone(), size, Size.min(new Size(cornerRadius ?? 0), size.divide(2)), props);
    }
    static ellipse(rectangle) {
        const { center, radius, props } = readEllipse(isPlainObject(rectangle) ? rectangle : { rectangle });
        return createShape('ellipse', center, radius.multiply(2), radius, props);
    }
    // The factories above and JSON create shapes from their properties,
    // centered at the point:
    constructor(props, point) {
        super(props, point);
    }
    _equals(item) {
        const shape = item;
        return (this._type === shape._type &&
            this._size.equals(shape._size) &&
            // Radius can be a number or size:
            equals(this._radius, shape._radius));
    }
    copyContent(source) {
        this.type = source._type;
        this.size = source._size;
        this.radius = source._radius;
    }
    /**
     * The type of shape of the item as a string.
     *
     * @values 'rectangle', 'circle', 'ellipse'
     */
    get type() {
        return this._type;
    }
    set type(type) {
        const { _type: current, _size: size } = this;
        this._type = type;
        // Convert the radius of existing shapes: circles take the average of
        // width and height as in #size, ellipses half the size, and rectangles
        // the radius as corners:
        if (size && type !== current) {
            const { width, height } = size;
            if (type === 'circle') {
                const radius = (width + height) / 4;
                size._set(radius * 2, radius * 2);
                this._radius = radius;
            }
            else {
                this._radius =
                    type === 'ellipse'
                        ? new Size(width / 2, height / 2)
                        : Size.coerce(this._radius);
            }
            this._changed(Change.GEOMETRY);
        }
    }
    /**
     * The size of the shape.
     */
    get size() {
        const size = this._size;
        return new LinkedSize(size.width, size.height, this, 'size');
    }
    set size(value) {
        const size = Size.from(value);
        if (!this._size) {
            // First time, e.g. when reading from JSON...
            this._size = size.clone();
        }
        else if (!this._size.equals(size)) {
            const type = this._type;
            let { width, height } = size;
            if (type === 'rectangle') {
                // Shrink radius accordingly
                const radius = this._radius;
                radius.set(Size.min(radius, size.divide(2).abs()));
            }
            else if (type === 'circle') {
                // Use average of width and height as new size, then calculate
                // radius as a number from that:
                width = height = (width + height) / 2;
                this._radius = width / 2;
            }
            else if (type === 'ellipse') {
                // The radius is a size.
                ;
                this._radius._set(width / 2, height / 2);
            }
            this._size._set(width, height);
            this._changed(Change.GEOMETRY);
        }
    }
    /**
     * The radius of the shape, as a number if it is a circle, or a size object
     * for ellipses and rounded rectangles.
     */
    get radius() {
        const radius = this._radius;
        return this._type === 'circle'
            ? radius
            : new LinkedSize(radius.width, radius.height, this, 'radius');
    }
    set radius(value) {
        const type = this._type;
        if (type === 'circle') {
            if (value === this._radius) {
                return;
            }
            const size = value * 2;
            this._radius = value;
            if (this._size) {
                this._size._set(size, size);
            }
            else {
                // First time, e.g. when no size was set before:
                this._size = new Size(size, size);
            }
        }
        else {
            const radius = Size.coerce(value);
            if (!this._radius) {
                // First time, e.g. when reading from JSON...
                this._radius = radius.clone();
            }
            else {
                const ownRadius = this._radius;
                if (ownRadius.equals(radius)) {
                    return;
                }
                ownRadius.set(radius);
                if (type === 'rectangle') {
                    // Grow size accordingly
                    this._size.set(Size.max(this._size, radius.multiply(2)));
                }
                else if (type === 'ellipse') {
                    this._size._set(radius.width * 2, radius.height * 2);
                }
            }
        }
        this._changed(Change.GEOMETRY);
    }
    isEmpty() {
        // A shape can never be "empty" in the sense that it always holds a
        // definition. This is required for Group#bounds to work correctly when
        // containing a Shape.
        return false;
    }
    /**
     * Creates a new path item with same geometry as this shape item, and
     * inherits all settings from it, similar to {@link Item#clone()}.
     *
     * @param [insert=true] specifies whether the new path should be inserted
     *     into the scene graph. When set to `true`, it is inserted above the
     *     shape item
     * @return the newly created path item with the same geometry as this shape
     *     item
     * @see Path#toShape(insert)
     */
    toPath(insert) {
        const path = this._asPathItem();
        const { settings } = getScope();
        // Respect the setting of paper.settings.applyMatrix for new paths:
        if (settings.applyMatrix) {
            path.applyMatrix = true;
        }
        if (insert ?? settings.insertItems) {
            path.insertAbove(this);
        }
        return path;
    }
    toShape(insert) {
        return this.clone(insert);
    }
    _asPathItem() {
        // The factories of Path take the same properties as the shape:
        const create = Path[this._type];
        const path = create({
            center: new Point(),
            size: this._size,
            radius: this._radius,
            insert: false
        });
        // The created path inherits #applyMatrix from this Shape, hence it
        // will always be false, as required by Item#_asPathItem().
        path.copyAttributes(this);
        return path;
    }
    _draw(ctx, param, viewMatrix, strokeMatrix) {
        const style = this._style;
        if (style.hasFill() || style.hasStroke()) {
            ctx.beginPath();
            this._drawGeometry(ctx, strokeMatrix ?? null);
            paintItem(this, ctx, param, viewMatrix, strokeMatrix);
        }
    }
    _drawGeometry(ctx, matrix) {
        const type = this._type;
        const radius = this._radius;
        const isCircle = type === 'circle';
        if (!matrix && isCircle) {
            ctx.arc(0, 0, radius, 0, PI * 2, true);
        }
        else {
            const { width, height } = this._size;
            const size = isCircle
                ? new Size(radius)
                : radius;
            if (!matrix && type === 'rectangle' && size.isZero()) {
                // Rectangles with no rounding
                ctx.rect(-width / 2, -height / 2, width, height);
            }
            else {
                // Round rectangles, ellipses, transformed circles:
                drawSegments(ctx, type === 'rectangle'
                    ? createRectangle(new Rectangle(-width / 2, -height / 2, width, height), size)
                    : createEllipse(new Point(), size), matrix);
            }
        }
        ctx.closePath();
    }
    _canComposite() {
        // A path with only a fill or a stroke can be directly blended, but if it
        // has both, it needs to be drawn into a separate canvas first.
        return !(this.hasFill() && this.hasStroke());
    }
    _getBounds(matrix, options) {
        // set() may transform the shape before it sets its size:
        const { width, height } = this._size ?? new Size();
        let rect = new Rectangle(-width / 2, -height / 2, width, height);
        const style = this._style;
        const strokeRadius = (options.stroke &&
            style.hasStroke() &&
            style.strokeWidth / 2);
        // If we're getting the strokeBounds, include the stroke width before
        // or after transforming the rect, based on strokeScaling.
        if (matrix) {
            if (this._type === 'rectangle') {
                rect = matrix._transformBounds(rect);
            }
            else {
                // Use the exact bounds of the transformed ellipse, the unit circle
                // transformed by the matrix scaled to its radii:
                const [x, y] = Matrix._getCircleExtents(1, matrix.clone().scale(width / 2, height / 2));
                rect = new Rectangle(matrix.tx - x, matrix.ty - y, x * 2, y * 2);
            }
        }
        return strokeRadius
            ? rect.expand(new Size(Matrix._getCircleExtents(strokeRadius, getStrokeMatrix(this, matrix, options))).multiply(2))
            : rect;
    }
    _contains(point) {
        if (this._type === 'rectangle') {
            const center = getCornerCenter(this, point);
            return center
                ? // If there's a quarter ellipse center, use the same check as for
                    // ellipses below.
                    point.subtract(center).divide(this._radius).length <= 1
                : super._contains(point);
        }
        else {
            return point.divide(this._size).length <= 0.5;
        }
    }
    _hitTestSelf(point, options, viewMatrix, strokeMatrix) {
        // Hit-test the shape as its path, see #toPath(), which measures strokes
        // and tolerance where they're drawn (#2334), but without its segments,
        // handles and curves, which shapes don't have:
        const hit = this._asPathItem()._hitTestSelf(point, Object.assign(Object.create(options), {
            segments: false,
            handles: false,
            ends: false,
            curves: false,
            all: false
        }), viewMatrix, strokeMatrix);
        return hit && new HitResult(hit.type, this);
    }
    static {
        registerClasses({ Shape: this });
        Object.assign(this.prototype, {
            _applyMatrix: false,
            _canApplyMatrix: false,
            _canScaleStroke: true,
            _serializeFields: {
                ...Item.prototype._serializeFields,
                type: null,
                size: null,
                radius: null
            },
            // Set the geometry first, the type before the size and radius that
            // depend on it, and all of them before properties such as `bounds`:
            _prioritize: ['type', 'size', 'radius']
        });
    }
}
function createShape(type, point, size, radius, props) {
    return new Shape({ ...props, type, size, radius }, point);
}
// Returns the center of the quarter corner ellipse of a rounded rectangle, if
// the point lies within its bounding box.
function getCornerCenter(shape, point) {
    const radius = shape._radius;
    if (!radius.isZero()) {
        const halfSize = shape._size.divide(2);
        for (let q = 1; q <= 4; q++) {
            // Calculate the bounding boxes of the four quarter ellipses that
            // define the rounded rectangle, and hit-test these.
            // Setup `dir` to be in quadrant `q` (See Point#isInQuadrant()):
            const dir = new Point(q > 1 && q < 4 ? -1 : 1, q > 2 ? -1 : 1);
            const corner = dir.multiply(halfSize);
            const center = corner.subtract(dir.multiply(radius));
            const rect = new Rectangle(corner, center);
            if (rect.contains(point)) {
                return center;
            }
        }
    }
}
// Draws the closed outline of the segments, transformed by the matrix if there
// is one:
function drawSegments(ctx, segments, matrix) {
    // prettier-ignore
    const coords = segments.flatMap(([[x, y], [inX, inY], [outX, outY]]) => [
        x + inX, y + inY, x, y, x + outX, y + outY
    ]);
    matrix?.transform(coords, coords, coords.length / 2);
    const { length } = coords;
    ctx.moveTo(coords[2], coords[3]);
    for (let i = 0; i < length; i += 6) {
        const j = (i + 6) % length;
        // Straight sides are lines, as paths draw them:
        const isStraight = (coords[i + 4] === coords[i + 2] &&
            coords[i + 5] === coords[i + 3] &&
            coords[j] === coords[j + 2] &&
            coords[j + 1] === coords[j + 3]);
        if (isStraight) {
            ctx.lineTo(coords[j + 2], coords[j + 3]);
        }
        else {
            // prettier-ignore
            ctx.bezierCurveTo(coords[i + 4], coords[i + 5], coords[j], coords[j + 1], coords[j + 2], coords[j + 3]);
        }
    }
}
