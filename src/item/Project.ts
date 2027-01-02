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

import {
  ChangeFlag,
  Item,
  Layer,
  Matrix,
  PaperScopeItem,
  Point,
  ProjectDefinitions,
  Size,
  Style,
  View,
  defineEvents,
  canDrawInSteps,
  createDrawState,
  drawIsolatedItems,
  drawItem,
  drawPhases,
  drawSelections,
  deprecate,
  exportJson,
  getDimming,
  getDrawnRange,
  getFeature,
  getItems,
  hitTest,
  hitTestAll,
  hitTestChildren,
  importItems,
  insertItems,
  insertLayers,
  registerClasses,
  releaseShelves,
  removeItems,
  serialize
} from '../internal.ts'
import type { RendererPreference } from '../core/renderers.ts'
import type { DrawParam, FocusPath } from './draw.ts'
import type { Group } from './Group.ts'
import type { PointLike } from '../basic/Point.ts'
import type { HostDefinition, Hosting } from './hosting.ts'
import type { PatternDefinition } from '../style/PatternDefinition.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { SymbolDefinition } from './SymbolDefinition.ts'
import type { PaperScope } from '../scope/PaperScope.ts'
import type { HitResult, HitTestOptions } from './HitResult.ts'
import type { SvgExportOptions } from '../svg/svgExport.ts'
import type { SvgImportOptions } from '../svg/svgImport.ts'
import type { MatchOptions } from './query.ts'
import type {
  ExportJsonOptions,
  JsonDictionary,
  JsonOptions
} from '../core/serialization.ts'
import type { EventHandler, EventType } from '../core/Emitter.ts'

type Handler = (this: Project, ...args: any[]) => any
type ActivateHandler = (this: Project, previous?: Project | null) => void

// What changed since the last change event, see Project#emitChange():
export type ChangeEvent = { selection: boolean; content: boolean }

export type ProjectChange = {
  item?: Item
  definition?: HostDefinition
  flags: number
  // Whether the children were reordered, see the Hosting of paper/hosted:
  reordered?: boolean
}

/**
 * A Project object in Paper.js is what usually is referred to as the document:
 * The top level object that holds all the items contained in the scene graph.
 * As the term document is already taken in the browser context, it is called
 * Project.
 *
 * Projects allow the manipulation of the styles that are applied to all newly
 * created items, give access to the selected items, query for items in the
 * scene graph that match specific criteria, and import and export them as SVG
 * and JSON.
 *
 * The currently active project can be accessed through the
 * {@link PaperScope#project} variable.
 *
 * An array of all open projects is accessible through the
 * {@link PaperScope#projects} variable.
 */
export class Project extends PaperScopeItem {
  declare _compactSerialize: boolean
  _children: Layer[] = []
  _namedChildren: Record<string, Layer[]> = Object.create(null)
  _activeLayer: Layer | null = null
  _focusedGroup: Group | null = null
  _currentStyle: Style
  // The project's hosting by a host document, see #host:
  _hosting: Hosting | null = null
  _view: View | null
  _selectionItems: Record<string, Item> = {}
  _selectionCount = 0
  // Set while definitions tell the items that use them of their changes,
  // which aren't changes of those items, see Definition#_notifyUsers():
  _isNotifyingUsers = false
  // See Project#hasDrawHandlers():
  _drawCount = 0
  // Counts the draws of the project, for their draw states, see
  // createDrawState():
  _updateVersion = 0
  // The most items that a draw drew into a canvas, of their own or shared,
  // and whether one of them was larger than the canvases that keep their
  // pixels when released, see releaseCanvas():
  _isolations = 0
  _hasLargeIsolations = false
  // Whether items were drawn through canvases larger than those that are
  // kept, for views to draw in pieces that fit, see CanvasView#update():
  _needsPieces = false
  // What changed since the last change event, see #emitChange():
  _changeEvent: ChangeEvent = { selection: false, content: false }
  // Only declared, as activation handlers may set them during super():
  declare _changes: ProjectChange[] | null
  declare _changesById: Record<string, ProjectChange> | null
  declare _removeSets?: Record<string, Set<Item>>

  /**
   * The function to be called when any project is activated, as
   * {@link #onActivate} is for a single project, including the projects
   * that activate themselves when they are created, with `this` set to the
   * project. `Project.on('activate', handler)` and
   * `Project.off('activate', handler)` attach and detach them too. Classes
   * are shared by all {@link PaperScope} objects, and so are their handlers.
   */
  declare static onActivate: ActivateHandler | null

  /**
   * The function to be called when any project is deactivated, as
   * {@link #onDeactivate} is for a single project, see
   * {@link Project.onActivate}.
   */
  declare static onDeactivate: ActivateHandler | null

