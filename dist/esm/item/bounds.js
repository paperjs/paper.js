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
import { EPSILON, GEOMETRIC_EPSILON, Matrix, Point, Rectangle, isInheritingStyle } from "../internal.js";
// NOTE: Documentation is in Item#getBounds()
export function getItemBounds(item, matrix, options) {
    const hasMatrix = options || matrix instanceof Matrix;
    const opts = {
        ...(hasMatrix ? options : matrix),
        ...item._boundsOptions
    };
    // We can only cache the bounds if the path uses stroke-scaling, or if
    // no stroke is involved in the calculation of the bounds.
    // When strokeScaling is false, the bounds are affected by the zoom
    // level of the view, hence we can't cache.
    if (!opts.stroke || item.strokeScaling) {
        opts.cacheItem = item;
    }
    // If we're caching bounds, pass on the item as cacheItem, so
    // the children can setup _boundsCache structures for it.
    return item._getCachedBounds(hasMatrix ? matrix : null, opts).rect;
}
/**
 * Deals with the calling of _getBounds(), recursive matrix concatenation and
 * all the caching, behind Item#_getCachedBounds(), which hosted shells
 * override.
 *
 * @private
 */
export function getCachedBounds(item, matrix, options, noInternal) {
    // See if we can cache these bounds. We only cache the bounds
    // transformed with the internally stored _matrix, (the default if no
    // matrix is passed).
    // Do not transform by the internal matrix for internal, untransformed
    // bounds.
    const internal = options.internal && !noInternal;
    const { cacheItem } = options;
    const _matrix = internal ? null : item._matrix._orNullIfIdentity();
    // A passed identity matrix still replaces the internal matrix:
    const transform = matrix ? matrix._orNullIfIdentity() : _matrix;
    // Create a key for caching, reflecting all bounds options. Bounds measured
    // through a symbol item can depend on its style, so they aren't cached,
    // see Style#_get():
    const cacheKey = (cacheItem &&
        !isInheritingStyle() &&
        (transform ? transform.equals(_matrix) : !_matrix) &&
        getBoundsCacheKey(options, internal));
    // Only items whose bounds come from other items need to pass the
    // cacheItem chain on, so that clearing caches propagates up:
    const isIntermediate = (cacheKey &&
        cacheItem !== item &&
        (item._children || item._definition));
    let bounds = item._bounds;
    // NOTE: This needs to happen before returning cached values, since even
    // then, _boundsCache needs to be kept up-to-date.
    updateBoundsCache(item._parent || item._symbol, cacheItem);
    if (isIntermediate) {
        updateBoundsCache(item, cacheItem);
    }
    if (cacheKey && bounds && cacheKey in bounds) {
        const cached = bounds[cacheKey];
        return {
            rect: cached.rect.clone(),
            nonscaling: cached.nonscaling
        };
    }
    const res = item._getBounds(transform, isIntermediate ? { ...options, cacheItem: item } : options);
    // Support two versions of _getBounds(): One that directly returns a
    // Rectangle, and one that returns a bounds object with nonscaling.
    let rect = res instanceof Rectangle ? res : res.rect;
    if (options.shadow) {
        rect = uniteShadow(item, rect, transform);
    }
    const style = item._style;
    const nonscaling = (!(res instanceof Rectangle) && res.nonscaling ||
        style.hasStroke() && !style.strokeScaling);
    // If we can cache the result, update the _bounds cache structure
    // before returning
    if (cacheKey) {
        if (!bounds) {
            item._bounds = bounds = {};
        }
        bounds[cacheKey] = {
            rect: rect.clone(),
            nonscaling,
            stroke: options.stroke,
            shadow: options.shadow,
            // Mark as internal, so Item#transform() won't transform it
            internal
        };
    }
    return { rect, nonscaling };
}
export function getBoundsCacheKey(options, internal) {
    return [
        options.stroke ? 1 : 0,
        options.handle ? 1 : 0,
        options.shadow ? 1 : 0,
        internal ? 1 : 0
    ].join('');
}
/**
 * Returns to correct matrix to use to transform stroke related geometries
 * when calculating bounds: the item's matrix if {@link Item#strokeScaling} is
 * `true`, otherwise the parent's inverted view matrix. The returned matrix
 * is always shiftless, meaning its translation vector is reset to zero.
 *
 * @private
 */
