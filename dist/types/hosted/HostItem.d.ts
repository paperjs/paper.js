import { HitResult, Item, Rectangle } from '../internal.ts';
import type { BoundsOptions } from '../item/Item.ts';
import type { Project } from '../item/Project.ts';
import type { Point } from '../basic/Point.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { HitTestOptions } from '../item/HitResult.ts';
/**
 * A HostItem represents a node of a host document that has no counterpart in
 * Paper.js. Its bounds come from the host, it draws nothing, and only its
 * matrix and attributes can be changed. Hosts can extend it to expose their
 * own node kinds, storing their properties in `_values`, and declare
 * `_hasChildren: true` on the prototype for kinds that contain other items.
 */
export declare class HostItem extends Item {
    _values: Record<string, any>;
    /**
     * Creates a host item from the properties described by an object literal.
     *
     * @param props the properties to be set on the item
     */
    constructor(props?: object);
    _initializeContent(project: Project): void;
    _getBounds(matrix: Matrix | null, options: BoundsOptions): Rectangle;
    _hitTestSelf(point: Point, options: HitTestOptions): HitResult | null;
    isEmpty(recursively?: boolean): boolean;
    _draw(): void;
}