  /**
   * Creates a Paper.js project containing one empty {@link Layer}, referenced
   * by {@link Project#activeLayer}.
   *
   * Note that when working with PaperScript, a project is automatically
   * created for us and the {@link PaperScope#project} variable points to it.
   *
   * @param element the HTML canvas element that should be used as the element
   *     for the view, or an ID string by which to find the element, or the
   *     size of the canvas to be created for usage in a web worker.
   * @param [options] the options of the project
   * @option [options.activate=true] {Boolean} whether the project becomes
   *     the active one, see {@link #activate()}. With `false`, it only does
   *     so if the scope has no active project, so hosts can open projects in
   *     the background without emitting events.
   */
  constructor(
    element?: HTMLCanvasElement | OffscreenCanvas | string | SizeLike | null,
    options?: { activate?: boolean; renderer?: RendererPreference }
  ) {
    super(options?.activate ?? true)
    this._currentStyle = Style._create(null, null, this)
    // Without an element, the view's renderer creates a surface of 1x1 px,
    // which text still measures with, see PointText#_getBounds:
    this._view = View.create(this, element ?? new Size(1, 1), options)
  }

  _serialize(options: JsonOptions, dictionary: JsonDictionary) {
    // Serialize the layers as an array, which deserializes into the active
    // project.
    return serialize(this._children, options, true, dictionary)
  }

  /**
   * Called whenever a change occurs in the project.
   *
   * @param flags describes what exactly has changed
   * @param item the item that has caused the change
   */
  _changed(flags: number, item?: Item) {
    if (flags & ChangeFlag.SELECTION) {
      this._changeEvent.selection = true
    } else {
      this._changeEvent.content = true
    }
    // The view's renderer decides what it draws again, see
    // CanvasRenderer#invalidate(). What children add to their parents is
    // drawn with the children:
    const drawnFlags = flags & ~(ChangeFlag.METADATA | ChangeFlag.CHILDREN)
    if (drawnFlags) {
      this._view?._invalidate(item, drawnFlags)
    }
    if (item && !this._isNotifyingUsers) {
      // Log changes of inserted items, see #trackChanges:
      if (item.isInserted()) {
        this._logChange('item', item, flags)
      }
      this._hosting?.changed(item, flags)
    }
  }

  // Logs the changes of items and definitions, each once with its flags
  // combined, as `{ item, flags }` or `{ definition, flags }`:
  _logChange(
    name: 'item' | 'definition',
    object: { _id: number | string | null },
    flags: number
  ) {
    const changes = this._changes
    if (changes) {
      // Set along with the changes, see #trackChanges:
      const changesById = this._changesById!
      // Only inserted items and definitions are logged, which have ids:
      const id = object._id!
      let entry = changesById[id]
      if (entry) {
        entry.flags |= flags
      } else {
        entry = changesById[id] = { flags, [name]: object }
        changes.push(entry)
      }
    }
  }

  /**
   * Specifies whether the project logs the changes of its items, to be
   * retrieved through {@link #takeChanges()}. This allows hosts that keep
   * their own document to update only what has changed.
   *
   * @default false
   */
  get trackChanges(): boolean {
    return !!this._changes
  }

  set trackChanges(trackChanges: boolean) {
    if (!this._changes !== !trackChanges) {
      this._changes = trackChanges ? [] : null
      this._changesById = trackChanges ? {} : null
    }
  }

  /**
   * Returns the changes logged since tracking was activated or since the
   * last call, and clears the log. Each item is listed once, with the
   * {@link ChangeFlag} values of all its changes combined. Removed items are
   * listed with the `ChangeFlag.STRUCTURE` flag, and items that moved to
   * another project are left out, as that one lists them. Symbol and pattern
   * definitions whose item, tile, spacing or name changed are listed too,
   * as `{ definition, flags }`, but not the items that use them, as their
   * content stays the same.
   *
   * @return the changes as `{ item, flags }` and `{ definition, flags }`
   *     objects, or `null` if {@link #trackChanges} is off
   */
  takeChanges(): ProjectChange[] | null {
    const hosting = this._hosting
    return hosting
      ? hosting.takeChanges(() => this.#takeChanges())
      : this.#takeChanges()
  }

  #takeChanges(): ProjectChange[] | null {
    let changes = this._changes
    if (changes) {
      this._changes = []
      this._changesById = {}
      // Items that moved to another project since are logged there:
      changes = changes.filter(({ item }) => !item || item._project === this)
    }
    return changes ?? null
  }

  /**
   * Checks whether changes were logged since tracking was activated or since
   * the last call of {@link #takeChanges()}, without taking them.
   *
   * @return {@true if changes were logged}
   */
  hasChanges(): boolean {
    return !!this._changes?.length || !!this._hosting?.hasChanges()
  }

  /**
   * Emits the {@link #onChange} event if the selection or the content
   * changed since it was last emitted. Views call it before each update,
   * and hosts at the end of each unit of work, see {@link #host}.
   *
   * @return {@true if anything changed}
   */
  emitChange(): boolean {
    const event = this._changeEvent
    const hasChanged = event.selection || event.content
    if (hasChanged) {
      // What the handlers change goes into the next event:
      this._changeEvent = { selection: false, content: false }
      this.emit('change', event)
    }
    return hasChanged
  }

