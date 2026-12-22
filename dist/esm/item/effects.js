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
import { ChangeFlag, Effect, EffectInstance, Group, Matrix, PathItem, getInheritedKey, itemStyleKeys, keepInherited, splice } from "../internal.js";
/**
 * The live effects of items, for `use(effects)` with `paper/core`, see the
 * `use()` function there.
 */
export const effects = {
    feature: {
        name: 'effects',
        Effect,
        insertEffects,
        removeEffects,
        getEffectOutput,
        getPreviewBounds
    }
};
// NOTE: Documentation is in Item#insertEffects()
export function insertEffects(item, index, effects) {
    const list = (item._effects ??= []);
    const inserted = effects.map(effect => {
        const instance = new EffectInstance(effect);
        instance._item = item;
        return instance;
    });
    // Keeps the indices of the effects up to date:
    splice(list, inserted, index, 0);
    item._changed(ChangeFlag.COMPOSITE);
    return inserted;
}
// NOTE: Documentation is in Item#removeEffects()
export function removeEffects(item, start = 0, end) {
    const list = item._effects;
    let removed = [];
    if (list) {
        removed = splice(list, null, start, (end ?? list.length) - start);
        for (const instance of removed) {
            instance._item = instance._index = null;
        }
        if (removed.length) {
            item._changed(ChangeFlag.COMPOSITE);
        }
        if (!list.length) {
            item._effects = null;
        }
    }
    return removed;
}
// NOTE: Documentation is in Item#getEffectOutput()
export function getEffectOutput(item, matrix) {
    const mx = hasNonScalingProfile(item)
        ? matrix?._orNullIfIdentity()?._shiftless() ?? null
        : null;
    // The art takes on the values that symbol items provide, so their output is
    // kept for each set of them:
    const key = getInheritedKey(itemStyleKeys);
    const cached = key !== null ? item._effectOutputs?.get(key) : undefined;
    if (cached &&
        cached.version === Effect._version &&
        (mx ? mx.equals(cached.matrix) : !cached.matrix)) {
        return cached.output;
    }
    const art = getEffectArt(item, matrix);
    const output = art ? item._applyEffects(art, mx) ?? art : null;
    if (key !== null) {
        keepInherited((item._effectOutputs ??= new Map()), key, {
            output,
            matrix: mx?.clone() ?? null,
            version: Effect._version
        });
    }
    return output;
}
// Returns a copy of the item for its effects to apply to, in its own
// coordinates, with the effects of its content expanded and without its own.
// Drawing the item applies its opacity and blend mode, so the copy has none:
export function getEffectArt(item, matrix) {
    const art = item.clone({ insert: false });
    art.effects = null;
    art.matrix = new Matrix();
    art.opacity = 1;
    art.blendMode = 'normal';
    function expand(source, copy, parentMatrix) {
        for (const [i, child] of (source._children ?? []).entries()) {
            // The copy has the same children as its source:
            const copied = copy._children[i];
            const childMatrix = parentMatrix
                ? parentMatrix.appended(child._matrix)
                : hasNonScalingProfile(child) && child.view
                    ? child.viewMatrix
                    : null;
            let output = child._getEffectOutput(childMatrix);
            if (output) {
                output = output.clone({ insert: false });
                output.transform(child._matrix);
                // The output takes the child's place in how the item draws it:
                output.opacity = child._opacity;
                output.blendMode = child._blendMode;
                output.visible = child._visible;
                output.clipMask = child._clipMask;
                copied.replaceWith(output);
            }
            else {
                expand(child, copied, childMatrix);
            }
        }
    }
    expand(item, art, matrix);
    return art;
}
// NOTE: Documentation is in Item#getPreviewBounds()
export function getPreviewBounds(item, matrix) {
    const output = item._getEffectOutput(hasNonScalingProfile(item) && item.view ? item.viewMatrix : null);
    const children = item._children;
    const clipItem = item instanceof Group ? item._getClipItem() : null;
    // Without effects in it, it's the item's own, and a clipped group's is its
    // clip item's:
    if (output || children && containsEffects(clipItem ?? item)) {
        let bounds = null;
        if (output) {
            bounds = output.getBounds({ stroke: true, shadow: true });
        }
        else if (clipItem) {
            bounds = getPreviewBounds(clipItem);
        }
        else {
            for (const child of children) {
                if (child._visible) {
                    const rect = getPreviewBounds(child);
                    bounds = bounds ? bounds.unite(rect) : rect;
                }
            }
        }
        if (bounds) {
            // The matrix maps the item's own coordinates, as in Item#getBounds():
            return (matrix ?? item._matrix)._transformBounds(bounds);
        }
    }
    return item.getBounds(matrix, { stroke: true, shadow: true });
}
function containsEffects(item) {
    return item._hasEffects() || !!item._children?.some(containsEffects);
}
function hasNonScalingProfile(item) {
    return item instanceof PathItem
        ? !item.style.strokeScaling && item._hasStrokeProfile()
        : !!item._children?.some(hasNonScalingProfile);
}
