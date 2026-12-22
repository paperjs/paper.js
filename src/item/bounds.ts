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

import {
  ChangeFlag,
  CompoundPath,
  EPSILON,
  GEOMETRIC_EPSILON,
  Group,
  Matrix,
  PathItem,
  Point,
  Rectangle,
  Shape,
  isInheritingStyle,
  transformItem
} from '../internal.ts'
import type { InternalBoundsOptions, Item } from './Item.ts'
import type { ItemDefinition } from './ItemDefinition.ts'
import type { StrokeAlignment } from '../values/path.ts'

const { abs, min, max } = Math

// The bounds that Item#_bounds caches by their options, see getCachedBounds():
export type CachedBounds = {
  rect: Rectangle
  nonscaling: boolean
  stroke?: boolean
  shadow?: boolean
  internal?: boolean
}

// NOTE: Documentation is in Item#getBounds()
export function getItemBounds(
  item: Item,
  matrix?: Matrix | InternalBoundsOptions | null,
  options?: InternalBoundsOptions
): Rectangle {
  const hasMatrix = options || matrix instanceof Matrix
  const rawOptions = hasMatrix ? options : (matrix as InternalBoundsOptions)
  const itemOptions = item._boundsOptions
  // Pass on the item as cacheItem, so the children can setup _boundsCache
  // structures for it. Whether the bounds can be cached is only known once
  // they are calculated, see getCachedBounds():
  const boundsOptions: InternalBoundsOptions = itemOptions
    ? { ...rawOptions, ...itemOptions, cacheItem: item }
    : rawOptions
      ? { ...rawOptions, cacheItem: item }
      : { cacheItem: item }
  return item._getCachedBounds(
    hasMatrix ? (matrix as Matrix) : null,
    boundsOptions
  ).rect
}

/**
 * Deals with the calling of _getBounds(), recursive matrix concatenation and
 * all the caching, behind Item#_getCachedBounds(), which hosted shells
 * override.
 *
 * @private
 */
export function getCachedBounds(
  item: Item,
  matrix: Matrix | null | undefined,
  options: InternalBoundsOptions,
  noInternal?: boolean
): { rect: Rectangle; nonscaling: boolean } {
  // See if we can cache these bounds. We only cache the bounds
  // transformed with the internally stored _matrix, (the default if no
  // matrix is passed).
  // Do not transform by the internal matrix for internal, untransformed
  // bounds.
  const internal = options.internal && !noInternal
  const { cacheItem } = options
  const _matrix = internal ? null : item._matrix._orNullIfIdentity()
  // A passed identity matrix still replaces the internal matrix:
  const transform = matrix ? matrix._orNullIfIdentity() : _matrix
  // Create a key for caching, reflecting all bounds options. Bounds measured
  // through a symbol item can depend on its stroke and shadow, so they aren't
  // cached, see isInheritingStyle():
  const cacheKey = (
    cacheItem &&
    !isInheritingStyle(ChangeFlag.STROKE) &&
    (transform ? transform.equals(_matrix) : !_matrix) &&
    getBoundsCacheKey(options, internal)
  )
  // Only items whose bounds come from other items need to pass the
  // cacheItem chain on, so that clearing caches propagates up:
  const isIntermediate = (
    cacheKey &&
    cacheItem !== item &&
    (item._children || item._definition)
  )
  let bounds = item._bounds
  // NOTE: This needs to happen before returning cached values, since even
  // then, _boundsCache needs to be kept up-to-date. The item's own bounds
  // don't depend on its siblings, so their changes don't need to clear them:
  if (cacheItem !== item) {
    updateBoundsCache(item._parent || item._symbol, cacheItem)
  }
  if (isIntermediate) {
    updateBoundsCache(item, cacheItem)
  }
  const cached = cacheKey && bounds?.[cacheKey]
  // Hosted shells also fill in stroke bounds that don't scale, which depend
  // on the view, see Hosting#getBoundsCache():
  if (cached && !(options.stroke && cached.nonscaling)) {
    return {
      rect: cached.rect.clone(),
      nonscaling: cached.nonscaling
    }
  }
  const result = item._getBounds(
    transform,
    isIntermediate ? { ...options, cacheItem: item } : options
  )
  // _getBounds() returns either a Rectangle or { rect, nonscaling }:
  let { rect, nonscaling = false } =
    result instanceof Rectangle ? { rect: result } : result
  if (options.shadow) {
    rect = uniteShadow(item, rect, transform)
  }
  // The style of a group merges those of its children at a cost, and they
  // have told already:
  if (!(item instanceof Group)) {
    const { stroke } = item.style._getPaint()
    nonscaling ||= !!stroke && !stroke.scaling
  }
  // If we can cache the result, update the _bounds cache structure before
  // returning. Stroke bounds that don't scale depend on the zoom level of
  // the view, so they can't be cached:
  if (cacheKey && !(options.stroke && nonscaling)) {
    if (!bounds) {
      item._bounds = bounds = {}
    }
    bounds[cacheKey] = {
      rect: rect.clone(),
      nonscaling,
      stroke: options.stroke,
      shadow: options.shadow,
      // Mark as internal, so Item#transform() won't transform it
      internal
    }
  }
  return { rect, nonscaling }
}