  /**
   * Clears the project by removing all {@link Project#layers}.
   */
  clear() {
    removeItems(this)
  }

  /**
   * Checks whether the project has any content or not.
   */
  isEmpty(): boolean {
    return !this._children.length
  }

  /**
   * Removes this project from the {@link PaperScope#projects} list, and also
   * removes its view, if one was defined.
   *
   * @return {@true if the project was removed}
   */
  remove(): boolean {
    if (!super.remove()) {
      return false
    }
    this._view?.remove()
    return true
  }

  /**
   * The reference to the project's view.
   */
  get view(): View {
    // Typed as set, see PaperScope#tool:
    return this._view!
  }

  /**
   * The currently active path style. All selected items and newly
   * created items will be styled with this style.
   *
   * @example {@paperscript}
   * project.currentStyle = {
   *     fillColor: 'red',
   *     strokeColor: 'black',
   *     strokeWidth: 5
   * }
   *
   * // The following paths will take over all style properties of
   * // the current style:
   * var path = Path.circle(new Point(75, 50), 30);
   * var path2 = Path.circle(new Point(175, 50), 20);
   *
   * @example {@paperscript}
   * project.currentStyle.fillColor = 'red';
   *
   * // The following path will take over the fill color we just set:
   * var path = Path.circle(new Point(75, 50), 30);
   * var path2 = Path.circle(new Point(175, 50), 20);
   */
  get currentStyle(): Style {
    return this._currentStyle
  }

  set currentStyle(style: Style | object) {
    this._currentStyle.set(style)
  }

  /**
   * The index of the project in the {@link PaperScope#projects} list, or
   * `null` once the project is removed.
   */
  get index(): number | null {
    return this._index
  }

  /**
   * {@grouptitle Project Content}
   *
   * The layers contained within the project.
   */
  get layers(): Layer[] {
    return this._children
  }

  /**
   * The layer which is currently active. New items will be created on this
   * layer by default.
   */
  get activeLayer(): Layer {
    return this._activeLayer ?? new Layer({ project: this, insert: true })
  }

  /**
   * The group that is being edited in focus mode, or `null` if the project
   * isn't in this mode. While it is set, views draw all else dimmed, with the
   * opacity of `settings.unfocusedOpacity`, see {@link PaperScope#settings},
   * {@link #hitTest(point[, options])} only finds what is inside of it, and new
   * items are created in it instead of in the {@link #activeLayer}. It isn't
   * saved or exported, and is `null` again once the group is removed.
   *
   * This is meant for apps that draw the project in a view. Hosts that draw
   * their document themselves don't dim anything.
   *
   * The coordinates are those of the group, also if it has a matrix of its own,
   * see {@link Item#applyMatrix}: new items have them, and so do the points of
   * mouse and tool events, and those that {@link #hitTest(point[, options])}
   * takes and returns. The view stays in the coordinates of the project, so to
   * place items by it, use e.g. `group.globalToLocal(view.center)`. So do
   * {@link #getItems(options)} and {@link Item#hitTest(point[, options])}.
   *
   * Mouse events don't bubble up to the items around the group.
   */
  get focusedGroup(): Group | null {
    return this._focusedGroup
  }

  set focusedGroup(group: Group | null) {
    if (group && !(group.isInserted() && group._project === this)) {
      throw new Error('Unable to focus a group outside of the project.')
    }
    if (group?._getGlobalMatrix().isInvertible() === false) {
      throw new Error(
        'Unable to focus a group with a matrix that is not invertible.'
      )
    }
    if (group !== this._focusedGroup) {
      this._focusedGroup = group
      this._view?._invalidate()
    }
  }

  // Returns the matrix from the coordinates of the focused group to those of
  // the project, if they differ and can be converted:
  _getFocusMatrix(): Matrix | null {
    const matrix = this._focusedGroup?._getGlobalMatrix()
    return matrix?.isInvertible() && !matrix.isIdentity() ? matrix : null
  }

  // Converts a point in project coordinates to those of the focused group,
  // which scripts receive from mouse events and hit-tests. Always returns a new
  // point:
  _toFocus(point: Point): Point {
    return this._getFocusMatrix()?._inverseTransform(point) ?? point.clone()
  }

  // Returns the child of each owner of the focused group that leads to it, with
  // null for the group itself. To draw it, the path ends at the outermost owner
  // with effects, as their output takes the place of the children:
  _getFocusPath(toDraw = false): FocusPath | null {
    const group = this._focusedGroup
    const path: FocusPath = new Map()
    for (let item: Item | null = group; item; item = item._parent) {
      if (item === group || toDraw && item._hasEffects()) {
        path.clear()
        path.set(item, null)
      }
      path.set(item._parent ?? this, item)
    }
    return group && path
  }

  /**
   * The symbol, pattern and swatch definitions that the items in the project
   * use, e.g. `project.definitions.symbols`.
   */
  readonly definitions = new ProjectDefinitions(this)