export function getStrokeMatrix(item, matrix, options) {
    const parent = item.strokeScaling
        ? null
        : options?.internal
            ? item
            : item._parent ?? item._symbol?._item;
    let mx = parent ? parent.viewMatrix.invert() : matrix;
    const transform = !parent && options?.transform;
    // When predicting the bounds after a transformation, see
    // Item#strokeBounds, it doesn't scale the strokes of items that apply it
    // to their content, all the way up to the transformed item:
    if (transform) {
        for (let owner = item; owner?._applyMatrix; owner = owner._parent) {
            if (owner === transform.item) {
                mx = transform.matrix.inverted()?.appended(mx) ?? null;
                break;
            }
        }
    }
    return mx?._shiftless() ?? null;
}
// The steps that setStrokeBounds() takes at most, and the change of the
// scales, relative to them, that it estimates the derivatives from:
const maxSolverSteps = 16;
const derivativeStep = 1e-6;
// Scales and moves the item so that its stroke bounds become the rectangle:
export function setStrokeBounds(item, rect) {
    const bounds = item.getBounds();
    const { center } = bounds;
    // Negative sizes mirror the item, as in the bounds setter:
    const signX = rect.width < 0 ? -1 : 1;
    const signY = rect.height < 0 ? -1 : 1;
    const width = Math.abs(rect.width);
    const height = Math.abs(rect.height);
    // Dimensions without size can't be scaled:
    const canScaleX = !!bounds.width;
    const canScaleY = !!bounds.height;
    // The smallest scale that keeps the matrix invertible, for
    // rectangles smaller than the stroke itself:
    const min = EPSILON;
    const epsilon = GEOMETRIC_EPSILON;
    let sx = 1;
    let sy = 1;
    const getMatrix = (sx, sy) => new Matrix().scale(signX * sx, signY * sy, center);
    // Returns the stroke bounds that the item would have when scaled by sx
    // and sy, without transforming it. The strokes of items that apply the
    // scaling to their content keep their width, see getStrokeMatrix():
    const getStrokeBounds = (sx, sy) => {
        const matrix = getMatrix(sx, sy);
        return item.getBounds(matrix.appended(item._matrix), {
            stroke: true,
            transform: { matrix, item: item }
        });
    };
    // Under non-uniform scaling, the extent of the stroke changes with the
    // angles of miters, bevels and square caps, so solve for the scales
    // with Newton's method, estimating the derivatives from small changes:
    for (let i = 0; i < maxSolverSteps; i++) {
        const { size } = getStrokeBounds(sx, sy);
        const fx = canScaleX ? size.width - width : 0;
        const fy = canScaleY ? size.height - height : 0;
        if (Math.abs(fx) < epsilon && Math.abs(fy) < epsilon) {
            break;
        }
        // Small changes, but large enough to be measured at tiny scales:
        const hx = Math.max(sx, 1) * derivativeStep;
        const hy = Math.max(sy, 1) * derivativeStep;
        const sizeX = getStrokeBounds(sx + hx, sy).size;
        const sizeY = getStrokeBounds(sx, sy + hy).size;
        const a = canScaleX ? (sizeX.width - size.width) / hx : 1;
        const b = canScaleX && canScaleY ? (sizeY.width - size.width) / hy : 0;
        const c = canScaleX && canScaleY ? (sizeX.height - size.height) / hx : 0;
        const d = canScaleY ? (sizeY.height - size.height) / hy : 1;
        const det = a * d - b * c;
        if (!det) {
            break;
        }
        const nx = Math.max(sx - (fx * d - fy * b) / det, min);
        const ny = Math.max(sy - (fy * a - fx * c) / det, min);
        // Stop where rectangles smaller than the stroke keep the scales at
        // their minimum:
        if (nx === sx && ny === sy) {
            break;
        }
        sx = nx;
        sy = ny;
    }
    // Scale the item, and move the center of its stroke bounds to the
    // rectangle's center, which centers what can't be reached:
    item.transform(new Matrix()
        .translate(rect.center.subtract(getStrokeBounds(sx, sy).center))
        .append(getMatrix(sx, sy)));
}
/**
 * Set up a boundsCache structure that keeps track of items that keep
 * cached bounds that depend on an item. We store this in the parent,
 * for multiple reasons:
 * The parent receives CHILDREN change notifications for when its
 * children are added or removed and can thus clear the cache, and we
 * save a lot of memory, e.g. when grouping 100 items and asking the
 * group for its bounds. If stored on the children, we would have 100
 * times the same structure.
 *
 * @private
 */
