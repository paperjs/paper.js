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
import { Change, ChangeFlag, HitResult, Item, clipToGeometry, drawGeometry, drawItem, groupStyleDefaults, isPlainObject, registerClasses, transformItem } from "../internal.js";
/**
 * A Group is a collection of items. When you transform a Group, its children
 * are treated as a single unit without changing their relative positions.
 */
export class Group extends Item {
    constructor(...args) {
        const [arg] = args;
        super(!args.length || isPlainObject(arg)
            ? arg
            : { children: Array.isArray(arg) ? arg : args });
    }
    // Groups unify their children's styles, so they serialize none of their
    // own:
    // @override
    _getStyleFields() {
        return null;
    }
    // Groups pass the styles of text on to their children:
    // @override
    _getStyleDefaults() {
        return groupStyleDefaults;
    }
    // Styles set on groups apply to their children, and read as theirs:
    // @override
    _getStyles() {
        const children = this._children;
        return children.length > 0 ? children.map(child => child._style) : null;
    }
    _changed(flags) {
        super._changed(flags);
        if (flags & (ChangeFlag.CHILDREN | ChangeFlag.CLIPPING)) {
            // Clear cached clip item whenever hierarchy changes
            this._clipItem = undefined;
        }
    }
    _getClipItem() {
        // NOTE: _clipItem is the child that has _clipMask set to true.
        let clipItem = this._clipItem;
        // Distinguish null (no clipItem set) and undefined (clipItem was not
        // looked for yet).
        if (clipItem === undefined) {
            clipItem = this._children.find(child => child._clipMask) ?? null;
            this._clipItem = clipItem;
        }
        return clipItem;
    }
    /**
     * Specifies whether the group item is to be clipped. When setting to
     * `true`, the first child in the group is automatically defined as the
     * clipping mask.
     *
     * @example {@paperscript}
     * var star = Path.star({
     *     center: view.center,
     *     points: 6,
     *     radius1: 20,
     *     radius2: 40,
     *     fillColor: 'red'
     * });
     *
     * var circle = Path.circle({
     *     center: view.center,
     *     radius: 25,
     *     strokeColor: 'black'
     * });
     *
     * // Create a group of the two items and clip it:
     * var group = new Group(circle, star);
     * group.clipped = true;
     *
     * // Let's animate the circle:
     * function onFrame(event) {
     *     var offset = Math.sin(event.count / 30) * 30;
     *     circle.position.x = view.center.x + offset;
     * }
     */
    get clipped() {
        return !!this._getClipItem();
    }
    set clipped(clipped) {
        const child = this.firstChild;
        if (child) {
            child.clipMask = clipped;
        }
    }
    /**
     * Replaces the group with its children, which keep their place: the
     * group's matrix is applied to them, and its clipping mask is released.
     * The group's own appearance, its opacity, blend mode and effects, goes
     * with it.
     *
     * @return the children, or `null` if the group has no parent
     */
    ungroup() {
        if (!this._parent) {
            return null;
        }
        const children = this._children.slice();
        const clipItem = this._getClipItem();
        const matrix = this._matrix;
        if (clipItem) {
            clipItem.clipMask = false;
        }
        // Transform the children by the group's matrix, which they apply to
        // their content or their own matrix, depending on their applyMatrix:
        if (!matrix.isIdentity()) {
            for (const child of children) {
                transformItem(child, matrix);
            }
        }
        return this.replaceWith(...children) ? children : null;
    }
    /**
     * Specifies whether the group is isolated, drawn through a temporary
     * canvas, so that the blend modes of its children only apply within it,
     * like CSS's `isolation: isolate`. Without it, a compositing mode such as
     * `'destination-out'` affects everything drawn below the group, also in
     * other layers. Groups with an {@link Item#opacity} below 1 or a
     * {@link Item#blendMode} are isolated anyway, and buffered groups always,
     * see {@link #buffered}.
     *
     * @default false
     */
    get isolated() {
        return this._isolated || this._buffered;
    }
    set isolated(isolated) {
        this._isolated = !!isolated;
        this._changed(Change.ATTRIBUTE);
    }
    /**
     * Specifies whether the group is buffered: when a view draws it, it draws
     * its content into a canvas of its own, which it keeps, and only draws
     * into it again when something in the group changes, or the part of it
     * that the view shows does, e.g. after zooming or panning. Otherwise, the
     * view only composites the buffer, with the group's {@link Item#opacity}
     * and {@link Item#blendMode}. This pays off for large groups and layers
     * that rarely change, such as a complex background below animated items.
     *
     * It doesn't pay off when the buffer is drawn again on every frame: while
     * the view pans or zooms on every frame, while the group itself is moved
     * or transformed, or when an item inside it is animated. Put animated
     * items into another group or layer instead.
     *
     * The buffer costs memory: it covers the part of the group that the view
     * shows, at up to `width × height × 4 × pixelRatio²` bytes for a group
     * that fills the whole view.
     *
     * Buffered groups are always {@link #isolated}: the blend modes of their
     * children only apply within them, not to the items below them, also in
     * other layers.
     *
     * Hit-testing, SVG export, {@link Item#rasterize()} and drawing into other
     * canvases than the view's don't use the buffer.
     *
     * A buffered group keeps one buffer, so inside a {@link SymbolDefinition}
     * that is placed several times, it draws into it again for each placement.
     * Changes to any symbol definition make all buffers stale, as do forced
     * updates through `view.update(true)`.
     *
     * @default false
     *
     * @example {@paperscript height=200}
     * // Draw many circles into a buffered layer, which is drawn once, while
     * // the circle in the layer above moves on every frame:
     * var background = project.activeLayer;
     * background.buffered = true;
     * for (var i = 0; i < 2000; i++) {
     *     Path.circle({
     *         center: Point.random() * view.size,
     *         radius: 5 + Math.random() * 10,
     *         fillColor: { hue: Math.random() * 360, saturation: 0.5,
     *                 brightness: 1 },
     *         opacity: 0.5
     *     });
     * }
     *
     * var circle = Path.circle({
     *     center: view.center,
     *     radius: 20,
     *     fillColor: 'black'
     * });
     * new Layer([circle]);
     *
     * function onFrame(event) {
     *     circle.position.x = view.center.x + Math.sin(event.time) * 100;
     * }
     */
    get buffered() {
        return this._buffered;
    }
    set buffered(buffered) {
        this._buffered = !!buffered;
        // Start without a buffer, and free it when turned off:
        this._buffer = null;
        this._changed(Change.ATTRIBUTE);
    }
    // Groups also read as selected through their children, and select them:
    // @override
    get selected() {
        return this._children.some(child => child.selected) || super.selected;
    }
    set selected(selected) {
        for (const child of this._children) {
            child.selected = selected;
        }
        super.selected = selected;
    }
    _remove(options) {
        // Free the buffer of removed groups:
        this._buffer = null;
        return super._remove(options);
    }
    _serialize(options, dictionary) {
        // #isolated also reads true for buffered groups, and #selected through
        // the children, which store their own selection. Only store the group's:
        return super._serialize(options, dictionary, {
            isolated: !this._isolated,
            selected: !super.selected
        });
    }
    _getBounds(matrix, options) {
        const clipItem = this._getClipItem();
        return clipItem
            ? clipItem._getCachedBounds(clipItem._matrix.prepended(matrix), { ...options, stroke: false, shadow: false })
            : super._getBounds(matrix, options);
    }
    _hitTestChildren(point, options, viewMatrix) {
        const clipItem = this._getClipItem();
        return !clipItem || clipItem.contains(point)
            ? super._hitTestChildren(point, options, viewMatrix, clipItem)
            : null;
    }
    _hitTestSelf(point, options, viewMatrix) {
        // A group is hit wherever one of its children is hit, as in Illustrator.
        // Without filters or the collecting of all hits, the children were
        // already tested without result:
        const childHit = options._childHit;
        if (childHit !== undefined) {
            if (!childHit)
                return null;
            const hit = new HitResult(childHit.type, this, childHit.point
                ? {
                    point: this._getGlobalMatrix()._inverseTransform(childHit.point),
                    name: childHit.name,
                    segment: childHit.segment,
                    location: childHit.location
                }
                : {
                    name: childHit.name,
                    segment: childHit.segment,
                    location: childHit.location
                });
            return hit;
        }
        if (options.match || options.class || options.all) {
            const result = this._hitTestChildren(point, Object.assign(Object.create(options), {
                all: null,
                match: null,
                class: null
            }), viewMatrix);
            if (result) {
                result.item = this;
            }
            return result;
        }
        return null;
    }
    _draw(ctx, param) {
        const clipItem = this._getClipItem();
        if (clipItem && !param.isCollecting) {
            clipToGeometry(clipItem, ctx);
        }
        // Drawn in steps, the group only draws some of its children in each:
        const children = this._children;
        const { from = 0, to = children.length } = param.range ?? {};
        // Children drawn on a canvas of their own clip it again, see drawItem():
        param = Object.assign(Object.create(param), { clipItem, range: undefined });
        for (let i = from; i < to; i++) {
            const child = children[i];
            if (child !== clipItem) {
                drawItem(child, ctx, param);
            }
        }
    }
    // The geometry of a group is that of its children, as in a compound path. A
    // single path can only add up shapes, so a nested clip item can't intersect
    // them. Leave it out, which clips with all of the clipped content (#1618):
    _drawGeometry(ctx, matrix) {
        const clipItem = this._getClipItem();
        for (const child of this._children) {
            if (child !== clipItem) {
                drawGeometry(child, ctx, matrix);
            }
        }
    }
    static {
        registerClasses({ Group: this });
        Object.assign(this.prototype, {
            _hasChildren: true,
            _selectBounds: false,
            _serializeFields: {
                ...Item.prototype._serializeFields,
                isolated: false,
                buffered: false,
                children: []
            },
            _isolated: false,
            _buffered: false,
            _attributes: [...Item.prototype._attributes, '_isolated', '_buffered']
        });
    }
}