  /**
   * @deprecated use {@link #definitions}`.symbols` instead
   */
  get symbolDefinitions(): SymbolDefinition[] {
    deprecate(
      'Project#symbolDefinitions is deprecated, use Project#definitions.symbols instead.'
    )
    return this.definitions.symbols
  }

  /**
   * @deprecated use {@link #definitions}`.patterns` instead
   */
  get patternDefinitions(): PatternDefinition[] {
    deprecate(
      'Project#patternDefinitions is deprecated, use Project#definitions.patterns instead.'
    )
    return this.definitions.patterns
  }

  /**
   * The selected items contained within the project, in the order they are
   * drawn in, with groups before their children.
   */
  get selectedItems(): Item[] {
    const items: Item[] = []
    for (const item of Object.values(this._selectionItems)) {
      if (item.selected && item.isInserted()) {
        items.push(item)
      } else if (!item._selection) {
        this._updateSelection(item)
      }
    }
    // Sort them from the registry's order of creation into the drawing order,
    // with groups before their children, by the indices of their ancestors
    // from the layer down, found once for each item:
    const entries = items.map(item => {
      const indices: number[] = []
      for (let owner: Item | null = item; owner; owner = owner._parent) {
        indices.push(owner._index!)
      }
      return { item, indices: indices.reverse() }
    })
    entries.sort(({ indices: indices1 }, { indices: indices2 }) => {
      for (let i = 0; i < indices1.length && i < indices2.length; i++) {
        if (indices1[i] !== indices2[i]) {
          return indices1[i] - indices2[i]
        }
      }
      return indices1.length - indices2.length
    })
    return entries.map(({ item }) => item)
  }

  _updateSelection(item: Item, remove?: boolean) {
    const { id } = item
    const selectionItems = this._selectionItems
    // Only keep track of inserted items, so removed ones can be collected:
    if (item._selection && !remove && item.isInserted()) {
      if (selectionItems[id] !== item) {
        this._selectionCount++
        selectionItems[id] = item
      }
    } else if (selectionItems[id] === item) {
      this._selectionCount--
      delete selectionItems[id]
    }
  }

  /**
   * Selects all items in the project.
   */
  selectAll() {
    for (const child of this._children) {
      child.fullySelected = true
    }
  }

  /**
   * Deselects all selected items in the project.
   */
  deselectAll() {
    // Selected descendants are registered on their own, so this reaches them:
    for (const item of Object.values(this._selectionItems)) {
      item.selected = false
    }
  }

  /**
   * {@grouptitle Hierarchy Operations}
   *
   * Adds the specified layer at the end of this project's {@link #layers}
   * list.
   *
   * @param layer the layer to be added to the project
   * @return the added layer, or `null` if adding was not possible
   */
  addLayer(layer: Layer): Layer | null {
    return this.insertLayer(undefined, layer)
  }

  /**
   * Inserts the specified layer at the specified index in this project's
   * {@link #layers} list.
   *
   * @param index the index at which to insert the layer
   * @param layer the layer to be inserted in the project
   * @return the inserted layer, or `null` if inserting was not possible
   */
  insertLayer(index: number | undefined, layer: Layer): Layer | null {
    return insertItems(this, index, [layer])?.[0] ?? null
  }

  // Projects only hold layers, see insertItems():
  _acceptItems(items: any[]): Layer[] {
    return items.filter(item => item instanceof Layer)
  }

  /**
   * {@grouptitle Hit-testing, Fetching and Matching Items}
   *
   * Performs a hit-test on the items contained within the project at the
   * location of the specified point.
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
   * @param [options={ fill: true, stroke: true, segments: true,
   *     tolerance: settings.hitTolerance }]
   * @return a hit result object that contains more information about what
   *     exactly was hit or `null` if nothing was hit
   */
  hitTest(point: PointLike, options?: HitTestOptions): HitResult | null {
    return hitTest(this, point, options)
  }

  /**
   * Performs a hit-test on the items contained within the project at the
   * location of the specified point, returning all found hits.
   *
   * The options object allows you to control the specifics of the
   * hit-test. See {@link #hitTest(point[, options])} for a list of all
   * options.
   *
   * @param point the point where the hit-test should be performed
   * @param [options={ fill: true, stroke: true, segments: true,
   *     tolerance: settings.hitTolerance }]
   * @return hit result objects for all hits, describing what exactly was
   *     hit, or an empty array if nothing was hit
   * @see #hitTest(point[, options])
   */
  hitTestAll(point: PointLike, options?: HitTestOptions): HitResult[] {
    return hitTestAll(this, point, options)
  }

  _hitTest(
    point: Point,
    options: HitTestOptions,
    viewMatrix?: Matrix | null
  ): HitResult | null {
    const matrix = this._getFocusMatrix()
    options._focusPath = this._getFocusPath()
    const result = hitTestChildren(
      this,
      matrix ? matrix._transformPoint(point) : point,
      options,
      viewMatrix
    )
    if (matrix) {
      for (const hit of options.all ?? [result]) {
        if (hit?.point) {
          hit.point = matrix._inverseTransform(hit.point)!
        }
      }
    }
    return result
  }

