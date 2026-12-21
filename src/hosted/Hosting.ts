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
  AreaText,
  ChangeFlag,
  CompoundPath,
  Definition,
  DrawEvent,
  Group,
  Item,
  ItemDefinition,
  ItemSelection,
  Matrix,
  Path,
  PathText,
  PatternDefinition,
  Project,
  Raster,
  Rectangle,
  Size,
  Style,
  SwatchDefinition,
  SymbolItem,
  TextItem,
  addNamed,
  clearBoundsCache,
  emitDrawSelection,
  getBoundsCacheKey,
  getClass,
  getScope,
  getTextSetting,
  getUid,
  importJsonInto,
  inject,
  serialize,
  setMatrix,
  splitDictionary
} from '../internal.ts'
import type { ExportJsonOptions } from '../core/serialization.ts'
import type { Color } from '../style/Color.ts'
import type { TextLine } from '../text/layout.ts'
import type { BoundsOptions } from '../item/Item.ts'
import type { HostDefinition, Hosting } from '../item/hosting.ts'
import type { ProjectChange } from '../item/Project.ts'
import type { DrawParam } from '../item/draw.ts'
import type { CachedBounds } from '../item/bounds.ts'
import { HostItem } from './HostItem.ts'

// Items backed by a host document, see Project#host. Each item of such a
// project is created as a shell from the host's record of it, and loads its
// content on first access to any of the fields that hold it. Core calls the
// project's hosting at the points that hosting changes, see item/hosting.ts.

/**
 * The records of host nodes, as columns, see {@link Project#host}.
 */
export type HostColumns = {
  keys: ArrayLike<number>
  types: ArrayLike<number>
  typeNames: string[]
  flags: ArrayLike<number>
  boxes?: ArrayLike<number>
  names?: Record<number, string>
  matrices?: Record<number, number[]>
  // Only in Project#invalidate():
  definitions?: string[]
  layers?: boolean
}

/**
 * The records of changed host nodes for {@link Project#invalidate()}, which may
 * hold only definitions or layers.
 */
export type ChangedColumns =
  HostColumns | Pick<HostColumns, 'definitions' | 'layers'>

/**
 * The host document that a project's items come from, see
 * {@link Project#host}.
 */
export type Host = {
  getChildren?(key: number | null): HostColumns
  getBounds?(key: number): ArrayLike<number> | null
  getContent?(key: number): unknown[] | string
  getImage?(key: number): HTMLCanvasElement
  embed?(key: number): void
  getStory?(key: number): unknown[] | string
  getAncestorKeys?(key: number): number[] | null
  layOut?(
    json: string | null,
    start: number,
    key: number | null
  ): { end: number; lines: TextLine[] }
  getDefinition?(key: string): unknown[] | string | null
  getDefinitionKeys?(type: string): string[]
  draw?: boolean
}

// The fields that #loadContent() fills in, by the class that defines them:
const contentFields: [Function, string[]][] = [
  [
    Item,
    [
      '_style', '_applyMatrix', '_opacity', '_blendMode', '_pivot', '_data',
      '_textWrap', '_effects'
    ]
  ],
  [
    Path,
    [
      '_segments', '_closed', '_version', '_curves', '_segmentSelection',
      '_strokeProfile'
    ]
  ],
  [Group, ['_isolated', '_buffered']],
  [CompoundPath, ['_children', '_namedChildren']],
  [SymbolItem, ['_definition']],
  [HostItem, ['_values']],
  [Raster, ['_size', '_loaded', '_link']],
  [TextItem, ['_story', '_orientation', '_layout', '_fontMetrics']],
  // The text path is a text's content, not one of its children:
  [
    PathText,
    ['_children', '_startOffset', '_endOffset', '_alignment', '_spacing']
  ],
  [
    AreaText,
    [
      '_children', '_columns', '_rows', '_gutter', '_inset',
      '_verticalAlign'
    ]
  ]
]
// The fields that #loadChildren() fills in on containers of hosted items,
// those with _hasChildren:
const childrenFields = ['_children', '_namedChildren']
// The fields that #loadPixels() fills in on rasters from the host's image,
// after their content:
const pixelFields = ['_image', '_canvas', '_context']
// The host boxes per item: bounds, strokeBounds and handleBounds.
const boxSize = 12
const shellPrototypes: Record<string, Item> = {}
// The flags of the host's records, see Project#host, and the two
// more of Project#invalidate():
const recordFlags = {
  selected: 1,
  visible: 2,
  locked: 4,
  strokeScaling: 8,
  content: 16,
  children: 32,
  clipMask: 64,
  guide: 128,
  empty: 256
}
// The changes that outdate the host's boxes, with COMPOSITE for visible:
const boundsFlags = (
  ChangeFlag.GEOMETRY |
  ChangeFlag.TRANSFORM |
  ChangeFlag.STROKE |
  ChangeFlag.COMPOSITE |
  ChangeFlag.CHILDREN
)
// The copies of definitions that one insertion or copy brings into a
// project with another host, for the duration of it, see whileEntering():
let definitionCopies: Record<number, HostDefinition> | null = null

// The hosting of a project by its host document, see Project#host:
export class DocumentHosting implements Hosting {
  host: Host
  project: Project
  // Whether the items come from a document of the host, with its keys.
  // Without one, the items of the project are the document, see
  // Project#host:
  hasDocument: boolean
  shouldDrawItems: boolean
  itemsByKey: Record<number, Item> = {}
  definitionsByKey: Record<string, HostDefinition> = {}
  // The items whose data scripts reached, see Item#data, with its JSON as it
  // was then, or when it was last taken as changed:
  dataItems = new Map<Item, string>()

  constructor(project: Project, host: Host) {
    this.host = host
    this.project = project
    this.hasDocument = !!host.getChildren
    this.shouldDrawItems = !!host.draw
    project._hosting = this
    // Views would draw the items that the host draws, and load them all:
    if (!this.shouldDrawItems) {
      project._view!.autoUpdate = false
    }
    if (this.hasDocument) {
      whileLoading(project, () => {
        this.setChildren(project, host.getChildren!(null))
        project._activeLayer = project._children[0] ?? null
      })
    }
  }

