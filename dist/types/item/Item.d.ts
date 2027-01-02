import { Emitter, HitResult, Layer, Matrix, Point, Project, Rectangle, Size, Style, SymbolDefinition } from '../internal.ts';
import type { PaperScope } from '../scope/PaperScope.ts';
import type { ExpandOptions } from './expand.ts';
import type { EffectInstance, EffectInstanceProps } from './EffectInstance.ts';
import type { Raster } from './Raster.ts';
import type { Tween } from '../anim/Tween.ts';
import type { PointLike, SelectablePoint } from '../basic/Point.ts';
import type { RectangleLike, SelectableRectangle } from '../basic/Rectangle.ts';
import type { ItemStyleProperties, StyleKey, StyleValues } from '../style/Style.ts';
import type { View } from '../view/View.ts';
import type { PathItem } from '../path/PathItem.ts';
import type { ItemDefinition } from './ItemDefinition.ts';
import type { BlendMode } from '../canvas/blendModes.ts';
import type { DrawParam, SelectionTarget } from './draw.ts';
import type { Color } from '../style/Color.ts';
import type { CachedBounds } from './bounds.ts';
import type { HitTestOptions } from './HitResult.ts';
import type { EventHandler, EventHandlers, EventType } from '../core/Emitter.ts';
import type { MouseEvent } from '../event/MouseEvent.ts';
import type { DrawEvent } from '../event/DrawEvent.ts';
import type { FrameEvent } from '../view/View.ts';
import type { ItemProps } from './props.ts';
import type { AlignedDash } from './draw.ts';
import type { PathValues } from '../values/path.ts';
import type { SvgExportOptions } from '../svg/svgExport.ts';
import type { SvgImportOptions } from '../svg/svgImport.ts';
import type { MatchOptions } from './query.ts';
import type { ExportJsonOptions, JsonDictionary, JsonOptions } from '../core/serialization.ts';
export type Handler<T = Item, E = any> = {
    handle(this: T, event: E, ...args: any[]): any;
}['handle'];
type TweenOptions = {
    duration?: number;
    easing?: string | ((t: number) => number);
    start?: boolean;
};
export type TransformOptions = {
    strokes?: boolean;
    gradients?: boolean;
    patterns?: boolean;
};
export type InternalTransformOptions = TransformOptions & {
    recursively?: boolean;
    setApplyMatrix?: boolean;
    isDirect?: boolean;
};
/**
 * The kinds of bounds that {@link Item#getBounds(matrix, options)} returns.
 */
export type BoundsOptions = {
    stroke?: boolean;
    handle?: boolean;
    shadow?: boolean;
    internal?: boolean;
};
export type InternalBoundsOptions = BoundsOptions & {
    cacheItem?: Item;
    transform?: {
        matrix: Matrix;
        item: Item;
    };
};
/**
 * The Item type allows you to access and modify the items in Paper.js
 * projects. Its functionality is inherited by different project item types
 * such as {@link Path}, {@link CompoundPath}, {@link Group}, {@link Layer} and
 * {@link Raster}. They each add a layer of functionality that is unique to
 * their type, but share the underlying properties and functions that they
 * inherit from Item.
 *
 * Apps can define items of their own by extending these classes. A subclass
 * passes the arguments of its constructor on to `super()`, as
 * {@link #clone()} creates copies through it. Its state is best kept in
 * {@link #data}, which copies, JSON and SVG carry along. Registering it with
 * `registerClasses()` from `paper` gives it a name in JSON, so that
 * importing creates it again, and SVG export writes it as the class it
 * extends. Drawing handlers of the class, such as `Badge.onDraw`, draw all
 * its items, see {@link Item.onDraw}.
 *
 * @example
 * import { Path, registerClasses } from 'paper'
 *
 * class Badge extends Path {
 *     get label() {
 *         return this.data.label
 *     }
 *
 *     set label(label) {
 *         this.data.label = label
 *     }
 * }
 * registerClasses({ Badge })
 *
 * var badge = new Badge({ segments: [[0, 0], [20, 0], [10, 15]] })
 * badge.label = 'New'
 * console.log(badge.clone().label) // 'New'
 */
