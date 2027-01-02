import { Base, Project } from '../internal.ts';
import type { TransformOptions } from '../item/Item.ts';
import type { Tool } from '../tool/Tool.ts';
import type { View } from '../view/View.ts';
import type { SizeLike } from '../basic/Size.ts';
import type { RendererPreference } from '../core/renderers.ts';
import type { BlendMode } from '../canvas/blendModes.ts';
/**
 * The currently active scope, which PaperScope#activate() sets.
 */
export declare let paper: PaperScope | null;
/**
 * Returns the active scope, and creates one on first use if there is none
 * yet, as importing `paper/core` creates none.
 *
 * @private
 */
export declare function getScope(): PaperScope;
type Agent = {
    [name: string]: string | number | true | undefined;
    platform?: string;
    name?: string;
    version?: string;
    versionNumber?: number;
};
/**
 * What the entries of the library add to every scope: the classes, namespaces
 * and functions, each entry by declaring its own here.
 */
export interface ScopeMembers {
}
export interface PaperScope extends ScopeMembers {
}
/**
 * The `PaperScope` class represents the scope associated with a Paper
 * context. When working with PaperScript, these scopes are automatically
 * created for us, and through clever scoping the properties and methods of
 * the active scope seem to become part of the global scope.
 *
 * When working with normal JavaScript code, `PaperScope` objects need to be
 * manually created and handled.
 *
 * In JavaScript, the Paper classes are imported from the `paper` module. The
 * full library also puts them on every scope, so in PaperScript they are
 * global, and {@link PaperScope#install(scope)} can install them and the
 * scope's objects on another scope, such as `window`, PaperScript-style.
 * Note that when working with more than one scope, this still works for
 * classes, but not for objects like {@link PaperScope#project}, since they
 * are not updated in the injected scope if scopes are switched.
 *
 * The global {@link paper} object is a reference to the currently active
 * `PaperScope`.
 */
export declare class PaperScope extends Base {
    #private;
    /**
     * The version of Paper.js, as a string.
     */
    readonly version: string;
    /**
     * Gives access to paper's configurable settings.
     *
     * @option [settings.insertItems=true] {Boolean} controls whether newly
     *     created items are automatically inserted into the scene graph, by
     *     adding them to {@link Project#activeLayer}
     * @option [settings.applyMatrix=true] {Boolean} controls what value newly
     *     created items have their {@link Item#applyMatrix} property set to
     *     (Note that not all items can set this to `false`)
     * @option [settings.handleSize=4] {Number} the size of the curve handles
     *     when drawing selections
     * @option [settings.segmentSize=null] {Number} the size of the segments
     *     when drawing selections, or `null` to use `settings.handleSize`, e.g.
     *     with `handleSize: 0` to only draw the segments and not their handles
     * @option [settings.hitTolerance=0] {Number} the default tolerance for hit-
     *     tests, when no value is specified, and for the mouse events of items,
     *     as a distance in the view, which stays the same at any zoom
     * @option [settings.transform={}] {Object} the defaults of the options of
     *     {@link Item#transform(matrix, options)}, `strokes`, `gradients` and
     *     `patterns`, for all transformations of items that leave them out,
     *     e.g. `settings.transform.patterns = false`
     * @option [settings.unfocusedOpacity=0.5] {Number} the opacity with which
     *     views draw all around the {@link Project#focusedGroup}, between `0` and
     *     `1`, used the next time that they draw all
     */
    settings: {
        applyMatrix: boolean;
        insertItems: boolean;
        handleSize: number;
        segmentSize: number | null;
        hitTolerance: number;
        transform: TransformOptions;
        unfocusedOpacity: number;
    };
    /**
     * The list of all open projects within the current Paper.js context.
     */
    projects: Project[];
    /**
     * The reference to the active tool.
     */
    tool: Tool;
    /**
     * The list of available tools.
     */
    tools: Tool[];
    _id: number;
    /**
     * Creates a PaperScope object.
     */
    constructor();
    /**
     * The currently active project.
     */
    get project(): Project;
    set project(project: Project);
    /**
     * The reference to the active project's view.
     */
    get view(): View;
    /**
     * A reference to the local scope. This is required, so `paper` will always
     * refer to the local scope, even when calling into it from another scope.
     * `paper.activate();` will have to be called in such a situation.
     *
     * @private
     */
    get paper(): PaperScope;
    /**
     * An object containing properties that describe the support of various
     * features.
     */
    get support(): {
        nativeBlendModes: Record<BlendMode, boolean>;
    };
    /**
     * The platform and browser that Paper.js runs in, detected from the user
     * agent, e.g. `{ platform: 'mac', mac: true, name: 'chrome', chrome: true,
     * version: '130.0', versionNumber: 130 }`.
     */
    get agent(): Agent;
    /**
     * Injects the paper scope into any other given scope. Can be used for
     * example to inject the currently active PaperScope into the window's
     * global scope, to emulate PaperScript-style globally accessible Paper
     * classes and objects.
     *
     * <b>Please note:</b> Using this method may override native constructors
     * (e.g. Path). This may cause problems when using Paper.js in conjunction
     * with other libraries that rely on these constructors. Keep the library
     * scoped if you encounter issues caused by this.
     *
     * @example
     * paper.install(window);
     */
    install(scope: Record<string, any>): void;
    /**
     * Sets up an empty project for us. If a canvas is provided, it also creates
     * a {@link View} for it, both linked to this scope.
     *
     * @param element the HTML canvas element this scope should be associated
     * with, or an ID string by which to find the element, or the size of the
     * canvas to be created for usage in a web worker.
     */
    setup(element: HTMLCanvasElement | OffscreenCanvas | string | SizeLike, options?: {
        renderer?: RendererPreference;
    }): this;
    /**
     * Creates a canvas of the given size, or reuses one that was released
     * internally.
     *
     * @param width the width of the canvas
     * @param height the height of the canvas
     * @return the canvas
     */
    createCanvas(width: number, height: number): HTMLCanvasElement;
    /**
     * Activates this PaperScope, so all newly created items will be placed
     * in its active project.
     */
    activate(): void;
    /**
     * Removes all projects, views and tools of this scope, along with their
     * installed event handlers.
     */
    clear(): void;
    /**
     * Clears this scope and removes it from the list of scopes.
     */
    remove(): void;
    /**
     * Retrieves a PaperScope object with the given scope id.
     *
     * @param id
     * @return the scope, or `null` if there is none with the id
     */
    static get(id: number): PaperScope | null;
    static _getScopes(): PaperScope[];
}
/**
 * Returns the platform and browser that Paper.js runs in, see
 * {@link PaperScope#agent}, detected once on first use.
 *
 * @private
 */
export declare function getAgent(): Agent;
export {};