  // Imports the host's JSON, resolving its references to the definitions
  // that the host shares between items, see Project#host:
  importJson(json: any[] | string, target?: Item) {
    return importJsonInto(json, target, key => this.getDefinition(key))
  }

  // Creates or reuses the items that the host's columns describe, as the
  // children of owner, an item or the project:
  setChildren(owner: Item | Project, columns: HostColumns) {
    const { project, itemsByKey } = this
    const { keys, types, typeNames } = columns
    const names = columns.names ?? {}
    const parent = owner instanceof Item ? owner : null
    const children: Item[] = []
    const namedChildren = Object.create(null)
    for (let i = 0, l = keys.length; i < l; i++) {
      const key = keys[i]
      const type = typeNames[types[i]]
      const name = names[i]
      let item = itemsByKey[key]
      if (!item || item.constructor !== getClass(type)) {
        item = itemsByKey[key] = Object.create(getShell(type))
        item._id = getUid()
        item._key = key
        item._project = project
        item._matrix = new Matrix()
        item._matrix._owner = item
        item._shell = true
      }
      setRecord(item, columns, i)
      item._name = name || null
      item._parent = parent
      item._index = i
      children.push(item)
      if (name) {
        addNamed(children, namedChildren, name, item)
      }
    }
    owner._children = children
    owner._namedChildren = namedChildren
    for (const child of children) {
      if (child._selection) {
        project._updateSelection(child)
      }
    }
  }

  // Registers the key that the host gave a new item or definition, once:
  setKey(object: Item | HostDefinition, key: number | string) {
    if (object._key != null) {
      throw new Error(
        `Unable to change the key of ${
          object instanceof Item ? 'an item' : 'a definition'
        }.`
      )
    }
    object._key = key as any
    if (object instanceof Item) {
      this.itemsByKey[key as number] = object
      object._source = null
      // A script may have kept the data of the item. Without data, none
      // reached it yet, see Item#data:
      if (object._data) {
        this.watchData(object)
      }
    } else {
      this.definitionsByKey[key] = object
    }
  }

  // An item that moves to a project with another host is new there: it
  // loads from its own host first, while still in its project, and then
  // drops its key. Rasters bring their pixels along. The children follow as
  // _setProject() reaches them:
  leave(item: Item, project: Project): boolean {
    const host = getHost(project)
    const isNewHost = this.host !== host
    if (isNewHost && item._key != null) {
      if (item instanceof Raster) {
        // Reading the element loads the pixels:
        item.element
      }
      if (item._shell) {
        this.load(item)
      }
      if (
        item._contentFields &&
        !Object.hasOwn(item, '_children') &&
        item._hasChildren
      ) {
        this.loadChildren(item)
      }
      delete this.itemsByKey[item._key]
      this.dataItems.delete(item)
      // A new host can tell where the item came from until it gives it a
      // key, see setKey():
      item._source = host ? [this.host, item._key] : null
      // Its bounds no longer come from the host's boxes:
      item._key = item._boxes = null
      item._hostBounds = false
    } else if (isNewHost && !host) {
      // An item without a key yet may still hold where it came from:
      item._source = null
    }
    return isNewHost
  }