  /**
   * Fetches items contained within the project whose properties match the
   * criteria in the specified object.
   *
   * Extended matching of properties is possible by providing a comparator
   * function or regular expression. Matching points, colors only work as a
   * comparison of the full object, not partial matching (e.g. only providing
   * the x-coordinate to match all points with that x-value). Partial
   * matching does work for {@link Item#data}.
   *
   * Matching items against a rectangular area is also possible, by setting
   * either `options.inside` or `options.overlapping` to a rectangle
   * describing the area in which the items either have to be fully or partly
   * contained.
   *
   * @option [options.recursive=true] {Boolean} whether to loop recursively
   *     through all children, or stop at the current level
   * @option options.match {Function} a match function to be called for each
   *     item, allowing the definition of more flexible item checks that are
   *     not bound to properties. If no other match properties are defined,
   *     this function can also be passed instead of the `match` object
   * @option options.class {Function} the constructor function of the item
   *     type to match against
   * @option options.inside {Rectangle} the rectangle in which the items need
   *     to be fully contained
   * @option options.overlapping {Rectangle} the rectangle with which the
   *     items need to at least partly overlap
   *
   * @see Item#matches(options)
   * @see Item#getItems(options)
   * @param options the criteria to match against
   * @return the list of matching items contained in the project, in their
   *     stacking order from bottom to top, with each item listed before its
   *     own descendants
   *
   * @example {@paperscript} // Fetch all selected path items:
   * var path1 = Path.circle({
   *     center: [50, 50],
   *     radius: 25,
   *     fillColor: 'black'
   * });
   *
   * var path2 = Path.circle({
   *     center: [150, 50],
   *     radius: 25,
   *     fillColor: 'black'
   * });
   *
   * // Select path2:
   * path2.selected = true;
   *
   * // Fetch all selected path items:
   * var items = project.getItems({
   *     selected: true,
   *     class: Path
   * });
   *
   * // Change the fill color of the selected path to red:
   * items[0].fillColor = 'red';
   *
   * @example {@paperscript} // Fetch all items with a specific fill color:
   * var path1 = Path.circle({
   *     center: [50, 50],
   *     radius: 25,
   *     fillColor: 'black'
   * });
   *
   * var path2 = Path.circle({
   *     center: [150, 50],
   *     radius: 25,
   *     fillColor: 'purple'
   * });
   *
   * // Fetch all items with a purple fill color:
   * var items = project.getItems({
   *     fillColor: 'purple'
   * });
   *
   * // Select the fetched item:
   * items[0].selected = true;
   *
   * @example {@paperscript} // Fetch items at a specific position:
   * var path1 = Path.circle({
   *     center: [50, 50],
   *     radius: 25,
   *     fillColor: 'black'
   * });
   *
   * var path2 = Path.circle({
   *     center: [150, 50],
   *     radius: 25,
   *     fillColor: 'black'
   * });
   *
   * // Fetch all path items positioned at {x: 150, y: 50}:
   * var items = project.getItems({
   *     position: [150, 50]
   * });
   *
   * // Select the fetched path:
   * items[0].selected = true;
   *
   * @example {@paperscript} // Fetch items using a comparator function:
   *
   * // Create a circle shaped path:
   * var path1 = Path.circle({
   *     center: [50, 50],
   *     radius: 25,
   *     fillColor: 'black'
   * });
   *
   * // Create a circle shaped path with 50% opacity:
   * var path2 = Path.circle({
   *     center: [150, 50],
   *     radius: 25,
   *     fillColor: 'black',
   *     opacity: 0.5
   * });
   *
   * // Fetch all items whose opacity is smaller than 1
   * var items = paper.project.getItems({
   *     opacity: function(value) {
   *         return value < 1;
   *     }
   * });
   *
   * // Select the fetched item:
   * items[0].selected = true;
   *
   * @example {@paperscript} // Fetch items using a comparator function (2):
   *
   * // Create a rectangle shaped path (4 segments):
   * var path1 = Path.rectangle({
   *     from: [25, 25],
   *     to: [75, 75],
   *     strokeColor: 'black',
   *     strokeWidth: 10
   * });
   *
   * // Create a line shaped path (2 segments):
   * var path2 = Path.line({
   *     from: [125, 50],
   *     to: [175, 50],
   *     strokeColor: 'black',
   *     strokeWidth: 10
   * });
   *
   * // Fetch all paths with 2 segments:
   * var items = project.getItems({
   *     class: Path,
   *     segments: function(segments) {
   *         return segments.length == 2;
   *     }
   * });
   *
   * // Select the fetched path:
   * items[0].selected = true;
   *
   * @example {@paperscript} // Match (nested) properties of the data property:
   *
   * // Create a black circle shaped path:
   * var path1 = Path.circle({
   *     center: [50, 50],
   *     radius: 25,
   *     fillColor: 'black',
   *     data: {
   *         person: {
   *             name: 'john',
   *             length: 200,
   *             hair: true
   *         }
   *     }
   * });
   *
   * // Create a red circle shaped path:
   * var path2 = Path.circle({
   *     center: [150, 50],
   *     radius: 25,
   *     fillColor: 'red',
   *     data: {
   *         person: {
   *             name: 'john',
   *             length: 180,
   *             hair: false
   *         }
   *     }
   * });
   *
   * // Fetch all items whose data object contains a person
   * // object whose name is john and length is 180:
   * var items = paper.project.getItems({
   *     data: {
   *         person: {
   *             name: 'john',
   *             length: 180
   *         }
   *     }
   * });
   *
   * // Select the fetched item:
   * items[0].selected = true;
   *
   * @example {@paperscript} // Match strings using regular expressions:
   *
   * // Create a path named 'aardvark':
   * var path1 = Path.circle({
   *     center: [50, 50],
   *     radius: 25,
   *     fillColor: 'black',
   *     name: 'aardvark'
   * });
   *
   * // Create a path named 'apple':
   * var path2 = Path.circle({
   *     center: [150, 50],
   *     radius: 25,
   *     fillColor: 'black',
   *     name: 'apple'
   * });
   *
   * // Create a path named 'banana':
   * var path2 = Path.circle({
   *     center: [250, 50],
   *     radius: 25,
   *     fillColor: 'black',
   *     name: 'banana'
   * });
   *
   * // Fetch all items that have a name starting with 'a':
   * var items = project.getItems({
   *     name: /^a/
   * });
   *
   * // Change the fill color of the matched items:
   * for (var i = 0; i < items.length; i++) {
   *     items[i].fillColor = 'red';
   * }
   */
  getItems(options: MatchOptions | ((item: Item) => boolean) = {}): Item[] {
    return getItems(this, options)
  }