export function getBoundsCacheKey(
  options: InternalBoundsOptions,
  internal?: boolean
): string {
  // Keys that read as numbers, like '1010', would be kept as array elements,
  // which are slow to loop over, see transformItem():
  return (
    (options.stroke ? 's' : '-') +
    (options.handle ? 'h' : '-') +
    (options.shadow ? 'd' : '-') +
    (internal ? 'i' : '-')
  )
}

/**
 * Returns the correct matrix to use to transform stroke related geometries
 * when calculating bounds: the item's matrix if {@link Item#strokeScaling} is
 * `true`, otherwise the parent's inverted view matrix. The returned matrix
 * is always shiftless, meaning its translation vector is reset to zero.
 *
 * @private
 */
export function getStrokeMatrix(
  item: Item,
  matrix: Matrix | null | undefined,
  options?: InternalBoundsOptions
): Matrix | null {
  const isScaling = item.style.strokeScaling
  const parent = options?.internal ? item : item._parent ?? item._symbol?._item
  // Without a parent, only the view scales the item:
  let mx = isScaling
    ? matrix
    : (parent?.viewMatrix ?? item.view._matrix.clone()).invert()
  const transform = isScaling && options?.transform
  // When predicting the bounds after a transformation, see
  // Item#strokeBounds, it doesn't scale the strokes of items that apply it
  // to their content, all the way up to the transformed item:
  if (transform) {
    for (
      let owner: Item | null = item;
      owner?._applyMatrix;
      owner = owner._parent
    ) {
      if (owner === transform.item) {
        mx = transform.matrix.inverted()?.appended(mx) ?? null
        break
      }
    }
  }
  return mx?._shiftless() ?? null
}

// Returns where the stroke of the item sits, see Style#strokeAlignment. Only
// closed paths, compound paths of them and shapes have an inside, so other
// strokes stay centred. The paths of compound paths follow their compound
// path, in its style:
export function getStrokeAlignment(item: Item): StrokeAlignment {
  const owner = item._parent instanceof CompoundPath ? item._parent : item
  const isClosed =
    owner instanceof PathItem ? owner.closed : owner instanceof Shape
  return isClosed ? owner._style._getOwn('strokeAlignment') : 'center'
}

// The steps that setStrokeBounds() takes at most, and the change of the
// scales, relative to them, that it estimates the derivatives from:
const maxSolverSteps = 16
const derivativeStep = 1e-6

// Scales and moves the item so that its stroke bounds become the rectangle:
export function setStrokeBounds(item: Item, rect: Rectangle) {
  const bounds = item.getBounds()
  const { center } = bounds
  // Negative sizes mirror the item, as in the bounds setter:
  const signX = rect.width < 0 ? -1 : 1
  const signY = rect.height < 0 ? -1 : 1
  const width = abs(rect.width)
  const height = abs(rect.height)
  // Dimensions without size can't be scaled:
  const canScaleX = !!bounds.width
  const canScaleY = !!bounds.height
  // The smallest scale that keeps the matrix invertible, for
  // rectangles smaller than the stroke itself:
  const minScale = EPSILON
  const epsilon = GEOMETRIC_EPSILON
  let sx = 1
  let sy = 1

  const getMatrix = (sx: number, sy: number) =>
    new Matrix().scale(signX * sx, signY * sy, center)

  // Returns the stroke bounds that the item would have when scaled by sx and
  // sy, without transforming it. The strokes of items that apply the scaling
  // to their content keep their width, see getStrokeMatrix():
  const getStrokeBounds = (sx: number, sy: number) => {
    const matrix = getMatrix(sx, sy)
    return getItemBounds(item, matrix.appended(item._matrix), {
      stroke: true,
      transform: { matrix, item }
    })
  }

  // Under non-uniform scaling, the extent of the stroke changes with the
  // angles of miters, bevels and square caps, so solve for the scales
  // with Newton's method, estimating the derivatives from small changes:
  for (let i = 0; i < maxSolverSteps; i++) {
    const { size } = getStrokeBounds(sx, sy)
    const fx = canScaleX ? size.width - width : 0
    const fy = canScaleY ? size.height - height : 0
    if (abs(fx) < epsilon && abs(fy) < epsilon) {
      break
    }
    // Small changes, but large enough to be measured at tiny scales:
    const hx = max(sx, 1) * derivativeStep
    const hy = max(sy, 1) * derivativeStep
    const sizeX = getStrokeBounds(sx + hx, sy).size
    const sizeY = getStrokeBounds(sx, sy + hy).size
    const a = canScaleX ? (sizeX.width - size.width) / hx : 1
    const b = canScaleX && canScaleY ? (sizeY.width - size.width) / hy : 0
    const c = canScaleX && canScaleY ? (sizeX.height - size.height) / hx : 0
    const d = canScaleY ? (sizeY.height - size.height) / hy : 1
    const det = a * d - b * c
    if (!det) {
      break
    }
    const nx = max(sx - (fx * d - fy * b) / det, minScale)
    const ny = max(sy - (fy * a - fx * c) / det, minScale)
    // Stop where rectangles smaller than the stroke keep the scales at
    // their minimum:
    if (nx === sx && ny === sy) {
      break
    }
    sx = nx
    sy = ny
  }
  // Scale the item, and move the center of its stroke bounds to the
  // rectangle's center, which centers what can't be reached:
  transformItem(
    item,
    new Matrix()
      .translate(rect.center.subtract(getStrokeBounds(sx, sy).center))
      .append(getMatrix(sx, sy))
  )
}

