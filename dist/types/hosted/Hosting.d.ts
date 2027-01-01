import { Item, Matrix, Project, Raster, Rectangle, Style, TextItem } from '../internal.ts';
import type { ExportJsonOptions } from '../core/serialization.ts';
import type { TextLine } from '../text/layout.ts';
import type { BoundsOptions } from '../item/Item.ts';
import type { HostDefinition, Hosting } from '../item/hosting.ts';
import type { ProjectChange } from '../item/Project.ts';
import type { CachedBounds } from '../item/bounds.ts';
/**
 * The records of host nodes, as columns, see {@link Project#host}.
 */
export type HostColumns = {
    keys: ArrayLike<number>;
    types: ArrayLike<number>;
    typeNames: string[];
    flags: ArrayLike<number>;
    boxes?: ArrayLike<number>;
    names?: Record<number, string>;
    matrices?: Record<number, number[]>;
    definitions?: string[];
    layers?: boolean;
};
/**
 * The records of changed host nodes for {@link Project#invalidate()}, which may
 * hold only definitions or layers.
 */
export type ChangedColumns = HostColumns | Pick<HostColumns, 'definitions' | 'layers'>;
/**
 * The host document that a project's items come from, see
 * {@link Project#host}.
 */
export type Host = {
    getChildren?(key: number | null): HostColumns;
    getBounds?(key: number): ArrayLike<number> | null;
    getContent?(key: number): unknown[] | string;
    getImage?(key: number): HTMLCanvasElement;
    embed?(key: number): void;
    getStory?(key: number): unknown[] | string;
    getAncestorKeys?(key: number): number[] | null;
    layOut?(json: string | null, start: number, key: number | null): {
        end: number;
        lines: TextLine[];
    };
    getDefinition?(key: string): unknown[] | string | null;
    getDefinitionKeys?(type: string): string[];
    draw?: boolean;
};
export declare class DocumentHosting implements Hosting {
    host: Host;
    project: Project;
    hasDocument: boolean;
    shouldDrawItems: boolean;
    itemsByKey: Record<number, Item>;
    definitionsByKey: Record<string, HostDefinition>;
    dataItems: Map<Item, string>;
    constructor(project: Project, host: Host);
    setChildren(owner: Item | Project, columns: HostColumns): void;
    setKey(object: Item | HostDefinition, key: number | string): void;
    leave(item: Item, project: Project): boolean;
    arrive(item: Item, project: Project): void;
    copied(copy: Item, project: Project): void;
    changed(item: Item, flags: number): void;
    reordered(item: Item): void;
    watchData(item: Item): void;
    hasChanges(): boolean;
    takeChanges(take: () => ProjectChange[] | null): ProjectChange[] | null;
    get hasDefinitions(): boolean;
    getDefinition(key: string): HostDefinition;
    getDefinitions(type: string): HostDefinition[] | null;
    getNewDefinitions(): HostDefinition[];
    reloadDefinition(definition: HostDefinition): void;
    getItemByKey(key: number): Item | null;
    exportContent(item: Item, options?: ExportJsonOptions): any;
    importContent(item: Item, json: string | any[]): void;
    load(item: Item): void;
    loadContent(item: Item): void;
    loadChildren(item: Item): void;
    loadPixels(raster: Raster): void;
    embed(raster: Raster): void;
    loadLinked(text: TextItem, keys: number[]): void;
    unload(item: Item): (() => void) | null;
    reloadChildren(owner: Item | Project): void;
    getBounds(item: Item, options: BoundsOptions): Rectangle;
    getBoundsCache(item: Item): Record<string, CachedBounds>;
    layOut(item: TextItem): TextLine[] | null;
    draw(ctx: CanvasRenderingContext2D, matrix: Matrix, pixelRatio: number, shouldDrawTool: boolean): void;
    invalidate(columns: ChangedColumns): void;
}
export declare function getHosting(project: Project | null): DocumentHosting | null;
declare function whileEntering<T>(callback: () => T): T;
/**
 * The hosting of projects by host documents, see Project#host, which the
 * `paper/hosted` entry adds through use().
 */
