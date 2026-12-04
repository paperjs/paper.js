import { Group } from '../internal.ts';
import type { Item } from './Item.ts';
import type { ItemProps } from './props.ts';
import type { Project } from './Project.ts';
/**
 * The Layer item represents a layer in a Paper.js project.
 *
 * The layer which is currently active can be accessed through
 * {@link Project#activeLayer}.
 * An array of all layers in a project can be accessed through
 * {@link Project#layers}.
 */
export declare class Layer extends Group {
    _textWrapVersion: number;
    _textWrapItems: Record<string, any>;
    /**
     * Creates a new Layer item and places it at the end of the
     * {@link Project#layers} array. The newly created layer will be activated,
     * so all newly created items will be placed within it.
     *
     * @param children an array of items that will be added to the newly created
     *     layer
     *
     * @example {@paperscript}
     * var path = new Path([100, 100], [100, 200]);
     * var path2 = new Path([50, 150], [150, 150]);
     *
     * // Create a layer with the two paths:
     * var layer = new Layer([path, path2]);
     * layer.strokeColor = 'black';
     */
    constructor(children?: Item[]);
    /**
     * Creates a new Layer item and places it at the end of the
     * {@link Project#layers} array. The newly created layer will be activated,
     * so all newly created items will be placed within it.
     *
     * @param object an object containing the properties to be set on the layer
     *
     * @example {@paperscript}
     * var path = new Path([100, 100], [100, 200]);
     * var path2 = new Path([50, 150], [150, 150]);
     *
     * // Create a layer. The properties in the object literal
     * // are set on the newly created layer.
     * var layer = new Layer({
     *     children: [path, path2],
     *     strokeColor: 'black',
     *     position: view.center
     * });
     */
    constructor(object: ItemProps<Layer>);
    /**
     * Creates a new Layer item from the passed items and places it at the end
     * of the {@link Project#layers} array. The newly created layer will be
     * activated, so all newly created items will be placed within it.
     *
     * @param children the items that will be added to the newly created layer
     */
    constructor(...children: Item[]);
    /**
     * Private helper to return the owner, either the parent, or the project
     * for top-level layers, if they are inserted in it.
     */
    _getOwner(): Item | Project | null;
    isInserted(): boolean;
    /**
     * Activates the layer.
     *
     * @example
     * var firstLayer = project.activeLayer;
     * var secondLayer = new Layer();
     * console.log(project.activeLayer == secondLayer); // true
     * firstLayer.activate();
     * console.log(project.activeLayer == firstLayer); // true
     */
    activate(): void;
    _hitTestSelf(): null;
    _updateTextWrap(item?: Item, remove?: boolean): void;
}