  // Copies once the item is in the new project, which logs the change, as part
  // of its insertion. Linked text brings a copy of its story along, which
  // flows on through the items that stay:
  arrive(item: Item, project: Project) {
    if (item instanceof TextItem && item.isLinked()) {
      const story = item._story
      const items = story._items
      items.splice(items.indexOf(item), 1)
      item._story = story._clone([item])
      story._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY)
    }
    copyDefinitions(project, item)
  }

  // Copies made in a project with another host use copies of the
  // definitions there too, as items that move do:
  copied(copy: Item, project: Project) {
    if (project && isFromOtherHost(copy, this.project, project)) {
      copyDefinitions(project, copy)
    }
  }

  // Items that the script changes are no longer as the host has them, see
  // #layOut(), until the host takes the changes. Their paint and selection
  // don't change how the host lays them out:
  changed(item: Item, flags: number) {
    if (!isLoading && flags & ~(ChangeFlag.PAINT | ChangeFlag.SELECTION)) {
      item._edited = true
    }
  }

  reordered(item: Item) {
    setReordered(item)
  }

  // Scripts change data in place, which no item notices. Keep the data of
  // the host's items as it was when a script first reached it, or when it
  // gave a new item with data its key, so that Project#takeChanges() can
  // tell whether it changed:
  watchData(item: Item) {
    if (
      (item._key != null || !this.hasDocument) &&
      !isLoading &&
      !this.dataItems.has(item)
    ) {
      this.dataItems.set(item, getDataJson(item))
    }
  }

  // Also checks the data that scripts changed in place, which takeChanges()
  // logs:
  hasChanges(): boolean {
    const { project } = this
    return (
      !!project._changes &&
      [...this.dataItems].some(
        ([item, json]) => (
          item._project === project && getDataJson(item) !== json
        )
      )
    )
  }

  // The new definitions that the changed items use come first, nested ones
  // first, so the host can create them before the items that refer to them.
  // Other definitions without a key aren't the host's:
  takeChanges(take: () => ProjectChange[] | null): ProjectChange[] | null {
    const { project, dataItems } = this
    // The data that scripts changed in place, see Item#data:
    if (project._changes) {
      for (const [item, taken] of dataItems) {
        // Without a document, removed items would stay here for good:
        if (
          item._project !== project ||
          !this.hasDocument && !item.isInserted()
        ) {
          dataItems.delete(item)
        } else {
          const json = getDataJson(item)
          if (json !== taken) {
            dataItems.set(item, json)
            project._changed(ChangeFlag.METADATA, item)
          }
        }
      }
    }
    const definitions = this.getNewDefinitions()
    const changes = take()
    for (const { item } of changes ?? []) {
      if (item) {
        item._edited = false
      }
    }
    return changes
      ? definitions
          .map((definition): ProjectChange => ({
            definition,
            flags: ChangeFlag.STRUCTURE
          }))
          .concat(
            changes.filter(
              change => change.item || change.definition!._key != null
            )
          )
      : changes
  }

  // Each definition loads once, and keeps its key, which it exports as its
  // reference:
  getDefinition(key: string): HostDefinition {
    const { definitionsByKey } = this
    let definition = definitionsByKey[key]
    if (!definition) {
      // Project#symbolDefinitions loads them outside of items, too. The host
      // gives the definitions that its items refer to:
      whileLoading(this.project, () => {
        const json = this.host.getDefinition?.(key)
        const loaded = json && this.importJson(json)
        // Hosts give empty definitions for the keys that they have none of,
        // so nothing is a mistake of the host, e.g. in the form of its keys:
        if (!loaded) {
          throw new Error(`Unknown host definition: '${key}'.`)
        }
        loaded._key = key
        definitionsByKey[key] = loaded
      })
      definition = definitionsByKey[key]
    }
    return definition
  }

  // Returns the host's definitions of the given class, followed by the new
  // ones:
  getDefinitions<T extends HostDefinition>(
    ctor: new (...args: any[]) => T
  ): T[] {
    const keys = this.host.getDefinitionKeys?.(ctor.prototype.className) ?? []
    return keys
      .map(key => this.getDefinition(key) as T)
      .concat(
        this.getNewDefinitions().filter(
          (definition): definition is T => definition instanceof ctor
        )
      )
  }

  // Returns the new definitions that the changed items use, which the host
  // doesn't have yet: those without a key, nested ones first. Items that are
  // still shells use only the host's:
  getNewDefinitions(): HostDefinition[] {
    const changes = this.project._changes ?? []
    const { hasDocument } = this
    const definitions: HostDefinition[] = []
    // Marked before their items are visited, but listed after them:
    const ids = new Set<number>()

    function addDefinition(definition: HostDefinition | null | undefined) {
      if (definition && definition._key == null && !ids.has(definition._id)) {
        ids.add(definition._id)
        if (definition instanceof ItemDefinition) {
          addDefinitions(definition._item, true)
        }
        definitions.push(definition)
      }
    }

    // The items that the host doesn't have yet: those without a key, or
    // without a document, those that were inserted since it took the
    // changes, with their children:
    function isNewItem(item: Item, isInserted: boolean) {
      return hasDocument ? item._key == null : isInserted
    }

    function addDefinitions(item: Item, isNew: boolean) {
      if (!item._shell) {
        addDefinition(item._definition)
        for (const color of getColors(item, true)) {
          addDefinition(color.type === 'pattern' ? color.pattern : null)
          addDefinition(color.swatch)
        }
        // The children of the host's items are logged themselves:
        if (isNew && item._children) {
          for (const child of item._children) {
            addDefinitions(child, isNewItem(child, true))
          }
        }
      }
    }

    // The changes are of items or of definitions, of which swatches hold
    // no items that could use new definitions:
    for (const { item, definition, flags } of changes) {
      if (item) {
        if (item.isInserted()) {
          const isInserted = !!(flags & ChangeFlag.STRUCTURE)
          addDefinitions(item, isNewItem(item, isInserted))
        }
      } else if (
        definition instanceof ItemDefinition &&
        definition._key != null
      ) {
        addDefinitions(definition._item, true)
      }
    }
    return definitions
  }

  // Reloads a definition into the same object, so the colors and symbol
  // items that use it change along with it. One that the host no longer
  // has is emptied, and draws nothing:
  reloadDefinition(definition: HostDefinition) {
    const json = this.host.getDefinition?.(definition._key!)
    if (definition instanceof SwatchDefinition) {
      const loaded: SwatchDefinition = json
        ? this.importJson(json)
        : new SwatchDefinition()
      // Gradients pass their changes on to their swatch, so it takes a copy:
      if (loaded.gradient) {
        definition.gradient = loaded.gradient.clone()
      } else {
        definition.color = loaded.color
      }
      definition.global = loaded.global
      definition.spot = loaded.spot
      definition._name = loaded._name
    } else {
      const loaded: ItemDefinition = json
        ? this.importJson(json)
        : new (definition.constructor as new (item: Item) => ItemDefinition)(
            new Group({ insert: false })
          )
      definition._setItem(loaded._item)
      definition._name = loaded._name
      if (definition instanceof PatternDefinition) {
        definition.set((loaded as PatternDefinition)._getOptions())
      }
    }
  }

  getItemByKey(key: number): Item | null {
    const { itemsByKey } = this
    let item = itemsByKey[key]
    if (!item || !item.isInserted()) {
      for (const ancestorKey of this.host.getAncestorKeys?.(key) ?? []) {
        const ancestor = itemsByKey[ancestorKey]
        if (ancestor) {
          // Reading the children loads them:
          ancestor.children
        }
      }
      item = itemsByKey[key]
    }
    return item?.isInserted() ? item : null
  }

  // Exports the item's own content, see Project#exportContent():
  exportContent(item: Item, options?: ExportJsonOptions) {
    const json = serialize(item, { ...options, content: true })
    return options?.asString === false ? json : JSON.stringify(json)
  }

  // Imports the item's own content as the host's, which isn't a change of a
  // script, see Project#importContent():
  importContent(item: Item, json: string | any[]) {
    const data = typeof json === 'string' ? JSON.parse(json) : json
    whileLoading(this.project, () => {
      if (item._hasChildren) {
        // Containers keep their children and what is selected of them, and
        // only take whether they are selected themselves:
        const { root } = splitDictionary(data)
        item._changeSelection(ItemSelection.ITEM, !!root[1].selected)
        item._importJson(data, { children: true, selected: true })
      } else {
        item._importJson(data)
      }
    })
    // The data is the host's as it is now:
    if (this.dataItems.has(item)) {
      this.dataItems.set(item, getDataJson(item))
    }
  }

  load(item: Item) {
    whileLoading(this.project, () => this.loadContent(item))
  }

  // Loads the content in place, while loading. Also used for items that a
  // script created and keyed, which have no shell accessors:
  loadContent(item: Item) {
    const { project } = this
    // Only keyed items load content:
    const value = this.host.getContent!(item._key!)
    const json = typeof value === 'string' ? JSON.parse(value) : value
    // Start shells from the class defaults, so loading doesn't recurse when
    // it reads fields that it hasn't filled in yet:
    if (item._contentFields) {
      const proto = item.constructor.prototype
      for (const name of item._contentFields) {
        defineValue(item, name, proto[name])
      }
    }
    // Initialize the content in place, which leaves the item's identity,
    // parent, matrix and children alone:
    item._initializeContent(project)
    // Linked text gives the keys of its story's text items, which aren't a
    // property of the item, see #loadLinked():
    const linked = item instanceof TextItem && json[1].linked
    if (linked) {
      delete json[1].linked
    }
    this.importJson(json, item)
    item._shell = false
    if (linked) {
      this.loadLinked(item, linked)
    }
  }

  loadChildren(item: Item) {
    const columns = this.host.getChildren!(item._key)
    whileLoading(this.project, () => this.setChildren(item, columns))
  }

  // Loads the pixels after the content, which would reset them otherwise, in
  // the form of the host's canvas:
  loadPixels(raster: Raster) {
    if (raster._shell) {
      this.load(raster)
    }
    // The hosts of rasters give their pixels:
    const canvas = this.host.getImage!(raster._key!)
    whileLoading(this.project, () => {
      for (const name of pixelFields) {
        defineValue(raster, name, null)
      }
      raster._setImage(canvas)
    })
  }

  // Embeds the linked image of a raster in the host's document, see
  // Raster#embed(). Rasters that the host doesn't know yet embed by
  // themselves:
  embed(raster: Raster) {
    if (raster._key != null) {
      this.host.embed?.(raster._key)
    }
  }

  // Text items that the host links share one story, in the order of the
  // keys: the first of them to load loads the story and the others, which
  // join it, as an item does that loads again after invalidate():
  loadLinked(text: TextItem, keys: number[]) {
    const items = keys.map(key =>
      key === text._key ? text : this.getItemByKey(key)
    ) as TextItem[]
    const story = items.find(
      item => item !== text && !item._shell && item._story
    )?._story
    if (story) {
      text._story = story
    } else {
      // importJson() parses and deserializes the story's JSON. The hosts of
      // texts give their stories:
      text.set(this.importJson(this.host.getStory!(text._key!)))
      for (const item of items) {
        if (item !== text) {
          this.loadContent(item)
        }
      }
      text._story._items = items
    }
  }

  // Deleting the loaded fields uncovers the shell's accessors again. Items
  // that a script created and keyed have none, so they reload right away.
  // Rasters drop their loaded pixels along with the content. A loaded
  // text's path loads again into the path it has, so the scripts that hold
  // it keep it, as children do, see #reloadChildren(): what this returns is
  // called once all items are unloaded, so linked text loads its story anew.
  // Only called by #invalidate(), while loading:
  unload(item: Item): (() => void) | null {
    const path = item instanceof TextItem && !item._shell && item.textPath
    item._edited = false
    this.dataItems.delete(item)
    if (!item._contentFields) {
      this.loadContent(item)
    } else if (!item._shell) {
      for (const name of item._contentFields) {
        delete (item as Record<string, any>)[name]
      }
      if (item instanceof Raster) {
        for (const name of pixelFields) {
          delete (item as Record<string, any>)[name]
        }
      }
      item._shell = true
    }
    return path
      ? () => {
          const text = item as TextItem
          if (text._shell) {
            this.loadContent(text)
          }
          const loaded = text.textPath
          if (
            loaded &&
            loaded !== path &&
            loaded.constructor === path.constructor
          ) {
            path._parent = path._index = null
            path.removeChildren()
            path.copyContent(loaded)
            path.copyAttributes(loaded)
            text.textPath = path
          }
        }
      : null
  }

  // Reloads loaded children right away, so the ones that remain stay
  // inserted for the scripts that hold them, also the layers of the project.
  // Only called by #invalidate(), while loading:
  reloadChildren(owner: Item | Project) {
    if (Object.hasOwn(owner, '_children')) {
      const { project } = this
      const expectedParent = owner instanceof Item ? owner : null
      for (const child of owner._children!) {
        // Items that already moved into another reloaded parent keep it:
        if (child._parent === expectedParent) {
          child._parent = child._index = null
          project._updateSelection(child)
        }
      }
      if (owner instanceof Item) {
        this.setChildren(owner, this.host.getChildren!(owner._key))
      } else {
        this.setChildren(project, this.host.getChildren!(null))
        // The first layer becomes active when the active one is gone:
        const active = project._activeLayer
        if (!active || !project._children.includes(active)) {
          project._activeLayer = project._children[0] ?? null
        }
      }
    }
  }

  getBounds(item: Item, options: BoundsOptions): Rectangle {
    let boxes = item._boxes
    let i = item._boxIndex
    // Hosts that don't send the boxes with the records give them when asked,
    // until they send the record again:
    if (boxes === undefined && item._key != null) {
      boxes = item._boxes = this.host.getBounds!(item._key)
      i = item._boxIndex = 0
    }
    i += options.handle ? 8 : options.stroke ? 4 : 0
    return boxes
      ? new Rectangle(boxes[i], boxes[i + 1], boxes[i + 2], boxes[i + 3])
      : new Rectangle()
  }

  getBoundsCache(item: Item) {
    // The boxes are in the item's own coordinates, so they only match the
    // bounds in the parent's coordinates without a matrix:
    const bounds: Record<string, CachedBounds> = {}
    const isIdentity = item._matrix.isIdentity()
    const nonscaling = !item._strokeScaling
    for (const [stroke, handle] of [
      [false, false],
      [true, false],
      [true, true]
    ]) {
      const options = { stroke, handle }
      const rect = this.getBounds(item, options)
      bounds[getBoundsCacheKey(options, true)] = {
        rect,
        nonscaling,
        stroke,
        internal: true
      }
      if (isIdentity) {
        bounds[getBoundsCacheKey(options, false)] = {
          rect: rect.clone(),
          nonscaling,
          stroke,
          internal: false
        }
      }
    }
    return bounds
  }

  // Returns the host's layout of the text as the script holds it, also before
  // the host has its changes: the lines with their pieces, which take what
  // drawing needs from the styles of the story's runs, see getTextSetting(),
  // and their content from the story, see Project#host. Paper.js lays out
  // text where the host doesn't:
  layOut(item: TextItem): TextLine[] | null {
    if (!this.host.layOut) {
      return null
    }
    const story = item._story
    const content = story._content
    // Text the script didn't edit since it loaded is the host's
    // own, which it can lay out without the JSON:
    const json = item._key != null && !item._edited ? null : item.exportJson()
    const layout = this.host.layOut(json, item._getStart(), item._key)
    item._visibleEnd = layout.end
    return layout.lines.map(line => {
      line.pieces = line.pieces.map(placed => {
        // The style of the run that the piece starts in, which any
        // character property finds:
        const [style] = story._getRangeStyles(
          'fontSize',
          placed.start,
          placed.end
        )
        const piece = Object.assign(getTextSetting(item, style), placed)
        if (piece.content == null) {
          piece.content = content.slice(piece.start, piece.end)
          if (piece.isUppercase) {
            piece.content = piece.content.toUpperCase()
          }
        }
        return piece
      })
      return line
    })
  }

  // The host draws the items, so drawing only calls the draw handlers, see
  // Project#host. Without handlers of classes, only the items that are
  // loaded can have any, so we don't load the others:
  draw(
    ctx: CanvasRenderingContext2D,
    matrix: Matrix,
    pixelRatio: number,
    shouldDrawTool: boolean
  ) {
    const { project } = this
    const updateVersion = ++project._updateVersion
    const view = project._view
    const loadAll = Item._drawCount > 0

    const drawItems = (items: Item[], parentMatrix: Matrix) => {
      for (const item of items) {
        if (item._visible) {
          // Mark the item as drawn, for its selection:
          item._updateVersion = updateVersion
          const globalMatrix = parentMatrix.appended(item._matrix)
          // Clip items only clip, see drawItem():
          if (!item._clipMask && item.responds('draw')) {
            const viewMatrix = matrix.appended(globalMatrix)
            ctx.save()
            viewMatrix.applyToContext(ctx)
            item.emit(
              'draw',
              new DrawEvent({
                item,
                context: ctx,
                matrix: viewMatrix,
                pixelRatio,
                view
              })
            )
            ctx.restore()
          }
          if (
            item._hasChildren &&
            (loadAll || Object.hasOwn(item, '_children'))
          ) {
            drawItems(item._children!, globalMatrix)
          }
        }
      }
    }

    drawItems(project._children, new Matrix())
    if (project._selectionCount > 0) {
      const items = project._selectionItems
      const size = project._scope.settings.handleSize
      ctx.save()
      ctx.lineWidth = 1
      for (const item of Object.values(items)) {
        // Others would load their content just to draw nothing:
        if (item.responds('drawselection')) {
          const itemMatrix = matrix.appended(item._getGlobalMatrix())
          emitDrawSelection(item, ctx, itemMatrix, size, updateVersion)
        }
      }
      ctx.restore()
    }
    // The active tool draws over everything, see Tool#onDraw, unless a view
    // draws the project, which draws it into its overlay:
    const { tool } = project._scope
    if (shouldDrawTool && tool?.responds('draw')) {
      ctx.save()
      tool._draw(ctx, pixelRatio, view)
      ctx.restore()
    }
  }

  invalidate(columns: ChangedColumns) {
    const { project, itemsByKey, definitionsByKey } = this
    const definitionKeys = columns.definitions ?? []
    const reloads: (() => void)[] = []
    whileLoading(this.project, () => {
      for (const key of definitionKeys) {
        const definition = definitionsByKey[key]
        if (definition) {
          this.reloadDefinition(definition)
        }
      }
      if (columns.layers) {
        this.reloadChildren(project)
      }
      if ('keys' in columns && columns.keys) {
        const { keys, names = {} } = columns
        for (let i = 0; i < keys.length; i++) {
          const item = itemsByKey[keys[i]]
          const flags = columns.flags[i]
          if (item) {
            const reload =
              flags & recordFlags.content ? this.unload(item) : null
            if (reload) {
              reloads.push(reload)
            }
            if (flags & recordFlags.children) {
              this.reloadChildren(item)
            }
            const name = names[i] || null
            if (name !== item._name) {
              item.name = name
            }
            if (item._parent) {
              clearBoundsCache(item._parent)
            }
            clearBoundsCache(item)
            setRecord(item, columns, i)
            item._globalMatrix = item._position = undefined
            project._updateSelection(item)
          }
        }
      }
      // What loads again right away, see #unload():
      for (const reload of reloads) {
        reload()
      }
    })
    // What the host changed needs drawing again:
    if (this.shouldDrawItems) {
      project._view?._invalidate()
    }
  }
}

