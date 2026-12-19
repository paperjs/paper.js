import { Matrix, Rectangle } from '../internal.ts';
import type { InternalBoundsOptions, Item } from './Item.ts';
import type { ItemDefinition } from './ItemDefinition.ts';
import type { StrokeAlignment } from '../values/path.ts';
export type CachedBounds = {
    rect: Rectangle;
    nonscaling: boolean;
    stroke?: boolean;
    shadow?: boolean;
    internal?: boolean;
};
export declare function getItemBounds(item: Item, matrix?: Matrix | InternalBoundsOptions | null, options?: InternalBoundsOptions): Rectangle;
/**
 * Deals with the calling of _getBounds(), recursive matrix concatenation and
 * all the caching, behind Item#_getCachedBounds(), which hosted shells
 * override.
 *
 * @private
 */
export declare function getCachedBounds(item: Item, matrix: Matrix | null | undefined, options: InternalBoundsOptions, noInternal?: boolean): {
    rect: Rectangle;
    nonscaling: boolean;
};
export declare function getBoundsCacheKey(options: InternalBoundsOptions, internal?: boolean): string;
/**
 * Returns the correct matrix to use to transform stroke related geometries
 * when calculating bounds: the item's matrix if {@link Item#strokeScaling} is
 * `true`, otherwise the parent's inverted view matrix. The returned matrix
 * is always shiftless, meaning its translation vector is reset to zero.
 *
 * @private
 */
export declare function getStrokeMatrix(item: Item, matrix: Matrix | null | undefined, options?: InternalBoundsOptions): Matrix | null;
export declare function getStrokeAlignment(item: Item): StrokeAlignment;
export declare function setStrokeBounds(item: Item, rect: Rectangle): void;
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
export declare function updateBoundsCache(parent: Item | ItemDefinition | null | undefined, item?: Item): void;
/**
 * Clears cached bounds of all items that the children of the item are
 * contributing to. See updateBoundsCache() for an explanation why this
 * information is stored on parents, not the children themselves.
 *
 * @private
 */
export declare function clearBoundsCache(item: Item | ItemDefinition): void;
/**
 * Gets the combined bounds of all specified items, each transformed by the
 * matrix that getMatrix() returns for it.
 *
 * @private
 */
export declare function getCombinedBounds(items: Item[], getMatrix: (item: Item) => Matrix | null, options?: InternalBoundsOptions): {
    rect: Rectangle;
    nonscaling: boolean;
};
