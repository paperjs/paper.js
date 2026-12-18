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
import { Change, Effect, EffectInstance, Group, Matrix, splice } from "../internal.js";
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
    item._changed(Change.ATTRIBUTE);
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
            item._changed(Change.ATTRIBUTE);
        }
        if (!list.length) {
            item._effects = null;
        }
    }
    return removed;
}
// NOTE: Documentation is in Item#getEffectOutput()
export function getEffectOutput(item) {
    let output = item._effectOutput;
    if (output === undefined || item._effectVersion !== Effect._version) {
        const art = item._hasEffects() && getEffectArt(item);
        output = art ? item._applyEffects(art) ?? art : null;
        item._effectOutput = output;
        item._effectVersion = Effect._version;
    }
    return output;
}
// Returns a copy of the item for its effects to apply to, in its own
// coordinates, with the effects of its content expanded and without its own.
// Drawing the item applies its opacity and blend mode, so the copy has none:
export function getEffectArt(item) {
    const art = item.clone({ insert: false });
    art.effects = null;
    art.matrix = new Matrix();
    art.opacity = 1;
    art.blendMode = 'normal';
    function expand(source, copy) {
        for (const [i, child] of (source._children ?? []).entries()) {
            // The copy has the same children as its source:
            const copied = copy._children[i];
            let output = getEffectOutput(child);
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
                expand(child, copied);
            }
        }
    }
    expand(item, art);
    return art;
}
// NOTE: Documentation is in Item#getPreviewBounds()
export function getPreviewBounds(item, matrix) {
    const output = getEffectOutput(item);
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
