import { Item, SymbolDefinition } from '../internal.ts';
import type { ItemProps } from './props.ts';
import type { Point, PointLike } from '../basic/Point.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { Rectangle } from '../basic/Rectangle.ts';
import type { BoundsOptions } from './Item.ts';
import type { HitResult, HitTestOptions } from './HitResult.ts';
import type { DrawParam } from './draw.ts';
/**
 * A symbol item represents an instance of a symbol which has been placed in a
 * Paper.js project. All instances share the symbol's definition. Like
 * `<use>` elements in SVG, styles set on a symbol item reach the items of the
 * definition where they leave them unset. Text styles don't: symbol items have
 * none.
 */
export declare class SymbolItem extends Item {
    /**
     * Creates a new symbol item.
     *
     * @param definition the definition to place or an item to place as a
     *     symbol
     * @param point the point where the definition's origin is placed
     *
     * @example {@paperscript split=true height=240}
     * // Placing 100 instances of a symbol:
     *
     * // Create a star shaped path at {x: 0, y: 0}:
     * var path = Path.star({
     *     center: new Point(0, 0),
     *     points: 6,
     *     radius1: 5,
     *     radius2: 13,
     *     fillColor: 'white',
     *     strokeColor: 'black'
     * });
     *
     * // Create a symbol definition from the path:
     * var definition = new SymbolDefinition(path);
     *
     * // Place 100 instances of the symbol:
     * for (var i = 0; i < 100; i++) {
     *     // Place an instance of the symbol in the project:
     *     var instance = new SymbolItem(definition);
     *
     *     // Move the instance to a random position within the view:
     *     instance.position = Point.random() * view.size;
     *
     *     // Rotate the instance by a random amount between
     *     // 0 and 360 degrees:
     *     instance.rotate(Math.random() * 360);
     *
     *     // Scale the instance between 0.25 and 1:
     *     instance.scale(0.25 + Math.random() * 0.75);
     * }
     */
    constructor(definition: SymbolDefinition | Item, point?: PointLike);
    /**
     * Creates a new symbol item from the properties described by an object
     * literal.
     *
     * @param object an object containing the properties to be set on the
     *     symbol item
     */
    constructor(object: ItemProps<SymbolItem>);
    _equals(item: Item): boolean;
    copyContent(source: this): void;
    /**
     * The symbol definition that the placed symbol refers to.
     */
    get definition(): SymbolDefinition;
    set definition(definition: SymbolDefinition);
    _installEvents(install: boolean): void;
    isEmpty(): boolean;
    _getBounds(matrix: Matrix | null, options: BoundsOptions): {
        rect: Rectangle;
        nonscaling: boolean;
    };
    _hitTestSelf(point: Point, options: HitTestOptions, viewMatrix?: Matrix | null): HitResult | null;
    _draw(ctx: CanvasRenderingContext2D, param: DrawParam): void;
    _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null): void;
    /**
     * Replaces the symbol item with a copy of its definition's item, which
     * keeps the symbol item's appearance: its matrix is applied to the copy,
     * its opacity, visibility, blend mode and other attributes are combined
     * with the copy's, and its name, data and selection are passed on.
     *
     * @return the copy of the definition's item, or `null` if the symbol item
     *     has no parent
     */
    embed(): Item | null;
    _createEmbedded(): Item;
}