export declare const hosted: {
    feature: {
        name: "hosted";
        insert<T>(owner: Item | Project, items: (Item | null)[], insert: () => T): T;
        whileEntering: typeof whileEntering;
    };
};
declare module '../item/Item.ts' {
    interface Item {
        _key: number | null;
        _source: [host: Host, key: number] | null;
        /**
         * The key of the host's node that the item represents, in a project
         * backed by a host document, see {@link Project#host}. It can only be
         * set once, on an item created by a script, to register the key that
         * the host gave its new node.
         */
        get key(): number | null;
        set key(key: number);
        _contentFields: string[];
        _boxes: ArrayLike<number> | null | undefined;
        _boxIndex: number;
        _hostBounds: boolean;
        _strokeScaling: boolean;
        _empty: boolean;
        _edited: boolean;
        _shell: boolean;
    }
}
declare module '../item/Project.ts' {
    interface Project {
        _currentTextStyle: Style | null;
        /**
         * The style new text items take in a hosted project, in place of
         * {@link #currentStyle}, when the host sets one: for hosts whose new
         * text has defaults of its own, such as a black fill without a stroke,
         * whatever new paths take. Paths keep taking the current style.
         */
        get currentTextStyle(): Style | null;
        set currentTextStyle(style: Style | object);
        /**
         * The host document that the project's items come from, or `null`.
         * Setting it creates the project's layers from the host's records. All
         * items are created as shells that load their content and children from
         * the host on first access. The host draws its items, so setting it also
         * turns off {@link View#autoUpdate}, which would draw them all and
         * load them in full, unless the host leaves drawing to the project with
         * `draw: true`.
         *
         * A host without `getChildren()` has no document of its own: the items
         * of the project are the document, which starts empty and loads through
         * {@link #importJson(json)}. Its items have no keys and are never
         * shells, so the host needs none of `getBounds()`, `getContent()`,
         * `getImage()`, `getStory()` and `getAncestorKeys()`. It can still share
         * definitions by their keys, and {@link #takeChanges()} lists the
         * data that scripts changed in place for all items. For its undo, it
         * keeps the content of the changed items, see
         * {@link #exportContent(item, options)}.
         *
         * The host provides:
         * - `getChildren(key)`, which returns the records of the children of
         *   the node with the given key, or of the top level for `null`, as
         *   columns: `keys`, `types` (indices into `typeNames`), `typeNames`,
         *   `flags` (selected: 1, visible: 2, locked: 4, strokeScaling: 8,
         *   clipMask: 64, guide: 128, empty: 256), optionally `boxes`
         *   (bounds, strokeBounds and handleBounds in the item's coordinates, 12
         *   numbers per item), and the sparse objects `names` and `matrices`.
         * - `getBounds(key)`, for hosts that don't send `boxes`, which returns
         *   the node's 12 numbers, or `null` for an empty node. Items ask for
         *   them when their bounds are needed, and again after the host sent
         *   their record again.
         * - `getContent(key)`, which returns the node's own content in the form
         *   of {@link Item#importJson(json)}, without children. Its `data` has
         *   the form that `exportJson(data)` gives, where lists that look like
         *   references or types are marked, e.g. `['Array', '@home']` for
         *   `['@home']`. Linked text gives `linked`, the keys of its story's
         *   text items in order, and leaves out its story. Rasters give their
         *   `size` without a `source` and `crossOrigin`, and those whose image
         *   is linked to a file give `linked`, the file's `file://` URL, see
         *   {@link Raster#linked}. The JSON of new and changed rasters gives it
         *   too, and their `source` if their pixels loaded: hosts that can't
         *   link to files embed these.
         * - `getImage(key)`, for rasters, which returns the node's pixels as a
         *   canvas with a 2D context, of the size that `getContent()` gives.
         *   Rasters load them on first access to their pixels, and Paper.js
         *   never loads them by itself, except to draw them. Rasters whose
         *   pixels the host fails to give draw nothing.
         * - `embed(key)`, for hosts with linked images, which embeds the image
         *   of the raster in the document, for {@link Raster#embed()}, keeping
         *   its key: changes that the script made before go to the embedded
         *   image. Images that the host links or embeds by itself load again
         *   with their content.
         * - `getStory(key)`, for linked text, which returns its story with the
         *   key of any of its text items: `content` or `runs`, `paragraphs`,
         *   and the character and paragraph styles, as
         *   {@link Item#exportJson(options)} writes them in the JSON of a
         *   text item.
         * - `getAncestorKeys(key)`, which returns the keys from the top level
         *   down to the node's parent.
         * - Optionally `layOut(json, start, key)`, which lays out a text item
         *   from `start` in its story, given as the JSON string that
         *   {@link Item#exportJson(options)} writes of it as the script holds
         *   it, or as `null` where the script didn't change it since it
         *   loaded or the host took its changes with
         *   {@link Project#takeChanges()}, for the host to lay out its own
         *   node, and returns
         *   `{ end, lines }`: where its visible text ends, and
         *   its lines, each `{ start, end, x, y, width, lineHeight, ascent,
         *   descent, pieces }`, with pieces `{ start, end, x, y, dx, width,
         *   rotation, size, ascent, descent, lineHeight }` and an optional
         *   `content`, as for a hyphen, all in the item's coordinates. `key`
         *   is null for text that the host doesn't know yet. Without it,
         *   Paper.js lays out text itself.
         * - Optionally `draw: true`, for hosts that don't draw their items:
         *   the project then draws them and the selection as any other does,
         *   in its view or through `project.draw(ctx, matrix, pixelRatio)`,
         *   loading the items that it draws. {@link View#autoUpdate} stays as
         *   it is, and {@link #invalidate(columns)} asks the view to update.
         *   Nodes that Paper.js has no class for draw nothing.
         * - Optionally `getDefinition(key)`, for the pattern and symbol
         *   definitions that the host shares between its items, which the JSON
         *   of its items refers to as `['@key']`, as in `fillColor: ['pattern',
         *   ['@pattern/Dots'], matrix]` or `definition: ['@symbol/Star']`.
         *   It returns the definition in the form of
         *   {@link Item#exportJson(options)}, with its whole item:
         *   `['PatternDefinition', item, { size, pitch, shift }]` or
         *   `['SymbolDefinition', item]`, always: for a key that it has no
         *   definition of, an empty one of the type, as
         *   `['SymbolDefinition', ['Group', {}]]`. Each definition loads
         *   once, and the JSON of the items that use it, as
         *   {@link Item#exportJson(options)} writes it, refers to it by its
         *   key again. Definitions that scripts create have no key, and are
         *   written out whole, until the host sets their `key`, which it can
         *   only set once. {@link Project#takeChanges()} lists those that the
         *   changed items use first, nested ones first, as
         *   `{ definition, flags }` with the `ChangeFlag.STRUCTURE` flag,
         *   followed by the changes of the host's definitions. Renaming those
         *   isn't supported.
         * - Optionally `getDefinitionKeys(type)`, which returns the keys of all
         *   the host's definitions of the type, `'SymbolDefinition'`,
         *   `'PatternDefinition'` or `'SwatchDefinition'`, for the lists of
         *   {@link #definitions}. Without it, these list what the loaded items
         *   use.
         *
         * Items that move into a project with another host load in full from
         * their own host first, and drop their keys, so they are new items
         * there. They bring copies without keys of the symbol and pattern
         * definitions of their host along, shared by the items of one
         * insertion or copy, so the new host takes them as new ones too.
         * Linked text brings a copy of its story along, which flows on through
         * the items that stay. Host items can't enter the project of another
         * host.
         *
         * Without `draw: true`, the host draws the items, and the selection.
         * To show what scripts draw in {@link Item#onDraw} and
         * {@link Item#onDrawSelection}, it calls
         * `project.draw(ctx, matrix, pixelRatio)`, which then only calls these
         * handlers, with the context, the view's matrix and pixel ratio that
         * the host gives, for the visible items that have them, also in symbols,
         * and for the selected ones, and then {@link Tool#onDraw} of the active
         * tool, in the coordinates of the view. Handlers of classes, such as
         * `Path.onDraw`, load all items once. The host asks
         * {@link #hasDrawHandlers()} whether it needs to call it.
         *
         * {@link Project#takeChanges()} marks the changes of the items whose
         * children changed in order other than by new items inserted and
         * items removed, which the other changes don't tell, with
         * `reordered: true`: the host reads their children whole, and can
         * place the others' new items by their indices.
         */
        get host(): Host | null;
        set host(host: Host);
        /**
         * Returns the item of the host's node with the given key, loading only
         * the children of its ancestors.
         *
         * @param key the key of the host's node
         * @return the item, or `null` if the host has no such node
         */
        getItemByKey(key: number): Item | null;
        /**
         * Exports the item's own content as JSON, as
         * {@link Item#exportJson(options)} does, but without the children of
         * groups and layers, which are items with content of their own. Compound
         * paths keep their paths. The definitions of the host are referred to by
         * their keys, see {@link #host}.
         *
         * @param item the item to export the content of
         * @param [options] the serialization options, see
         *     {@link Item#exportJson(options)}
         * @return the exported JSON data
         */
        exportContent(item: Item, options?: ExportJsonOptions & {
            asString?: true;
        }): string;
        exportContent(item: Item, options: ExportJsonOptions & {
            asString: false;
        }): unknown[];
        /**
         * Imports content that {@link #exportContent(item, options)} gave into
         * the item, e.g. to undo a change. What the JSON leaves out is reset, as
         * {@link Item#importJson(json)} does, but groups and layers keep their
         * children, with what is selected of them. The import is the host's,
         * not a change of a script, so {@link #takeChanges()} doesn't list it.
         *
         * @param item the item to import the content into
         * @param json the JSON data to import from
         */
        importContent(item: Item, json: string | unknown[]): void;
        /**
         * Checks whether any item of the project, also in its symbols, or any
         * class has draw handlers, {@link Item#onDraw} or, for the selected items,
         * {@link Item#onDrawSelection}, or the active tool has
         * {@link Tool#onDraw}, for hosts that draw the items themselves, see
         * {@link #host}.
         *
         * @return {@true if drawing the project calls any handlers}
         */
        hasDrawHandlers(): boolean;
        /**
         * Updates the items of changed host nodes, given in the column format
         * of the host's `getChildren()`, with two more flags: 16 when the
         * node's own content changed, so the item loads it again on next
         * access, and 32 when its list of children changed, so it loads them
         * again right away if it had loaded them, keeping the items of nodes
         * that remain. Nodes without items are skipped. `columns.definitions`
         * lists the keys of changed definitions of the host's
         * `getDefinition()`, which load again right away into the same objects,
         * so the colors and symbol items that use them change along. A
         * definition that the host no longer has, for which `getDefinition()`
         * may return `null` here, is emptied and draws nothing. With
         * `columns.layers` set to `true`, the project loads its list of layers
         * again the same way, keeping the layers of nodes that remain. The columns
         * may hold only definitions or layers.
         *
         * @param columns the records of the changed nodes
         */
        invalidate(columns: ChangedColumns): void;
    }
}
declare module '../style/SwatchDefinition.ts' {
    interface SwatchDefinition {
        _global: boolean;
        _spot: boolean;
        /**
         * Whether colors refer to the swatch, in a project backed by a host
         * document, see {@link Project#host}. Colors set to a swatch that isn't
         * global take its color instead, and making a swatch not global makes
         * the colors that refer to it colors of their own.
         *
         * @default true
         */
        get global(): boolean;
        set global(global: boolean);
        /**
         * Whether the swatch is a spot color of the host document, which the
         * host prints on a separate plate.
         *
         * @default false
         */
        get spot(): boolean;
        set spot(spot: boolean);
    }
}
declare module '../item/Definition.ts' {
    interface Definition {
        /**
         * The key of the host's definition, in a project backed by a host
         * document, see {@link Project#host}, or `null`. It can only be set
         * once, on a definition created by a script, to register the key that
         * the host gave its new definition.
         */
        get key(): string | null;
        set key(key: string);
    }
}
export {};
