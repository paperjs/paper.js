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
  EPSILON,
  HitResult,
  Matrix,
  Point,
  Size,
  corners,
  getItemBounds,
  hyphenate
} from '../internal.ts'
import type { PointLike } from '../basic/Point.ts'
import type { Rectangle } from '../basic/Rectangle.ts'
import type { PathItem } from '../path/PathItem.ts'
import type { Item } from './Item.ts'
import type { Project } from './Project.ts'
import type { HitTestOptions, HitType } from './HitResult.ts'

const { abs, hypot, max } = Math

const hitTestBoundsOptions = { internal: true, stroke: true, handle: true }

// NOTE: Documentation is in Item#hitTest(), which Project shares
export function hitTest(
  owner: Item | Project,
  point: PointLike,
  options?: HitTestOptions
): HitResult | null {
  return owner._hitTest(Point.from(point), getOptions(owner, options))
}

// NOTE: Documentation is in Item#hitTestAll(), which Project shares
export function hitTestAll(
  owner: Item | Project,
  point: PointLike,
  options?: HitTestOptions
): HitResult[] {
  const all: HitResult[] = []
  owner._hitTest(
    Point.from(point),
    Object.assign(Object.create(getOptions(owner, options)), { all })
  )
  return all
}

// The default tolerance is a distance in the view, as what is hit there is
// seen there, while hit-tests take theirs in project coordinates:
function getOptions(
  owner: Item | Project,
  options?: HitTestOptions
): HitTestOptions {
  const merged = HitResult.getOptions(options)
  const { view } = owner
  if (view) {
    if (options?.tolerance == null && merged.tolerance) {
      merged.tolerance /= view.zoom || 1
    }
    const viewMatrix = view._matrix
    if (!viewMatrix.isIdentity()) {
      merged._viewMatrix = viewMatrix
    }
  }
  return merged
}

// Hit-tests the children of the item or project, from the top down:
export function hitTestChildren(
  owner: Item | Project,
  point: Point,
  options: HitTestOptions,
  viewMatrix?: Matrix | null,
  exclude?: Item | null
): HitResult | null {
  const children = owner._children
  if (children) {
    // Loop backwards, so items that get drawn last are tested first.
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i]
      const result = (
        child !== exclude &&
        child._hitTest(point, options, viewMatrix)
      )
      // Only return the found result if we're not asked to collect
      // all matches through hitTestAll()
      if (result && !options.all) {
        return result
      }
    }
  }
  return null
}