/**
 * Sets up a boundsCache structure that keeps track of items that keep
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
export function updateBoundsCache(
  parent: Item | ItemDefinition | null | undefined,
  item?: Item
) {
  if (parent && item) {
    parent._boundsCache ??= new Set()
    parent._boundsCache.add(item)
  }
}

/**
 * Clears cached bounds of all items that the children of the item are
 * contributing to. See updateBoundsCache() for an explanation why this
 * information is stored on parents, not the children themselves.
 *
 * @private
 */
export function clearBoundsCache(item: Item | ItemDefinition) {
  // Clear the position as well, since it depends on bounds.
  const cache = item._boundsCache
  if (cache) {
    // Erase cache before looping, to prevent circular recursion.
    item._bounds = item._position = item._boundsCache = undefined
    for (const other of cache) {
      if (other !== item) {
        other._bounds = other._position = undefined
        // We need to recursively call clearBoundsCache(), as
        // when the cache for the other item's children is not
        // valid anymore, that propagates up the scene graph.
        if (other._boundsCache) {
          clearBoundsCache(other)
        }
      }
    }
  }
}

/**
 * Gets the combined bounds of all specified items, each transformed by the
 * matrix that getMatrix() returns for it.
 *
 * @private
 */
export function getCombinedBounds(
  items: Item[],
  getMatrix: (item: Item) => Matrix | null,
  options: InternalBoundsOptions = {}
): { rect: Rectangle; nonscaling: boolean } {
  let x1 = Infinity
  let x2 = -x1
  let y1 = x1
  let y2 = x2
  let nonscaling = false
  // NOTE: As soon as one child-item has non-scaling strokes, the full
  // bounds need to be considered non-scaling for caching purposes.
  for (const item of items) {
    // Item is handled if it is visible and not recursively empty.
    // This avoids errors with nested empty groups (#1467).
    if (item._visible && !item.isEmpty(true)) {
      // Pass true for noInternal, since even when getting
      // internal bounds for this item, we need to apply the
      // matrices to its children.
      const bounds = item._getCachedBounds(
        getMatrix(item),
        options,
        true
      )
      const { rect } = bounds
      x1 = min(rect.x, x1)
      y1 = min(rect.y, y1)
      x2 = max(rect.x + rect.width, x2)
      y2 = max(rect.y + rect.height, y2)
      if (bounds.nonscaling) {
        nonscaling = true
      }
    }
  }
  return {
    rect: isFinite(x1)
      ? new Rectangle(x1, y1, x2 - x1, y2 - y1)
      : new Rectangle(),
    nonscaling
  }
}

// Unites the bounds with the item's own shadow, which canvas casts in the
// item's coordinates, and blurs up to three standard deviations of half its
// shadowBlur each, see setShadow() in draw.ts:
function uniteShadow(
  item: Item,
  rect: Rectangle,
  matrix: Matrix | null
): Rectangle {
  const { shadow } = item._style._getPaint()
  if (item._castsShadow && shadow && !item.isEmpty()) {
    const mx = matrix?._shiftless() ?? new Matrix()
    const offset = mx.transform(shadow.offset)
    const blur = mx.transform(new Point(shadow.blur, 0))
    return rect.unite(
      new Rectangle(rect.point.add(offset), rect.size).expand(blur.length * 3)
    )
  } else {
    return rect
  }
}