export function updateBoundsCache(parent, item) {
    if (parent && item) {
        // Set-up the parent's boundsCache structure if it does not
        // exist yet and add the item to it.
        const { id } = item;
        const ref = (parent._boundsCache ??= {
            // Use a hash-table for ids and an array for the list,
            // so we can keep track of items that were added already
            ids: {},
            list: []
        });
        if (!ref.ids[id]) {
            ref.list.push(item);
            ref.ids[id] = item;
        }
    }
}
/**
 * Clears cached bounds of all items that the children of the item are
 * contributing to. See updateBoundsCache() for an explanation why this
 * information is stored on parents, not the children themselves.
 *
 * @private
 */
export function clearBoundsCache(item) {
    // Clear the position as well, since it's depending on bounds.
    const cache = item._boundsCache;
    if (cache) {
        // Erase cache before looping, to prevent circular recursion.
        item._bounds = item._position = item._boundsCache = undefined;
        for (const other of cache.list) {
            if (other !== item) {
                other._bounds = other._position = undefined;
                // We need to recursively call clearBoundsCache(), as
                // when the cache for the other item's children is not
                // valid anymore, that propagates up the scene graph.
                if (other._boundsCache) {
                    clearBoundsCache(other);
                }
            }
        }
    }
}
/**
 * Gets the combined bounds of all specified items, transformed by the
 * matrix, or in project coordinates if global is set.
 *
 * @private
 */
export function getCombinedBounds(items, matrix, options, global) {
    let x1 = Infinity;
    let x2 = -x1;
    let y1 = x1;
    let y2 = x2;
    let nonscaling = false;
    // NOTE: As soon as one child-item has non-scaling strokes, the full
    // bounds need to be considered non-scaling for caching purposes.
    const opts = options ?? {};
    for (const item of items) {
        // Item is handled if it is visible and not recursively empty.
        // This avoid errors with nested empty groups (#1467).
        if (item._visible && !item.isEmpty(true)) {
            // Pass true for noInternal, since even when getting
            // internal bounds for this item, we need to apply the
            // matrices to its children.
            const bounds = item._getCachedBounds(global
                ? item._getGlobalMatrix(true)
                : (matrix?.appended(item._matrix) ?? null), opts, true);
            const { rect } = bounds;
            x1 = Math.min(rect.x, x1);
            y1 = Math.min(rect.y, y1);
            x2 = Math.max(rect.x + rect.width, x2);
            y2 = Math.max(rect.y + rect.height, y2);
            if (bounds.nonscaling) {
                nonscaling = true;
            }
        }
    }
    return {
        rect: isFinite(x1)
            ? new Rectangle(x1, y1, x2 - x1, y2 - y1)
            : new Rectangle(),
        nonscaling
    };
}
// Unites the bounds with the item's own shadow, which canvas casts in the
// item's coordinates, and blurs up to three standard deviations of half its
// shadowBlur each, see setShadow() in draw.ts:
function uniteShadow(item, rect, matrix) {
    const style = item._style;
    if (item._castsShadow &&
        style._get('shadowColor', true) &&
        !item.isEmpty()) {
        const mx = matrix?._shiftless() ?? new Matrix();
        const offset = mx.transform(style._get('shadowOffset', true));
        const blur = mx.transform(new Point(style._get('shadowBlur', true), 0));
        return rect.unite(new Rectangle(rect.point.add(offset), rect.size).expand(blur.length * 3));
    }
    else {
        return rect;
    }
}