  /**
   * Fetches the first item contained within the project whose properties
   * match the criteria in the specified object.
   * Extended matching is possible by providing a compare function or
   * regular expression. Matching points, colors only work as a comparison
   * of the full object, not partial matching (e.g. only providing the
   * x-coordinate to match all points with that x-value). Partial matching
   * does work for {@link Item#data}.
   *
   * See {@link #getItems(options)} for a selection of illustrated examples.
   *
   * @param options the criteria to match against
   * @return the first item in the project matching the given criteria
   */
  getItem(options: MatchOptions | ((item: Item) => boolean)): Item | null {
    return getItems(this, options, null, 1)[0] ?? null
  }

  /**
   * {@grouptitle Importing / Exporting JSON and SVG}
   *
   * Exports (serializes) the project with all its layers and child items to a
   * JSON data object or string.
   *
   * @option [options.asString=true] {Boolean} whether the JSON is returned as
   *     an `Object` or a `String`
   * @option [options.precision=5] {Number} the amount of fractional digits in
   *     numbers used in JSON data
   *
   * @param [options] the serialization options
   * @return the exported JSON data
   */
  exportJson(options?: ExportJsonOptions & { asString?: true }): string
  exportJson(options: ExportJsonOptions & { asString: false }): object
  exportJson(options?: ExportJsonOptions): string | object
  exportJson(options?: ExportJsonOptions) {
    return exportJson(this, options)
  }

  /**
   * @deprecated use {@link #exportJson()} instead
   */
  exportJSON(options?: ExportJsonOptions): string | object {
    deprecate(
      'Project#exportJSON() is deprecated, use Project#exportJson() instead.'
    )
    return this.exportJson(options)
  }

  /**
   * Imports (deserializes) the stored JSON data into the project.
   * Note that the project is not cleared first. You can call
   * {@link Project#clear()} to do so. In hosted projects, references to the
   * definitions of the host, as `{ $: 'pattern/Dots' }`, import as these
   * definitions, see {@link #host}. JSON of versions before 1.0 needs to be
   * converted first, with `convertJson()` of `paper/legacy`.
   *
   * @param json the JSON data to import from
   * @return the imported item
   */
  importJson(json: string | object): Item | Item[] {
    this.activate()
    // Provide the activeLayer as a possible target for layers, but only if
    // it's empty.
    const layer = this._activeLayer
    const result = importItems(json, layer?.isEmpty() ? layer : null)
    return insertLayers(result, this)
  }
  /**
   * @deprecated use {@link #importJson()} instead
   */
  importJSON(json: string | object): Item | Item[] {
    deprecate(
      'Project#importJSON() is deprecated, use Project#importJson() instead.'
    )
    return this.importJson(json)
  }