// Returns the host of the project, if it has one:
function getHost(project: Project | null): Host | undefined {
  return getHosting(project)?.host
}

// Throws when a hosted-only operation is called on a project without a host:
function requireHosting(
  project: Project | null,
  action: string
): DocumentHosting {
  const hosting = getHosting(project)
  if (!hosting) {
    throw new Error(`Unable to ${action} in a project without a host.`)
  }
  return hosting
}

// Projects only get their hosting from a host document:
export function getHosting(project: Project | null): DocumentHosting | null {
  return project?._hosting as DocumentHosting | null
}

// Loading and invalidating items isn't a change of the document, so we keep
// it out of the change log, for the duration of the call. Loading linked text
// loads the children of the containers of its other items while it loads.
// What it creates belongs to the project that it loads for, which we make the
// active one meanwhile, without activating it:
let isLoading = false

function whileLoading(project: Project, callback: () => void) {
  const changes = project._changes
  const loading = isLoading
  const active = getScope().project
  project._changes = null
  isLoading = true
  getScope().project = project
  try {
    callback()
  } finally {
    project._changes = changes
    isLoading = loading
    getScope().project = active
  }
}

function defineValue(item: object, name: string, value: any) {
  Object.defineProperty(item, name, {
    value,
    writable: true,
    enumerable: true,
    configurable: true
  })
}

