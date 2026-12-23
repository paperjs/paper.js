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
import { ChangeFlag, prependMatrix, resetMatrix } from "../internal.js";
const { abs } = Math;
// NOTE: Documentation is in Item#transform(). Without a matrix, it applies the
// item's own to its content where the flags ask for it:
export function transformItem(item, matrix, options) {
    const { _matrix } = item;
    const { recursively, setApplyMatrix, isDirect, strokes } = options ?? {};
    const hasMatrix = !_matrix.isIdentity();
    // Content that was drawn through a matrix so far has to look the same
    // once the matrix is applied to it, so its strokes scale along:
    const isKept = !isDirect && hasMatrix;
    const transformMatrix = matrix && !matrix.isIdentity();
    // If no matrix is provided, or the matrix is the identity, we might
    // still have some work to do: setApplyMatrix or recursively.
    let applyMatrix = (setApplyMatrix && item._canApplyMatrix || (item._applyMatrix &&
        // Don't apply _matrix if the result of concatenating with
        // matrix would be identity.
        (transformMatrix ||
            hasMatrix ||
            // Even if it's an identity matrix, we may still need to
            // recursively apply the matrix to children.
            recursively && item._children)));
    // Bail out if there is nothing to do.
    if (!transformMatrix && !applyMatrix) {
        return item;
    }
    // Prepend the internal matrix with the passed one:
    if (transformMatrix) {
        // Keep a backup of the last valid state before the matrix becomes
        // non-invertible. This is then used again in the bounds setter to
        // restore.
        if (!matrix.isInvertible() && _matrix.isInvertible()) {
            _matrix._backup = _matrix.values;
        }
        // When a new matrix was applied, we also need to transform gradient
        // color points. These always need transforming, regardless of
        // #applyMatrix, as they are defined in the parent's coordinate
        // system. Only the item's own colors, as the children of groups
        // transform theirs. Do this first, as gradients that fit the item take
        // their place from its bounds before the change:
        item._transformColors(matrix, options);
        // Change the values without notifying, as we're handling this after:
        prependMatrix(_matrix._values, matrix._values);
    }
    // Call Item#_transformContent() now, if we need to directly apply the
    // internal _matrix transformations to the item's content.
    // Application is not possible on Raster, PointText, SymbolItem, since
    // the matrix is where the actual transformation state is stored.
    if (applyMatrix &&
        (applyMatrix = item._transformContent(_matrix, isKept && !strokes ? { ...options, strokes: true } : options))) {
        // Pivot is provided in the parent's coordinate system, so transform
        // it along too.
        const pivot = item._pivot;
        if (pivot) {
            _matrix._transformPoint(pivot, pivot);
        }
        // Reset the internal matrix to the identity transformation if
        // it was possible to apply it, but do not notify owner of change.
        resetMatrix(_matrix._values);
        // Set the internal _applyMatrix flag to true if we're told to do so
        if (setApplyMatrix && item._canApplyMatrix) {
            item._applyMatrix = true;
        }
    }
    // Calling _changed will clear _bounds and _position, but depending
    // on matrix we can calculate and set them again, so preserve them,
    // along with the _boundsCache that lets changes in children clear them.
    const bounds = item._bounds;
    const boundsCache = item._boundsCache;
    const position = item._position;
    if (applyMatrix) {
        // Applying the matrix to the content resets it:
        item._changed(hasMatrix
            ? ChangeFlag.GEOMETRY | ChangeFlag.TRANSFORM
            : ChangeFlag.GEOMETRY);
    }
    else if (transformMatrix) {
        item._changed(ChangeFlag.TRANSFORM);
    }
    // Detect matrices that contain only translations, scaling and rotations by
    // multiples of 90°, and transform the cached _bounds and _position without
    // having to fully recalculate each time. Read from the values, as moving
    // items is too frequent for Matrix#decompose():
    const values = transformMatrix && bounds && matrix._values;
    const isUpright = values && values[1] === 0 && values[2] === 0;
    if (values && (isUpright || values[0] === 0 && values[3] === 0)) {
        const [a, b, c, d, tx, ty] = values;
        const isScaling = isUpright
            ? abs(a) !== 1 || abs(d) !== 1
            : abs(b) !== 1 || abs(c) !== 1;
        const isTranslation = isUpright && a === 1 && d === 1;
        // Transform the old bound by looping through all the cached
        // bounds in _bounds and transform each.
        for (const key in bounds) {
            const cache = bounds[key];
            // If any item involved in the determination of these bounds has
            // non-scaling strokes, or if a scaling matrix is applied to
            // the content without scaling its strokes, or any matrix but a
            // translation without transforming its shadows, delete the cache
            // now as it can't be preserved through the transformation.
            if (cache.nonscaling || (applyMatrix && (cache.stroke && isScaling ||
                cache.shadow && !isTranslation))) {
                delete bounds[key];
            }
            else if (applyMatrix || !cache.internal) {
                // If these are internal bounds, only transform them if the item
                // applied its matrix.
                const { rect } = cache;
                if (isTranslation) {
                    rect.x += tx;
                    rect.y += ty;
                }
                else {
                    matrix._transformBounds(rect, rect);
                }
            }
        }
        // The position follows from them when it's read, see Item#position:
        item._bounds = bounds;
        item._boundsCache = boundsCache;
    }
    else if (transformMatrix && position && item._pivot) {
        // If the item has a pivot defined, it means that the default
        // position defined as the center of the bounds won't shift with
        // arbitrary transformations and we can therefore update _position:
        item._position = matrix._transformPoint(position, position);
    }
    return item;
}