  /**
   * Exports the project with all its layers and child items as an SVG DOM,
   * all contained in one top level SVG group node.
   *
   * @option [options.bounds='view'] {String|Rectangle} the bounds of the area
   *     to export, either as a string ({@values 'view', 'content'}), or a
   *     {@link Rectangle} object: `'view'` uses the view bounds,
   *     `'content'` uses the stroke bounds of all content
   * @option [options.matrix=paper.view.matrix] {Matrix} the matrix with which
   *     to transform the exported content: If `options.bounds` is set to
   *     `'view'`, `paper.view.matrix` is used, for all other settings of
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
   * @return the project converted to an SVG node or a `String`, depending
   *     on `options.asString`
   *
   * @example
   * // Export layers as Inkscape layers:
   * var ns = 'http://www.inkscape.org/namespaces/inkscape';
   * var svg = project.exportSvg({
   *     asString: true,
   *     processNode: function(arg) {
   *         var item = arg.item;
   *         if (item instanceof Layer) {
   *             arg.node.attributes['xmlns:inkscape'] = ns;
   *             arg.node.attributes['inkscape:groupmode'] = 'layer';
   *             if (item.name)
   *                 arg.node.attributes['inkscape:label'] = item.name;
   *         }
   *     }
   * });
   */
  exportSvg(options?: SvgExportOptions): SVGElement | string {
    return getFeature('svg').exportProjectSvg(this, options)
  }
  /**
   * @deprecated use {@link #exportSvg()} instead
   */
  exportSVG(options?: SvgExportOptions): SVGElement | string {
    deprecate(
      'Project#exportSVG() is deprecated, use Project#exportSvg() instead.'
    )
    return this.exportSvg(options)
  }

  /**
   * Converts the provided SVG content into Paper.js items and adds them to
   * the active layer of this project.
   * Note that the project is not cleared first. You can call
   * {@link Project#clear()} to do so.
   *
   * `<symbol>` elements are imported as {@link SymbolDefinition} items, and
   * the `<use>` elements that place them as {@link SymbolItem} items. The
   * styles that `<use>` elements inherit don't reach the symbols' content.
   *
   * The layers of SVG content that Paper.js exported become layers of this
   * project again, and are returned as an array instead of a group, with
   * the transformation of a zoomed or scrolled view that they were exported
   * from. Content beside the layers goes into a layer of its own, below
   * them. Layers inside other groups come back as {@link Layer} items inside
   * the imported group.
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
   *     be added to the project that `importSvg()` is called on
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
   * @return the newly created Paper.js item containing the converted SVG
   *     content, or its layers
   *
   * @example
   * // Keep the SVG `class` attribute of items in their data, and export it
   * // again:
   * var item = project.importSvg(svg, {
   *     processItem: function(arg) {
   *         var className = arg.node.getAttribute('class');
   *         if (className)
   *             arg.item.data.className = className;
   *     }
   * });
   * var exported = project.exportSvg({
   *     processNode: function(arg) {
   *         var className = arg.item.data.className;
   *         if (className)
   *             arg.node.attributes['class'] = className;
   *     }
   * });
   */
  importSvg(
    svg: SVGElement | string,
    options?: SvgImportOptions
  ): Item | Layer[] | null {
    this.activate()
    return getFeature('svg').importSvg(svg, options, this)
  }

  /**
   * @deprecated use {@link #importSvg()} instead
   */
  importSVG(
    svg: SVGElement | string,
    options?: SvgImportOptions
  ): Item | Layer[] | null {
    deprecate(
      'Project#importSVG() is deprecated, use Project#importSvg() instead.'
    )
    return this.importSvg(svg, options)
  }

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
   * @return a promise of the imported item, or its layers
   *
   * @example
   * var item = await project.loadSvg('drawing.svg');
   */
  loadSvg(
    source: string | File,
    options?: SvgImportOptions
  ): Promise<Item | Layer[] | null> {
    this.activate()
    return getFeature('svg').loadSvg(source, options, this)
  }

  _removeOn(type: string) {
    const sets = this._removeSets
    if (sets) {
      // Always clear the drag set on mouseup
      if (type === 'mouseup') {
        delete sets.mousedrag
      }
      const set = sets[type]
      if (set) {
        delete sets[type]
        for (const item of set) {
          // If we remove this item, we also need to erase it from all other
          // sets.
          for (const other of Object.values(sets)) {
            other.delete(item)
          }
          item.remove()
        }
      }
    }
  }

  // Returns whether drawing the project calls draw handlers, of its items or
  // of the selection of selected ones:
  _hasDrawHandlers(): boolean {
    return (
      this._drawCount > 0 ||
      Item._drawCount > 0 ||
      Object.values(this._selectionItems).some(item =>
        item.responds('drawselection')
      )
    )
  }

  // Views pass themselves as view, to draw buffered groups through their
  // buffers, see Group#buffered, and the area that they draw as update, see
  // CanvasView#update():
  draw(
    ctx: CanvasRenderingContext2D,
    matrix: Matrix,
    pixelRatio: number,
    view?: View,
    update?: Pick<DrawParam, 'areas' | 'clip' | 'isMoved' | 'padding'>
  ) {
    const steps = this._drawSteps(ctx, matrix, pixelRatio, view, update)
    while (!steps.next().done) {
      // All in one go.
    }
  }