// Writes define the field on the item itself, where it hides the accessor.
// A script's writes load first, so loading doesn't replace what they
// write. Those of loading itself are what it loads:
function defineLoader(
  shell: Item,
  name: string,
  load: 'load' | 'loadChildren' | 'loadPixels'
) {
  Object.defineProperty(shell, name, {
    get() {
      getHosting(this._project)![load](this)
      return this[name]
    },
    set(value) {
      if (!isLoading) {
        getHosting(this._project)![load](this)
      }
      defineValue(this, name, value)
    },
    configurable: true
  })
}

// Returns the prototypes of the items that are still with the host, by class,
// whose content fields load on first access:
function getShell(name: string): Item {
  let shell = shellPrototypes[name]
  if (!shell) {
    const proto = getClass(name)?.prototype
    if (!(proto instanceof Item)) {
      throw new Error(`Unknown item type: '${name}'.`)
    }
    shell = shellPrototypes[name] = Object.create(proto)
    const fields: string[] = (shell._contentFields = [])
    for (const [type, names] of contentFields) {
      if (shell instanceof type) {
        fields.push(...names)
      }
    }
    for (const field of fields) {
      defineLoader(shell, field, 'load')
    }
    if (shell._hasChildren) {
      for (const field of childrenFields) {
        defineLoader(shell, field, 'loadChildren')
      }
    }
    if (shell instanceof Raster) {
      for (const field of pixelFields) {
        defineLoader(shell, field, 'loadPixels')
      }
      // Pixels that are still with the host export without a source:
      const serializeFields = { ...proto._serializeFields }
      delete serializeFields.crossOrigin
      delete serializeFields.source
      Object.defineProperty(shell, '_serializeFields', {
        get() {
          return Object.hasOwn(this, '_canvas')
            ? proto._serializeFields
            : serializeFields
        }
      })
      inject(shell, {
        // The host's size holds the place of the pixels while loading, so
        // we don't create a canvas for it:
        set(this: Raster, props: any, exclude?: Record<string, boolean>) {
          if (isLoading && this._shell && props?.size) {
            this._size = new Size(props.size)
            exclude = { size: true, ...exclude }
          }
          return proto.set.call(this, props, exclude)
        },

        // Pixels that the host fails to give draw nothing. Scripts that ask
        // for them get the error:
        _draw(
          this: Raster,
          ctx: CanvasRenderingContext2D,
          param: DrawParam,
          viewMatrix: Matrix
        ) {
          try {
            this.element
          } catch {
            return
          }
          proto._draw.call(this, ctx, param, viewMatrix)
        }
      })
    }
    inject(shell, {
      // Fills the bounds cache from the host boxes, until the item or
      // one of its descendants changes and Paper.js measures it itself:
      _getCachedBounds(
        this: Item,
        matrix: Matrix | null,
        options: BoundsOptions,
        noInternal?: boolean
      ) {
        if (this._hostBounds) {
          this._bounds = getHosting(this._project)!.getBoundsCache(this)
          this._hostBounds = false
        }
        return proto._getCachedBounds.call(this, matrix, options, noInternal)
      },

      // Loading isn't a change, so it mustn't clear caches either:
      _changed(this: Item, flags: number) {
        if (!isLoading) {
          if (flags & boundsFlags) {
            // Bounds from the host boxes don't know of the children that
            // they depend on, see _getCachedBounds():
            for (let item: Item | null = this; item; item = item._parent) {
              item._hostBounds = false
              item._bounds = item._position = undefined
            }
          }
          proto._changed.call(this, flags)
        }
      },

      // Bounds unions skip empty items, so the record says whether the
      // item is empty, recursively for containers:
      isEmpty(this: Item, recursively?: boolean): boolean {
        return this._shell && !Object.hasOwn(this, '_children')
          ? this._empty
          : proto.isEmpty.call(this, recursively)
      },

      // The setter is kept, as an accessor with only a getter would hide it:
      get strokeScaling(): boolean {
        return this._shell
          ? this._strokeScaling
          : Reflect.get(proto, 'strokeScaling', this)
      },

      set strokeScaling(strokeScaling: boolean) {
        Reflect.set(proto, 'strokeScaling', strokeScaling, this)
      }
    })
  }
  return shell
}

