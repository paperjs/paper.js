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
import { ChangeFlag, HitResult, Item, LinkedSize, Matrix, Path, Point, Rectangle, Size, createEllipse, createRectangle, drawOutlined, drawPathValues, equals, getScope, getStrokeAlignment, getStrokeMatrix, isPlainObject, isRectangle, readEllipse, readRectangle, registerClasses, shouldInsert, transformSegments } from "../internal.js";
const { hypot, min, max, PI } = Math;
const cornerSigns = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
/**
 * The Shape item represents a rectangle, with optionally rounded corners, a
 * circle or an ellipse, described by its {@link #type}, {@link #size} and
 * {@link #radius} instead of by segments as a {@link Path} is. Use
 * {@link #toPath(options)} to convert it to a path.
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
            this._changed(ChangeFlag.GEOMETRY);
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
            this._changed(ChangeFlag.GEOMETRY);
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
            }
            if (type === 'rectangle') {
                // Grow size accordingly
                this._size = this._size
                    ? Size.max(this._size, radius.multiply(2))
                    : radius.multiply(2);
            }
            else if (type === 'ellipse') {
                if (this._size) {
                    this._size._set(radius.width * 2, radius.height * 2);
                }
                else {
                    this._size = new Size(radius.width * 2, radius.height * 2);
                }
            }
        }
        this._changed(ChangeFlag.GEOMETRY);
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
     * @option [options.insert=settings.insertItems] {Boolean} specifies
     *     whether the new path should be inserted into the scene graph. When set
     *     to `true`, it is inserted above the shape item
     *
     * @param [options] the options, or a boolean for `options.insert`
     * @return the newly created path item with the same geometry as this shape
     *     item
     * @see Path#toShape(options)
     */
    toPath(options) {
        const path = this._asPathItem();
        // Respect the setting of paper.settings.applyMatrix for new paths:
        if (getScope().settings.applyMatrix) {
            path.applyMatrix = true;
        }
        if (shouldInsert(options)) {
            path.insertAbove(this);
        }
        return path;
    }
    toShape(options) {
        return this.clone(options);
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
    _draw(ctx, param, strokeMatrix) {
        drawOutlined(this, ctx, param, strokeMatrix);
    }
    _drawGeometry(ctx, matrix) {
        const type = this._type;
        const radius = this._radius;
        if (!matrix && type === 'circle') {
            ctx.arc(0, 0, radius, 0, PI * 2, true);
            ctx.closePath();
        }
        else if (!matrix && type === 'rectangle' && radius.isZero()) {
            // Rectangles with no rounding
            const { width, height } = this._size;
            ctx.rect(-width / 2, -height / 2, width, height);
        }
        else {
            // Round rectangles, ellipses, transformed circles:
            drawPathValues(ctx, this._getPathValues(null)[0], matrix);
        }
    }
    // Returns the outline of the shape as the values of a path, as SVG
    // converts it, see createRectangle() and createEllipse():
    _getPathValues(matrix) {
        const { width, height } = this._size;
        const radius = this._radius;
        const segments = this._type === 'rectangle'
            ? createRectangle(new Rectangle(-width / 2, -height / 2, width, height), radius)
            : createEllipse(new Point(), this._type === 'circle'
                ? new Size(radius)
                : radius);
        return [
            {
                segments: matrix ? transformSegments(segments, matrix) : segments,
                closed: true
            }
        ];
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
        const { stroke } = this._style._getPaint();
        // Inside strokes stay within the shape, outside strokes reach as far as
        // centred strokes of twice their width:
        const alignment = getStrokeAlignment(this);
        const strokeRadius = (options.stroke &&
            stroke &&
            alignment !== 'inside' &&
            stroke.width / (alignment === 'outside' ? 1 : 2));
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
            if (center) {
                const radius = this._radius;
                // Quarter-ellipse corner check, guarding degenerate 0-axis radii:
                const dx = radius.width ? (point.x - center.x) / radius.width : 0;
                const dy = radius.height ? (point.y - center.y) / radius.height : 0;
                return dx * dx + dy * dy <= 1;
            }
            return super._contains(point);
        }
        else {
            const { width, height } = this._size;
            if (!width || !height)
                return false;
            const dx = point.x / width;
            const dy = point.y / height;
            return dx * dx + dy * dy <= 0.25;
        }
    }
    _hitTestSelf(point, options, viewMatrix, strokeMatrix) {
        const stroke = options.stroke ? this._style._getPaint().stroke : null;
        const hitStroke = !!stroke;
        // Transparent fills are hit too, see hitTestPath():
        const hitFill = options.fill && !!this.fillColor;
        // Analytic fill-only hit avoids allocating a Path:
        if (hitFill && !hitStroke && this._contains(point)) {
            return new HitResult('fill', this);
        }
        // Analytic hit-testing for circles with scaling strokes:
        if (this._type === 'circle') {
            const r = this._radius;
            if (r <= 0) {
                return null;
            }
            if (!strokeMatrix) {
                const tolerance = max(options.tolerance, 0);
                // Aligned strokes as in hitTestPath(), on their side only:
                const alignment = hitStroke ? getStrokeAlignment(this) : 'center';
                const strokeRadius = stroke
                    ? stroke.width / (alignment === 'center' ? 2 : 1)
                    : hitFill && tolerance > 0
                        ? 0
                        : null;
                const { x, y } = point;
                const d = hypot(x, y);
                const isOnSide = (alignment === 'center' ||
                    alignment === (d <= r ? 'inside' : 'outside'));
                if (strokeRadius !== null && isOnSide) {
                    const pad = options._tolerancePadding;
                    const nx = d ? x * r / d : r;
                    const ny = d ? y * r / d : 0;
                    const sx = pad.width + strokeRadius;
                    const sy = pad.height + strokeRadius;
                    const dx = (x - nx) / sx;
                    const dy = (y - ny) / sy;
                    if (dx * dx + dy * dy <= 1) {
                        return hitStroke
                            ? new HitResult('stroke', this, { point: new Point(nx, ny) })
                            : new HitResult('fill', this);
                    }
                }
                return hitFill && d <= r ? new HitResult('fill', this) : null;
            }
        }
        if (!hitStroke && !hitFill) {
            return null;
        }
        // Hit-test the shape as its path, see #toPath(), which measures strokes
        // and tolerance where they're drawn (#2334), but without its segments,
        // handles and curves, which shapes don't have. Only the point of the hit
        // is kept, as its location is on that path:
        const hit = this._asPathItem()._hitTestSelf(point, Object.assign(Object.create(options), {
            segments: false,
            handles: false,
            ends: false,
            curves: false,
            all: false
        }), viewMatrix, strokeMatrix);
        return hit
            ? new HitResult(hit.type, this, hit.point && { point: hit.point })
            : null;
    }
    static {
        registerClasses({ Shape: this });
        Object.assign(this.prototype, {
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
        const hx = shape._size.width / 2;
        const hy = shape._size.height / 2;
        const rx = radius.width;
        const ry = radius.height;
        const { x, y } = point;
        for (const [dx, dy] of cornerSigns) {
            // Calculate the bounding boxes of the four quarter ellipses that
            // define the rounded rectangle, and hit-test these.
            const cornerX = dx * hx;
            const centerX = cornerX - dx * rx;
            const cornerY = dy * hy;
            const centerY = cornerY - dy * ry;
            if (x >= min(cornerX, centerX) &&
                x <= max(cornerX, centerX) &&
                y >= min(cornerY, centerY) &&
                y <= max(cornerY, centerY)) {
                return new Point(centerX, centerY);
            }
        }
    }
}