  // Draws the project in steps, for views that spread a draw across frames,
  // see CanvasView#update(): one for each item drawn into a shared canvas,
  // and one for each layer, or for as many of its children as `count` says
  // where the layer can draw them in steps. Other draws of the project may
  // come in between: the draw has its state and its shared canvases for
  // itself. Those are released when it ends, also through return().
  *_drawSteps(
    ctx: CanvasRenderingContext2D,
    matrix: Matrix,
    pixelRatio: number,
    view?: View,
    update?: Pick<
      DrawParam,
      'areas' | 'clip' | 'isMoved' | 'padding' | 'bufferVersion'
    >,
    count?: number
  ): Generator<void> {
    // Hosts that draw the items only need the draw handlers called, see
    // #host:
    const hosting = this._hosting
    if (hosting && !hosting.shouldDrawItems) {
      hosting.draw(ctx, matrix, pixelRatio, !view)
      return
    }
    const state = createDrawState(++this._updateVersion)
    ctx.save()
    matrix.applyToContext(ctx)
    // A plain object, which the items extend with Object.create() to override
    // values:
    const param: DrawParam = {
      state,
      offset: new Point(0, 0),
      pixelRatio,
      view,
      viewMatrix: matrix.isIdentity() ? null : matrix,
      matrices: [new Matrix()], // Start with the identity matrix.
      // Tell the drawing routine that we want to keep _globalMatrix up to
      // date. Item#rasterize() should not set this.
      updateMatrix: true,
      dimming: view ? getDimming(this) : null,
      ...update
    }
    // Finding these items takes a pass over all items, which pays with many.
    // Take the most that a draw found: one that shows few of them says
    // nothing about the next, e.g. when the view scrolls back to them. It
    // also pays with few that are large: drawn one after the other through
    // the same canvases, each waits for the one before in Safari.
    const shelves = count ? [] : undefined
    try {
      if (this._isolations >= 32 || this._hasLargeIsolations) {
        yield* drawIsolatedItems(this._children, ctx, param, shelves)
      }
      for (const [phaseCtx, phaseParam] of drawPhases(ctx, param)) {
        const { dimming } = phaseParam
        const layers = getDrawnRange(this, dimming)
        for (const layer of this._children.slice(layers.from, layers.to)) {
          const { from: start, to: end } = getDrawnRange(layer, dimming)
          if (count && end - start > count && canDrawInSteps(layer)) {
            for (let from = start; from < end; from += count) {
              const range = { from, to: Math.min(from + count, end) }
              drawItem(
                layer,
                phaseCtx,
                Object.assign(Object.create(phaseParam), { range })
              )
              yield
            }
          } else {
            drawItem(layer, phaseCtx, phaseParam)
            yield
          }
        }
      }
    } finally {
      if (shelves) {
        releaseShelves(shelves)
      }
      ctx.restore()
    }
    this._isolations = Math.max(this._isolations, state.isolations)
    this._hasLargeIsolations ||= state.hasLargeIsolations
    this._needsPieces ||= state.needsPieces

    // Draw the selection of the selected items in the project:
    if (this._selectionCount > 0) {
      drawSelections(this, ctx, matrix, pixelRatio, view?._viewSize)
    }
  }

  static {
    registerClasses({ Project: this })
    Object.assign(this.prototype, {
      _list: 'projects',
      _reference: 'project',
      _compactSerialize: true // Never include the class name for Project
    })
    // Also for all projects, see Project.onActivate:
    defineEvents(this, {
      onActivate: { classLevel: true },
      onDeactivate: { classLevel: true },
      onChange: {}
    })
  }
}

// Inherited and generated members:
export interface Project {
  /**
   * Activates this project, so all newly created items will be placed
   * in it.
   *
   * @return {@true if the project was activated}
   */
  activate(): boolean

  /**
   * The function to be called when the project is activated through
   * {@link #activate()}. The function receives the previously active
   * project, which is the project itself when it was already active.
   */
  get onActivate(): ActivateHandler | null
  set onActivate(func: ActivateHandler | null)

  /**
   * The function to be called when another project is activated through
   * {@link #activate()} while this one is active, or when this one is
   * removed while active.
   */
  get onDeactivate(): ActivateHandler | null
  set onDeactivate(func: ActivateHandler | null)

  /**
   * The function to be called when the selection or the content of the
   * project changed, once per update of its view, or once per unit of work
   * in a host, see {@link #emitChange()}.
   *
   * @option event.selection {Boolean} whether items or segments were
   *     selected or deselected
   * @option event.content {Boolean} whether items were changed, inserted
   *     or removed
   *
   * @example
   * project.onChange = function(event) {
   *     if (event.selection) {
   *         console.log(project.selectedItems.length + ' selected');
   *     }
   * }
   */
  onChange: ((this: Project, event: ChangeEvent) => any) | null

  // The handlers of the project's own types of events take their events:
  on<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this
  on(type: string, func: Handler): this
  once<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this
  once(type: string, func: Handler): this

  /**
   * The scope that this project belongs to.
   *
   * @readonly
   */
  get scope(): PaperScope
}