// Sets the fields that the host's columns describe for item i.
function setRecord(item: Item, columns: HostColumns, i: number) {
  const flags = columns.flags[i]
  const [a, b, c, d, tx, ty] = columns.matrices?.[i] ?? [1, 0, 0, 1, 0, 0]
  item._visible = !!(flags & recordFlags.visible)
  item._locked = !!(flags & recordFlags.locked)
  item._strokeScaling = !!(flags & recordFlags.strokeScaling)
  item._clipMask = !!(flags & recordFlags.clipMask)
  item._guide = !!(flags & recordFlags.guide)
  item._empty = !!(flags & recordFlags.empty)
  item._selection = (
    (item._selection & ~ItemSelection.ITEM) |
    (flags & recordFlags.selected ? ItemSelection.ITEM : 0)
  )
  setMatrix(item._matrix._values, a, b, c, d, tx, ty)
  // Without boxes, the item asks for them, see DocumentHosting#getBounds():
  item._boxes = columns.boxes ?? undefined
  item._boxIndex = i * boxSize
  item._bounds = undefined
  item._hostBounds = true
}

// Returns the data as it exports, see Item#_serialize(), where none is the same
// as an empty object:
function getDataJson(item: Item): string {
  return JSON.stringify(serialize(item._data ?? {}, null, false))
}