// Hit-tests a single item and its children, see Item#_hitTest():
export function hitTestItem(
  item: Item,
  point: Point,
  options: HitTestOptions,
  parentViewMatrix?: Matrix | null
): HitResult | null {
  // Shells of hosted items are rejected by their bounds below, as
  // checking for emptiness would load them:
  if (
    item._locked ||
    !item._visible ||
    item._guide && !options.guides ||
    !item._shell && item.isEmpty()
  ) {
    return null
  }

  // Transform point to local coordinates first so singular matrices bail early
  // without allocating view/tolerance/bounds structures:
  const matrix = item._matrix
  const isIdentity = parentViewMatrix && matrix.isIdentity()
  // If this is the first one in the recursion, the point is in global
  // coordinates, so transform it by the item's globalMatrix:
  const pointMatrix = parentViewMatrix ? matrix : item._getGlobalMatrix()
  const localPoint = isIdentity ? point : pointMatrix._inverseTransform(point)
  if (!localPoint) {
    return null
  }
  // Keep the accumulated matrices up to this item in options, so we
  // can keep calculating the correct _tolerancePadding values.
  const itemViewMatrix = item.view._matrix
  if (itemViewMatrix !== options._viewMatrix && !itemViewMatrix.isIdentity()) {
    options._viewMatrix = itemViewMatrix
    options._viewMatrixInverse = itemViewMatrix.inverted()
  }
  const hasViewMatrix = !!options._viewMatrix
  const viewMatrix = parentViewMatrix
    ? isIdentity
      ? parentViewMatrix
      : parentViewMatrix.appended(matrix)
    : hasViewMatrix
      ? pointMatrix.prepended(options._viewMatrix)
      : pointMatrix
  // Calculate the transformed padding as 2D size that describes the
  // transformed tolerance circle / ellipse. Make sure it's never 0
  // since we're using it for division (see checkPoint()).
  // HitResult.getOptions() sets the tolerance:
  const tolerance = max(options.tolerance!, EPSILON)
  // Hit-tests are performed in the item's local coordinate space,
  // while the tolerance is in project coordinates. Extract the shiftless global
  // matrix directly to avoid intermediate Matrix allocations:
  const vv = viewMatrix._values
  let ga = vv[0]
  let gb = vv[1]
  let gc = vv[2]
  let gd = vv[3]
  if (hasViewMatrix) {
    const viewInv = (options._viewMatrixInverse ??=
      options._viewMatrix!.inverted()!)
    const iv = viewInv._values
    const a = ga
    const b = gb
    const c = gc
    const d = gd
    ga = iv[0] * a + iv[2] * b
    gb = iv[1] * a + iv[3] * b
    gc = iv[0] * c + iv[2] * d
    gd = iv[1] * c + iv[3] * d
  }
  const det = abs(ga * gd - gb * gc)
  const padX = max(det ? tolerance * hypot(gd, gc) / det : tolerance, EPSILON)
  const padY = max(det ? tolerance * hypot(gb, ga) / det : tolerance, EPSILON)
  options._tolerancePadding = new Size(padX, padY)
  // Check if the point is within the bounds including stroke and handles
  // + tolerance, but only if the item does not have children, since
  // we'd have to travel up the chain already to determine these bounds.
  // Shells of hosted items know them without loading their children, and
  // a pivot can lie outside the bounds, to be hit there as the position:
  if (
    (item._shell || !item._children) &&
    !(options.position && item._pivot)
  ) {
    const rect = getItemBounds(item, null, hitTestBoundsOptions)
    if (
      localPoint.x < rect.x - padX ||
      localPoint.x > rect.x + rect.width + padX ||
      localPoint.y < rect.y - padY ||
      localPoint.y > rect.y + rect.height + padY
    ) {
      return null
    }
  }

  // See if we should check self (own content), by filtering for type,
  // guides and selected items if that's required.
  const shouldCheckSelf = !(
    options.guides && !item._guide ||
    options.selected && !item.selected ||
    options.class && !(item instanceof options.class)
  )
  const { match } = options
  // Set before checkPoint() reads a part of it:
  let bounds!: Rectangle
  let result: HitResult | null = null

  const filter = (hit: HitResult | HitResult[] | null): HitResult | null => {
    // Path#_hitTestSelf() returns a list of all its hits when we're
    // collecting them, see hitTestAll():
    if (Array.isArray(hit)) {
      return hit.map(filter).find(Boolean) ?? null
    }
    const matched = hit && (!match || match(hit)) ? hit : null
    // If we're collecting all matches, add it to options.all, with its
    // point in project coordinates, as it won't be returned through the
    // ancestors that transform it below:
    if (matched && options.all) {
      if (matched.point) {
        matched.point = item.globalMatrix.transform(matched.point)
      }
      options.all.push(matched)
    }
    return matched
  }

  const checkPoint = (type: HitType, part?: string) => {
    // The position is in the parent's coordinates, so take it into ours:
    const target = part
      ? (bounds as Record<string, any>)[part]
      : matrix._inverseTransform(item.position)
    // Since there are transformations, we cannot simply use a numerical
    // tolerance value. Instead, we divide by a padding size, see above.
    const dx = (localPoint.x - target.x) / padX
    const dy = (localPoint.y - target.y) / padY
    if (dx * dx + dy * dy <= 1) {
      return new HitResult(type, item, {
        name: part ? hyphenate(part) : type,
        point: target
      })
    }
    return null
  }

  const shouldCheckPosition = options.position
  const shouldCheckCenter = options.center
  const shouldCheckBounds = options.bounds
  // Ignore top level layers by checking for _parent:
  if (
    shouldCheckSelf &&
    item._parent &&
    (shouldCheckPosition || shouldCheckCenter || shouldCheckBounds)
  ) {
    if (shouldCheckCenter || shouldCheckBounds) {
      // Get the internal, untransformed bounds, as we check against
      // transformed points.
      bounds = item.internalBounds
    }
    result = (
      shouldCheckPosition && checkPoint('position') ||
      shouldCheckCenter && checkPoint('center', 'center') ||
      null
    )
    if (!result && shouldCheckBounds) {
      for (const name in corners) {
        result = checkPoint('bounds', name)
        if (result) {
          break
        }
      }
    }
    result = filter(result)
  }

  if (!result) {
    const { all } = options
    const hitCount = all ? all.length : 0
    result = item._hitTestChildren(localPoint, options, viewMatrix)
    if (!result && shouldCheckSelf) {
      // Reuse child hit status for hitTestAll() without filters so containers
      // (Group#_hitTestSelf) don't re-traverse their subtrees a second time:
      const prevChildHit = options._childHit
      options._childHit =
        all && !options.match && !options.class
          ? (all[hitCount] ?? false)
          : undefined
      try {
        result = filter(
          item._hitTestSelf(
            localPoint,
            options,
            viewMatrix,
            // If the item has a non-scaling stroke, we need to
            // apply the inverted viewMatrix to stroke dimensions.
            item.strokeScaling ? null : viewMatrix._shiftless().invert()
          )
        )
      } finally {
        options._childHit = prevChildHit
      }
    }
  }
  // Transform the point back to the outer coordinate system, unless it
  // was collected in project coordinates already, see filter():
  if (result?.point && !options.all) {
    result.point = pointMatrix.transform(result.point)
  }
  return result
}

// NOTE: Documentation is in Item#intersects()
export function intersectsItem(
  item1: Item,
  item2: Item,
  matrix?: Matrix | null
): boolean {
  const path1 = item1._asPathItem()
  const path2 = item2._asPathItem()
  const matrix1 = path1._matrix
  const matrix2 = matrix ?? path2._matrix

  // Checks whether a point of any of the path's sub-paths lies inside
  // the other path, which then contains it, as the outlines don't cross:
  function contains(
    path: PathItem, matrix: Matrix,
    other: PathItem, otherMatrix: Matrix
  ) {
    for (const child of path._getPaths()) {
      const segment = child._segments[0]
      const point = (
        segment &&
        otherMatrix._inverseTransform(matrix._transformPoint(segment._point))
      )
      if (point && other._contains(point)) {
        return true
      }
    }
    return false
  }

  // Tell getIntersections() to return as soon as some intersections are
  // found, because all we care for here is there are some or none:
  return (
    path1.getIntersections(path2, null, matrix, true).length > 0 ||
    contains(path2, matrix2, path1, matrix1) ||
    contains(path1, matrix1, path2, matrix2)
  )
}
