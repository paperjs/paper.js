import { Item } from '../internal.ts';
import type { ItemProps } from './props.ts';
import type { Point } from '../basic/Point.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { Rectangle } from '../basic/Rectangle.ts';
import type { Style, StyleValues, TextStyleProperties } from '../style/Style.ts';
import type { HitResult, HitTestOptions } from './HitResult.ts';
import type { DrawParam, SelectionTarget } from './draw.ts';
import type { Color } from '../style/Color.ts';
import type { BoundsOptions } from './Item.ts';
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts';
/**
 * A Group is a collection of items. When you transform a Group, its children
 * are treated as a single unit without changing their relative positions.
 */
export declare class Group extends Item {
    _children: Item[];
    _isolated: boolean;
    _buffered: boolean;
    _clipItem: Item | null | undefined;
    /**
     * Creates a new Group item and places it at the top of the active layer.
     *
     * @param children an array of children that will be added to the newly
     *     created group
     *
     * @example {@paperscript}
     * // Create a group containing two paths:
     * var path = new Path([100, 100], [100, 200]);
     * var path2 = new Path([50, 150], [150, 150]);
     *
     * // Create a group from the two paths:
     * var group = new Group([path, path2]);
     *
     * // Set the stroke color of all items in the group:
     * group.strokeColor = 'black';
     *
     * // Move the group to the center of the view:
     * group.position = view.center;
     *
     * @example {@paperscript height=320}
     * // Click in the view to add a path to the group, which in turn is rotated
     * // every frame:
     * var group = new Group();
     *
     * function onMouseDown(event) {
     *     // Create a new circle shaped path at the position
     *     // of the mouse:
     *     var path = Path.circle(event.point, 5);
     *     path.fillColor = 'black';
     *
     *     // Add the path to the group's children list:
     *     group.addChild(path);
     * }
     *
     * function onFrame(event) {
     *     // Rotate the group by 1 degree from
     *     // the centerpoint of the view:
     *     group.rotate(1, view.center);
     * }
     */
    constructor(children?: Item[]);
    /**
     * Creates a new Group item and places it at the top of the active layer.
     *
     * @param object an object containing the properties to be set on the group
     *
     * @example {@paperscript}
     * var path = new Path([100, 100], [100, 200]);
     * var path2 = new Path([50, 150], [150, 150]);
     *
     * // Create a group from the two paths:
     * var group = new Group({
     *     children: [path, path2],
     *     // Set the stroke color of all items in the group:
     *     strokeColor: 'black',
     *     // Move the group to the center of the view:
     *     position: view.center
     * });
     */
    constructor(object: ItemProps<Group>);
    /**
     * Creates a new Group item from the passed items and places it at the top
     * of the active layer.
     *
     * @param children the items that will be added to the newly created group
     *
     * @example {@paperscript}
     * var path = new Path([100, 100], [100, 200]);
     * var path2 = new Path([50, 150], [150, 150]);
     *
     * // Create a group from the two paths:
     * var group = new Group(path, path2);
     * group.strokeColor = 'black';
     */
    constructor(...children: Item[]);
    _getStyleFields(): null;
    _getStyleDefaults(): StyleValues;
    _getStyles(): Style[] | null;
    _changed(flags: number): void;
    _getClipItem(): Item | null;
    /**
     * Specifies whether the group item is to be clipped. When setting to
     * `true`, the first child in the group is automatically defined as the
     * clipping mask, unless another child already is. When setting to `false`,
     * the clipping mask is released, wherever it is in the group.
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
    get clipped(): boolean;
    set clipped(clipped: boolean);
    /**
     * Replaces the group with its children, which keep their place: the
     * group's matrix is applied to them, and its clipping mask is released.
     * The group's own appearance, its opacity, blend mode and effects, goes
     * with it.
     *
     * @return the children, or `null` if the group has no parent
     */
    ungroup(): Item[] | null;
    /**
     * Specifies whether the group is isolated: the blend modes of its children
     * only apply within it, as with CSS's `isolation: isolate`, and the result
     * is drawn as one. Without it, a compositing mode such as
     * `'destination-out'` affects everything drawn below the group, also in
     * other layers. Groups with an {@link Item#opacity} below 1 or a
     * {@link Item#blendMode} are isolated anyway, and buffered groups always,
     * see {@link #buffered}.
     *
     * @default false
     */
    get isolated(): boolean;
    set isolated(isolated: boolean);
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
    get buffered(): boolean;
    set buffered(buffered: boolean);
    _remove(options?: Parameters<Item['_remove']>[0]): boolean;
    _serialize(options: JsonOptions, dictionary: JsonDictionary): Record<string, any>;
    _getBounds(matrix: Matrix | null, options: BoundsOptions): Rectangle | {
        rect: Rectangle;
        nonscaling: boolean;
    };
    _hitTestChildren(point: Point, options: HitTestOptions, viewMatrix?: Matrix | null): HitResult | null;
    _hitTestSelf(point: Point, options: HitTestOptions, viewMatrix?: Matrix | null): HitResult | null;
    _draw(ctx: CanvasRenderingContext2D, param: DrawParam): void;
    _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null): void;
    _drawSelected(target: SelectionTarget, matrix: Matrix, color: Color | null): void;
}
export interface Group extends TextStyleProperties {
}