// Marks the change of a container whose children changed in order other
// than by items inserted and removed, which the changes of their items
// don't tell the host, see Project#takeChanges(). The mark goes with the
// change, as containers outside the document aren't logged:
function setReordered(item: Item | null) {
  // The changes and their ids are set together, see Project#trackChanges:
  const change = item?._project._changes && item._project._changesById![item.id]
  if (change) {
    change.reordered = true
  }
}

// Checks whether the item comes from a project with another host. Only their
// own host draws host items, so they can't enter the project of another one:
function isFromOtherHost(item: Item, from: Project | null, project: Project) {
  const host = getHost(from)
  const isOther = !!host && host !== getHost(project)
  if (
    isOther &&
    (item instanceof HostItem || item.getItems({ class: HostItem }).length)
  ) {
    throw new Error('Unable to add host items to the project of another host.')
  }
  return isOther
}

// The items that one insertion or copy brings into a project with another
// host share the copies of their definitions:
function whileEntering<T>(callback: () => T): T {
  const copies = definitionCopies
  definitionCopies = copies ?? {}
  try {
    return callback()
  } finally {
    definitionCopies = copies
  }
}

// Returns the fill and stroke colors of an item, with those of the runs of its
// text. Linked text shares its runs with the other items of its story, so
// only those who read the colors include them:
function getColors(item: Item, includeLinked = false): Color[] {
  const styles = [item._style]
  const colors: Color[] = []
  if (item instanceof TextItem && (includeLinked || !item.isLinked())) {
    for (const run of item._story._runs) {
      styles.push(run.style)
    }
  }
  for (const style of styles) {
    for (const key of ['fillColor', 'strokeColor'] as const) {
      const color = style._getOwn(key)
      if (color) {
        colors.push(color)
      }
    }
  }
  return colors
}

// Items that enter a project with another host bring copies of the
// definitions of their host along, which the new host takes as new ones.
// The items of one insertion or copy share them, see whileEntering():
function copyDefinitions(project: Project, item: Item) {
  const copies = definitionCopies ?? {}

  function getCopy<T extends HostDefinition>(definition: T): T {
    let copy = copies[definition._id] as T | undefined
    if (!copy) {
      // Cloning creates the copy in the project, without logging
      // it, as the items that use it list it:
      whileLoading(project, () => {
        copies[definition._id] = definition.clone()
      })
      copy = copies[definition._id] as T
      // The items of the copy don't move, so we copy the
      // definitions that they use here:
      if (copy instanceof ItemDefinition) {
        copyItem(copy._item)
        copy._item.getItems({}).forEach(copyItem)
      }
    }
    return copy
  }

  function copyItem(item: Item) {
    if (item instanceof SymbolItem && item._definition?._key != null) {
      item.definition = getCopy(item._definition)
    }
    for (const color of getColors(item)) {
      const { swatch } = color
      if (color.type === 'pattern' && color.pattern._key != null) {
        color.pattern = getCopy(color.pattern)
      }
      if (swatch?._key != null) {
        color.swatch = getCopy(swatch)
      }
    }
  }

  copyItem(item)
}

/**
 * The hosting of projects by host documents, see Project#host, which the
 * `paper/hosted` entry adds through use().
 */
export const hosted = {
  feature: {
    name: 'hosted' as const,

    // Items of a host reorder the children they leave and join, and items
    // from a project with another host bring copies of its definitions:
    insert<T>(
      owner: Item | Project,
      items: (Item | null)[],
      insert: () => T
    ): T {
      const project = owner instanceof Item ? owner._project : owner
      const reordered: (Item | null)[] = []
      let isEntering = false
      for (const item of items) {
        if (item instanceof Item) {
          const isOther = isFromOtherHost(item, item._project, project)
          isEntering ||= isOther
          if (owner instanceof Item && item._key != null) {
            if (!isOther) {
              reordered.push(owner)
            }
            if (item._project !== project) {
              reordered.push(item._parent)
            }
          }
        }
      }
      const result = isEntering ? whileEntering(insert) : insert()
      reordered.forEach(setReordered)
      return result
    },

    whileEntering,

    // Content that loads from a host has the style that the host gives it,
    // not the current style, which is for new items. New text takes the
    // current text style, when the host set one, see
    // Project#currentTextStyle:
    getCurrentStyle(item: Item, project: Project): Style | null {
      return isLoading
        ? null
        : item instanceof TextItem && project._currentTextStyle ||
          project._currentStyle
    }
  }
}

// The hosting API of projects, items and definitions:
inject(Project.prototype, {
  _currentTextStyle: null,

  get currentTextStyle(): Style | null {
    return this._currentTextStyle
  },

  set currentTextStyle(style: Style | object) {
    this._currentTextStyle ??= Style._create(null, null, this)
    this._currentTextStyle.set(style)
  },

  get host(): Host | null {
    return getHost(this) ?? null
  },

  set host(host: Host) {
    if (this._children.length) {
      throw new Error('Unable to set the host of a project with layers.')
    }
    new DocumentHosting(this, host)
  },

  getItemByKey(this: Project, key: number): Item | null {
    return getHosting(this)?.getItemByKey(key) ?? null
  },

  exportContent(this: Project, item: Item, options?: ExportJsonOptions) {
    return requireHosting(this, 'export content').exportContent(item, options)
  },

  importContent(this: Project, item: Item, json: string | unknown[]) {
    requireHosting(this, 'import content').importContent(item, json)
  },

  hasDrawHandlers(this: Project): boolean {
    return this._hasDrawHandlers() || !!this._scope.tool?.responds('draw')
  },

  invalidate(this: Project, columns: ChangedColumns) {
    const hosting = getHosting(this)
    if (!hosting) {
      throw new Error('Unable to invalidate a project without a host.')
    }
    hosting.invalidate(columns)
  }
})