export declare class Item extends Emitter {
    static _itemHandlers: string[];
    static _drawCount: number;
    _name: string | null;
    _applyMatrix: boolean;
    _canApplyMatrix: boolean;
    _canScaleStroke: boolean;
    _hasChildren: boolean;
    _castsShadow: boolean;
    _pivot: Point | null;
    _visible: boolean;
    _blendMode: BlendMode;
    _opacity: number;
    _locked: boolean;
    _guide: boolean;
    _textWrap: {
        offset: number;
        invert: boolean;
    } | null;
    _clipMask: boolean;
    _selection: number;
    _selectBounds: boolean;
    _serializeFields: Record<string, any>;
    _compactSerialize: boolean;
    _attributes: string[];
    _prioritize: string[];
    _boundsOptions: BoundsOptions;
    _buffered: boolean;
    _children: Item[] | undefined;
    _namedChildren: Record<string, Item[]>;
    _id: number | null;
    _parent: Item | null;
    _index: number | null;
    _project: Project;
    _matrix: Matrix;
    _style: Style;
    _data?: Record<string, any> | null;
    _bounds: Record<string, CachedBounds> | undefined;
    _position: Point | undefined;
    _decomposed: ReturnType<Matrix['decompose']> | undefined;
    _globalMatrix: Matrix | undefined;
    _alignedDashes: Map<string, AlignedDash[] | null> | undefined;
    _parentGlobalMatrix: Matrix | null | undefined;
    _boundsCache?: Set<Item>;
    _symbol?: ItemDefinition | null;
    _buffer: {
        matrix?: Matrix | null;
        version?: number;
        bounds?: Rectangle;
        canvas?: HTMLCanvasElement | OffscreenCanvas;
        offset?: Point;
        size?: Size;
    } | null;
    _drawnArea?: {
        version: number;
        ctx: CanvasRenderingContext2D;
        origin: Point;
        offset: Point;
        size: Size;
    };
    _shell: boolean;
    _definition: SymbolDefinition;
    _effects: EffectInstance[] | null;
    _drawnBounds: Rectangle | null | undefined;
    _skippedVersion: number | undefined;
    _effectOutputs: Map<string, {
        output: Item | null;
        matrix: Matrix | null;
        version: number;
    }> | undefined;
    _outline: Path2D | null | undefined;
    constructor(props?: any, point?: PointLike);
    _initializeContent(project: Project): void;
    _getCurrentStyle(project: Project): Style | null;
    _serialize(options: JsonOptions, dictionary: JsonDictionary, exclude?: Record<string, boolean>): Record<string, any>;
    /**
     * Called whenever a change occurs in this item or
     * its sub-elements, such as Segments, Curves, Styles, etc.
     *
     * @param flags describes what exactly has changed
     */
    _changed(flags: number): void;
    _getChangeOwner(): Item;
    /**
     * Sets the properties of the passed object literal on this item to the
     * values defined in the object literal, if the item has a property of the
     * given name (or a setter defined for it).
     *
     * @param props the properties to set on the item
     * @param exclude an object that can define any properties as `true` that
     *     should be excluded
     * @return the item itself
     * @chainable
     *
     * @example {@paperscript}
     * // Setting properties through an object literal
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     *
     * circle.set({
     *     strokeColor: 'red',
     *     strokeWidth: 10,
     *     fillColor: 'black',
     *     selected: true
     * });
     */
    set(props: ItemProps<this>, exclude?: Record<string, boolean>): this;
    /**
     * Renders the item to a string, with its class name and its name, or its
     * id if it has no name.
     */
    toString(): string;
    /**
     * The unique id of the item.
     *
     * @readonly
     */
    get id(): number;
    /**
     * The class name of the item as a string.
     *
     * @values 'Group', 'Layer', 'Path', 'CompoundPath', 'Shape', 'Raster',
     *     'SymbolItem', 'PointText', 'AreaText', 'PathText'
     */
    readonly className: string;
    /**
     * The name of the item. If the item has a name, it can be accessed by name
     * through its parent's children list.
     *
     * @example {@paperscript}
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
  
     * // Set the name of the path:
     * path.name = 'example';
     *
     * // Create a group and add path to it as a child:
     * var group = new Group();
     * group.addChild(path);
     *
     * // The path can be accessed by name:
     * group.children['example'].fillColor = 'red';
     */
    get name(): string | null;
    set name(name: string | null);
    /**
     * The path style of the item.
     *
     * Styles set on a {@link Group} or {@link Layer} are applied to the
     * children that it contains at that moment. Items added to it later do not
     * receive them.
     *
     * @example {@paperscript}
     * // Applying several styles to an item in one go, by passing an object
     * // to its style property:
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 30
     * });
     * circle.style = {
     *     fillColor: 'blue',
     *     strokeColor: 'red',
     *     strokeWidth: 5
     * };
     *
     * @example {@paperscript split=true height=100}
     * // Copying the style of another item:
     * var path = Path.circle({
     *     center: [50, 50],
     *     radius: 30,
     *     fillColor: 'red'
     * });
     *
     * var path2 = Path.circle({
     *     center: new Point(180, 50),
     *     radius: 20
     * });
     *
     * // Copy the path style of path:
     * path2.style = path.style;
     *
     * @example {@paperscript}
     * // Applying the same style object to multiple items:
     * var myStyle = {
     *     fillColor: 'red',
     *     strokeColor: 'blue',
     *     strokeWidth: 4
     * };
     *
     * var path = Path.circle({
     *     center: [50, 50],
     *     radius: 30
     * });
     * path.style = myStyle;
     *
     * var path2 = Path.circle({
     *     center: new Point(150, 50),
     *     radius: 20
     * });
     * path2.style = myStyle;
     */
    get style(): Style;
    set style(style: Style | object);
    _getStyleFields(): Record<string, any> | null;
    _getStyleDefaults(): StyleValues;
    _getStyles(key: StyleKey): Style[] | null;
    /**
     * Specifies whether, and how, the item pushes aside the text of the
     * {@link AreaText} items below it in its layer: `null`, or an object with
     * `offset`, the space kept between them, and `invert`, to let the text
     * flow inside it instead. `true` sets the defaults. It is the text wrap of
     * Illustrator and InDesign; how the lines of a paragraph break, which CSS
     * calls `text-wrap`, is {@link Style#lineWrap}.
     *
     * @default null
     *
     * @example
     * var circle = Path.circle({ center: [100, 100], radius: 40 });
     * circle.textWrap = { offset: 10 };
     */
    get textWrap(): {
        offset: number;
        invert: boolean;
    } | null;
    set textWrap(wrap: {
        offset?: number;
        invert?: boolean;
    } | boolean | null);
    /**
     * The selection state of the item, a combination of the flags in
     * `ItemSelection`.
     *
     * @private
     */
    get selection(): number;
    set selection(selection: number);
    _changeSelection(flag: number, selected: boolean): void;
    /**
     * Specifies whether the item is selected. Groups, layers and compound paths
     * are selected by their own state only, and setting it leaves their
     * descendants as they are. A {@link Path} is also selected while any of its
     * segments is. Use {@link #fullySelected} to select or check an item and
     * all its descendants.
     *
     * Paper.js draws the visual outlines of selected items on top of your
     * project. This can be useful for debugging, as it allows you to see the
     * construction of paths, position of path curves, individual segment points
     * and bounding boxes of symbol and raster items.
     *
     * @default false
     * @see Project#selectedItems
     * @see Segment#selected
     * @see Curve#selected
     * @see SelectablePoint#selected
     *
     * @example {@paperscript}
     * // Selecting an item:
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     * path.selected = true; // Select the path
     */
    get selected(): boolean;
    set selected(selected: boolean);
    /**
     * Specifies whether the item and all its descendants are selected. Setting
     * it selects or deselects them all.
     */
    get fullySelected(): boolean;
    set fullySelected(selected: boolean);
    /**
     * Specifies whether the item clips the other children of its group, see
     * {@link Group#clipped}. While it does, its own fill and stroke aren't drawn.
     *
     * @default false
     */
    get clipMask(): boolean;
    set clipMask(clipMask: boolean);
    /**
     * A plain javascript object which can be used to store
     * arbitrary data on the item.
     *
     * @example
     * var path = new Path();
     * path.data.remember = 'milk';
     *
     * @example
     * var path = new Path();
     * path.data.malcolm = new Point(20, 30);
     * console.log(path.data.malcolm.x); // 20
     *
     * @example
     * var path = new Path();
     * path.data = {
     *     home: 'Omicron Theta',
     *     found: 2338,
     *     pets: ['Spot']
     * };
     * console.log(path.data.pets.length); // 1
     *
     * @example
     * var path = new Path({
     *     data: {
     *         home: 'Omicron Theta',
     *         found: 2338,
     *         pets: ['Spot']
     *     }
     * });
     * console.log(path.data.pets.length); // 1
     */
    get data(): Record<string, any>;
    set data(data: Record<string, any>);
    /**
     * {@grouptitle Position and Bounding Boxes}
     *
     * The item's position within the parent item's coordinate system. By
     * default, this is the {@link Rectangle#center} of the item's
     * {@link #bounds} rectangle.
     *
     * @example {@paperscript}
     * // Changing the position of a path:
     *
     * // Create a circle at position { x: 10, y: 10 }
     * var circle = Path.circle({
     *     center: new Point(10, 10),
     *     radius: 10,
     *     fillColor: 'red'
     * });
     *
     * // Move the circle to { x: 20, y: 20 }
     * circle.position = new Point(20, 20);
     *
     * // Move the circle 100 points to the right and 50 points down
     * circle.position += new Point(100, 50);
     *
     * @example {@paperscript split=true height=100}
     * // Changing the x coordinate of an item's position:
     *
     * // Create a circle at position { x: 20, y: 20 }
     * var circle = Path.circle({
     *     center: new Point(20, 20),
     *     radius: 10,
     *     fillColor: 'red'
     * });
     *
     * // Move the circle 100 points to the right
     * circle.position.x += 100;
     */
    get position(): SelectablePoint;
    set position(point: PointLike);
    /**
     * Calculates the position either from pivot point or
     * bounds.
     *
     * @param bounds if provided, these bounds are used instead of calling
     *     getBounds()
     * @return the transformed pivot point or the center of the bounds
     * @private
     */
    _getPositionFromBounds(bounds?: Rectangle): Point;
    /**
     * The item's pivot point, defining the point around which all
     * transformations are hinging. This is also the reference point for
     * {@link #position}. It is specified in the coordinate system of the item's
     * parent, as {@link #position} and {@link #bounds} are, and moves along with
     * the item as it is transformed. By default, it is set to `null`, meaning
     * the {@link Rectangle#center} of the item's {@link #bounds} rectangle is
     * used as pivot.
     *
     * @default null
     */
    get pivot(): Point | null;
    set pivot(point: PointLike | null);
    /**
     * The bounding rectangle of the item excluding stroke width.
     */
    get bounds(): SelectableRectangle;
    set bounds(rectangle: RectangleLike);
    /**
     * The bounding rectangle of the item including stroke width.
     *
     * Setting it fits the item's {@link #bounds} into the given rectangle minus
     * the extent of the stroke on each side, also where this extent changes
     * with the item's proportions, as with miters. A rectangle smaller than the
     * stroke itself shrinks the bounds to its center.
     */
    get strokeBounds(): SelectableRectangle;
    set strokeBounds(rectangle: RectangleLike);
    /**
     * Returns the bounding rectangle of the item, in the parent's coordinate
     * space, of the kind that the options describe.
     *
     * @option [options.stroke=false] {Boolean} include the stroke width, as
     *     {@link #strokeBounds} does
     * @option [options.handle=false] {Boolean} include the handles, as
     *     {@link #handleBounds} does
     * @option [options.shadow=false] {Boolean} include the shadows of the
     *     item and its children
     * @option [options.internal=false] {Boolean} leave out the item's own
     *     matrix, as {@link #internalBounds} does
     *
     * @param [options] the kind of bounds
     * @return the bounds
     */
    getBounds(options?: BoundsOptions): Rectangle;
    /**
     * Returns the bounding rectangle of the item, transformed by the matrix
     * instead of the item's own matrix, of the kind that the options describe.
     * See {@link #getBounds(options)} for the options.
     *
     * @param matrix the matrix to transform the item's content by
     * @param [options] the kind of bounds
     * @return the bounds
     */
    getBounds(matrix: Matrix | null | undefined, options?: BoundsOptions): Rectangle;
    /**
     * Returns the bounding rectangle of the item including stroke width,
     * transformed by the matrix instead of the item's own matrix.
     *
     * @param [matrix] the matrix to transform the item's content by
     * @return the bounds
     */
    getStrokeBounds(matrix?: Matrix | null): Rectangle;
    /**
     * Calculates the bounds for all the bounds getters. It loops through all the
     * children, gets their bounds and finds the bounds around all of them.
     * Subclasses override it to define calculations for the various required
     * bounding types.
     */
    _getBounds(matrix: Matrix | null, options: InternalBoundsOptions): Rectangle | {
        rect: Rectangle;
        nonscaling: boolean;
    };
    _getCachedBounds(matrix: Matrix | null, options: InternalBoundsOptions, noInternal?: boolean): {
        rect: Rectangle;
        nonscaling: boolean;
    };
    /**
     * Returns the bounds of the given items in project coordinates, as if
     * they were grouped, without moving them, e.g. the bounds of the
     * selection: `Item.getBounds(project.selectedItems)`. As in groups,
     * items that aren't visible or are empty are left out.
     *
     * @option [options.stroke=false] {Boolean} include the stroke widths,
     *     as {@link Item#strokeBounds} does
     * @option [options.handle=false] {Boolean} include the handles, as
     *     {@link Item#handleBounds} does
     * @option [options.shadow=false] {Boolean} include the shadows of the
     *     items and their children
     *
     * @param items the items to get the bounds of
     * @param [options] the kind of bounds
     * @return the bounds of the items, empty if there are none
     */
    static getBounds(items: Item[], options?: BoundsOptions): Rectangle;
    _decompose(): ReturnType<Matrix['decompose']> | null;
    /**
     * The current rotation angle of the item, as described by its
     * {@link #matrix}.
     * Please note that this only describes items with {@link #applyMatrix} set
     * to `false`. Items that apply their transformations to their content don't
     * remember them: the value is always `0` there, and setting it rotates the
     * item by the angle each time.
     */
    get rotation(): number;
    set rotation(rotation: number);
    /**
     * The current scale factor of the item, as described by its
     * {@link #matrix}.
     * Please note that this only describes items with {@link #applyMatrix} set
     * to `false`. Items that apply their transformations to their content don't
     * remember them: the value is always `1` in both directions there, and
     * setting it scales the item by the factor each time.
     */
    get scaling(): Point;
    set scaling(scaling: PointLike | number);
    /**
     * The item's transformation matrix, defining position and dimensions in
     * relation to its parent item in which it is contained.
     */
    get matrix(): Matrix;
    set matrix(matrix: Matrix | number[]);
    /**
     * The item's global transformation matrix in relation to the global project
     * coordinate space. Note that the view's transformations resulting from
     * zooming and panning are not factored in.
     */
    get globalMatrix(): Matrix;
    _getGlobalMatrix(): Matrix;
    _getMatrixFrom(item: Item): Matrix | null;
    _getMatrixIn(item: Item): Matrix;
    /**
     * The item's global matrix in relation to the view coordinate space. This
     * means that the view's transformations resulting from zooming and panning
     * are factored in.
     */
    get viewMatrix(): Matrix;
    /**
     * Controls whether the transformations applied to the item (e.g. through
     * {@link #transform(matrix)}, {@link #rotate(angle)},
     * {@link #scale(scale)}, etc.) are stored in its {@link #matrix} property,
     * or whether they are directly applied to its contents or children (passed
     * on to the segments in {@link Path} items, the children of {@link Group}
     * items, etc.).
     *
     * Paths, compound paths, groups and layers can do both, and take on the value
     * of {@link PaperScope#settings}.applyMatrix when they are created. All other
     * items, such as shapes, rasters, symbol items and text, always store their
     * transformations: the value is `false` there, and setting it does nothing.
     */
    get applyMatrix(): boolean;
    set applyMatrix(apply: boolean);
    _matrixChanged(): void;
    _bakeMatrix(): boolean;
    /**
     * {@grouptitle Effects}
     *
     * The live effects of the item, in the order in which they apply, as the
     * instances of the {@link Effect} effects that they use. They derive what is
     * drawn from the item without changing it: drawing draws their output, and
     * {@link #previewBounds} measures it, while hit testing, {@link #bounds} and
     * {@link #strokeBounds} stay with the item itself. It is set to plain
     * objects describing them, `{ type, parameters, visible }`, with the `type`
     * of the effect. Changing the returned array directly isn't tracked, as with
     * {@link Path#segments}.
     *
     * Paper.js has these effects, and {@link Effect} creates more:
     *
     * - `offset`: offsets the paths, see {@link PathItem#offset()}, with the
     *   parameters `distance` (`0`), `join` (`'miter'`) and `miterLimit`
     *   (`10`).
     * - `outline`: outlines the strokes of the paths as filled areas next to
     *   their fills, see {@link PathItem#outline()}, following their
     *   {@link Path#penProfile}.
     *
     * @example {@paperscript}
     * var path = Path.star({
     *     center: view.center,
     *     points: 5,
     *     radius1: 20,
     *     radius2: 40,
     *     strokeColor: 'black',
     *     strokeWidth: 8
     * });
     * path.effects = [
     *     { type: 'offset', parameters: { distance: 10, join: 'round' } },
     *     { type: 'outline' }
     * ];
     */
    get effects(): EffectInstance[];
    set effects(effects: EffectInstanceProps[] | null);
    /**
     * Adds an effect at the end of the item's effects.
     *
     * @param effect the plain object describing the effect
     * @return the added instance
     */
    addEffect(effect: EffectInstanceProps): EffectInstance;
    /**
     * Inserts an effect into the item's effects at the given index.
     *
     * @param index the index at which to insert the effect
     * @param effect the plain object describing the effect
     * @return the inserted instance
     */
    insertEffect(index: number, effect: EffectInstanceProps): EffectInstance;
    /**
     * Inserts effects into the item's effects at the given index.
     *
     * @param index the index at which to insert the effects
     * @param effects the plain objects describing the effects
     * @return the inserted instances
     */
    insertEffects(index: number, effects: EffectInstanceProps[]): EffectInstance[];
    /**
     * Removes the effect at the given index from the item's effects.
     *
     * @param index the index of the effect to remove
     * @return the removed instance, or `null`
     */
    removeEffect(index: number): EffectInstance | null;
    /**
     * Removes the effects from the start index to the end index from the item's
     * effects, or all of them.
     *
     * @param [start=0] the index of the first effect to remove
     * @param [end=effects.length] the index after the last one
     * @return the removed instances
     */
    removeEffects(start?: number, end?: number): EffectInstance[];
    _hasEffects(): boolean;
    /**
     * Returns what the item's visible effects make of it, in the item's own
     * coordinates, outside of the scene graph, or `null` if it has none. It is
     * kept until the item, its content, its effects or the registered effects
     * change, so changing it isn't tracked.
     *
     * @return the output of the effects
     */
    getEffectOutput(): Item | null;
    _getEffectOutput(matrix?: Matrix | null): Item | null;
    _applyEffects(art: Item, matrix?: Matrix | null): Item | null;
    /**
     * The bounds of what the item looks like with its effects and shadows, in
     * the coordinate space of its parent: of their output with its strokes and
     * shadows, or of its children's with their effects, and its stroke bounds
     * and shadows without them, as Illustrator's "Use Preview Bounds".
     */
    get previewBounds(): Rectangle;
    /**
     * Returns the bounds of what the item looks like with its effects, as
     * {@link #previewBounds}, in the coordinate space that the matrix maps to.
     *
     * @param matrix the matrix to transform the bounds with
     */
    getPreviewBounds(matrix?: Matrix | null): Rectangle;
    /**
     * {@grouptitle Project Hierarchy}
     * The project that this item belongs to.
     */
    get project(): Project;
    _setProject(project: Project): void;
    /**
     * The view that this item belongs to.
     */
    get view(): View;
    /**
     * The scope that this item belongs to, through its project.
     */
    get scope(): PaperScope;
    _installEvents(install: boolean): void;
    /**
     * The layer that this item is contained within.
     */
    get layer(): Layer | null;
    /**
     * The item that this item is contained within.
     *
     * @example
     * var path = new Path();
     *
     * // New items are placed in the active layer:
     * console.log(path.parent == project.activeLayer); // true
     *
     * var group = new Group();
     * group.addChild(path);
     *
     * // Now the parent of the path has become the group:
     * console.log(path.parent == group); // true
     *
     * @example // Setting the parent of the item to another item
     * var path = new Path();
     *
     * // New items are placed in the active layer:
     * console.log(path.parent == project.activeLayer); // true
     *
     * var group = new Group();
     * path.parent = group;
     *
     * // Now the parent of the path has become the group:
     * console.log(path.parent == group); // true
     *
     * // The path is now contained in the children list of group:
     * console.log(group.children[0] == path); // true
     *
     * @example // Setting the parent of an item in the constructor
     * var group = new Group();
     *
     * var path = new Path({
     *     parent: group
     * });
     *
     * // The parent of the path is the group:
     * console.log(path.parent == group); // true
     *
     * // The path is contained in the children list of group:
     * console.log(group.children[0] == path); // true
     */
    get parent(): Item | null;
    set parent(item: Item);
    _getOwner(): Item | Project | null;
    /**
     * The children items contained within this item. Items that define a
     * {@link #name} can also be accessed by name.
     *
     * Only {@link Group}, {@link Layer} and {@link CompoundPath} items can have
     * children. On all other items, such as {@link Path}, {@link Shape},
     * {@link Raster}, {@link SymbolItem} and {@link PointText}, `children` is
     * `null`.
     *
     * <b>Please note:</b> The children array should not be modified directly
     * using array functions. To remove single items from the children list, use
     * {@link Item#remove()}, to remove all items from the children list, use
     * {@link Item#removeChildren()}. To add items to the children list, use
     * {@link Item#addChild(item)} or {@link Item#insertChild(index,item)}.
     *
     * @example {@paperscript}
     * // Accessing items in the children array:
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     *
     * // Create a group and move the path into it:
     * var group = new Group();
     * group.addChild(path);
     *
     * // Access the path through the group's children array:
     * group.children[0].fillColor = 'red';
     *
     * @example {@paperscript}
     * // Accessing children by name:
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     * // Set the name of the path:
     * path.name = 'example';
     *
     * // Create a group and move the path into it:
     * var group = new Group();
     * group.addChild(path);
     *
     * // The path can be accessed by name:
     * group.children['example'].fillColor = 'orange';
     *
     * @example {@paperscript}
     * // Passing an array of items to item.children:
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     *
     * var group = new Group();
     * group.children = [path];
     *
     * // The path is the first child of the group:
     * group.firstChild.fillColor = 'green';
     */
    get children(): Item[] | null;
    set children(items: Item[]);
    /**
     * The first item contained within this item. This is a shortcut for
     * accessing `item.children[0]`.
     */
    get firstChild(): Item | null;
    /**
     * The last item contained within this item. This is a shortcut for
     * accessing `item.children[item.children.length - 1]`.
     */
    get lastChild(): Item | null;
    /**
     * The next item on the same level as this item.
     */
    get nextSibling(): Item | null;
    /**
     * The previous item on the same level as this item.
     */
    get previousSibling(): Item | null;
    /**
     * The index of this item within the list of its parent's children.
     */
    get index(): number | null;
    set index(index: number);
    equals(item: Item): boolean;
    /**
     * Performs the part of #equals() that subclasses override. When it is called,
     * item is always defined, of the same class as `this` and has equal general
     * state attributes such as matrix, style, opacity, etc.
     */
    _equals(item: this): boolean;
    /**
     * Clones the item within the same project and places the copy above the
     * item.
     *
     * @option [options.insert=settings.insertItems] {Boolean} specifies
     *     whether the copy should be inserted into the scene graph. When set to
     *     `true`, it is inserted above the original
     * @option [options.deep=true] {Boolean} specifies whether the item's
     *     children should also be cloned
     *
     * @param [options] the options, or a boolean for `options.insert`
     *
     * @return the newly cloned item
     *
     * @example {@paperscript}
     * // Cloning items:
     * var circle = Path.circle({
     *     center: [50, 50],
     *     radius: 10,
     *     fillColor: 'red'
     * });
     *
     * // Make 20 copies of the circle:
     * for (var i = 0; i < 20; i++) {
     *     var copy = circle.clone();
     *
     *     // Distribute the copies horizontally, so we can see them:
     *     copy.position.x += i * copy.bounds.width;
     * }
     */
    clone(options?: {
        insert?: boolean;
        deep?: boolean;
    } | boolean): this;
    _clone(options?: {
        insert?: boolean;
        deep?: boolean;
    } | boolean): this;
    /**
     * Copies the content of the specified item over to this item.
     *
     * @param source the item to copy the content from, of the same class as
     *     this item, as which subclasses read it
     */
    copyContent(source: this): void;
    /**
     * Copies all attributes of the specified item over to this item. This
     * includes its style, visibility, matrix, pivot, blend-mode, opacity,
     * selection state, data, name, etc.
     *
     * @param source the item to copy the attributes from
     * @param excludeMatrix whether to exclude the transformation
     * matrix when copying all attributes
     */
    copyAttributes(source: Item, excludeMatrix?: boolean): void;
    _combineAppearance(item: Item): void;
    /**
     * Expands the item into plain items that draw the same, and replaces it
     * with them, as Illustrator's Expand and Expand Appearance do: effects are
     * applied, symbol items embedded, see {@link SymbolItem#embed()}, and
     * shapes turned into paths, through all the item's descendants. Text and
     * rasters stay as they are, as do gradients. Layers can't be replaced, so
     * they keep their own effects, and expand their children.
     *
     * @option [options.strokes=false] {Boolean} whether to outline the strokes
     *     of paths as filled areas next to their fills, dashed strokes as their
     *     dashes, see {@link PathItem#outline()}
     * @option [options.fills=false] {Boolean} whether to expand pattern fills
     *     into the pattern's tiles, clipped by their paths
     *
     * @param options the expand options
     * @return the item that replaces the item, or the item itself if nothing
     *     replaces it. An item that has no parent isn't replaced, and the
     *     result isn't inserted
     *
     * @example {@paperscript}
     * var path = Path.star({
     *     center: view.center,
     *     points: 5,
     *     radius1: 20,
     *     radius2: 40,
     *     fillColor: 'yellow',
     *     strokeColor: 'black',
     *     strokeWidth: 8,
     *     dashArray: [10, 4]
     * });
     * // Replace the path with its fill and the outlines of its dashes:
     * var result = path.expand({ strokes: true });
     * result.lastChild.selected = true;
     */
    expand(options?: ExpandOptions): Item;
    /**
     * Rasterizes the item into a newly created Raster object. The item itself
     * is not removed after rasterization.
     *
     * @option [options.resolution=view.resolution] {Number} the desired
     *     resolution to be used when rasterizing, in pixels per inch (DPI). If
     *     not specified, the value of `view.resolution` is used by default.
     * @option [options.raster=null] {Raster} specifies a raster to be reused
     *     when rasterizing. If the raster has the desired size already, then the
     *     underlying canvas is reused and no new memory needs to be allocated.
     *     If no raster is provided, a new raster item is created and returned
     *     instead.
     * @option [options.insert=settings.insertItems] {Boolean} specifies
     *     whether the raster should be inserted into the scene graph. When set
     *     to `true`, it is inserted above the rasterized item.
     *
     * @param [options={}] the rasterization options
     * @return the reused raster or the newly created raster item
     *
     * @example {@paperscript}
     * // Rasterizing an item:
     * var circle = Path.circle({
     *     center: [50, 50],
     *     radius: 5,
     *     fillColor: 'red'
     * });
     *
     * // Create a rasterized version of the path:
     * var raster = circle.rasterize();
     *
     * // Move it 100pt to the right:
     * raster.position.x += 100;
     *
     * // Scale the path and the raster by 500%, so we can compare them:
     * circle.scale(5);
     * raster.scale(5);
     */
    rasterize(options?: {
        resolution?: number;
        raster?: Raster;
        insert?: boolean;
    }): Raster;
    /**
     * {@grouptitle Geometric Tests}
     *
     * Checks whether the item's geometry contains the given point.
     *
     * @example {@paperscript}
     * // Click within and outside the star below:
     *
     * // Create a star shaped path:
     * var path = Path.star({
     *     center: [50, 50],
     *     points: 12,
     *     radius1: 20,
     *     radius2: 40,
     *     fillColor: 'black'
     * });
     *
     * // Whenever the user presses the mouse:
     * function onMouseDown(event) {
     *     // If the position of the mouse is within the path,
     *     // set its fill color to red, otherwise set it to
     *     // black:
     *     if (path.contains(event.point)) {
     *         path.fillColor = 'red';
     *     } else {
     *         path.fillColor = 'black';
     *     }
     * }
     *
     * @param point the point to check for
     */
    contains(point: PointLike | number, y?: number): boolean;
    _contains(point: Point): boolean;
    /**
     * Checks whether the item's bounds lie fully inside the given rectangle.
     *
     * @param rect the rectangle to check against
     * @return {@true if the item lies inside the rectangle}
     */
    isInside(rect: RectangleLike): boolean;
    _asPathItem(): PathItem;
    /**
     * Checks whether the item overlaps with the given item: whether their
     * outlines cross, or one contains the other, as
     * {@link Rectangle#intersects(rect)} does for rectangles. Items other than
     * paths and shapes are checked through their bounds. To only check whether
     * outlines cross, use {@link PathItem#getIntersections(path)}.
     *
     * The items are compared as they appear in the project, also if their parents
     * are transformed. Items without a parent are taken in the coordinates of the
     * other item's parent.
     *
     * @param item the item to check against
     * @return {@true if the items overlap}
     */
    intersects(item: Item): boolean;
    /**
     * {@grouptitle Hit-testing, Fetching and Matching Items}
     *
     * Performs a hit-test on the item and its children (if it is a {@link
     * Group} or {@link Layer}) at the location of the specified point,
     * returning the first found hit.
     *
     * The options object allows you to control the specifics of the hit-test.
     * Without options, `fill`, `stroke` and `segments` are hit-tested. As soon
     * as an options object is passed, only the hit-tests that it sets to `true`
     * are performed. It may contain a combination of the following values:
     *
     * @option [options.tolerance={@link PaperScope#settings}.hitTolerance]
     *     {Number} the tolerance of the hit-test, in project coordinates. The
     *     default is a distance in the view instead, the same at any zoom
     * @option options.class {Function} only hit-test against a specific item
     *     class, or any of its sub-classes, by providing the constructor
     *     function against which an `instanceof` check is performed:
     *     {@values  Group, Layer, Path, CompoundPath, Shape, Raster,
     *     SymbolItem, PointText, ...}
     * @option options.match {Function} a match function to be called for each
     *     found hit result: Return `true` to return the result, `false` to keep
     *     searching
     * @option options.fill {Boolean} hit-test the fill of items
     * @option options.stroke {Boolean} hit-test the stroke of path items,
     *     taking into account the setting of stroke color and width
     * @option options.segments {Boolean} hit-test for {@link Segment#point} of
     *     {@link Path} items
     * @option options.curves {Boolean} hit-test the curves of path items,
     *     without taking the stroke color or width into account
     * @option options.handles {Boolean} hit-test for the handles ({@link
     *     Segment#handleIn} / {@link Segment#handleOut}) of path segments.
     * @option options.ends {Boolean} only hit-test for the first or last
     *     segment points of open path items
     * @option options.position {Boolean} hit-test the {@link Item#position} of
     *     items, which depends on the setting of {@link Item#pivot}
     * @option options.center {Boolean} hit-test the {@link Rectangle#center} of
     *     the bounding rectangle of items ({@link Item#bounds})
     * @option options.bounds {Boolean} hit-test the corners and side-centers of
     *     the bounding rectangle of items ({@link Item#bounds})
     * @option options.guides {Boolean} only hit-test items that have {@link
     *     Item#guide} set to `true`
     * @option options.selected {Boolean} only hit selected items
     *
     * @param point the point where the hit-test should be performed
     *     (in global coordinates system).
     * @param [options={ fill: true, stroke: true, segments: true,
     *     tolerance: settings.hitTolerance }]
     * @return a hit result object describing what exactly was hit
     *     or `null` if nothing was hit
     */
    hitTest(point: PointLike, options?: HitTestOptions): HitResult | null;
    /**
     * Performs a hit-test on the item and its children (if it is a {@link
     * Group} or {@link Layer}) at the location of the specified point,
     * returning all found hits.
     *
     * The options object allows you to control the specifics of the
     * hit-test. See {@link #hitTest(point[, options])} for a list of all
     * options.
     *
     * @param point the point where the hit-test should be performed
     *     (in global coordinates system).
     * @param [options={ fill: true, stroke: true, segments: true,
     *     tolerance: settings.hitTolerance }]
     * @return hit result objects for all hits, describing what
     *     exactly was hit, or an empty array if nothing was hit
     * @see #hitTest(point[, options])
     */
    hitTestAll(point: PointLike, options?: HitTestOptions): HitResult[];
    _hitTestChildren(point: Point, options: HitTestOptions, viewMatrix?: Matrix | null, exclude?: Item | null): HitResult | null;
    _hitTest(point: Point, options: HitTestOptions, parentViewMatrix?: Matrix | null): HitResult | null;
    _hitTestSelf(point: Point, options: HitTestOptions, viewMatrix?: Matrix | null, strokeMatrix?: Matrix | null): HitResult | HitResult[] | null;
    /**
     * Checks whether the item matches the criteria described by the given
     * object, by iterating over all of its properties and matching against
     * their values through {@link #matches(name, compare)}.
     *
     * See {@link Project#getItems(options)} for a selection of illustrated
     * examples.
     *
     * @param options the criteria to match against
     * @return {@true if the item matches all the criteria}
     * @see #getItems(options)
     */
    matches(options: MatchOptions | ((item: Item) => boolean)): boolean;
    /**
     * Checks whether the item matches the given criteria. Extended matching is
     * possible by providing a compare function or a regular expression.
     * Matching points, colors only work as a comparison of the full object, not
     * partial matching (e.g. only providing the x-coordinate to match all
     * points with that x-value). Partial matching does work for
     * {@link Item#data}.
     *
     * See {@link Project#getItems(options)} for a selection of illustrated
     * examples.
     *
     * @param name the name of the state to match against
     * @param compare the value, function or regular expression to
     * compare against
     * @return {@true if the item matches the state}
     * @see #getItems(options)
     */
    matches(name: string, compare: unknown): boolean;
    /**
     * Fetches the descendants (children or children of children) of this item
     * that match the properties in the specified object. Extended matching is
     * possible by providing a compare function or regular expression. Matching
     * points, colors only work as a comparison of the full object, not partial
     * matching (e.g. only providing the x-coordinate to match all points with
     * that x-value). Partial matching does work for {@link Item#data}.
     *
     * Matching items against a rectangular area is also possible, by setting
     * either `options.inside` or `options.overlapping` to a rectangle
     * describing the area in which the items either have to be fully or partly
     * contained.
     *
     * See {@link Project#getItems(options)} for a selection of illustrated
     * examples.
     *
     * @option [options.recursive=true] {Boolean} whether to loop recursively
     *     through all children, or stop at the current level
     * @option options.match {Function} a match function to be called for each
     *     item, allowing the definition of more flexible item checks that are
     *     not bound to properties. If no other match properties are defined,
     *     this function can also be passed instead of the `options` object
     * @option options.class {Function} the constructor function of the item
     *     type to match against
     * @option options.inside {Rectangle} the rectangle in which the items need
     *     to be fully contained
     * @option options.overlapping {Rectangle} the rectangle with which the
     *     items need to at least partly overlap
     *
     * @param options the criteria to match against
     * @return the list of matching descendant items, in their
     *     stacking order from bottom to top, with each item listed before its
     *     own descendants
     * @see #matches(options)
     */
    getItems(options?: MatchOptions | ((item: Item) => boolean)): Item[];
    /**
     * Fetches the first descendant (child or child of child) of this item
     * that matches the properties in the specified object.
     * Extended matching is possible by providing a compare function or
     * regular expression. Matching points, colors only work as a comparison
     * of the full object, not partial matching (e.g. only providing the
     * x-coordinate to match all points with that x-value). Partial matching
     * does work for {@link Item#data}.
     * See {@link Project#getItems(options)} for a selection of illustrated
     * examples.
     *
     * @param options the criteria to match against
     * @return the first descendant item matching the given criteria
     * @see #getItems(options)
     */
    getItem(options: MatchOptions | ((item: Item) => boolean)): Item | null;
    /**
     * {@grouptitle Importing / Exporting JSON and SVG}
     *
     * Exports (serializes) the item with its content and child items to a JSON
     * data object or string.
     *
     * @option [options.asString=true] {Boolean} whether the JSON is returned as
     *     an `Object` or a `String`
     * @option [options.precision=5] {Number} the amount of fractional digits in
     *     numbers used in JSON data
     *
     * @param [options] the serialization options
     * @return the exported JSON data
     */
    exportJson(options?: ExportJsonOptions & {
        asString?: true;
    }): string;
    exportJson(options: ExportJsonOptions & {
        asString: false;
    }): Record<string, unknown>;
    exportJson(options?: ExportJsonOptions): string | Record<string, unknown>;
    /**
     * @deprecated use {@link #exportJson()} instead
     */
    exportJSON(options?: ExportJsonOptions): string | Record<string, unknown>;
    /**
     * Imports (deserializes) the stored JSON data into this item. If the data
     * describes an item of the same class as the item, the data is imported
     * into the item itself. If not, the imported item is added to this item's
     * {@link Item#children} list. Note that not all type of items can have
     * children. In hosted projects, references to the
     * definitions of the host import as these definitions, see
     * {@link Project#host}. JSON of versions before 1.0 needs to be converted
     * first, with `convertJson()` of `paper/legacy`.
     *
     * @param json the JSON data to import from
     * @return the item itself if the data was imported into it, else the
     *     imported item added as its child, or `null` if it can't have children
     */
    importJson(json: string | object): Item | null;
    /**
     * @deprecated use {@link #importJson()} instead
     */
    importJSON(json: string | object): Item | null;
    _importJson(json: string | object, exclude?: Record<string, boolean>): Item | null;
    _setImported(props: Record<string, any>, exclude?: Record<string, boolean>): this;
    /**
     * Exports the item with its content and child items as an SVG DOM. With
     * `options.bounds` or `options.matrix`, the item is wrapped in an `<svg>`
     * element sized to the bounds, as {@link Project#exportSvg(options)} does.
     *
     * @option [options.bounds] {String|Rectangle} the bounds of the area to
     *     export, either as a string ({@values 'view', 'content'}), or a
     *     {@link Rectangle} object: `'view'` uses the view bounds,
     *     `'content'` uses the stroke bounds of the item
     * @option [options.matrix] {Matrix} the matrix with which to transform the
     *     exported content: If `options.bounds` is set to `'view'`,
     *     `paper.view.matrix` is used, for all other settings of
     *     `options.bounds` the identity matrix is used.
     * @option [options.asString=false] {Boolean} whether a SVG node or a
     *     `String` is to be returned
     * @option [options.precision=5] {Number} the amount of fractional digits in
     *     numbers used in SVG data
     * @option [options.matchShapes=false] {Boolean} whether path items should
     *     be converted to SVG shape items (rect, circle, ellipse,
     *     line, polyline, polygon), if their geometries match
     * @option [options.embedImages=true] {Boolean} whether raster images should
     *     be embedded as base64 data inlined in the xlink:href attribute, or
     *     kept as a link to their external URL.
     * @option [options.reuseImages=false] {Boolean} whether raster images with
     *     the same content should only be exported once into the `<defs>`
     *     element, and placed through `<use>` elements referencing it
     * @option [options.idPrefix=''] {String} a prefix for the ids generated
     *     for definitions such as gradients, clip paths and symbols, to keep
     *     them unique when several exported SVGs are placed in one document
     * @option [options.reduceAttributes=true] {Boolean} whether to only include
     *     style attributes in the SVG output that differ from their parents,
     *     or to always include them (much faster but leading to redundancies).
     * @option [options.groupStyles=true] {Boolean} whether to include merged
     *     child style attributes on group elements; when `false`, styles are
     *     written on leaf items only (as used by the live SVG renderer).
     * @option [options.processNode] {Function} the function to process the
     *     SVG node description `{ tag, attributes, children }` made for each
     *     exported item, receiving an object with the `item` and its `node`: It
     *     can change the node, e.g. to add attributes that Paper.js doesn't
     *     export, or return a node to replace it with. It is called before the
     *     item's name, style, visibility and data are set on the node, which
     *     replace attributes of the same names.
     *
     * @param [options] the export options
     * @return the item converted to an SVG node or a `String`, depending on
     *     `options.asString`, or `null` for items that SVG has no element
     *     for, such as {@link HostItem}
     */
    exportSvg(options?: SvgExportOptions): SVGElement | string | null;
    /**
     * @deprecated use {@link #exportSvg()} instead
     */
    exportSVG(options?: SvgExportOptions): SVGElement | string | null;
    /**
     * Converts the provided SVG content into Paper.js items and adds them to
     * this item's children list. Note that the item is not cleared first.
     * You can call {@link Item#removeChildren()} to do so.
     *
     * `<symbol>` elements are imported as {@link SymbolDefinition} items, and
     * the `<use>` elements that place them as {@link SymbolItem} items. The
     * styles that `<use>` elements inherit don't reach the symbols' content.
     *
     * The layers in SVG content that Paper.js exported come back as
     * {@link Layer} items inside the imported group. To make them the layers
     * of a project again, import the content with
     * {@link Project#importSvg(svg)}.
     *
     * To load SVG from a URL or a file, see {@link #loadSvg(source)}.
     *
     * @option [options.expandShapes=false] {Boolean} whether imported shape
     *     items should be expanded to path items
     * @option [options.crossOrigin] {String} the {@link Raster#crossOrigin}
     *     value of the rasters created for `<image>` elements, to load their
     *     images with CORS
     * @option [options.fetchImages=true] {Boolean} whether `<image>` elements
     *     that link to files or URLs are imported, loading their images, and
     *     whether items stored by `exportSvg()` are restored rather than
     *     imported as drawn: Turn it off for untrusted SVG on servers, which
     *     could otherwise read local files and make requests. Images inlined as
     *     `data:` URLs are always imported
     * @option [options.insert=true] {Boolean} whether the imported items should
     *     be added to the item that `importSvg()` is called on
     * @option [options.applyMatrix={@link PaperScope#settings}.applyMatrix]
     *     {Boolean} whether the imported items should have their transformation
     *     matrices applied to their contents or not
     * @option [options.processItem] {Function} the function to process the
     *     item made for each imported SVG element, receiving an object with
     *     the `item` and its `node`: It can read attributes that Paper.js
     *     doesn't import, or return an item to replace it with. It is called
     *     after the element's attributes and data are applied to the item, so
     *     it can extend `item.data`. A replacement item doesn't receive them:
     *     copy them over from `item` as needed.
     *
     * @param svg the SVG content to import, either as a SVG DOM node, a string
     *     containing SVG content, or the id of an SVG element in the document
     * @param [options] the import options
     * @return the newly created Paper.js item containing the converted
     *     SVG content
     */
    importSvg(svg: SVGElement | string, options?: SvgImportOptions): Item | null;
    /**
     * @deprecated use {@link #importSvg()} instead
     */
    importSVG(svg: SVGElement | string, options?: SvgImportOptions): Item | null;
    /**
     * Loads SVG from a URL or a file, and imports it as
     * {@link #importSvg(svg)} does, with the same options.
     *
     * URLs are fetched as they are, so validate URLs that come from untrusted
     * sources first, especially on servers, where they could reach internal
     * addresses.
     *
     * @param source the URL of the SVG file to fetch, or a `File` to read,
     *     e.g. from a file input
     * @param [options] the import options, see {@link #importSvg(svg)}
     * @return a promise of the imported item
     */
    loadSvg(source: string | File, options?: SvgImportOptions): Promise<Item | null>;
    /**
     * {@grouptitle Hierarchy Operations}
     *
     * Adds the specified item as a child of this item at the end of its
     * {@link #children}  list. You can use this function for groups, compound
     * paths and layers.
     *
     * @param item the item to be added as a child
     * @return the added item, or `null` if adding was not possible
     */
    addChild(item: Item): Item | null;
    /**
     * Inserts the specified item as a child of this item at the specified index
     * in its {@link #children} list. You can use this function for groups,
     * compound paths and layers.
     *
     * @param index the index at which to insert the item
     * @param item the item to be inserted as a child
     * @return the inserted item, or `null` if inserting was not possible
     */
    insertChild(index: number | undefined, item: Item): Item | null;
    /**
     * Adds the specified items as children of this item at the end of its
     * children list. You can use this function for groups, compound paths and
     * layers.
     *
     * @param items the items to be added as children
     * @return the added items, or `null` if adding was not possible
     */
    addChildren(items: (Item | null)[]): Item[] | null;
    /**
     * Inserts the specified items as children of this item at the specified
     * index in its {@link #children} list. You can use this function for
     * groups, compound paths and layers.
     *
     * @param index the index at which to insert the items
     * @param items the items to be inserted as children
     * @return the inserted items, or `null` if inserting was not
     *     possible
     */
    insertChildren(index: number | undefined, items: (Item | null)[]): Item[] | null;
    _acceptItems(items: any[]): any[];
    /**
     * Inserts this item in relation to a specified other item, for
     * {@link #insertAbove(item)} and {@link #insertBelow(item)}.
     *
     * @param item the item in relation to which it should be inserted
     * @param offset the offset at which the item should be inserted
     * @return the inserted item, or `null` if inserting was not possible
     */
    _insertAt(item: Item, offset: number): this | null;
    /**
     * Inserts this item above the specified item.
     *
     * @param item the item above which it should be inserted
     * @return the inserted item, or `null` if inserting was not possible
     */
    insertAbove(item: Item): this | null;
    /**
     * Inserts this item below the specified item.
     *
     * @param item the item below which it should be inserted
     * @return the inserted item, or `null` if inserting was not possible
     */
    insertBelow(item: Item): this | null;
    /**
     * Sends this item to the back of all other items within the same parent.
     *
     * @return the item itself, or `null` if it has no parent
     */
    sendToBack(): this | null;
    /**
     * Brings this item to the front of all other items within the same parent.
     *
     * @return the item itself, or `null` if it has no parent
     */
    bringToFront(): this | null;
    /**
     * Adds it to the specified owner, which can be either an {@link Item} or a
     * {@link Project}. In a project, layers go to the end of its
     * {@link Project#layers}, and other items into its
     * {@link Project#activeLayer}.
     *
     * @param owner the item or project to add the item to
     * @return the item itself, or `null` if the owner can't contain items
     */
    addTo(owner: Item | Project): this | null;
    /**
     * Clones the item and adds it to the specified owner, which can be either
     * an {@link Item} or a {@link Project}.
     *
     * @param owner the item or project to copy the item to
     * @return the new copy of the item, or `null` if the owner can't contain
     *     items
     */
    copyTo(owner: Item | Project): this | null;
    /**
     * If this is a group, layer or compound-path with only one child-item,
     * the child-item is moved outside and the parent is erased. Otherwise, the
     * item itself is returned unmodified, as is a top-level layer whose child
     * isn't a layer.
     *
     * @param [options] the options passed on to {@link
     *     Path#reduce(options)}
     * @return the reduced item
     */
    reduce(options?: {
        simplify?: boolean;
    }): Item;
    /**
     * Removes the item from its parent's named children list.
     */
    _removeNamed(): void;
    /**
     * Removes the item from its owner's children list, or leaves it there with
     * its index, for removeItems() to remove it along with others.
     */
    _remove({ notifySelf, notifyOwner, splice: isSpliced }?: {
        notifySelf?: boolean | undefined;
        notifyOwner?: boolean | undefined;
        splice?: boolean | undefined;
    }): boolean;
    /**
     * Removes the item and all its children from the project. The item is not
     * destroyed and can be inserted again after removal.
     *
     * @return {@true if the item was removed}
     */
    remove(): boolean;
    /**
     * Replaces this item with the provided new items which will take its place
     * in the project hierarchy instead, in the given order. This also ungroups
     * a group, e.g. `group.replaceWith(...group.children)`, but note that the
     * items keep their own matrices, see {@link Group#ungroup()}.
     *
     * @param items the items that will replace this item
     * @return {@true if the item was replaced}
     */
    replaceWith(...items: Item[]): boolean;
    /**
     * Removes all of the item's {@link #children} (if any).
     *
     * @return an array containing the removed items
     */
    removeChildren(): Item[] | null;
    /**
     * Removes the children from the specified `start` index to and excluding
     * the `end` index from the parent's {@link #children} array.
     *
     * @param start the beginning index, inclusive
     * @param [end=children.length] the ending index, exclusive
     * @return an array containing the removed items
     */
    removeChildren(start: number, end?: number): Item[] | null;
    /**
     * Removes all of the item's {@link #children} (if any), as
     * {@link #removeChildren()} does.
     *
     * @return an array containing the removed items
     */
    clear(): unknown[] | null | undefined;
    /**
     * Reverses the order of the item's children.
     */
    reverseChildren(): void;
    _reorderedChildren(): void;
    /**
     * {@grouptitle Tests}
     * Specifies whether the item has any content or not. The meaning of what
     * content is differs from type to type. For example, a {@link Group} with
     * no children, a {@link TextItem} with no text content and a {@link Path}
     * with no segments all are considered empty.
     *
     * @param [recursively=false] whether an item with children should be
     * considered empty if all its descendants are empty
     */
    isEmpty(recursively?: boolean): boolean;
    /**
     * Checks whether the item is editable.
     *
     * @return {@true when neither the item, nor its parents are
     * locked or hidden}
     */
    isEditable(): boolean;
    /**
     * {@grouptitle Style Tests}
     *
     * Checks whether the item has a visible fill, a fill color with an alpha
     * above 0. Hit-tests also hit transparent fills, see {@link #hitTest}.
     *
     * @return {@true if the item has a visible fill}
     */
    hasFill(): boolean;
    /**
     * Checks whether the item has a stroke.
     *
     * @return {@true if the item has a stroke}
     */
    hasStroke(): boolean;
    /**
     * Checks whether the item has a shadow.
     *
     * @return {@true if the item has a shadow}
     */
    hasShadow(): boolean;
    /**
     * Returns -1 if 'this' is above 'item', 1 if below, 0 if their order is not
     * defined in such a way, e.g. if one is a descendant of the other.
     */
    _getOrder(item: Item): number;
    /**
     * {@grouptitle Hierarchy Tests}
     *
     * Checks if the item contains any children items.
     *
     * @return {@true if it has one or more children}
     */
    hasChildren(): boolean;
    /**
     * Checks whether the item and all its parents are inserted into scene graph
     * or not.
     *
     * @return {@true if the item is inserted into the scene graph}
     */
    isInserted(): boolean;
    /**
     * Checks if this item is above the specified item in the stacking order
     * of the project. If one item is a descendant of the other, neither is
     * above the other and `false` is returned.
     *
     * @param item the item to check against
     * @return {@true if it is above the specified item}
     */
    isAbove(item: Item): boolean;
    /**
     * Checks if the item is below the specified item in the stacking order of
     * the project. If one item is a descendant of the other, neither is below
     * the other and `false` is returned.
     *
     * @param item the item to check against
     * @return {@true if it is below the specified item}
     */
    isBelow(item: Item): boolean;
    /**
     * Checks whether the specified item is the parent of the item.
     *
     * @param item the item to check against
     * @return {@true if it is the parent of the item}
     */
    isParent(item: Item): boolean;
    /**
     * Checks whether the specified item is a child of the item.
     *
     * @param item the item to check against
     * @return {@true if it is a child of the item}
     */
    isChild(item: Item): boolean;
    /**
     * Checks if the item is contained within the specified item.
     *
     * @param item the item to check against
     * @return {@true if it is inside the specified item}
     */
    isDescendant(item: Item | null): boolean;
    /**
     * Checks if the item is an ancestor of the specified item.
     *
     * @param item the item to check against
     * @return {@true if the item is an ancestor of the specified
     * item}
     */
    isAncestor(item: Item): boolean;
    /**
     * Checks if the item is a sibling of the specified item.
     *
     * @param item the item to check against
     * @return {@true if the item is a sibling of the specified item}
     */
    isSibling(item: Item): boolean;
    /**
     * Checks whether the item is grouped with the specified item.
     *
     * @param item the item to check against
     * @return {@true if the items are grouped together}
     */
    isGroupedWith(item: Item): boolean;
    /**
     * {@grouptitle Transform Functions}
     *
     * Translates (moves) the item by the given offset.
     *
     * @param delta the offset to translate the item by, or one distance for
     *     both directions
     */
    translate(delta: PointLike | number, y?: number): this;
    /**
     * Transforms the item by the given matrix.
     *
     * Items that apply the matrix to their content, see {@link #applyMatrix},
     * keep the width of their strokes, unless `options.strokes` is set. Items
     * that keep their matrix draw all their content through it, so their
     * strokes scale along, unless {@link #strokeScaling} is `false`.
     *
     * The options that are left out take their values from `settings.transform`
     * of {@link PaperScope#settings}, also in everything else that transforms
     * items, such as {@link #scale(scale)} or setting {@link #position}.
     *
     * @param matrix the matrix by which the item shall be transformed
     * @param [options] controls what the transformation includes
     * @option [options.strokes=false] {Boolean} whether to scale the
     *     {@link #strokeWidth}, {@link #dashArray} and {@link #dashOffset} of
     *     the paths that the matrix is applied to, by the geometric mean of
     *     its scale factors
     * @option [options.gradients=true] {Boolean} whether gradient colors
     *     transform along with the item, or stay where they are
     * @option [options.patterns=true] {Boolean} whether the tiles of pattern
     *     colors transform along with the item, or stay where they are
     *
     * @example
     * // Scale a path along with its stroke:
     * path.transform(new Matrix().scale(2, path.position), { strokes: true });
     */
    transform(matrix: Matrix, options?: TransformOptions): this;
    _transformColors(matrix: Matrix, options?: TransformOptions): void;
    _transformContent(matrix: Matrix, options?: InternalTransformOptions): boolean;
    /**
     * Converts the specified point from global project coordinate space to the
     * item's own local coordinate space.
     *
     * @param point the point to be transformed
     * @return the transformed point as a new instance, or `null` if the item
     *     is scaled to nothing
     */
    globalToLocal(point: PointLike | number, y?: number): Point | null;
    /**
     * Converts the specified point from the item's own local coordinate space
     * to the global project coordinate space.
     *
     * @param point the point to be transformed
     * @return the transformed point as a new instance
     */
    localToGlobal(point: PointLike | number, y?: number): Point;
    /**
     * Converts the specified point from the parent's coordinate space to
     * item's own local coordinate space.
     *
     * @param point the point to be transformed
     * @return the transformed point as a new instance, or `null` if the item
     *     is scaled to nothing
     */
    parentToLocal(point: PointLike | number, y?: number): Point | null;
    /**
     * Converts the specified point from the item's own local coordinate space
     * to the parent's coordinate space.
     *
     * @param point the point to be transformed
     * @return the transformed point as a new instance
     */
    localToParent(point: PointLike | number, y?: number): Point;
    /**
     * Transforms the item so that its {@link #bounds} are centered in the
     * specified rectangle and fitted to it as described by `fit`.
     *
     * @param rectangle the rectangle to fit the item into
     * @param [fit='contain'] how to fit the item, as in CSS's
     *     `object-fit`: `'contain'` fits all of it within the rectangle,
     *     `'cover'` makes it cover the whole rectangle, and `'fill'` stretches
     *     it to the rectangle, changing its aspect ratio
     *
     * @example {@paperscript height=100}
     * // Fitting an item to the bounding rectangle of another item's bounding
     * // rectangle:
     *
     * // Create a rectangle shaped path with its top left corner
     * // at {x: 80, y: 25} and a size of {width: 75, height: 50}:
     * var path = Path.rectangle({
     *     point: [80, 25],
     *     size: [75, 50],
     *     fillColor: 'black'
     * });
     *
     * // Create a circle shaped path with its center at {x: 80, y: 50}
     * // and a radius of 30.
     * var circlePath = Path.circle({
     *     center: [80, 50],
     *     radius: 30,
     *     fillColor: 'red'
     * });
     *
     * // Fit the circlePath to the bounding rectangle of
     * // the rectangular path:
     * circlePath.fitBounds(path.bounds);
     *
     * @example {@paperscript height=100}
     * // Fitting an item to the bounding rectangle of another item's bounding
     * // rectangle, covering all of it:
     *
     * // Create a rectangle shaped path with its top left corner
     * // at {x: 80, y: 25} and a size of {width: 75, height: 50}:
     * var path = Path.rectangle({
     *     point: [80, 25],
     *     size: [75, 50],
     *     fillColor: 'black'
     * });
     *
     * // Create a circle shaped path with its center at {x: 80, y: 50}
     * // and a radius of 30.
     * var circlePath = Path.circle({
     *     center: [80, 50],
     *     radius: 30,
     *     fillColor: 'red'
     * });
     *
     * // Fit the circlePath to the bounding rectangle of
     * // the rectangular path:
     * circlePath.fitBounds(path.bounds, 'cover');
     *
     * @example {@paperscript height=200}
     * // Fitting an item to the bounding rectangle of the view
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 30,
     *     fillColor: 'red'
     * });
     *
     * // Fit the path to the bounding rectangle of the view:
     * path.fitBounds(view.bounds);
     */
    fitBounds(rectangle: RectangleLike, fit?: 'contain' | 'cover' | 'fill'): void;
    _canComposite(): boolean;
    /**
     * {@grouptitle Remove On Event}
     *
     * Removes the item when the events specified in the passed options object
     * occur.
     *
     * @option options.move {Boolean} remove the item when the next {@link
     *     Tool#onMouseMove} event is fired.
     *
     * @option options.drag {Boolean} remove the item when the next {@link
     *     Tool#onMouseDrag} event is fired.
     *
     * @option options.down {Boolean} remove the item when the next {@link
     *     Tool#onMouseDown} event is fired.
     *
     * @option options.up {Boolean} remove the item when the next {@link
     *     Tool#onMouseUp} event is fired.
     *
     * @param options the events to remove the item on
     *
     * @example {@paperscript height=200}
     * // Click and drag below:
     * function onMouseDrag(event) {
     *     // Create a circle shaped path at the mouse position,
     *     // with a radius of 10:
     *     var path = Path.circle({
     *         center: event.point,
     *         radius: 10,
     *         fillColor: 'black'
     *     });
     *
     *     // Remove the path on the next onMouseDrag or onMouseDown event:
     *     path.removeOn({
     *         drag: true,
     *         down: true
     *     });
     * }
     */
    removeOn(options: {
        move?: boolean;
        drag?: boolean;
        down?: boolean;
        up?: boolean;
    }): this;
    /**
     * {@grouptitle Tweening Functions}
     *
     * Tween item between two states.
     *
     * @option options.duration {Number} the duration of the tweening
     * @option [options.easing='linear'] {Function|String} an easing function
     *     or the type of the easing: {@values 'linear', 'easeInQuad',
     *     'easeOutQuad', 'easeInOutQuad', 'easeInCubic', 'easeOutCubic',
     *     'easeInOutCubic', 'easeInQuart', 'easeOutQuart', 'easeInOutQuart',
     *     'easeInQuint', 'easeOutQuint', 'easeInOutQuint', 'easeInSine',
     *     'easeOutSine', 'easeInOutSine', 'easeInExpo', 'easeOutExpo',
     *     'easeInOutExpo', 'easeInCirc', 'easeOutCirc', 'easeInOutCirc'}
     * @option [options.start=true] {Boolean} whether to start tweening
     *     automatically
     *
     * @param from the state at the start of the tweening
     * @param to the state at the end of the tweening
     * @param options the options or the duration
     *
     * @example {@paperscript height=100}
     * // Tween fillColor:
     * var path = Path.circle({
     *     radius: view.bounds.height * 0.4,
     *     center: view.center
     * });
     * path.tween(
     *     { fillColor: 'blue' },
     *     { fillColor: 'red' },
     *     3000
     * );
     * @example {@paperscript height=100}
     * // Tween rotation:
     * var path = Shape.rectangle({
     *     fillColor: 'red',
     *     center: [50, view.center.y],
     *     size: [60, 60]
     * });
     * path.tween({
     *     rotation: 180,
     *     'position.x': view.bounds.width - 50,
     *     'fillColor.hue': '+= 90'
     * }, {
     *     easing: 'easeInOutCubic',
     *     duration: 2000
     * });
     */
    tween(from: object | null, to: object | null, options: TweenOptions | number): Tween;
    /**
     * Tweens the item to a state.
     *
     * @param to the state at the end of the tweening
     * @param options the options or the duration
     *
     * @example {@paperscript height=200}
     * // Tween a nested property with relative values
     * var path = Path.rectangle({
     *     size: [100, 100],
     *     position: view.center,
     *     fillColor: 'red',
     * });
     *
     * var delta = { x: path.bounds.width / 2, y: 0 };
     *
     * path.tween({
     *     'segments[1].point': ['+=', delta],
     *     'segments[2].point.x': '-= 50'
     * }, 3000);
     *
     * @see Item#tween(from, to, options)
     */
    tween(to: object, options: TweenOptions | number): Tween;
    /**
     * Tweens the item.
     *
     * @param options the options or the duration
     *
     * @see Item#tween(from, to, options)
     *
     * @example {@paperscript height=100}
     * // Start an empty tween and just use the update callback:
     * var path = Path.circle({
     *     fillColor: 'blue',
     *     radius: view.bounds.height * 0.4,
     *     center: view.center,
     * });
     * var pathFrom = path.clone({ insert: false })
     * var pathTo = Path.rectangle({
     *     position: view.center,
     *     rectangle: path.bounds,
     *     insert: false
     * });
     * path.tween(2000).onUpdate = function(event) {
     *     path.interpolate(pathFrom, pathTo, event.factor)
     * };
     */
    tween(options: TweenOptions | number): Tween;
    /**
     *
     * Tweens the item to a state.
     *
     * @param to the state at the end of the tweening
     * @param options the options or the duration
     *
     * @see Item#tween(to, options)
     */
    tweenTo(to: object, options: TweenOptions | number): Tween;
    /**
     *
     * Tweens the item from a state to its state before the tweening.
     *
     * @param from the state at the start of the tweening
     * @param options the options or the duration
     *
     * @see Item#tween(from, to, options)
     *
     * @example {@paperscript height=100}
     * // Tween fillColor from red to the path's initial fillColor:
     * var path = Path.circle({
     *     fillColor: 'blue',
     *     radius: view.bounds.height * 0.4,
     *     center: view.center
     * });
     * path.tweenFrom({ fillColor: 'red' }, { duration: 1000 });
     */
    tweenFrom(from: object, options: TweenOptions | number): Tween;
    /**
     * The function to be called whenever any item of the class or of its
     * subclasses is drawn, as {@link #onDraw} is for a single item, e.g.
     * `Path.onDraw` for all paths, including the ones created later. The
     * item's own handlers are called first, then the ones of its class and of
     * the classes it inherits from, up to `Item`, with `this` set to the item.
     * `Path.on('draw', handler)` and `Path.off('draw', handler)` attach and
     * detach them too. Only the drawing events can be handled for classes of
     * items. Classes are shared by all {@link PaperScope} objects, and so are
     * their handlers.
     */
    static onDraw: Handler | null;
    /**
     * The function to be called when the selection of any selected item of the
     * class or of its subclasses is drawn, as {@link #onDrawSelection} is for
     * a single item, e.g. `Path.onDrawSelection` for all paths, see
     * {@link Item.onDraw}.
     */
    static onDrawSelection: Handler | null;
    /**
     * Specifies whether the item is locked. When set to `true`, item
     * interactions with the mouse are disabled.
     *
     * @default false
     *
     * @example {@paperscript}
     * var unlockedItem = Path.circle({
     *     center: view.center - [35, 0],
     *     radius: 30,
     *     fillColor: 'springgreen',
     *     onMouseDown: function() {
     *         this.fillColor = Color.random();
     *     }
     * });
     *
     * var lockedItem = Path.circle({
     *     center: view.center + [35, 0],
     *     radius: 30,
     *     fillColor: 'crimson',
     *     locked: true,
     *     // This event won't be triggered because the item is locked.
     *     onMouseDown: function() {
     *         this.fillColor = Color.random();
     *     }
     * });
     *
     * new PointText({
     *     content: 'Click on both circles to see which one is locked.',
     *     point: view.center - [0, 35],
     *     justification: 'center'
     * });
     */
    get locked(): boolean;
    set locked(locked: boolean);
    /**
     * Specifies whether the item is visible. When set to `false`, the item
     * won't be drawn.
     *
     * @default true
     *
     * @example {@paperscript}
     * // Hiding an item:
     * var path = Path.circle({
     *     center: [50, 50],
     *     radius: 20,
     *     fillColor: 'red'
     * });
     *
     * // Hide the path:
     * path.visible = false;
     */
    get visible(): boolean;
    set visible(visible: boolean);
    /**
     * The blend mode with which the item is composited onto the canvas. Both
     * the standard canvas compositing modes, as well as the new CSS blend modes
     * are supported. Where the canvas doesn't support a CSS blend mode
     * natively, it draws as `'normal'`. Paper.js's own modes `'add'`,
     * `'subtract'`, `'average'`, `'pin-light'` and `'negation'` are emulated,
     * which can have an impact on performance.
     *
     * @values 'normal', 'multiply', 'screen', 'overlay', 'soft-light',
     *     'hard-light', 'color-dodge', 'color-burn', 'darken', 'lighten',
     *     'difference', 'exclusion', 'hue', 'saturation', 'luminosity',
     *     'color', 'add', 'subtract', 'average', 'pin-light', 'negation',
     *     'source-over', 'source-in', 'source-out', 'source-atop',
     *     'destination-over', 'destination-in', 'destination-out',
     *     'destination-atop', 'lighter', 'darker', 'copy', 'xor'
     * @default 'normal'
     *
     * @example {@paperscript}
     * // Setting an item's blend mode:
     *
     * // Create a white rectangle in the background
     * // with the same dimensions as the view:
     * var background = Path.rectangle(view.bounds);
     * background.fillColor = 'white';
     *
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 35,
     *     fillColor: 'red'
     * });
     *
     * var circle2 = Path.circle({
     *     center: new Point(120, 50),
     *     radius: 35,
     *     fillColor: 'blue'
     * });
     *
     * // Set the blend mode of circle2:
     * circle2.blendMode = 'multiply';
     */
    get blendMode(): BlendMode;
    set blendMode(blendMode: BlendMode);
    /**
     * The opacity of the item as a value between `0` and `1`.
     *
     * @default 1
     *
     * @example {@paperscript}
     * // Making an item 50% transparent:
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 35,
     *     fillColor: 'red'
     * });
     *
     * var circle2 = Path.circle({
     *     center: new Point(120, 50),
     *     radius: 35,
     *     fillColor: 'blue',
     *     strokeColor: 'green',
     *     strokeWidth: 10
     * });
     *
     * // Make circle2 50% transparent:
     * circle2.opacity = 0.5;
     */
    get opacity(): number;
    set opacity(opacity: number);
    /**
     * Specifies whether the item functions as a guide. When set to `true`, the
     * item is drawn as usual, but left out of hit-tests and mouse
     * interactions. Hit-tests only find guides when `options.guides` is set,
     * and then only them, see {@link #hitTest(point[, options])}.
     *
     * @default false
     */
    get guide(): boolean;
    set guide(guide: boolean);
    /**
     * The bounding rectangle of the item including handles.
     */
    get handleBounds(): Rectangle;
    /**
     * Returns the bounding rectangle of the item including handles, transformed
     * by the matrix instead of the item's own matrix.
     *
     * @param [matrix] the matrix to transform the item's content by
     * @return the bounds
     */
    getHandleBounds(matrix?: Matrix | null): Rectangle;
    /**
     * The bounding rectangle of the item without any matrix transformations.
     *
     * Typical use case would be drawing a frame around the object where you
     * want to draw something of the same size, position, rotation, and scaling,
     * like a selection frame.
     */
    get internalBounds(): Rectangle;
    /**
     * Returns the bounding rectangle of the item's content, transformed by the
     * matrix instead of none.
     *
     * @param [matrix] the matrix to transform the item's content by
     * @return the bounds
     */
    getInternalBounds(matrix?: Matrix | null): Rectangle;
    /**
     * Rotates the item by a given angle around the given center point.
     *
     * Angles are oriented clockwise and measured in degrees.
     *
     * @param angle the rotation angle
     * @param [center={@link Item#position}]
     * @see Matrix#rotate(angle[, center])
     *
     * @example {@paperscript}
     * // Rotating an item:
     *
     * // Create a rectangle shaped path with its top left
     * // point at {x: 80, y: 25} and a size of {width: 50, height: 50}:
     * var path = Path.rectangle(new Point(80, 25), new Size(50, 50));
     * path.fillColor = 'black';
     *
     * // Rotate the path by 30 degrees:
     * path.rotate(30);
     *
     * @example {@paperscript height=200}
     * // Rotating an item around a specific point:
     *
     * // Create a rectangle shaped path with its top left
     * // point at {x: 175, y: 50} and a size of {width: 100, height: 100}:
     * var topLeft = new Point(175, 50);
     * var size = new Size(100, 100);
     * var path = Path.rectangle(topLeft, size);
     * path.fillColor = 'black';
     *
     * // Draw a circle shaped path in the center of the view,
     * // to show the rotation point:
     * var circle = Path.circle({
     *     center: view.center,
     *     radius: 5,
     *     fillColor: 'white'
     * });
     *
     * // Each frame rotate the path 3 degrees around the center point
     * // of the view:
     * function onFrame(event) {
     *     path.rotate(3, view.center);
     * }
     */
    rotate(angle: number, center?: PointLike): this;
    /**
     * Scales the item by the given value from its center point, or optionally
     * from a supplied point.
     *
     * @param scale the scale factor
     * @param [center={@link Item#position}]
     *
     * @example {@paperscript}
     * // Scaling an item from its center point:
     *
     * // Create a circle shaped path at { x: 80, y: 50 }
     * // with a radius of 20:
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 20,
     *     fillColor: 'red'
     * });
     *
     * // Scale the path by 150% from its center point
     * circle.scale(1.5);
     *
     * @example {@paperscript}
     * // Scaling an item from a specific point:
     *
     * // Create a circle shaped path at { x: 80, y: 50 }
     * // with a radius of 20:
     * var circle = Path.circle({
     *     center: [80, 50],
     *     radius: 20,
     *     fillColor: 'red'
     * });
     *
     * // Scale the path 150% from its bottom left corner
     * circle.scale(1.5, circle.bounds.bottomLeft);
     */
    scale(scale: PointLike | number, center?: PointLike): this;
    /**
     * Scales the item by the given values from its center point, or optionally
     * from a supplied point.
     *
     * @param hor the horizontal scale factor
     * @param ver the vertical scale factor
     * @param [center={@link Item#position}]
     *
     * @example {@paperscript}
     * // Scaling an item horizontally by 300%:
     *
     * // Create a circle shaped path at { x: 100, y: 50 }
     * // with a radius of 20:
     * var circle = Path.circle({
     *     center: [100, 50],
     *     radius: 20,
     *     fillColor: 'red'
     * });
     *
     * // Scale the path horizontally by 300%
     * circle.scale(3, 1);
     */
    scale(hor: number, ver: number, center?: PointLike): this;
    /**
     * Shears the item by the given value from its center point, or optionally
     * by a supplied point.
     *
     * @param shear the horizontal and vertical shear factors as a point
     * @param [center={@link Item#position}]
     * @see Matrix#shear(shear[, center])
     */
    shear(shear: PointLike | number, center?: PointLike): this;
    /**
     * Shears the item by the given values from its center point, or optionally
     * by a supplied point.
     *
     * @param hor the horizontal shear factor
     * @param ver the vertical shear factor
     * @param [center={@link Item#position}]
     * @see Matrix#shear(hor, ver[, center])
     */
    shear(hor: number, ver: number, center?: PointLike): this;
    /**
     * Skews the item by the given angles from its center point, or optionally
     * by a supplied point.
     *
     * @param skew the horizontal and vertical skew angles in degrees
     * @param [center={@link Item#position}]
     * @see Matrix#skew(skew[, center])
     */
    skew(skew: PointLike | number, center?: PointLike): this;
    /**
     * Skews the item by the given angles from its center point, or optionally
     * by a supplied point.
     *
     * @param hor the horizontal skew angle in degrees
     * @param ver the vertical skew angle in degrees
     * @param [center={@link Item#position}]
     * @see Matrix#skew(hor, ver[, center])
     */
    skew(hor: number, ver: number, center?: PointLike): this;
    /**
     * Removes the item when the next {@link Tool#onMouseMove} event is fired.
     *
     * @example {@paperscript height=200}
     * // Move your mouse below:
     * function onMouseMove(event) {
     *     // Create a circle shaped path at the mouse position,
     *     // with a radius of 10:
     *     var path = Path.circle({
     *         center: event.point,
     *         radius: 10,
     *         fillColor: 'black'
     *     });
     *
     *     // On the next move event, automatically remove the path:
     *     path.removeOnMove();
     * }
     */
    removeOnMove(): this;
    /**
     * Removes the item when the next {@link Tool#onMouseDown} event is fired.
     *
     * @example {@paperscript height=200}
     * // Click a few times below:
     * function onMouseDown(event) {
     *     // Create a circle shaped path at the mouse position,
     *     // with a radius of 10:
     *     var path = Path.circle({
     *         center: event.point,
     *         radius: 10,
     *         fillColor: 'black'
     *     });
     *
     *     // Remove the path, next time the mouse is pressed:
     *     path.removeOnDown();
     * }
     */
    removeOnDown(): this;
    /**
     * Removes the item when the next {@link Tool#onMouseDrag} event is fired.
     *
     * @example {@paperscript height=200}
     * // Click and drag below:
     * function onMouseDrag(event) {
     *     // Create a circle shaped path at the mouse position,
     *     // with a radius of 10:
     *     var path = Path.circle({
     *         center: event.point,
     *         radius: 10,
     *         fillColor: 'black'
     *     });
     *
     *     // On the next drag event, automatically remove the path:
     *     path.removeOnDrag();
     * }
     */
    removeOnDrag(): this;
    /**
     * Removes the item when the next {@link Tool#onMouseUp} event is fired.
     *
     * @example {@paperscript height=200}
     * // Click a few times below:
     * function onMouseDown(event) {
     *     // Create a circle shaped path at the mouse position,
     *     // with a radius of 10:
     *     var path = Path.circle({
     *         center: event.point,
     *         radius: 10,
     *         fillColor: 'black'
     *     });
     *
     *     // Remove the path, when the mouse is released:
     *     path.removeOnUp();
     * }
     */
    removeOnUp(): this;
    _setAttribute<K extends '_locked' | '_blendMode' | '_opacity' | '_guide'>(key: K, value: this[K], flags: number): void;
}
export interface Item extends ItemStyleProperties {
    /**
     * {@grouptitle Event Handlers}
     *
     * Item level handler function to be called on each frame of an animation.
     * The function receives an event object which contains information about
     * the frame event:
     *
     * @option event.count {Number} the number of times the frame event was
     *     fired
     * @option event.time {Number} the total amount of time passed since the
     *     first frame event in seconds
     * @option event.delta {Number} the time passed in seconds since the last
     *     frame event
     *
     * @see View#onFrame
     *
     * @example {@paperscript}
     * // Creating an animation:
     *
     * // Create a rectangle shaped path with its top left point at:
     * // {x: 50, y: 25} and a size of {width: 50, height: 50}
     * var path = Path.rectangle(new Point(50, 25), new Size(50, 50));
     * path.fillColor = 'black';
     *
     * path.onFrame = function(event) {
     *     // Every frame, rotate the path by 3 degrees:
     *     this.rotate(3);
     * }
     */
    get onFrame(): Handler<this, FrameEvent> | null;
    set onFrame(func: Handler<this, FrameEvent> | null);
    /**
     * The function to be called when the mouse button is pushed down on the
     * item. The function receives a {@link MouseEvent} object which contains
     * information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy and will
     * reach the view, unless they are stopped with {@link
     * Event#stopPropagation()} or by returning `false` from the handler.
     *
     * @see View#onMouseDown
     *
     * @example {@paperscript}
     * // Press the mouse button down on the circle shaped path, to make it red:
     *
     * // Create a circle shaped path at the center of the view:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 25,
     *     fillColor: 'black'
     * });
     *
     * // When the mouse is pressed on the item,
     * // set its fill color to red:
     * path.onMouseDown = function(event) {
     *     this.fillColor = 'red';
     * }
     *
     * @example {@paperscript}
     * // Press the mouse on the circle shaped paths to remove them:
     *
     * // Loop 30 times:
     * for (var i = 0; i < 30; i++) {
     *     // Create a circle shaped path at a random position
     *     // in the view:
     *     var path = Path.circle({
     *         center: Point.random() * view.size,
     *         radius: 25,
     *         fillColor: 'black',
     *         strokeColor: 'white'
     *     });
     *
     *     // When the mouse is pressed on the item, remove it:
     *     path.onMouseDown = function(event) {
     *         this.remove();
     *     }
     * }
     */
    get onMouseDown(): Handler<this, MouseEvent> | null;
    set onMouseDown(func: Handler<this, MouseEvent> | null);
    /**
     * The function to be called when the mouse position changes while the mouse
     * is being dragged over the item. The function receives a {@link
     * MouseEvent} object which contains information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy and will
     * reach the view, unless they are stopped with {@link
     * Event#stopPropagation()} or by returning `false` from the handler.
     *
     * @see View#onMouseDrag
     *
     * @example {@paperscript height=240}
     * // Press and drag the mouse on the blue circle to move it:
     *
     * // Create a circle shaped path at the center of the view:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 50,
     *     fillColor: 'blue'
     * });
     *
     * // Install a drag event handler that moves the path along.
     * path.onMouseDrag = function(event) {
     *     path.position += event.delta;
     * }
     */
    get onMouseDrag(): Handler<this, MouseEvent> | null;
    set onMouseDrag(func: Handler<this, MouseEvent> | null);
    /**
     * The function to be called when the mouse button is released over the item.
     * The function receives a {@link MouseEvent} object which contains
     * information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy and will
     * reach the view, unless they are stopped with {@link
     * Event#stopPropagation()} or by returning `false` from the handler.
     *
     * @see View#onMouseUp
     *
     * @example {@paperscript}
     * // Release the mouse button over the circle shaped path, to make it red:
     *
     * // Create a circle shaped path at the center of the view:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 25,
     *     fillColor: 'black'
     * });
     *
     * // When the mouse is released over the item,
     * // set its fill color to red:
     * path.onMouseUp = function(event) {
     *     this.fillColor = 'red';
     * }
     */
    get onMouseUp(): Handler<this, MouseEvent> | null;
    set onMouseUp(func: Handler<this, MouseEvent> | null);
    /**
     * The function to be called when the mouse clicks on the item. The function
     * receives a {@link MouseEvent} object which contains information about the
     * mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy and will
     * reach the view, unless they are stopped with {@link
     * Event#stopPropagation()} or by returning `false` from the handler.
     *
     * @see View#onClick
     *
     * @example {@paperscript}
     * // Click on the circle shaped path, to make it red:
     *
     * // Create a circle shaped path at the center of the view:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 25,
     *     fillColor: 'black'
     * });
     *
     * // When the mouse is clicked on the item,
     * // set its fill color to red:
     * path.onClick = function(event) {
     *     this.fillColor = 'red';
     * }
     *
     * @example {@paperscript}
     * // Click on the circle shaped paths to remove them:
     *
     * // Loop 30 times:
     * for (var i = 0; i < 30; i++) {
     *     // Create a circle shaped path at a random position
     *     // in the view:
     *     var path = Path.circle({
     *         center: Point.random() * view.size,
     *         radius: 25,
     *         fillColor: 'black',
     *         strokeColor: 'white'
     *     });
     *
     *     // When the mouse clicks on the item, remove it:
     *     path.onClick = function(event) {
     *         this.remove();
     *     }
     * }
     */
    get onClick(): Handler<this, MouseEvent> | null;
    set onClick(func: Handler<this, MouseEvent> | null);
    /**
     * The function to be called when the mouse double clicks on the item. The
     * function receives a {@link MouseEvent} object which contains information
     * about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy and will
     * reach the view, unless they are stopped with {@link
     * Event#stopPropagation()} or by returning `false` from the handler.
     *
     * @see View#onDoubleClick
     *
     * @example {@paperscript}
     * // Double click on the circle shaped path, to make it red:
     *
     * // Create a circle shaped path at the center of the view:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 25,
     *     fillColor: 'black'
     * });
     *
     * // When the mouse is double clicked on the item,
     * // set its fill color to red:
     * path.onDoubleClick = function(event) {
     *     this.fillColor = 'red';
     * }
     *
     * @example {@paperscript}
     * // Double click on the circle shaped paths to remove them:
     *
     * // Loop 30 times:
     * for (var i = 0; i < 30; i++) {
     *     // Create a circle shaped path at a random position
     *     // in the view:
     *     var path = Path.circle({
     *         center: Point.random() * view.size,
     *         radius: 25,
     *         fillColor: 'black',
     *         strokeColor: 'white'
     *     });
     *
     *     // When the mouse is double clicked on the item, remove it:
     *     path.onDoubleClick = function(event) {
     *         this.remove();
     *     }
     * }
     */
    get onDoubleClick(): Handler<this, MouseEvent> | null;
    set onDoubleClick(func: Handler<this, MouseEvent> | null);
    /**
     * The function to be called repeatedly while the mouse moves over the item.
     * The function receives a {@link MouseEvent} object which contains
     * information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy and will
     * reach the view, unless they are stopped with {@link
     * Event#stopPropagation()} or by returning `false` from the handler.
     *
     * @see View#onMouseMove
     *
     * @example {@paperscript}
     * // Move over the circle shaped path, to change its opacity:
     *
     * // Create a circle shaped path at the center of the view:
     *     var path = Path.circle({
     *     center: view.center,
     *     radius: 25,
     *     fillColor: 'black'
     *     });
     *
     * // When the mouse moves on top of the item, set its opacity
     * // to a random value between 0 and 1:
     * path.onMouseMove = function(event) {
     *     this.opacity = Math.random();
     * }
     */
    get onMouseMove(): Handler<this, MouseEvent> | null;
    set onMouseMove(func: Handler<this, MouseEvent> | null);
    /**
     * The function to be called when the mouse moves over the item. This
     * function will only be called again, once the mouse moved outside of the
     * item first. The function receives a {@link MouseEvent} object which
     * contains information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy and will
     * reach the view, unless they are stopped with {@link
     * Event#stopPropagation()} or by returning `false` from the handler.
     *
     * @see View#onMouseEnter
     *
     * @example {@paperscript}
     * // When you move the mouse over the item, its fill color is set to red.
     * // When you move the mouse outside again, its fill color is set back
     * // to black.
     *
     * // Create a circle shaped path at the center of the view:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 25,
     *     fillColor: 'black'
     * });
     *
     * // When the mouse enters the item, set its fill color to red:
     * path.onMouseEnter = function(event) {
     *     this.fillColor = 'red';
     * }
     *
     * // When the mouse leaves the item, set its fill color to black:
     * path.onMouseLeave = function(event) {
     *     this.fillColor = 'black';
     * }
     * @example {@paperscript}
     * // When you click the mouse, you create new circle shaped items. When you
     * // move the mouse over the item, its fill color is set to red. When you
     * // move the mouse outside again, its fill color is set back
     * // to black.
     *
     * function enter(event) {
     *     this.fillColor = 'red';
     * }
     *
     * function leave(event) {
     *     this.fillColor = 'black';
     * }
     *
     * // When the mouse is pressed:
     * function onMouseDown(event) {
     *     // Create a circle shaped path at the position of the mouse:
     *     var path = Path.circle(event.point, 25);
     *     path.fillColor = 'black';
     *
     *     // When the mouse enters the item, set its fill color to red:
     *     path.onMouseEnter = enter;
     *
     *     // When the mouse leaves the item, set its fill color to black:
     *     path.onMouseLeave = leave;
     * }
     */
    get onMouseEnter(): Handler<this, MouseEvent> | null;
    set onMouseEnter(func: Handler<this, MouseEvent> | null);
    /**
     * The function to be called when the mouse moves out of the item.
     * The function receives a {@link MouseEvent} object which contains
     * information about the mouse event.
     * Note that such mouse events bubble up the scene graph hierarchy and will
     * reach the view, unless they are stopped with {@link
     * Event#stopPropagation()} or by returning `false` from the handler.
     *
     * @see View#onMouseLeave
     *
     * @example {@paperscript}
     * // Move the mouse over the circle shaped path and then move it out
     * // of it again to set its fill color to red:
     *
     * // Create a circle shaped path at the center of the view:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 25,
     *     fillColor: 'black'
     * });
     *
     * // When the mouse leaves the item, set its fill color to red:
     * path.onMouseLeave = function(event) {
     *     this.fillColor = 'red';
     * }
     */
    get onMouseLeave(): Handler<this, MouseEvent> | null;
    set onMouseLeave(func: Handler<this, MouseEvent> | null);
    /**
     * The function to be called whenever the item is drawn: in views, in
     * {@link #rasterize()}, and once for each placement of a symbol whose
     * definition contains it. It is called right before the item's default
     * drawing, and draws with the canvas API beneath it, or replaces it by
     * returning `false` or calling `event.preventDefault()`.
     *
     * What the handler draws is part of the artwork: the opacity of the item and
     * the groups that contain it applies to it, and it isn't called if one of
     * them is 0. For handles, guides and other user interface, which should
     * always show at full strength, use {@link #onDrawSelection} or
     * {@link Tool#onDraw}.
     *
     * It isn't part of the item's hit testing, its bounds or its SVG export. In
     * buffered groups, the handler is only called when the group draws its
     * buffer again, see {@link Group#buffered}.
     *
     * Views with the SVG or WebGPU renderer can't draw it in its place: it
     * shows above all items, without the clip masks and blend modes that apply
     * to the item. In the content of a symbol, replacing the default drawing
     * then works for all placements with WebGPU, and for none with SVG.
     *
     * The function receives a {@link DrawEvent} object with these fields:
     *
     * @option event.item {Item} the item that is drawn
     * @option event.context {CanvasRenderingContext2D} the canvas context,
     *     transformed into the item's coordinates
     * @option event.matrix {Matrix} the matrix from the item's coordinates to
     *     the pixels of the view, without its pixel ratio, for drawing things
     *     at a size in pixels
     * @option event.pixelRatio {Number} the device pixels per pixel: the
     *     view's pixel ratio, or the resolution divided by 72 in
     *     {@link #rasterize()}
     * @option event.view {View} the view drawn into, or `null` in
     *     {@link #rasterize()}
     *
     * @example {@paperscript}
     * // Draw a hairline cross through the center of a circle, beneath it:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 25,
     *     fillColor: 'rgba(255, 0, 0, 0.5)'
     * });
     *
     * path.onDraw = function(event) {
     *     var ctx = event.context,
     *         center = this.position,
     *         scale = event.matrix.scaling.x;
     *     ctx.beginPath();
     *     ctx.moveTo(center.x - 40, center.y);
     *     ctx.lineTo(center.x + 40, center.y);
     *     ctx.moveTo(center.x, center.y - 40);
     *     ctx.lineTo(center.x, center.y + 40);
     *     ctx.lineWidth = 1 / scale;
     *     ctx.stroke();
     * }
     */
    get onDraw(): Handler<this, DrawEvent> | null;
    set onDraw(func: Handler<this, DrawEvent> | null);
    /**
     * The function to be called when the selection of the selected item is
     * drawn, over all the content. It is called right before the item's
     * default selection drawing, and draws with the canvas API beneath it, or
     * replaces it by returning `false` or calling `event.preventDefault()`.
     *
     * Use it for the handles and other user interface of the selected item: the
     * opacity of the item and its groups doesn't apply to it. What the handler
     * draws isn't part of the item's hit testing, its bounds or its SVG export.
     *
     * The function receives a {@link DrawEvent} object with these fields:
     *
     * @option event.item {Item} the selected item
     * @option event.context {CanvasRenderingContext2D} the canvas context, in
     *     the pixels of the view, with the selection color as its `strokeStyle`
     *     and `fillStyle`, and a `lineWidth` of 1
     * @option event.matrix {Matrix} the matrix from the item's coordinates to
     *     the pixels of the view
     * @option event.pixelRatio {Number} the device pixels per pixel
     * @option event.view {View} the view drawn into
     * @option event.size {Number} the size of the handles, see
     *     {@link PaperScope#settings}
     * @option event.color {Color} the selection color, see
     *     {@link #selectedColor}
     *
     * @example {@paperscript}
     * // Draw the selection of a path as a dot at each segment:
     * var path = Path.star({
     *     center: view.center,
     *     points: 5,
     *     radius1: 20,
     *     radius2: 40,
     *     strokeColor: 'black',
     *     selected: true
     * });
     *
     * path.onDrawSelection = function(event) {
     *     var ctx = event.context;
     *     this.segments.forEach(function(segment) {
     *         var point = event.matrix.transform(segment.point);
     *         ctx.beginPath();
     *         ctx.arc(point.x, point.y, event.size, 0, Math.PI * 2);
     *         ctx.fill();
     *     });
     *     return false;
     * }
     */
    get onDrawSelection(): Handler<this, DrawEvent> | null;
    set onDrawSelection(func: Handler<this, DrawEvent> | null);
    get onLoad(): Handler<this> | null;
    set onLoad(func: Handler<this> | null);
    get onError(): Handler<this> | null;
    set onError(func: Handler<this> | null);
    /**
     * {@grouptitle Event Handling}
     *
     * Attaches an event handler to the item.
     *
     * @param type the type of event: {@values 'frame', 'mousedown',
     *     'mouseup', 'mousedrag', 'click', 'doubleclick', 'mousemove',
     *     'mouseenter', 'mouseleave', 'draw', 'drawselection'}
     * @param func the function to be called when the event
     *     occurs, receiving a {@link MouseEvent} or {@link Event} object as its
     *     sole argument
     * @return this item itself, so calls can be chained
     * @chainable
     *
     * @example {@paperscript}
     * // Change the fill color of the path to red when the mouse enters its
     * // shape and back to black again, when it leaves its shape.
     *
     * // Create a circle shaped path at the center of the view:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 25,
     *     fillColor: 'black'
     * });
     *
     * // When the mouse enters the item, set its fill color to red:
     * path.on('mouseenter', function() {
     *     this.fillColor = 'red';
     * });
     *
     * // When the mouse leaves the item, set its fill color to black:
     * path.on('mouseleave', function() {
     *     this.fillColor = 'black';
     * });
     */
    on<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this;
    on(type: string, func: Handler): this;
    /**
     * Attaches one or more event handlers to the item.
     *
     * @param object an object containing one or more of the following
     *     properties: {@values frame, mousedown, mouseup, mousedrag, click,
     *     doubleclick, mousemove, mouseenter, mouseleave, draw, drawselection}
     * @return this item itself, so calls can be chained
     * @chainable
     *
     * @example {@paperscript}
     * // Change the fill color of the path to red when the mouse enters its
     * // shape and back to black again, when it leaves its shape.
     *
     * // Create a circle shaped path at the center of the view:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 25
     * });
     * path.fillColor = 'black';
     *
     * // When the mouse enters the item, set its fill color to red:
     * path.on({
     *     mouseenter: function(event) {
     *         this.fillColor = 'red';
     *     },
     *     mouseleave: function(event) {
     *         this.fillColor = 'black';
     *     }
     * });
     * @example {@paperscript}
     * // When you click the mouse, you create new circle shaped items. When you
     * // move the mouse over the item, its fill color is set to red. When you
     * // move the mouse outside again, its fill color is set black.
     *
     * var pathHandlers = {
     *     mouseenter: function(event) {
     *         this.fillColor = 'red';
     *     },
     *     mouseleave: function(event) {
     *         this.fillColor = 'black';
     *     }
     * }
     *
     * // When the mouse is pressed:
     * function onMouseDown(event) {
     *     // Create a circle shaped path at the position of the mouse:
     *     var path = Path.circle({
     *         center: event.point,
     *         radius: 25,
     *         fillColor: 'black'
     *     });
     *
     *     // Attach the handlers inside the object literal to the path:
     *     path.on(pathHandlers);
     * }
     */
    on(object: EventHandlers<this, Handler>): this;
    once<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this;
    once(type: string, func: Handler): this;
    /**
     * Detaches an event handler from the item.
     *
     * @param type the type of event: {@values 'frame', 'mousedown',
     *     'mouseup', 'mousedrag', 'click', 'doubleclick', 'mousemove',
     *     'mouseenter', 'mouseleave', 'draw', 'drawselection'}
     * @param func the function to be detached
     * @return this item itself, so calls can be chained
     * @chainable
     */
    off(type: string, func?: Handler): this;
    /**
     * Detaches one or more event handlers from the item.
     *
     * @param object an object containing one or more of the following
     *     properties: {@values frame, mousedown, mouseup, mousedrag, click,
     *     doubleclick, mousemove, mouseenter, mouseleave, draw, drawselection}
     * @return this item itself, so calls can be chained
     * @chainable
     */
    off(object: EventHandlers<this, Handler>): this;
    /**
     * Emits an event on the item.
     *
     * @param type the type of event: {@values 'frame', 'mousedown',
     *     'mouseup', 'mousedrag', 'click', 'doubleclick', 'mousemove',
     *     'mouseenter', 'mouseleave', 'draw', 'drawselection'}
     * @param event an object literal containing properties describing
     * the event
     * @return {@true if the event had listeners}
     */
    emit(type: string, event?: unknown, ...args: unknown[]): boolean;
    /**
     * Checks if the item has one or more event handlers of the specified type.
     *
     * @param type the type of event: {@values 'frame', 'mousedown',
     *     'mouseup', 'mousedrag', 'click', 'doubleclick', 'mousemove',
     *     'mouseenter', 'mouseleave', 'draw', 'drawselection'}
     * @return {@true if the item has one or more event handlers of
     * the specified type}
     */
    responds(type: string): boolean;
    _draw(ctx: CanvasRenderingContext2D, param: DrawParam, strokeMatrix?: Matrix | null): void;
    _drawGeometry?(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null): void;
    _getPathValues?(matrix: Matrix | null): PathValues[];
    _drawSelected?(target: SelectionTarget, matrix: Matrix, color: Color | null): void;
}
/**
 * Imports (deserializes) the JSON data of a value that `exportJson()`,
 * {@link Item#exportJson(options)} or {@link Project#exportJson(options)}
 * exported. Items are created without being inserted, except for layers,
 * which go into the active project, unless they are inside other items.
 *
 * In JSON, a `$` marks what isn't plain data: `{ $Point: [10, 20] }` and
 * `{ $Path: { closed: true } }` describe objects of these classes. Gradients
 * and definitions are in the list of `{ $definitions: […], $root: … }` around
 * the value, and `{ $: 0 }` refers to the first of them, while
 * `{ $: 'symbol/Star' }` refers to a definition of the host, see
 * `paper/hosted`. `exportJson()` adds another `$` to keys of plain data that
 * start with one, which JSON that is written by other means has to do as well.
 *
 * JSON of versions before 1.0 needs to be converted first, with
 * `convertJson()` of `paper/legacy`. Without it, this returns plain lists, e.g.
 * `['Point', 10, 20]`, while {@link Item#importJson(json)} and
 * {@link Project#importJson(json)} throw an error.
 *
 * @param json the JSON data to import
 * @return the imported value
 */
export declare function importJson(json: string | object): unknown;
export declare function insertLayers<T>(value: T, project: Project): T;
export declare function importJsonInto(json: string | object, target?: Item | null, exclude?: Record<string, boolean>): any;
export declare function importItems(json: string | object, target?: Item | null, exclude?: Record<string, boolean>): any;
export declare function importWithStyle<T>(style: Style, importContent: () => T): T;
export declare function countDrawHandlers(item: Item, sign: number): void;
export {};
