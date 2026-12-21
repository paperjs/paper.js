import { Group, ItemDefinition, Matrix, Point, Rectangle, Size } from '../internal.ts';
import type { PointLike } from '../basic/Point.ts';
import type { SizeLike } from '../basic/Size.ts';
import type { Item } from '../item/Item.ts';
import type { Color } from './Color.ts';
import type { Project } from '../item/Project.ts';
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts';
/**
 * A pattern definition repeats an item as the tile of pattern colors, which
 * fill and stroke items with it, see {@link Color#pattern}: a {@link Raster}
 * for image patterns, or any other item for vector patterns. As with symbol
 * definitions, the item is removed from the scene graph, and all pattern
 * colors that use the pattern share it, so they change along with it.
 *
 * @classexample {@paperscript height=200}
 * // A dotted pattern, filling and stroking a circle:
 * var dot = Path.circle({
 *     center: [5, 5],
 *     radius: 3,
 *     fillColor: 'red'
 * });
 *
 * // Repeat the dot every 10 points, and every 12 points in the stroke's
 * // pattern, with 2 points of spacing:
 * var pattern = new PatternDefinition(dot, {
 *     size: [10, 10]
 * });
 * var spaced = new PatternDefinition(dot.clone(), {
 *     size: [10, 10],
 *     spacing: 2
 * });
 *
 * var circle = Path.circle({
 *     center: view.center,
 *     radius: 70,
 *     fillColor: { pattern: pattern },
 *     strokeColor: {
 *         pattern: spaced,
 *         matrix: new Matrix().rotate(45)
 *     },
 *     strokeWidth: 20
 * });
 */
export declare class PatternDefinition extends ItemDefinition {
    #private;
    /**
     * Creates a pattern definition.
     *
     * @param item the item to repeat, which is removed from the scene graph and
     *     becomes the pattern's tile content
     * @param options the tiles, their arrangement and the name of the pattern
     * @option [options.size] {Size} the size of the tiles without their spacing,
     *     that of the item's bounds by default
     * @option [options.spacing] {Size} the gap between the tiles
     * @option [options.pitch=[1, 1]] {Size} the distance between the columns and
     *     between the rows, in tiles
     * @option [options.shift=[0, 0]] {Point} the shift of each row or of each
     *     column, in tiles
     * @option [options.rightInFront=false] {Boolean} whether the tiles on the
     *     right lie over those on their left
     * @option [options.bottomInFront=false] {Boolean} whether the rows lie over
     *     the rows above them
     * @option [options.name] {String} the name of the pattern
     */
    constructor(item?: Item, options?: {
        size?: SizeLike | null;
        spacing?: SizeLike | number | null;
        pitch?: SizeLike | number;
        shift?: PointLike;
        rightInFront?: boolean;
        bottomInFront?: boolean;
        name?: string | null;
    });
    _serializeDefinition(options: JsonOptions, dictionary: JsonDictionary): [string];
    _getOptions(): {
        size: Size | null;
        spacing: Size | null;
        pitch: Size;
        shift: Point;
        rightInFront: boolean;
        bottomInFront: boolean;
    };
    _changed(flags: number): void;
    _addOwner(color: Color): void;
    _removeOwner(color: Color): void;
    /**
     * The size of the tiles, without their {@link #spacing}. The item isn't
     * clipped by its tile: parts that reach beyond it lie over the tiles around
     * it, see {@link #rightInFront} and {@link #bottomInFront}.
     *
     * @default the size of the bounds of the pattern's item
     */
    get size(): Size;
    set size(size: SizeLike | null);
    /**
     * The gap between the tiles, horizontally and vertically, e.g. to leave
     * space around the item while the tiles follow its size. Negative values
     * move the tiles into each other.
     *
     * @default null
     */
    get spacing(): Size | null;
    set spacing(spacing: SizeLike | number | null);
    /**
     * The distance between the columns and between the rows of tiles, in tiles
     * with their spacing, e.g. `[0.75, 1]` for the columns of hexagons, which
     * lie a quarter into each other.
     *
     * @default [1, 1]
     */
    get pitch(): Size;
    set pitch(pitch: SizeLike | number);
    /**
     * The shift of each row of tiles against the row above it, as `x`, or of
     * each column against the column to its left, as `y`, in tiles with their
     * spacing, e.g. `[0.5, 0]` for the rows of a brick wall, and `[0, 0.5]`
     * for the columns of hexagons. Only rows or columns can be shifted, not
     * both. Shifts are taken to the closest fractions of the distance between
     * the columns or rows, with denominators of up to 24.
     *
     * @default [0, 0]
     */
    get shift(): Point;
    set shift(shift: PointLike);
    /**
     * Specifies whether the tiles on the right lie over the tiles on their left
     * where the item reaches beyond its tile, or below them. Tiles are drawn row
     * by row, and the tiles that columns shift down by less than a row, as
     * hexagons do, stay in the row of their height.
     *
     * @default false
     */
    get rightInFront(): boolean;
    set rightInFront(rightInFront: boolean);
    /**
     * Specifies whether the rows of tiles lie over the rows above them where
     * the item reaches beyond its tile, or below them, see
     * {@link #rightInFront}.
     *
     * @default false
     */
    get bottomInFront(): boolean;
    set bottomInFront(bottomInFront: boolean);
    /**
     * Returns a copy of the pattern, with a copy of its item and its name.
     */
    clone(): PatternDefinition;
    /**
     * Checks whether the pattern is equal to the supplied pattern.
     *
     * @param pattern the pattern to compare with
     * @return {@true if they are equal}
     */
    equals(pattern: PatternDefinition): boolean;
    _getTileCanvas(scale: number): {
        canvas: HTMLCanvasElement | OffscreenCanvas;
        bounds: Rectangle;
        size: Size;
    } | null;
    _toCanvasStyle(ctx: CanvasRenderingContext2D, matrix: Matrix): CanvasPattern | string;
    _getRepeat(): {
        bounds: Rectangle;
        matrix: Matrix;
    } | null;
    _getOffsets(rect: Rectangle): Point[];
    _getTiles(bounds: Rectangle, matrix: Matrix): Group;
    /**
     * Returns the passed pattern if it is one already, or else a new pattern
     * that repeats the passed item.
     *
     * @param pattern the pattern, or the item to repeat
     */
    static from(pattern: PatternDefinition | Item): PatternDefinition;
}
export interface PatternDefinition {
    /**
     * The project that this pattern belongs to.
     *
     * @readonly
     */
    readonly project: Project;
    /**
     * The name of the pattern.
     */
    get name(): string | null;
    set name(name: string | null);
    /**
     * The item that the pattern repeats. Unlike the items of symbols, it isn't
     * moved to 0, 0, so the tiles are at its own coordinates.
     */
    get item(): Item;
    set item(item: Item);
}