inject(Item.prototype, {
  _key: null,
  _source: null,

  get key(): number | null {
    return this._key
  },

  set key(key: number) {
    requireHosting(this._project, 'set a key').setKey(this, key)
  }
})

inject(Definition.prototype, {
  get key(): string | null {
    return this._key ?? null
  },

  set key(key: string) {
    // Definitions are symbol or pattern definitions, never the base class:
    requireHosting(this.project, 'set a key').setKey(
      this as HostDefinition,
      key
    )
  }
})

// Hosts' swatches can be spot colors, and not global, so that colors set to
// them take their color instead of referring to them:
const { _getProps: getSwatchProps, clone: cloneSwatch } =
  SwatchDefinition.prototype

inject(SwatchDefinition.prototype, {
  _global: true,
  _spot: false,

  get global(): boolean {
    return this._global
  },

  set global(global: boolean) {
    this._global = global
    if (!global) {
      this._unlink()
    }
    this._changed(ChangeFlag.METADATA)
  },

  get spot(): boolean {
    return this._spot
  },

  set spot(spot: boolean) {
    this._spot = spot
    this._changed(ChangeFlag.METADATA)
  },

  // @override
  clone(): SwatchDefinition {
    const copy = cloneSwatch.call(this)
    copy._global = this._global
    copy._spot = this._spot
    return copy
  },

  // @override
  _isReferable(): boolean {
    return this._global
  },

  // @override
  _getProps(): Record<string, unknown> {
    const props = getSwatchProps.call(this)
    if (!this._global) {
      props.global = false
    }
    if (this._spot) {
      props.spot = true
    }
    return props
  }
})

// The members that Item, Project, the definitions and the other classes
// don't declare themselves:
declare module '../item/Item.ts' {
  interface Item {
    _key: number | null
    // The host and key that the item moved from, until its new host gives
    // it a key, see DocumentHosting#leave():
    _source: [host: Host, key: number] | null
    /**
     * The key of the host's node that the item represents, in a project
     * backed by a host document, see {@link Project#host}. It can only be
     * set once, on an item created by a script, to register the key that
     * the host gave its new node.
     */
    get key(): number | null
    set key(key: number)
    _contentFields: string[]
    // undefined until the host gives them, see DocumentHosting#getBounds():
    _boxes: ArrayLike<number> | null | undefined
    _boxIndex: number
    _hostBounds: boolean
    _strokeScaling: boolean
    _empty: boolean
    // Whether the script changed the item since it loaded or the host took
    // its changes, see DocumentHosting#layOut():
    _edited: boolean
    // Whether the item's content is still with the host, see getShell():
    _shell: boolean
  }
}

declare module '../item/Project.ts' {
  interface Project {
    _currentTextStyle: Style | null

    /**
     * The style new text items take in a hosted project, in place of
     * {@link #currentStyle}, when the host sets one: for hosts whose new
     * text has defaults of its own, such as a black fill without a stroke,
     * whatever new paths take. Paths keep taking the current style.
     */
    get currentTextStyle(): Style | null
    set currentTextStyle(style: Style | object)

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
     *   of {@link Item#importJson(json)}, without children. Linked text
     *   gives `linked`, the keys of its story's text items in order, and
     *   leaves out its story. Rasters give their `size` without a `source`
     *   and `crossOrigin`, and those whose image is linked to a file give
     *   `linked`, the file's `file://` URL, see {@link Raster#linked}. The
     *   JSON of new and changed rasters gives it too, and their `source`
     *   if their pixels loaded: hosts that can't link to files embed these.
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
     *   the host's definitions of the type, `'SymbolDefinition'` or
     *   `'PatternDefinition'`, for {@link #symbolDefinitions} and
     *   {@link #patternDefinitions}.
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
     * the host gives, for the visible items that have them, and for the
     * selected ones, and then {@link Tool#onDraw} of the active tool, in the
     * coordinates of the view. Handlers of classes, such as `Path.onDraw`,
     * load all items once. The host asks {@link #hasDrawHandlers()} whether
     * it needs to call it.
     *
     * {@link Project#takeChanges()} marks the changes of the items whose
     * children changed in order other than by new items inserted and
     * items removed, which the other changes don't tell, with
     * `reordered: true`: the host reads their children whole, and can
     * place the others' new items by their indices.
     */
    get host(): Host | null
    set host(host: Host)

    /**
     * Returns the item of the host's node with the given key, loading only
     * the children of its ancestors.
     *
     * @param key the key of the host's node
     * @return the item, or `null` if the host has no such node
     */
    getItemByKey(key: number): Item | null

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
    exportContent(
      item: Item,
      options?: ExportJsonOptions & { asString?: true }
    ): string
    exportContent(
      item: Item,
      options: ExportJsonOptions & { asString: false }
    ): unknown[]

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
    importContent(item: Item, json: string | unknown[]): void

    /**
     * Checks whether any item of the project or class has draw handlers,
     * {@link Item#onDraw} or, for the selected items,
     * {@link Item#onDrawSelection}, or the active tool has
     * {@link Tool#onDraw}, for hosts that draw the items themselves, see
     * {@link #host}.
     *
     * @return {@true if drawing the project calls any handlers}
     */
    hasDrawHandlers(): boolean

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
    invalidate(columns: ChangedColumns): void
  }
}

declare module '../style/SwatchDefinition.ts' {
  interface SwatchDefinition {
    _global: boolean
    _spot: boolean
    /**
     * Whether colors refer to the swatch, in a project backed by a host
     * document, see {@link Project#host}. Colors set to a swatch that isn't
     * global take its color instead, and making a swatch not global makes
     * the colors that refer to it colors of their own.
     *
     * @default true
     */
    get global(): boolean
    set global(global: boolean)
    /**
     * Whether the swatch is a spot color of the host document, which the
     * host prints on a separate plate.
     *
     * @default false
     */
    get spot(): boolean
    set spot(spot: boolean)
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
    get key(): string | null
    set key(key: string)
  }
}
