# Change Log

## `1.0.0-rc.12`

### Added

- Add `Project#focusedGroup`, a focus mode to edit inside one group or layer.
  Views draw all else dimmed, `project.hitTest()`, mouse events and `event.item`
  of tools stay inside of the group, and new items are added to it. It isn't
  part of saved or exported projects.
- Add `settings.unfocusedOpacity`, the opacity of all around the focused group,
  `0.5` by default.
- Add `paper/legacy` with `convertJson()`, which converts JSON of versions before
  1.0, e.g. `project.importJson(convertJson(json))`.
- Add `Segment#pen`, the stop of the path's `penProfile` at the segment, e.g.
  `path.segments[1].pen = { scale: 2, angle: 30 }`.
- Add `Path#pen`, one pen for the whole path, e.g.
  `path.pen = { ratio: 0.3, angle: -35 }`.

### Changed

- Write types in JSON as objects instead of lists, e.g. `{ "$Path": { … } }` for
  `["Path", { … }]`, and references as `{ "$": 0 }`. JSON of older versions needs
  to be converted with `convertJson()`. If it isn't, `project.importJson()` and
  `item.importJson()` throw an error, while `paper.importJson()` returns it as
  plain lists.
- Throw an error when JSON refers to unknown classes or definitions. They came
  back as lists or `undefined`.
- Throw an error in `registerClasses()` for names with a meaning in JSON.
- Rename `Path#strokeProfile` to `penProfile`, `StrokeProfileStop` to `PenStop`,
  and its `width` and `aspect` to `scale` and `ratio`, also in `paper/offset`.
  JSON of older versions still loads, once converted.
- Rename `Path#getStrokeProfileAt()` to `getPenAt()`, which also takes a
  `CurveLocation`.
- Ease the pen only where the path runs through its stop without a corner, and
  change it in straight lines at corners and at the ends of open paths. It eased
  everywhere before, as it still does with `smooth: true`, and in JSON of older
  versions.
- Boolean operations, `getIntersections()`, `getCrossings()` and `intersects()`
  compare items as they appear in the project, also if their parents keep
  different matrices with `applyMatrix: false`. These were ignored before. Items
  without a parent are still taken in the coordinates of the other one.

### Fixed

- Fix items that the SVG renderer also kept drawing on their own after they were
  moved into groups with effects.
- Keep lists in `item.data`, and in other data that `exportJson()` writes, that
  look like references or types in JSON. `['#ff0000']` came back as `undefined`,
  and `['Path', {}]` as a path.
- Import gradients and symbol, pattern and swatch definitions again that were
  exported on their own or in `item.data`, which threw.
- Keep the colors of runs when setting `TextItem#runs` to those of another text.
- Keep the stops of a path's profile at the segments that the results of boolean
  operations start at. Some were lost through rounding.
- Fix gaps in strokes at steps of their profile, where the pen grows or shrinks
  up to the step.
- Keep the names of the children when cloning groups, layers and symbol
  definitions. A child named `'Leaf'` came back as `'Leaf 1'`, and wasn't found
  through `copy.children['Leaf']`.
- Fix `getCrossings()`, `isCrossing()` and `isTouching()` of paths that keep a
  rotated, scaled or skewed matrix with `applyMatrix: false`, which compared
  the curves without it.
- Keep styles in JSON that the content of symbol and pattern definitions sets to
  their defaults, such as `strokeColor: null` or `strokeWidth: 1`. They were left
  out, so that after `importJson()`, the content took these styles from its symbol
  items.
- Throw a clear error when a symbol is placed inside its own definition, also
  through groups or other symbols, instead of overflowing the stack.
- Keep bevel joins, and miter joins beyond the limit, at corners where the pen
  of a path starts to change. They were drawn round.
- End the stroke straight across where the pen of a closed path changes abruptly
  at its start. The wider pen bulged out on both sides.

## `1.0.0-rc.11`

### Added

- Add `PathItem#getFirstIntersection(line)`, which casts a ray against a path:
  it returns the intersection nearest to the point of the `Line`, about three
  times faster than `getIntersections()` with a path along the line.

### Changed

- Find the nearest point on curves almost twice as fast, in
  `Curve#getNearestLocation()`, `Path#getNearestLocation()` and the methods
  using them. On paths with many curves, it is up to ten times faster.
- Check more than twice as fast whether a path contains a point, in
  `contains()` and hit-tests of fills.
- Speed up `getIntersections()` where one of the paths has few curves, such as a
  line, by about a quarter.

### Fixed

- Draw changes of the paths in a compound path. Moving one left traces on the
  canvas, and the SVG renderer didn't show it.
- Setting `group.clipped` to `false` releases the clipping mask also when it
  isn't the first child, and setting it to `true` keeps such a mask instead of
  adding the first child as a second one.
- Hosted: Reloading a symbol or pattern definition no longer renames the named
  items in it, e.g. from "Mask" to "Mask 1".

## `1.0.0-rc.10`

### Added

- Add `Project#definitions`, with the lists of the definitions that a project
  uses: `project.definitions.symbols`, `patterns` and `swatches`.

### Deprecated

- Deprecate `Project#symbolDefinitions` and `Project#patternDefinitions`, use
  `Project#definitions.symbols` and `Project#definitions.patterns` instead.

### Removed

- Remove `Project#swatchDefinitions`, which only the release candidates had, use
  `Project#definitions.swatches` instead.

### Fixed

- Keep the effects of an item when setting `Item#effects` to its own list, for
  example after reversing or sorting it, which removed them all.
- Update the order of an item's children when setting `Item#children` to its
  own reversed or sorted list, which kept their old indices and siblings.
- Keep the children of an item when setting `Item#children` to its own list,
  which removed them all.
- Find the strokes of selected compound paths when hit-testing with
  `selected: true`.
- WebGPU: Free the memory of drawn text, images and shadows once nothing uses
  it, and stop doing the work of the heaviest scene so far in each frame.
- WebGPU: Limit the size at which blurred shadows are drawn, as browsers can't
  create canvases large enough for those of very large items.
- Keep text sharp at any zoom in the WebGPU renderer when its letters are drawn
  by the browser. Large text and many texts turned blurry when zooming in.
- Stop the WebGPU renderer from pausing while zooming with many texts, and use
  less memory for them. Text that is drawn again for a new zoom level is
  sent over several frames, and replaces the previous one once it is complete.
  While zooming fast, text is drawn coarser until the zoom slows down.
- Stop text from jumping by up to a pixel in the WebGPU renderer when it is
  drawn again for a new zoom level.
- Draw small text smoothly in the WebGPU renderer when zooming out. Its letters
  turned jagged below about half their size.

## `1.0.0-rc.9`

### Security

- Read invalid SVG arcs and `hsl()` colors, and long white space in SVG text,
  without blocking for seconds, or much longer with more data. This matters
  above all on servers that import SVG from others. Arcs with missing values are
  now left out, instead of splitting a number to fill them in.

### Changed

- Draw the outline and all points of small selected paths again, instead of one
  square in their middle, so that selections don't change while zooming out.

### Fixed

- Reading the color of a group, as in `group.fillColor`, no longer changes the
  colors of its children when the gradient or pattern of that color changes
  later, or its swatch is removed.
- Colors that aren't used anymore and removed items are no longer kept in memory
  by the gradient, swatch or pattern that they used.
- Update `strokeBounds` and the bounds of shadows when a color turns transparent
  or visible in place, as with `path.strokeColor.alpha = 0`.
- Speed up the WebGPU renderer when many items change at once, above all in
  Firefox, where recoloring 3,000 paths now runs at 60 instead of 30 frames per
  second.
- Stop the WebGPU renderer from pausing for up to 100 ms after a slow frame in
  Firefox.
- Draw round caps and tight bends of thick strokes smoothly with the WebGPU
  renderer, instead of with visible corners.

## `1.0.0-rc.8`

### Changed

- WebGPU: Compute freeform gradients on the graphics card instead of drawing
  them as images. Changing their points and colors is much faster, and they are
  sharp at every zoom level.
- WebGPU: Draw blurred shadows and text faster while they move or change color,
  without uploading their pictures again.

### Fixed

- WebGPU: Draw smoothly when shapes fill the view, such as zoomed far in, and
  when many translucent items overlap.

## `1.0.0-rc.7`

### Added

- Add gradients that fit their item: Without `Color#origin` and
  `Color#destination`, linear gradients run across the bounds of the item, and
  radial ones reach from its center to its longer side. Strokes include their
  width. The gradients keep fitting the item when it changes, until one of their
  points is set, or the item is rotated, sheared or flipped. Such gradients had
  both points at `0, 0` before.
- Add `Color#angle`, the direction of a gradient in degrees, also as an option,
  e.g. `fillColor = { gradient: ['red', 'blue'], angle: 90 }`.
- Add freeform gradients, whose colors spread from points placed anywhere in the
  item: `fillColor = { points: [{ point, color, spread }] }`, with an optional
  `spread` for a disc of pure color. `lines` lists points whose colors run along
  the smooth curve through them, e.g. `lines: [[0, 1, 2]]`. Such colors have the
  type `'freeform'`. SVG export writes them as images.
- Hosted: Hosts receive freeform gradients as `['freeform', points, lines]` in
  JSON, and gradients that fit their item without points, with the angle in
  place of the origin if it isn't `0`: `['gradient', gradient, angle]`.
- Add `event.pixelRatio` to the events of `Item#onDrawSelection`.

### Changed

- List all definitions that a project uses in `Project#symbolDefinitions`,
  `Project#patternDefinitions` and `Project#swatchDefinitions`: also those inside
  of symbols and patterns, on ranges of text, and in gradients. Definitions come
  after those that they use.
- Hosted: These list what the items use if the host doesn't implement
  `getDefinitionKeys()`, not only what changed since the last `takeChanges()`.
- Setting `Color#origin` or `Color#destination` to `null` makes the gradient fit
  its item again, instead of moving the point to `0, 0`.
- WebGPU: Cut dashes on the graphics card, so that dashed paths are as fast to
  draw as others while zooming, moving and animating `dashOffset`.
- WebGPU: Draw selections on the graphics card, so that zooming and panning with
  many selected items is as fast as without a selection. Selections with an
  `onDrawSelection` handler or a gradient as `selectedColor`, and those in
  projects with `onDraw` handlers, are still drawn on a canvas over the view.
- Skip the selection outlines of paths outside of the view with the WebGPU and
  SVG renderers, which speeds up zoomed-in views with many selected items.
- The active layer stays active when it moves into another layer or group. When
  it is removed, or an item around it is, the next layer beside it becomes
  active, else the previous one, else the layer around it.
- Compound paths only take paths, compound paths and segment arrays as children.
- `event.matrix` of `Tool#onDraw` now goes from the coordinates of the project,
  which those of mouse events are in, to the pixels of the view. It was an
  identity matrix. The context still draws in the pixels of the view.
- SVG and WebGPU: Call the `onDraw` handlers of the same items as Canvas does:
  not in groups that are transparent, have effects or are replaced by their own
  handlers, but also in the content of symbols with SVG. They now draw at the
  opacity of their items.
- Hosted: Call the `onDraw` handlers in the content of symbols too, and leave
  out those that Canvas doesn't call. `Project#hasDrawHandlers()` includes them.
- Items keep their fill and stroke while they are clip masks. They still aren't
  drawn, but show again once the item isn't a mask anymore. Setting
  `Item#clipMask` or `Group#clipped` to `true` removed them for good before.

### Fixed

- Hosted: `Project#takeChanges()` lists new swatches that are only used by the
  stops of gradients or the points of freeform ones.
- Hosted: Items that move to the project of another host bring copies of the
  swatches of their freeform gradients along.
- WebGPU: Draw dashes without length as dots for round and square stroke caps,
  e.g. `dashArray = [0, 10]`, as on Canvas.
- Hosted: Items that move to the project of another host bring copies of the
  swatches on the stops of their gradients along, instead of taking the swatches
  of the same name there.
- Hosted: Update `length`, `area`, `bounds`, `rotation` and `clipped` after the
  host changes an item, or `Project#importContent()` restores one.
- Hosted: Update the bounds of groups when items move that a script added to
  them.
- Hosted: Host items without children are no longer empty once they are loaded.
- Hosted: Imported JSON and SVG text no longer takes
  `Project#currentTextStyle`.
- Hosted: `importJson()` finds the symbols, patterns and swatches of the host,
  as `Project#importJson()` does. If the host has any, a list with only one
  string that starts with `@` is a reference to them, not data.
- Hosted: `Project#hasChanges()` no longer reports changed data of removed items.
- Fix items without a fill or stroke taking those of `Project#currentStyle` in
  `importJson()`. Imported items now always have the style that they were
  exported with.
- Fix an error when rasterizing translucent items with a fill and a stroke, or
  items with blend modes, at a size of less than a pixel.
- WebGPU: Keep the dashes of strokes with `strokeScaling = false` at the same
  size in the view at all zoom levels.
- Fix `Item#replaceWith()` losing the items that replace the active layer.
- Fix new items not being inserted after removing or moving an active layer that
  is inside another layer.
- Fix `Project#onChange` not reporting added layers.
- Fix `Item#index` and `Item#reduce()` on top-level layers.
- Fix `Item#importJson()` failing with the JSON of a project.
- Fix items created with a `parent` that can't have children having no project.
- Fix `Item#addChild()` on text items, which hid the added item inside the text.
- Fix what `onDraw` handlers in the content of symbols draw staying behind when
  a placement moves.
- SVG: Fix items that their `onDraw` handlers replace showing up again on the
  next update without changes.
- Hosted: Don't load all items of a layer when its content is read, e.g. its
  opacity.
- Support `{ insert: false }` in `Shape#toPath()`, `Path#toShape()` and
  `TextItem#createOutlines()`, as in `Item#clone()`. They only took a boolean,
  and inserted the new item when options were passed.
- Fix the documentation of `Item#applyMatrix`: shapes, rasters, symbol items
  and text always keep their matrix.

## `1.0.0-rc.6`

### Added

- Add `paper/fontkit`, to shape text with fontkit in the fonts added with
  `fonts.add()`, for `use(fontkit)`: it lays out the same in every renderer,
  and the WebGPU renderer draws its letters as paths, sharp at any zoom,
  instead of as bitmaps. Text in other fonts is set by the browser as before,
  and so are runs that mix directions, such as Hebrew with numbers.
- Add `TextItem#createOutlines()`, to turn text in fonts that fontkit shapes
  into paths, a compound path for each run in its style, with its underline
  and strikethrough in a path of their own.
- Add `Style#strokeAlignment`, to draw the strokes of closed paths, compound
  paths and shapes inside or outside them, as Illustrator and Figma do. Their
  bounds, hit-tests and outlines follow it, and SVG export writes such strokes
  clipped to their side of the path (#494).
- Add a live SVG renderer, `use(svgRenderer)` from `paper/renderers/svg`,
  selected with `{ renderer: 'svg' }`. It keeps one SVG element per item in an
  `<svg>` over the canvas and updates the elements of changed items in place,
  with selections and `onDraw` handlers on an overlay above it. Blend modes
  outside CSS `mix-blend-mode` draw as `'normal'` with one warning.
- Add swappable renderers: `paper/renderers/canvas` with the Canvas 2D
  renderer, and `paper/renderers/webgpu` with a WebGPU renderer. Choose one
  with `new Project(canvas, { renderer: 'webgpu' })`,
  `paper.setup(canvas, { renderer })` or the canvas's `renderer` attribute,
  also as a list to fall back through, e.g. `'webgpu, canvas'`.
  `View#renderer` names the view's renderer (#2933).
- Add the `groupStyles` option to `exportSvg()`: with `false`, styles are
  written on the leaf items only instead of on the groups that share them.

### Changed

- Speed up boolean operations, by about a third in most cases.
- Moving paths, and items with gradients, is faster.
- The WebGPU renderer uploads the outline of each letter and the geometry of
  each symbol definition once, however often they are placed.
- `paper/core` draws only with renderers added through `use()`, e.g.
  `use(canvasRenderer)` from `paper/renderers/canvas`, and no longer exports
  `CanvasView`. The `paper` entry adds the canvas renderer as before.
- Unite many paths faster when most of them don't touch. Tiny gaps between
  small paths no longer close because of other paths far away.
- The WebGPU renderer moves, transforms, and recolors items with gradients or
  patterns faster, including text in fontkit fonts and items in placed symbols.
- The WebGPU renderer recolors text in fontkit fonts faster, and needs less
  memory for such text with gradients or patterns.
- Import SVG `'font-style'` into `Style#fontStyle`, and export it from there,
  instead of combining it with `Style#fontWeight`. Set `fontStyle: 'italic'`
  in place of `fontWeight: 'bold italic'`.
- Write acronyms in camel case in the names that Paper.js defines:
  `Item#exportJson()`, `importJson()`, `exportSvg()` and `importSvg()`, the
  same on `Project`, `Color#toCss()`, `loadSvg()`, `SvgExportOptions`,
  `SvgImportOptions` and `ExportJsonOptions`.
- `ChangeFlag` reports exactly what changed, with one meaning per flag:
  `STRUCTURE`, `TRANSFORM`, `GEOMETRY`, `STROKE`, `PAINT`, `COMPOSITE`,
  `METADATA`, `CONTENT`, `PIXELS`, `SELECTION` and `CHILDREN`. `APPEARANCE`,
  `ATTRIBUTE`, `STYLE`, `INSERTION`, `MATRIX`, `SEGMENTS`, `CLIPPING` and
  `VIEW` are removed, and so is `Change` with its combinations. Selection
  changes report `SELECTION` only.
- Changes of symbol, pattern and swatch definitions redraw only the items
  that use them, instead of the whole view.
- The WebGPU renderer updates its buffers in place for transforms, edited
  segments and solid colors, instead of packing the whole scene again.
- `Group#selected` (and `Layer#selected`) now reads only the group's own
  selection state and sets only the group itself when `true`, matching
  `Project#selectedItems` and `CompoundPath#selected`, while drawing its
  children's selection outlines (#2976). Setting `selected` to `false` on a
  group or compound path also deselects its descendants, matching
  `Path#selected = false`. Use `fullySelected` to select or check a group and
  all its descendants.
- Select paths by their own state or while any of their segments is selected,
  so deselecting the last selected segment deselects the path again.
  `Path#fullySelected` says whether all segments are selected, and setting it
  selects them without selecting the path itself.
- Select groups, layers and compound paths by their own state only: setting
  their `selected` to `false` leaves their descendants selected, which
  `fullySelected = false` and `Project#deselectAll()` deselect. The paths of
  compound paths are selected and listed in `Project#selectedItems` on their
  own.
- Export only the item's own selection with `exportJson()`, and keep the
  selection of segments in `clone()` and `bounds.selected`.
- Keep copies of the points, lists and objects that styles are set to. Lists and
  objects such as `dashArray` and `tabStops` are read-only: changing them throws
  an error, instead of having no effect or changing the default of all items.
- Read and set the styles of the paths in a compound path on the compound path,
  also through the paths' own properties: `path.fillColor` is now the same as
  `path.style.fillColor`. This includes `selectedColor`.
- Pass `processNode` in `exportSvg()` a plain description of each node,
  `{ tag, attributes, children }`, instead of an `SVGElement`, and let it
  return one.

### Deprecated

- `exportJSON()`, `importJSON()`, `exportSVG()`, `importSVG()` and `toCSS()`,
  which log a warning once.

### Fixed

- Hit-test `CompoundPath` children with `applyMatrix: false` and `strokeAlignment`
  set using the compound path's coordinates.
- Export SVG `strokeAlignment: 'outside'` items with the stroke element before
  the fill when `paintOrder` is `'stroke'`.
- Preserve child matrices and filled paths when applying `outline` effects to
  groups with non-scaling strokes.
- Ensure `SymbolDefinition#equals()` returns `false` when compared against
  non-symbol definitions such as `PatternDefinition`.
- Return `null` instead of throwing when hit-testing an empty `Path` with
  `{ ends: true, segments: false }`, or when calling `CurveLocation#split()`
  after a path's segments are removed.
- Ignore empty `filter="url()"` references when importing SVG elements.
- `PathItem#outline()` no longer drops wide sections of holes and
  counter-clockwise contours as hairlines.
- Boolean operations no longer drop parts of the result where merged vertices
  trigger hot-pixel cuts along moved straight edges.
- Copies of items draw like the original again where the project's
  `currentStyle` is set: `Item#clone()`, `SymbolItem#embed()`,
  `Shape#toPath()`, `Path#toShape()`, `Item#copyAttributes()` and the boolean
  operations no longer take values from it that the original leaves unset.
- Return `null` from `Path#getLocationAt()` for negative offsets, instead of
  evaluating backwards from the end of the first curve.
- Compute the end cap of `Curve#strokeBounds` using the curve itself rather than
  the next curve of a multi-curve path.
- Keep a single-point closed `Path` intact in `Path#simplify()` instead of
  dropping its segment.
- Update `Item#strokeBounds` when a stroke color is set or removed, so that
  partial view updates redraw the new stroke.
- Keep `CurveLocation#time` and `#offset` right after the path is transformed,
  as after editing its segments.
- Outline non-scaling stroke profiles (`strokeScaling: false`) in view
  coordinates instead of item coordinates, so profiles keep their width in the
  view as plain strokes do, rather than scaling with the view (#2507).
- Prevent enclosing `<svg>` default fill styles from leaking into
  `data-paper-item` items restored alongside `<defs>`.
- `PathText#bounds` no longer throws when a host lays out text with no lines.
- `SwatchDefinition#name` and `#project` types now match other definitions
  (`string | null` and `readonly`), and `PaperScript.compile()` always returns
  `declared` as an array.
- Transform the gradients and patterns of text along with it, as those of
  paths. Linked text items share their colors, which follow the first item.
- Re-measure `AreaText` row ascent, descent, and line height when a row
  contains taller styled runs after its first character.
- Strip unsplit soft hyphens (`\u00ad`) when measuring and placing text pieces so
  they add no width and do not appear in rendered output.
- Exclude trailing whitespace when justifying `PointText` lines so trailing
  spaces do not compress word spacing.
- Leave out the selection of hidden items when drawing selections.
- Show the overview around the scaled picture of `View#fastZoom` also where
  panning uncovers the view, not only when zooming out.
- WebGPU views no longer throw when their first items are all smaller than a
  pixel or outside the view.
- WebGPU rendering at far zoom no longer stalls the machine or queues frames
  faster than the GPU finishes them.
- WebGPU views no longer flash a partial first frame at the default 300×150
  canvas size before initialization finishes.
- WebGPU animations no longer stutter on large canvases, where frames take the
  GPU about as long as the display shows them, and no longer draw several
  frames for one refresh of the display.
- The WebGPU renderer draws fills, images and text again that are larger than
  the view, e.g. when zooming into them, and no longer loses parts of shapes in
  a strip along the view's top edge.
- WebGPU views draw round stroke joins of horizontal and vertical lines without
  notches, and all round joins smoothly at any zoom.
- WebGPU views no longer fill tiles next to almost smooth stroke joins.
- Bounds of hosted groups whose host box was read update with the changes of
  their children.
- Changes of swatches, gradients and patterns redraw the items that use them
  also before their colors are read.
- Leave shadows that aren't drawn, as transparent ones, out of
  `Item#previewBounds`.
- Draw the selection with the SVG renderer, which drew none.
- Draw again when `shadowOffset` or a `letterScaling` point is changed in place,
  as in `path.shadowOffset.x = 10`.
- Don't draw again when a style is set to a list, object or point that equals
  its current one.
- Export SVG as a string without a document, e.g. in workers.
- Draw and hit-test placements of a symbol in the style that each sets, also
  with dashes aligned to corners, stroke profiles, effects and buffered groups.
  The first one drawn decided for all of them.
- Align strokes with a profile to the inside or outside again when the fill rule
  of their path changes.

## `1.0.0-rc.5`

### Changed

- Speed up `Color#toCSS()` and the drawing of shadows.

### Fixed

- PaperScript: Leave regular expressions out of the `imports` that
  `PaperScript.compile()` lists, which made scripts with one fail to run in
  hosts that load the imports first.
- Read back `view.zoom` exactly as set on views without rotation, which could
  differ in the last digit, e.g. `1.9999999999999998` for `2`, and the
  `scaling` of matrices without rotation exactly too.

## `1.0.0-rc.4`

### Added

- PaperScript: Accept a Promise of the function from `options.evaluate` in
  `PaperScript.execute()`, for hosts that evaluate code asynchronously, e.g.
  by loading it as a script. `execute()` then returns a Promise of the
  exports.
- PaperScript: List the static imports of the code in the result of
  `PaperScript.compile()`, as `imports`, with their specifiers and import
  attributes in the order of the source.
- Add `settings.transform` to the settings of the scope, with the defaults of
  the `strokes`, `gradients` and `patterns` options of `item.transform()`, for
  all transformations of items that leave them out, e.g.
  `paper.settings.transform.patterns = false`.

### Changed

- Draw the selections of paths faster where many are selected: views leave out
  those of the items that they don't draw, also in partial updates, points
  inside the square of the point before them are drawn once, and paths
  smaller than the square of a point draw one square in their middle instead
  of their outline and points.
- `PathFlattener`: Return `null` from the methods that evaluate the path, e.g.
  `getPointAt()`, on paths without curves, instead of throwing.
- Text: Speed up line wrapping for rectangular `AreaText` frames and long
  paragraphs by resolving rectangle spans directly and caching paragraph word
  boundaries.
- Speed up boolean operations and the offsetting and outlining of strokes by
  about 15%, without changes to their results.
- Speed up the drawing of plain paths, shapes and compound paths by about 30%.
- Speed up the drawing of shapes, compound paths and isolated items further,
  and keep the cached outlines of paths with `applyMatrix: false` across
  transformations.
- Speed up the drawing of selections: partial updates of views with many
  selected items by about 30%, and the squares of points by about 20%.

### Fixed

- Fix intersections that were missed when a handle of one curve lies on the
  line between its ends.
- Respect the matrices that the children of compound paths keep with
  `applyMatrix: false` in `contains()`, `getIntersections()`,
  `getNearestLocation()`, `getNearestPoint()`, `compare()`, `reorient()`,
  `outline()`, `dash()`, `pathData`, `area`, `length` and SVG export.
- Fix errors with items and segments named like the properties of objects, e.g.
  `'constructor'` or `'toString'`.
- Fix an error in `getItems()` when matching an object against a property
  without a value, e.g. `{ pivot: { x: 0 } }` with items without a pivot.
- Return the `point` in the hit results of strokes of `Shape` items.
- Hit-test the `position` of items at a pivot outside their bounds.
- Fix `strokeBounds` of items without a parent that have `strokeScaling` set to
  `false`, which scaled their strokes.
- Stop hit-testing `Shape.circle()` strokes and fills when `radius` is `0` or
  negative.
- Report the same hit for groups in `hitTestAll()` as in `hitTest()`.
- Keep the keyboard focus on a clicked view when the pointer leaves it, and
  move it away from views that are removed.
- On macOS, release the keys held with Meta also after Meta repeats.
- Fix the rotation in `Matrix#decompose()` of matrices that scale x to 0.
- Fix `Tween` changing its start values when the tweened object is changed in
  place before it starts.
- PaperScript: Ignore operators in comments between the operands of
  overloaded operators, and support top-level `let`, `const` and `class`
  declarations of names that PaperScript also passes in, such as handlers.
- Fix `Path#offset()` dropping straight segments in line with the cap of an
  open path.
- Fix missed cusps in offsets of symmetric curves.
- Fix an error in `Path#outline()` of paths with stroke profiles that end in
  very short curves.
- Fix `Path#smooth({ type: 'geometric' })` producing `NaN` handles where
  segments coincide.
- Keep the selection of handles and the locations of curves right when
  reversing a `Path`.
- Keep `Path#curves` in sync after `Path#removeSegments()` with an end beyond
  the last segment.
- Close the loop at the start of the path when `Path#join()` prepends a closed
  path instead of closing it at the end.
- Clear a path's `strokeProfile` when setting `Path#segments` to an empty
  array.
- Mark the resulting `Path` as closed when `PathItem#resolveCrossings()`
  resolves an open path to a single closed loop.
- Fix the opacity and blend mode of items with a stroke profile or effects,
  which drew fully opaque, and of such items inside groups with effects.
- Fix fill and stroke sharing one color when the same `Color` is assigned to
  both, so that changing one changed the other.
- Redraw patterns when a swatch that their item uses changes, and reset
  gradient placement when switching a solid swatch to a gradient.
- Fix the gradient placement of colors whose swatch changes from a color to a
  gradient.
- Hosted: Keep the parent of items that the host moved to another parent that
  was reloaded first.
- Hosted: Update the stroke bounds of items that are scaled before their content
  is loaded.
- Hosted: Load `Group#isolated` and `Group#buffered` from the host.
- Fix `children.slice` and other array methods being overwritten when one of
  several items named after them is removed.
- SVG Import: Preserve element styles, opacities and shadows when wrapping an
  element in a `clip-path` or `mask` group.
- SVG Import: Skip `<use>` and gradient references that refer to themselves
  instead of overflowing the stack, and import gradients with one stop as its
  color and those without stops as transparent.
- SVG Import: Clear inherited italic/oblique styles on `font-style="normal"`,
  and resolve `<image>` percentage sizes against the root SVG size.
- SVG Export: Preserve opacity, blend modes and text styles on symbol
  definitions.
- Compare `orientation`, `textPath`, and layout properties (`AreaText` and
  `PathText` fields) in `TextItem#equals()`.

## `1.0.0-rc.3`

### Added

- Project: Add `project.onChange` and `project.emitChange()`, to tell when
  the selection or the content changed, through `event.selection` and
  `event.content`. Views emit it before each update, hosts after each unit of
  work.
- Add `ChangeFlag.SELECTION` to the flags of selection changes, which still
  carry `ChangeFlag.ATTRIBUTE` too.
- Hosted: Let hosts without a renderer of their own leave drawing to the
  project, with `draw: true` on the host of `Project#host`: the project then
  draws the items and the selection in its view, and
  `Project#invalidate()` asks the view to update.
- Hosted: Hosts without `getChildren()` have no document of their own: the
  items of the project are the document, without keys or shells, while the
  host can still share definitions and `project.takeChanges()` lists data
  changed in place. `getDefinition()` and `getDefinitionKeys()` are optional.
- Hosted: Add `project.exportContent(item)` and
  `project.importContent(item, json)`, which export and restore an item's own
  content without the children of groups and layers, e.g. for a host's undo.
- PaperScript: Add the options `globals` and `install` to
  `PaperScript.execute()`, for hosts that run several scripts in one scope:
  `globals` gives the code further globals for the run, ahead of the scope's,
  and the `tool` that its tool handlers are for, and `install: false` leaves
  installing the exported handlers and activating the tool to the host.
- Add `PathItem#toRegion()` and `PathItem.create(region)`, to convert path items
  to the plain regions of `paper/boolean` and `paper/offset` and back, e.g. to
  run their operations in a worker (#2934).
- Tool: Add `tool.cursor`, the name of the cursor that the tool shows while it
  is active. In a browser, the views show it where it is a CSS cursor.
- Tool: Add `tool.onDraw` and `tool.draw()`, to draw over the project what
  belongs to the tool, such as a marquee, in the coordinates of the view. In
  a browser it draws into a canvas of its own over the view's, and hosts draw
  it last in `project.draw()`.
- `view.fastZoom`: while it is `true`, updates that follow a change of the
  zoom show the last picture of the view scaled, and draw the next one behind
  it over as many frames as it takes, a few milliseconds in each. While
  zooming out, pictures are drawn for a zoom further out, so that they cover
  the view when they arrive, and a picture of all items shows around them
  until then. Turning it off draws the view in full again.
- Add the `PaperScript.Globals` type of the globals that scripts see, for
  editors that complete PaperScript.

### Changed

- `settings.hitTolerance` is a distance in the view now, the same at any
  zoom, for hit-tests without a `tolerance` and the mouse events of items.
  A `tolerance` that is passed stays in project coordinates.
- Views only redraw the area that changed, and skip the items outside of it and
  outside of the view: dragging one of 10,000 paths takes 0.2 ms per update
  instead of 17 ms. Changes far apart are redrawn as separate areas. Projects with `onDraw` handlers and changes of symbol
  definitions or of the view are drawn in full as before. Set
  `view.partialUpdate` to `false` to always redraw the whole view (#2932).
- Keep the outlines of paths that are drawn again without changing, as `Path2D`
  objects, so views with many static paths redraw faster.
- Views that are shifted by whole pixels move their picture and only draw
  the areas that this uncovers, instead of all of the view.
- Keep the cached bounds of items when their siblings change, and of groups
  without reading the styles of all their children, so reading bounds after
  changes is faster, most of all on groups and layers with many items.
- Draw the items that need a canvas of their own, such as translucent paths
  with a fill and a stroke or translucent groups, into shared canvases before
  drawing the project, where a project has many of them. In Chrome, this
  draws such projects about twice as fast.
- Keep the dash patterns that `Style#dashAlignment` fits to the paths of an
  item until it changes, instead of fitting them on each draw.
- Hosted: Views of projects whose host leaves drawing to Paper.js, with
  `draw: true`, only draw the areas again in which scripts changed items, as
  other views do. What the host changes still draws the whole view.
- Draw items that need a canvas of their own faster in zoomed views, by
  taking their cached bounds.
- Activate the tool that `PaperScript.execute()` creates once the code has
  run, so a scope that runs several scripts sends events to the last one.
- PaperScript and `PaperScope#install()` no longer expose `agent` and
  `support` as globals. They remain on the scope as `paper.agent` and
  `paper.support`.

### Removed

- Remove `Base` from the scope, and with it from the globals of PaperScript.
  It is still exported by the `paper` module.

### Fixed

- TypeScript: List the properties of rectangles in `RectangleLike`, so that
  editors suggest the style properties in `Path.rectangle()`,
  `Path.ellipse()` and the same on `Shape`, and misspelled properties are
  errors (#2971).
- TypeScript: Type the `on()` and `off()` of classes, such as
  `Path.on('draw', handler)`, with the events that their classes handle and
  the class itself as the result, instead of any string and `Emitter`.
- TypeScript: Leave the internal `Item.NO_INSERT` and `events` of classes out
  of the declarations.
- Fix mixed-case CSS color functions and hue units in `Color`.
- Draw items without allocating a scope object for each of them on every
  draw, also for those outside of the area that an update redraws. In a
  project of 3,000 items, a scroll update allocated about 1 MB, which made
  garbage collection interrupt scrolling and zooming.
- JSON: Don't export `selected` for groups that only read as selected
  through their children, which export their own selection.
- Hosted: List the new pattern and swatch definitions that the runs of linked
  text use in `takeChanges()`, as those of other text.
- Hosted: Only check the `data` of items for changes once a script has
  reached it. The data of every item that a script created was serialized
  with each `project.takeChanges()`, megabytes per frame in large documents.
- JSON: Reset the properties that the JSON leaves out in `item.importJSON()`
  also when it starts with a dictionary of definitions, e.g. of gradients.
- Fix translucent items with strokes that don't scale being cut off in zoomed
  views.
- View: Keep the canvases that large translucent items, items with blend modes
  and isolated groups draw through from one update to the next, until a view
  draws all without them, and draw what is larger than these canvases in
  pieces. Zoomed far into such items, each update allocated a canvas of up to
  the size of the view for each of them, which made scrolling and zooming
  stutter in Safari.
- Fix the Node.js test setup on Windows and in checkout paths with spaces.
- Fix the type errors for objects passed to the `Path`, `CompoundPath` and
  `Color` constructors, which named an unrelated overload instead of the unknown
  property and the type of the object.
- Fix stroke profiles with a step where rounding puts the end of a curve
  just short of it, which drew the whole curve with the pen after the step.
- TypeScript: Accept handlers of any event in `project.on()` and
  `project.once()` inside of subclasses of `Project` and for custom events,
  as the other classes with events do.
- View: Draw large translucent items, items with blend modes and isolated
  groups through the shared canvases also when there are fewer than 32 of them.
  Drawn one after the other through the same few canvases, they made scrolling
  and zooming stutter in Safari when zoomed far in.
- Count items that are too large for a shared canvas once, not twice, when
  deciding whether there are enough of them to share canvases.
- Keep drawing translucent items through shared canvases after partial view
  updates, which drew few of them, instead of through a canvas each.
- Draw translucent items through shared canvases of at most 2048 pixels a
  side, as many as needed: in Chrome, drawing from one of the size of a large
  view waited for the GPU with each item, and items that didn't fit in were
  drawn through a canvas each.
- Keep drawing translucent items through shared canvases when a view scrolls
  away from them and back, instead of through a canvas each in the first
  update that shows them again.
- View: Draw each part of an update on its own, with items that need a canvas
  taking one of the size of that part, not of the view. Scrolling below
  translucent items larger than the view was slow, in Safari most of all.
- Apply blend modes that browsers don't support once where two parts of an
  update overlap, e.g. at the corner that scrolling in both directions
  uncovers.
- Draw the old area of items with strokes that don't scale again when they
  change after a zoom during which the update skipped them.
- Count the items that need a canvas for each draw of a project on its own.
  `Item#rasterize()` added to the project's count, which could switch a
  project to shared canvases without it having enough such items.

## `1.0.0-rc.2`

### Added

- Add `Style#dashAlignment`: `'corners'` fits the dashes to the corners and
  ends of each path, centering a dash on each, as Illustrator aligns them, in
  drawing, `dash()`, `outline()`, `expand()` and SVG export (#2907).
- Add `Raster#linked`, the URL of the file that a host links an image to,
  and `Raster#embed()`: changing the pixels of linked images throws until
  `embed()` embeds them, and copies and JSON keep the link.
- Add the `activate` option to the `Project` constructor:
  `new Project(element, { activate: false })` makes a project without
  activating it or emitting events, unless the scope has no active project.
- Add the `fetchImages` option to `importSVG()`, to import untrusted SVG
  without the images it links to, which could read local files and make
  requests on servers.
- Add `SwatchDefinition`, a named color or gradient that colors refer to
  with `{ swatch, tint }` or `{ swatch, origin, destination }`, see
  `Color#swatch` and `Color#tint`: changing the swatch changes all of them,
  and `Project#swatchDefinitions` lists the swatches in use. In hosted
  projects, swatches load from the host, with `global` and `spot`.
- Add `Numerical.modulo()`, the remainder of a division that stays positive
  for negative values.
- Add the functions `exportJSON(value, options)` and `importJSON(json)`,
  which replace `Base.exportJSON()` and `Base.importJSON()`, and are also
  available on scopes and in PaperScript.

### Changed

- Return `null` from `Item#index` and `Project#index` once the item or
  project is removed, instead of `undefined`, as their types say.
- Type `Raster#image` as `HTMLImageElement | null`: rasters backed by a
  canvas return `null` there, see `Raster#canvas` and `Raster#element`.
- Require `point` in `SegmentProps`, as objects without it are read as
  points.
- Type `PathItem#reduce()` and `CompoundPath#reduce()` to return a
  `PathItem`.
- Return the path itself, resolved, from `PathItem#intersect([])`, as
  `subtract([])` and `intersect()` from `paper/boolean` do.
- Ignore transformations of the view by singular matrices, such as
  `view.scale(0)`.
- Emit a load event on copies of loaded rasters too, as setting
  `Raster#image` does.
- List all values passed in the error for invalid `Matrix` arguments.
- Let tweens created through `new Tween()` on items run on the item's
  frames, as the ones of `Item#tween()` do.
- Narrow the type of the rectangle that `Rectangle#contains()` takes to the
  forms it reads: rectangles, `{ x, y, width, height }` and arrays.
- Stop reading the alpha in `new Color('rgb', [red, green, blue], alpha)`, an
  undocumented internal form.
- Stop reading objects that aren't plain, such as class instances or
  `Object.create(null)`, by their property names in `new Color()`, as
  `Color.from()` and `Color#equals()` already did.
- Type `Item#addTo()`, `#copyTo()`, `#sendToBack()` and `#bringToFront()`
  as returning the item or `null`, and `Item#globalToLocal()` and
  `#parentToLocal()` as returning `null` for items scaled to nothing, as
  they do.
- Make `Item#insertAbove()`, `#insertBelow()`, `#replaceWith()`,
  `#isChild()` and `#isAncestor()` throw on `null` items, which they
  ignored. `#addChildren()` and `#insertChildren()` still leave them out.
- Type `SymbolDefinition#name` and `PatternDefinition#name` as `null`
  without one, and their `#project` as read-only.
- Make `Matrix#apply()` apply the matrix through all children and set
  `Item#applyMatrix` on the items it applies it to, and remove its parameter.
  Before, it only applied the matrices of items that already applied them. To
  apply the matrix to one item alone, set its `Item#applyMatrix`.
- Return `null` from `Path#firstSegment`, `#lastSegment`, `#firstCurve` and
  `#lastCurve` on empty paths, as on compound paths, and type them so.
- Type `Path#arcTo()`, `#arcBy()` and those of `CompoundPath` by their
  documented forms only.
- Take `flatness`, `maxRecursion`, `ignoreStraight` and `matrix` as options
  in `new PathFlattener(path, options)`.
- List `normal` in `PaperScope#support.nativeBlendModes`.
- Return `null` rather than `undefined` from `GradientStop#offset` for stops
  without an offset, where the gradient spreads them evenly.
- Accept `null` in the type of `Color#alpha`, which removes the alpha, as it
  already did.
- Make `Color#toCanvasStyle()`, which was never documented, internal.
- Call the `processItem()` option of SVG imports only with items, no longer
  with the `SymbolDefinition` of a `<symbol>` element.
- Declare that `Item#exportSVG()` returns `null` for items that SVG has no
  element for, such as `HostItem`.
- Word error messages alike, starting with "Invalid", "Unknown",
  "Unsupported" or "Unable to".
- Make `ToolEvent#lastPoint` the current point when the mouse first enters the
  view, so `#delta` is zero there and `#middlePoint` the point, not `null`.
- Type `Project#host` and `#currentTextStyle` as `null` without one.

### Removed

- Remove the `type` option of hit-tests, which `{ class: PathItem }` and
  `{ class: Path }` replace.
- Remove the undocumented `Project#removeOn()`, which only the mouse handling
  of views used.
- Remove `Base.exportJSON()` and `Base.importJSON()`, and `#exportJSON()` of
  all other objects than items and projects, such as `Point`, `Color`,
  `Segment` and `SymbolDefinition`: use `exportJSON(value)`.
- Remove the hidden `matrix` argument of `Item#intersects()` and the
  `merge` argument of `CurveLocation.insert()`, which always merges.

### Fixed

- Fix `dash()` and `outline()` cutting the dash that runs through the
  start of a closed path in two, where the canvas joins it.
- Fix holes at bevel and miter joins of stroke profiles whose pen turns
  faster than it moves, between the strips that it sweeps there (#2609).
- Fix round joins of stroke profiles whose pen changes at the join, which
  reached beyond butt and square caps closer than the pen is wide, and slits
  that round joins left at sharp corners (#2609).
- Fix round joins of stroke profiles whose pen steps at the join, which were
  the whole pen after the step, and notches where closed paths with stroke
  profiles close smoothly after a sliver left out (#2609).
- Fix notches that `offset()` and `outline()` cut down to the path where
  the offset of a curve has cusps close together (#2906).
- Fix moving the active layer with `insertAbove()`, `insertBelow()` or
  `Project#insertLayer()`, which activated a neighbouring layer instead
  (#2916).
- Fix `Item#getPreviewBounds(matrix)`, which applied the item's matrix twice,
  so items with matrices and effects lost their content when drawn through a
  temporary canvas.
- Fix hit-testing the `position` of items with matrices, such as shapes and
  rasters.
- Fix drawing the selected `position` of items in transformed views.
- Fix `Item#tween()` with a duration of `0`, which dropped the target state
  and never completed: such tweens now apply their end state when they start.
- Fix `Item#insertAbove()` and `#insertBelow()` of an item inside the item,
  which removed it and still returned it instead of `null`.
- Fix `Raster#image` and `#source`, which switched back to an image they
  replaced, when that one loaded last.
- Fix `Item#previewBounds` of clipped groups, which measured all of their
  content instead of their clip item.
- Fix `Raster#load()` for images that already failed to load, which never
  settled instead of rejecting.
- Fix hits on rasters inside a pixel, which reported the next pixel from its
  middle on, and an offset outside the raster at its right and bottom edges.
- Fix `smooth()` from `paper/smoothing` throwing on empty closed paths.
- Fix `PathItem#dash()` and outlined strokes hanging on dash patterns with
  negative lengths, which the canvas ignores.
- Fix rasters releasing canvases passed to them for reuse when their size or
  image changes, so other rasters could draw on them. Rasters no longer
  release their canvases, which are garbage-collected instead.
- Fix clip masks with effects on shapes, rasters, symbol items and text,
  which ignored the item's matrix.
- Fix `StrokeProfileStop` losing its offset in JSON when it isn't on a path.
- Fix `PathText` throwing on text paths without length.
- Fix `Numerical.solveQuartic()` returning 0 instead of -1 when all
  coefficients are 0.
- Fix `Path#copyContent()` from a path that is closed differently, which
  left the curves of the path out of sync.
- Fix `PathItem.create()` with `children`, which created an empty path
  instead of a compound path.
- Fix `Curve#splitAt()` with an offset, which split the path at that offset
  on the path instead of on the curve. Locations on other curves no longer
  split the path, as with `Curve#divideAt()`.
- Fix `subtract()`, `intersect()` and `divide()` with `trace: false` and an
  empty list of paths, which threw an error.
- Fix `Path.ellipse()` and `Shape.ellipse()` with a number as `radius`.
- Fix `Path#smooth()` and `#simplify()` with a range that ends at the
  closing curve of a closed path, which left out its end segment.
- Fix `split()` in `paper/boolean` to return the paths that it doesn't
  split as copies, with their segments as `[point, handleIn, handleOut]`.
- Fix `split()` in `paper/boolean` to return the handles that paths leave out
  as new arrays: changing one in a result changed those of later results.
- Fix `new Curve(undefined)` to create an empty curve, as the types allow.
- Fix `Item#expand()` and the `'outline'` effect to keep the paint order of
  paths with `paintOrder: 'stroke'`, with the outline of the stroke below the
  fill.
- Fix hit-testing paths with stroke profiles that don't scale their stroke,
  when the view is zoomed.
- Fix `dash()` returning dashes that start with a curve of zero length,
  where a dash starts at the end of a curve.
- Fix holes in the outlines of thin strokes with profiles where the pen turns
  around, from loops that both halves of a fold share.
- Fix the preview bounds and compositing of clipped groups whose clip mask has
  effects.
- Fix `Raster#load()` rejecting with the error of an image the raster had
  replaced, and copies of loading rasters never loading.
- Fix `TextItem#runs` set to plain objects dropping the text's style for the
  properties they leave out, such as its fill color.
- Fix `Path#flatten(0)` subdividing to the limit instead of using the default
  flatness.
- Fix `path.segments = null` and `path.pathData = null` throwing instead of
  emptying the path, and `smooth()` and `simplify()` throwing on `from: null`
  or `to: null`.
- Fix `Project#invalidate()` throwing on columns with `keys: null`.
- Fix false double-clicks between events from `View#dispatchMouseEvent()` and
  the DOM, by timing dispatched events with `performance.now()`.
- Fix `Color#set()` to release the gradient that it replaces, which kept
  notifying the color of its changes.
- Fix `Shape#type` to convert the radius and change the geometry.
- Fix `AreaText` with text wraps in its layer, which threw when scaled to
  nothing.
- Fix `PathText#strokeBounds`, which left out the stroke.
- Fix selecting points of rectangles, e.g. `rectangle.center.selected = true`,
  which threw.
- Fix `exportJSON(value, options)`, which added a formatter to the options.
- Fix `Item#name` and `Segment#name` losing the old name when they reject a
  numeric one.
- Fix `CurveLocation#segment`, which could return a segment from before a
  change of the path.
- Fix area text wrapping around items that keep their matrix at their old
  place after they moved (#2915).
- Fix `once()` handlers that return `false` not stopping the event.
- Fix `Item#equals()` ignoring the items' effects.
- Fix `Curve#isLast()` throwing on curves of a path that was reversed.
- Fix SVG import keeping the line breaks and indentation between the elements
  of pretty-printed `<text>`, which SVG renders as one space.
- Fix `PaperScript.execute()` passing compiled code's url to `evaluate`, but
  not to `importModule`.
- Fix the `on…` handler properties of items, views and tools after `off()`
  removed their handler, which they still returned.
- Fix the bitwise compound assignments `|=`, `&=` and `^=` in PaperScript,
  which resulted in `undefined`.
- Fix `Tween#start()` after `stop()`, or after frames of a tween created
  with `start: false`, which left the tween standing still.
- Emit the view size and a `Size` delta in the first resize event of
  PaperScript, as `View#viewSize` does, instead of the visible area in
  project coordinates and a `Point`.
- Report moves dispatched through `View#dispatchMouseEvent()` with button
  `-1`, as the DOM does.
- Return `false` from `Matrix#isInvertible()` for matrices with infinite
  scaling or shearing values.
- Keep named `export default function` and `class` declarations bound in
  PaperScript.
- Detect double-clicks by the events' own times, so that the `time` option of
  `View#dispatchMouseEvent()` counts for them.
- Fix canvas settings such as `willReadFrequently`, which got lost when a
  canvas was reused.
- Type `exportJSON()` as returning a string, unless called with
  `{ asString: false }`.
- Fix `exportFrames()` on Node.js, which didn't activate the view's scope
  before each frame, so `onFrame` handlers drew into the active project
  instead of the view's.
- Type the `Rectangle` constructor's `to` as a point and its `size` without
  `{ x, y }`, as it reads them: an array as the second argument is a size.
- Fix PaperScript passing `paper` and `tool` twice to the code, which
  failed in strict evaluators, and gave the code the scope's active tool
  instead of the one created for it.
- Fix `exportJSON()` of a `Line`, which exported `{}`.
- Fix `importJSON()` of arrays whose first element is `null`, which threw.
- Type the `modifiers` option of `View#dispatchMouseEvent()` and
  `View#dispatchKeyEvent()` without `command` and `option`, which threw
  since they are derived from the other modifiers.
- Fix `ToolEvent#lastPoint` and `#delta` of mouseenter and mouseleave, which
  came from the event before the previous one.
- Fix setting `View#scaling` to values with a component of 0 or not a finite
  number, which left the view without an inverse matrix, as `View#zoom` does.
- Fix `importJSON()` of arrays that start with the name of a member of
  `Object.prototype`, such as `['valueOf']` in `item.data`.
- Fix unitless strings as `lineHeight`, such as `'1.5'`, which were read as
  pixels instead of factors of the font size, as numbers are.
- Fix setting `TextItem#runs` to the text's own runs, which gave every run
  the style of the first one where its own matched the defaults.
- Fix the bounds of a `PathText` without a text path, which threw for
  letters without width.
- Fix superscripts and subscripts with font sizes in units, such as `'24pt'`,
  which were set at full size instead of smaller.
- Fix `importSVG()` with `fetchImages: false` restoring items that SVG
  exported by Paper.js stores with rasters that link to files or URLs. These
  items are imported as drawn instead.
- Fix `Color#type` to notify the color's owner, so that the colors of group
  children and the drawn color change with it.
- Fix `TextItem#unlink()` to keep the style of the item's first character,
  not of the one before it.
- Fix the SVG export of right-to-left text, which was anchored on the wrong
  side.
- Fix the SVG export of single-line point text, which ignored its indents
  and the justification of its last line.
- Fix `Color#equals()` for numbers, gradients and patterns, which it didn't
  convert to colors.
- Keep the paragraph style of a text item that `unlink()` takes out of its
  story.
- Fix the word positions of justified uppercase text where uppercasing
  changes the length, as with `ß`.
- Justify lines without running past their right edge where white space
  spans pieces, as in double spaces with `letterKerning` or across runs.
- Fix the SVG import of `<symbol>` elements with a `viewBox`, which were
  clipped twice, to the wrong size.
- Fix SVG import of patterns in `objectBoundingBox` units, SVG's default,
  which now scale to the bounds of their item when their content scales with
  the tiles, through a `viewBox` or `patternContentUnits`.
- Fix the type of the `AreaText` constructor, which accepted rectangles as
  `{ point, size }` and other objects that it read as properties.
- Fix `subtract()`, `intersect()` and `exclude()` of `paper/boolean`
  with empty lists of others, which threw or returned the region unresolved,
  and make `unite([])` throw an error that says so.
- Fix the alpha of gradient and pattern colors in JSON and in
  `new Color(type, ...components)`, which dropped it. Their constructors take
  it after their components.
- Fix copies of gradient colors, whose items didn't redraw when their gradient
  changed.
- Fix `Raster#size` set to an empty size, which kept the old bounds and
  canvas.
- Fix `Raster#opacity` with blend modes that canvas lacks, such as `'add'`,
  which applied the opacity twice.
- Fix `Item#addChildren()` and `#children` on items without children, such
  as paths, which threw.
- Fix `Raster#getAverageColor()` for rectangles and points given as arrays,
  or as objects other than `{ x, y, width, height }` and `{ x, y }`, which
  returned `null`.
- Fix `Path#segments` setter emptying the path when set to its own
  segments, and leaving the replaced segments linked to the path.
- Fix `Path#flatten()` and `PathFlattener` on empty closed paths.
- Fix `Path#closed` adding a stray curve to empty paths whose curves were
  read already.
- Fix `View#dispatchKeyEvent()` with the `option` and `command` keys, which
  threw.
- Throw for unknown easings when creating a tween, instead of on its first
  frame.
- Report a missing canvas id in `new Project(id)` and `paper.setup(id)`.
- Fix `new Color()`, `Color#set()` and the color operators, which didn't
  clamp the alpha between `0` and `1` as the `alpha` setter does.
- Fix `Color#set()`, which didn't notify the color's owner, so
  `group.fillColor.set()` didn't reach the children or redraw.
- Fix text with a font size in percent, such as `'50%'`, which canvas
  couldn't read.
- Type `GradientStop#offset` and `Style#fontVariations` as possibly `null`,
  as they are when unset.
- Draw elliptical radial gradients in the right place on items that keep a
  matrix, such as shapes.
- Type `Color#highlight` as `null` when it isn't set, and
  `Style#letterScaling` as a number or a point.
- Leave out items that SVG has no element for, such as `HostItem`, in SVG
  exports, instead of failing in symbols, patterns and with `bounds`.
- Import `vector-effect` as a boolean `strokeScaling`, not as a string.
- Fix the boolean operations of `paper/boolean` with an empty region, which
  removed small regions far from the origin.
- Fix CSS colors with the alpha in percent, as in `rgba(255, 0, 0, 50%)`,
  and with the alpha after a slash, as in `rgb(255 0 0 / 0.5)`.

## `1.0.0-rc.1`

### News

- Paper.js 1.0 is a rewrite in TypeScript as ES modules, with its own type
  declarations. `MIGRATION.md` lists the changes that can break existing code,
  with the old and the new form side by side.
- `paper` works as before: import it, call `paper.setup(canvas)` and draw.
  `paper/core` has the classes alone, so bundlers include only what an app uses,
  e.g. 15 KB for `Point` (#1844).
- `paper/boolean`, `paper/offset` and `paper/smoothing` work on plain path data,
  without items. `paper/node` runs Paper.js on Node.js, `paper/paperscript` adds
  PaperScript, and `paper/hosted` lets an application back projects with its own
  documents, so scripts work on the application's items.
- Views handle pointer events, so a mouse, pen or finger works the same
  everywhere.
- Stroke profiles, outlines and offsets are faster and much more robust.

### Added

- Add the entry points `paper/core`, `paper/boolean`, `paper/offset`,
  `paper/smoothing`, `paper/node` and `paper/hosted`, and the script file
  `dist/paper-hosted.js`.
- Add `use()`, which adds the features that `paper/core` leaves out: boolean
  operations, offsetting, SVG, effects, tweens and rasters.
- Add the factories `Path.line()`, `Path.circle()`, `Path.rectangle()`,
  `Path.ellipse()`, `Path.arc()`, `Path.regularPolygon()`, `Path.star()`,
  `Shape.circle()`, `Shape.rectangle()` and `Shape.ellipse()`, which replace
  the constructors of predefined paths and shapes, such as `new Path.Circle()`
  and `new Shape.Rectangle()`, removed as they weren't classes of their own.
- Add `Item#expand()`, which turns an item into plain items that draw the same,
  as Illustrator's Expand does (#953).
- Add the options `strokes`, `gradients` and `patterns` to `Item#transform()`.
- Add `Item#loadSVG()`, `Project#loadSVG()` and `Raster#load()`, which return
  promises.
- Add `new Color(type, ...components)`, e.g. `new Color('hsb', 0, 1, 1)`.
- Make `Line` public, with `new Line(from, to)` and an `infinite` property
  (#1589).
- Add `Curve#getPeaks()` and `Numerical.solveQuartic()`.
- Keep stroke profiles through boolean operations, `offset()` and
  `interpolate()`, and in SVG files written by Paper.js (#2505, #2506).
- Let symbol items pass their style on to their definition's content, as SVG's
  `<use>` does (#1329).
- Add `button`, `buttons`, `pointerType` and `pressure` to mouse and tool events
  (#1354).
- Add `Tool#onMouseEnter` and `Tool#onMouseLeave` (#1462).
- Add the canvas attribute `input="off"` for views that ignore the user's input
  (#1491).
- Support current JavaScript syntax in PaperScript.
- Add `Effect#interactive`, for effects quick enough to draw while the user
  interacts.
- Return from `View#dispatchKeyEvent()` whether a handler prevented the default.
- Document how to subclass items (#1050).
- Add `PatternDefinition#pitch` and `shift`, which arrange the tiles as
  bricks, e.g. with `shift: [0.5, 0]`, or as hexagons, with
  `pitch: [0.75, 1], shift: [0, 0.5]`.
- Add `PatternDefinition#rightInFront` and `bottomInFront`, which choose the
  tiles in front where the item reaches beyond its tile.
- Add `Point.coerce()` and `Size.coerce()`, which read a single number as both
  coordinates, as `point.multiply(2)` and `item.translate(10)` do.
- Accept plain numbers as coordinates in `cubicCurveTo()`,
  `quadraticCurveTo()`, `cubicCurveBy()` and `quadraticCurveBy()`, as the
  canvas API does.
- Add the `shadow` option to `Item#getBounds()`, which includes the shadows
  of the item and its children.

### Changed

- Make the package ES modules only, for Node.js 22.22 or later, and let only its
  entries and script files be imported (#2035).
- Rename `dist/paper-core.js` to `dist/paper-slim.js`.
- Generate the type declarations from the sources, with `null` where values can
  be missing and unions for fixed sets of strings.
- Make `Item#name`, `Segment#name`, `Item#children` and `Tool#minDistance` and
  its siblings `null` instead of `undefined`.
- Return the path from its drawing commands, so calls can be chained (#605).
- Read and write `Item#pivot` in the parent's coordinates, as `position` is
  (#1272).
- Return a plain `Rectangle` from `Item#getBounds()` without arguments, and
  booleans from `Item#replaceWith()` and `Matrix#isInvertible()`.
- Read every argument of `Path#add()` and `#insert()` as a segment.
- Start rectangles and ellipses where SVG starts them (#601).
- Keep the items of symbol definitions in place instead of centering them
  (#2435).
- Make `PathItem#reorient()` take `{ fillRule, clockwise }` and use the item's
  fill rule.
- Scale the stroke and dashes of an item that kept its matrix when it applies
  it.
- Make `offset()`, `outline()` and `dash()` fall back to the item's `width` and
  `dashArray` where these are `null`, and take a `miterLimit` of `0` as given.
- Outline stroke profiles three times as fast, and offset and outline paths 10%
  faster.
- Return a promise from `Tween#then()`.
- Rename text styles to their names in CSS, e.g. `fontFeatures`, `letterCase`
  and `lineWrap`, and default `justification` to `'start'`.
- Rename `TextItem#range()` and `TextStory#range()` to `getRange()`.
- Import the layers of SVG files written by Paper.js as layers again (#483).
- Handle pointer events instead of mouse and touch events; `event.event` is a
  `PointerEvent` (#1354, #1959).
- Read the characters of key events from `keydown` events.
- List `Project#selectedItems` in drawing order.
- Parse PaperScript as a module, and load scripts with `src` through `fetch()`.
- Run PaperScript through `eval`, so a content security policy has to allow
  `unsafe-eval`.
- Run the page's PaperScripts only from the script files: with
  `paper/paperscript`, call `PaperScript.load()`.
- Return promises from `exportFrames()` and `exportImage()` on Node.js.
- Decide from the environment whether views update by themselves: with a DOM of
  your own on Node.js, set `view.autoUpdate = false`.
- Stop `paper/hosted` from changing the core classes when it loads, and rename
  the host's `getItem()` to `getContent()`.
- Stop clipping the item of a pattern by its tile: parts beyond it lie over the
  tiles around it, the left and top ones in front by default.
- Replace `PatternDefinition#tile` by `size`, which defaults to the item's
  bounds.
- Clip the content of patterns by their tiles in SVG import, as SVG draws them,
  and write each tile that reaches into a pattern's repeat in SVG export.
- Throw an error for a single number where a point or size is expected,
  instead of reading it as both coordinates, so calls such as
  `new Segment(10, 20)` fail rather than draw in the wrong place.
- Stop writing ids such as `paper-view-0` into canvases.
- Unite, intersect and subtract several paths at once a fifth to a third
  faster, for 5 to 50 paths without stroke profiles.
- Start the dashes of rounded rectangle and ellipse shapes at the top left,
  as on the same paths.
- Create items from their segments, children, path data or other arguments as
  from the same properties, so that `new Path({ x, y, strokeColor })` sets its
  segment before its other properties, as `new Path({ segments, strokeColor })`
  does.
- Type `selected` only on the points and rectangles that items, segments and
  curves return, which are `SelectablePoint` and `SelectableRectangle`, as
  other points and rectangles can't be selected.
- Type the properties of `HitResult` that only some kinds of hits have as
  optional: `name`, `location`, `segment` and `point`.

### Removed

- Remove the getter and setter methods, such as `item.getPosition()`: use the
  properties.
- Remove argument forms that spread numbers, such as `new Segment(x, y)`, and
  points given as strings.
- Remove the constructors of predefined paths and shapes, such as
  `new Path.Circle()`: use the factories.
- Remove `paper.Symbol`, `paper.PlacedSymbol` and the other deprecated APIs,
  listed in `MIGRATION.md`.
- Remove `Item.extend()`: use `class extends`.
- Remove `PaperScope#execute()`: use `PaperScript.execute()`.
- Remove loading files from `importSVG()`: use `loadSVG()`.
- Remove `settings.scaleStrokes`: use `transform(matrix, { strokes: true })`.
- Remove `paper.DomEvent`, `paper.DomElement`, `paper.Http` and the undocumented
  static methods of `Curve`, listed in `MIGRATION.md`.
- Remove support for node-canvas, jsdom and CommonJS, and the `paper-jsdom`
  packages.
- Remove the key names of Internet Explorer, such as `Spacebar`.

### Fixed

- Fix slits, spikes, hairlines and other defects in the outlines of strokes and
  stroke profiles.
- Fix `offset()` of stroke profiles and of paths with tiny handles or no length.
- Fix boolean operations losing areas, and `divide()` of touching paths.
- Fix `getIntersections()`, `contains()` and hit-tests at cusps and where paths
  turn back.
- Fix `arcTo()` and its siblings for straight arcs.
- Fix object literals for rectangles, and properties left over by the factories.
- Fix gradient stops without an `offset`, and `Gradient#equals()`.
- Fix `Segment#reverse()`, `Segment#interpolate()` and evaluating curves at
  locations.
- Fix the stroke bounds, hit-tests and `interpolate()` of compound paths.
- Fix pivots after `toShape()`, copies and boolean operations.
- Fix `Matrix#scale()`, `#shear()` and `#invert()` on the matrix of an item.
- Fix `raster.width = …`, which lost the raster's content.
- Fix effects applying the opacity and blend mode of their item twice.
- Fix `new Path([])`, `Item#addChildren()` of several items, and
  `TextStory#replace()`.
- Fix selected paths drawn with another scope's settings.
- Fix SVG import of `<use>` styles (#1329), the styles and rotation of text
  (#2665, #2784), strokes in transformed groups, and empty polygons.
- Fix nested SVG imports and exports, and exporting items scaled to nothing.
- Fix repeated `mouseenter` events, and views sharing their state.
- Fix drags with two mouse buttons (#1355) and mouse moves with pointer lock
  (#1802).
- Fix `event.modifiers` and the values of tool events, which changed after the
  event.
- Fix handlers returning `0` or `''` stopping events.
- Fix PaperScript reading names in comments and strings as globals.
- Fix the type declarations for TypeScript projects with strict settings.
- Resolve references to the host's definitions, such as `['@pattern/Dots']`,
  in `importJSON()` of hosted projects, where they stayed arrays and failed
  later, e.g. in a current style with a pattern fill.
- Name the key in the error when the host of a project has no definition for
  it, instead of failing on `null`.
- Include shadows in `Item#previewBounds`, so that `Item#rasterize()`, pattern
  tiles and groups with an opacity no longer cut them off.
- Keep the matrix of groups and compound paths that `Item#reduce()` replaces
  by their single child, which also misplaced the results of boolean
  operations, `outline()` and `dash()` of such compound paths.
- Fix the bounds of transformed items that keep their matrix, which ignored
  changes to their children.
- Send the events of canvases that share an `id`, as in different shadow
  roots, to their own views.

## `0.17.1`

### Security

- Read invalid SVG arcs and `hsl()` colors without blocking for seconds, or
  much longer with more data. This matters above all on servers that import SVG
  from others. Arcs with missing values are now left out, instead of splitting a
  number to fill them in.

## `0.17.0`

### Added

- Add `PathItem#offset(distance, options)`, which grows, shrinks or offsets
  paths and compound paths with miter, round or bevel corners (#371).
- Add `PathItem#outline(options)`, which turns the stroke of a path item into a
  filled path item, with its joins, caps and dashes (#371).
- Add `PathItem#dash(options)`, which cuts a stroke into its dashes as the
  canvas draws them, as a group of open paths.
- Add stroke profiles, `Path#strokeProfile`: stops along a path that change
  the width, aspect and angle of the pen that draws its stroke, see
  `StrokeProfileStop`. Not yet supported: compound paths, `strokeScaling` off,
  and `offset()`, boolean operations, `interpolate()` and SVG (#2505, #2506,
  #2507).
- Add live effects, `Item#effects`, which change what an item draws without
  changing the item, starting with `offset` and `outline`. `Effect` defines new
  ones, and `Item#previewBounds` measures what they draw.
- Add pattern colors from a `PatternDefinition`, which tiles a raster or any
  other item, for fills and strokes, also in SVG and JSON (#829).
- Add `Color#aspect` for elliptical radial gradients, and transform gradients
  exactly with their items, also when these scale unevenly or shear (#1744).
- Add `Group#buffered`, which keeps a group's drawing in a canvas until the
  group changes, for large groups that rarely do (#377).
- Add `Item#onDraw` and `Item#onDrawSelection`, which draw beneath an item or
  its selection, or replace them, also as class-level handlers such as
  `Path.onDraw`.
- Add `PathItem#arcAround(center, angle)` and `PathItem#arcTowards(to)`
  (#1052).
- Support `options` in `PathItem#simplify()`, with `tolerance` and a range of
  segments through `from` and `to`, as in `PathItem#smooth()` (#2501).
- Export and import the names and data of segments in SVG, as a
  `data-paper-segments` attribute (#2398).
- Add `Project#onActivate` and `Project#onDeactivate`, also as
  `Project.onActivate` and `Project.onDeactivate` for all projects.
- Pass the import attributes of `import … with { … }` in PaperScript on to the
  loader in `options.load` of `PaperScript.execute()`.
- Hosted projects, see `Project#host`:
  - Share symbol and pattern definitions between items, referred to by their
    keys in JSON, and let scripts create new ones.
  - Load the pixels of rasters from the host on first access.
  - Load items in full when they move into a project with another host.
  - Call `Item#onDraw` and `Item#onDrawSelection`, through `Project#draw()`.

### Changed

- Run the library in strict mode, which makes `Path#getNearestPoint()` about
  14% and `Item#hitTest()` about 6% faster. PaperScript still runs in sloppy
  mode.
- Draw items with opacity, blend modes or shadows about twice as fast (#377).
- Make `PaperScope#project` an accessor, so that PaperScript's `project`
  follows the active project, as `view` does.
- Emit `deactivate` when the active project or tool is removed.
- Write the definition of symbol items to JSON as `definition` instead of
  `symbol`, which still loads.
- Let hosted linked text that moves into a project with another host bring a
  copy of its story along (#2462, #2463).

### Fixed

- Fix boolean operations that could lose areas or whole results, at straight
  curves, near-coincident crossings, curves running back and forth along a
  line, shallow crossings and merged vertices.
- Measure curve lengths precisely near cusps, where `Curve#getLength()` and
  `Path#getPointAt()` were off by up to 6%.
- Find the nearest point on curves that cover a lot of ground between their
  samples, in `#getNearestPoint()` and the methods using it.
- Fix `PathItem#smooth()` with a negative `to` on closed paths, which threw.
- Fix `PathItem#arcTo()` with tiny arcs, which missed their end point.
- Keep the attributes of compound paths in `CompoundPath#reduce()` when a
  single child is left.
- Return `false` from `CompoundPath#simplify()` without children.
- Keep the stripes of linear gradients across them when transforming them
  unevenly (#1744).
- Export the gradients of items that keep their matrix to SVG in the
  coordinates of their elements (#2410).
- Honor the `bounds` and `matrix` options of `Item#exportSVG()`.
- Keep `Group#isolated` and `Group#buffered` in clones.
- Keep the content of rasters when setting `Raster#size`.
- Load `new Raster(source)` from a string where there is no document, as in
  workers.
- Draw the segments of selected paths again by default (#1899).
- Count the duration of `Item#tween()` from the first frame.
- PaperScript: compile `++` and `--` correctly wherever they appear, keep
  keywords apart from replaced expressions in minified code, report the right
  lines in stack traces on V8, and return an object from `compile()` for empty
  code.
- Hosted projects: leave items that moved away out of `Project#takeChanges()`,
  and turn off `View#autoUpdate` when setting `Project#host`.
- Let Angular's esbuild builder bundle Paper.js for browsers (#2035).

## `0.16.0`

### Added

- Add the `processNode` option to `#exportSVG()` and the `processItem` option
  to `#importSVG()`: callbacks that receive `{ item, node }` for each exported
  item with its SVG node and each imported SVG element with its item, and can
  return a replacement, e.g. to keep the SVG `class` attribute in `Item#data`
  (#1843).
- Let `Rectangle#scale()` take a center point to scale from, as
  `Item#scale()` does, and normalize rectangles scaled by negative amounts
  (#1352).
- Add `Segment#name` and `Segment#data`, stored in JSON but not in SVG. Named
  segments can be accessed by name through `Path#segments`, as named items
  through `Item#children` (#1459).
- Add `Style#paintOrder` and `Item#paintOrder`: `'stroke'` paints the stroke
  before the fill of paths, shapes and text, as in SVG's `paint-order`, which
  is exported and imported (#1731).
- Lay out right-to-left text in the order it reads: the pieces of the lines of
  paragraphs whose `direction` is `'rtl'` are placed, hit and exported from the
  right, path text runs from the path's end towards its start, and canvas
  measures and draws text in its paragraph's direction (#2389).
- Export layers to SVG with a `data-paper-layer` attribute, and import the
  groups that carry it as `Layer` items again, inside the imported group
  (#483).
- Add `SymbolItem#embed()`, which replaces a symbol item with a copy of its
  definition's item, transformed by the symbol item's matrix and combined with
  its opacity, visibility, blend mode and other attributes (#953).
- `Project#currentTextStyle` in hosted projects: the style new text items take
  in place of `Project#currentStyle` when the host sets one, for hosts whose
  new text has defaults of its own, such as a black fill without a stroke.
- Add `Point#values`, `Size#values` and `Rectangle#values`, which give their
  numbers as an array, as `Matrix#values` does.
- Add `options.evaluate` to `PaperScript.execute()`, for hosts whose engine
  doesn't name code from `Function()` in stack traces, such as JavaScriptCore.

### Changed

- Apply the `data-*` attributes of imported SVG elements to `Item#data` before
  calling the `processItem` callback of `#importSVG()`, so that it can extend
  the data, instead of after it, which replaced the data that it stored. Items
  that the callback returns as replacements no longer receive the data.

### Deprecated

- The undocumented `onExport(item, node, options)` and
  `onImport(node, item, options)` options of `#exportSVG()` and
  `#importSVG()`, replaced by `processNode` and `processItem`.

### Fixed

- Only call the import callback of `#importSVG()` for SVG elements, not also
  for the document of SVG strings, which received the item of its root element
  a second time.
- Leave out the item itself and its ancestors when inserting children, which
  created a cycle in the scene graph and overflowed the stack, e.g. in
  `new Group({ children: [new Layer()] })`, and return `null` from
  `Item#insertChildren()` when none of the items can be inserted (#2406).
- Keep the text path of hosted `PathText` and `AreaText` items when the host
  changes them: `Project#invalidate()` loads its new geometry into the path
  that scripts hold, which it replaced before.
- Hit-test the strokes of shapes as those of their paths, which `Shape` only
  approximated for ellipses and rounded corners, and for non-scaling strokes
  under non-uniform matrices (#2334).
- Name PaperScript's url in stack traces also without source maps, and in the
  location of its syntax errors.

## `0.15.0`

### Added

- Load text items from the host of a hosted project, see `Project#host`, with
  their stories, and the paths and settings of path and area text, and let
  hosts lay them out as their documents do, through `host.layOut()`, given
  their JSON as the script holds them, also before the host has its changes,
  or `null` for text the script didn't change, which the host has as it is.
- Add text ranges: `TextRange`, a part of a text whose style properties read
  what its letters and paragraphs share and set them, from
  `TextItem#range(start, end)`, `#runs`, `#paragraphs`, `#words`, `#letters`
  and `#lines`, which ranges have too, and `#replace(content, start, end)`, and
  `TextStory`, a text's content, runs and paragraphs, as `TextItem#story`.
- Add text linking: `TextItem#link()`, `#unlink()`, `#isLinked()`,
  `#nextTextItem`, `#previousTextItem` and `#visibleRange`, by which a story
  flows through several text items, which `TextStory#textItems` lists.
- Add `PathText`, text along a path between `startOffset` and `endOffset`, each
  letter turned to the path, which it takes as `TextItem#textPath`.
- Add `AreaText`, text inside any path as its `textPath`, holes too, in
  columns and rows, with lines breaking between words and at soft hyphens,
  `verticalAlign`, `fitHeight()`, and `lineWrap`, a paragraph property that
  balances the lines.
- Add `Item#textWrap`, by which items push aside the text of the area texts
  below them in their layer, or let it flow inside them.
- Export area text, text on paths and text with mixed styles to SVG: point text
  keeps a `<tspan>` per line, with one per run where styles are mixed, and area
  text and text on paths are placed piece by piece, as they are laid out.
- Add character style properties: `fontStyle`, `lineHeight`, `letterKerning`,
  `letterScaling`, `letterRotation`, `baselineShift`, `baselinePosition`,
  `capitals`, `underline` and `strikethrough`, and `fontVariations` and
  `features` for hosts.
- Add paragraph style properties: `justifyLast`, `startIndent`, `endIndent`,
  `firstLineIndent`, `spaceBefore`, `spaceAfter` and `direction`, the
  justifications `'start'`, `'end'` and `'justify'`, and `justifySpacing`,
  `hyphenation`, `composer` and `tabs` for hosts.
- Let `Item#strokeBounds` be selected and set, as `Item#bounds` can:
  `item.strokeBounds.selected` draws the stroke bounds and their handles,
  independently of `item.bounds.selected`, and setting them scales the item so
  its stroke bounds match, also where its stroke's extent changes with its
  proportions, as with miters (#1030).
- Import the `data-*` attributes of SVG elements into `item.data`, with their
  names camelized as in `dataset`, next to `data-paper-data` (#1227).
- Export shadows to SVG as SVG 1.1 filters, which both browsers and editors
  such as Illustrator render, except for items without width or height, and
  import them back, along with CSS `drop-shadow()` (#1003).
- Import SVG masks as clip masks, which is exact for masks of solid white
  shapes, or of opaque shapes with `mask-type="alpha"`, and warns that other
  masks are approximated (#1916).
- Add `Group#ungroup()`, which replaces a group with its children, applying its
  matrix to them, and let `Item#replaceWith()` take several items (#1026).
- Add `settings.segmentSize`, the size of the segments when drawing selections,
  next to `settings.handleSize` for their handles, which it defaults to
  (#1899).
- Add `angleInRadians` to the object literals that create points, next to
  `angle`, e.g. `new Point({ length: 10, angleInRadians: Math.PI / 2 })` (#562).
- Add `Project#hasChanges()`, which tells whether changes were logged since the
  last `Project#takeChanges()`, without taking them.
- Add dynamic `import(specifier)` to PaperScript, which resolves to the module's
  namespace through the loader in `options.load`, which may return a Promise.
- Add static `import` to PaperScript, through a loader that hosts pass as
  `options.load` to `PaperScript.execute()`, together with `export … from`. It
  needs a current Acorn as `self.acorn`.
- Add `Item.getBounds(items[, options])`, the bounds of a list of items in
  project coordinates as if they were grouped, e.g. of the selection (#2252).
- Add `ToolEvent#velocity` and `#elapsed`, the velocity of the mouse since the
  last tool event in points per second, and the time since then in seconds,
  which stay even when the system misses a mouse report.
- Add `Event#time`, the time of the event in seconds, as frame events have it,
  and `options.time` to `View#dispatchMouseEvent()` and `#dispatchKeyEvent()`.
- Add a setter to `View#bounds`, which fits the view to the given rectangle, as
  `View#fitBounds()` does.
- Let `PathItem#unite()`, `#intersect()`, `#subtract()` and `#exclude()` take
  an array of paths, which they combine in one call: unite, intersect and
  subtract in a balanced tree, exclude in one even-odd pass. Uniting 500 paths
  takes 0.22 s instead of 2.9 s chained, excluding them 0.45 s instead of
  minutes (#2094, #2303, #2304).
- Load hosted text that the host links into one story, which `host.getStory()`
  gives once for all of its items, whichever of them loads first.

### Changed

- Lay out text by the ascent and descent of its fonts: the bounds of
  `PointText` are its lines' line heights, with the leading split around their
  ascent and descent, instead of 3/4 of the first above its baseline and 1/4 of
  the last below.
- Replace `leading` by `lineHeight`, `'auto'` (1.2) or another factor of the
  font size, or a fixed length; `leading` still sets and reads a fixed line
  height in pixels. Rename `tracking` to `letterTracking`, which `tracking`
  still sets and reads.
- Make `Style#getFontStyle()` return the CSS font style, `'normal'`,
  `'italic'` or `'oblique'`, instead of the font as canvas takes it, and remove
  `Style#getTrackingStyle()`.
- Only go into the children that items show in `Item#getItems()`, and log the
  changes of children that their parent doesn't show, such as a text's path, as
  the parent's.
- Make `Item#intersects()` check whether the items overlap, also when one
  contains the other, as `Rectangle#intersects()` does, instead of only whether
  their outlines cross, and use it in `getItems({ overlapping })` for items
  whose bounds contain the rectangle (#1751).
- Use `settings.hitTolerance` for the mouse events of items, such as
  `mouseenter` and `click`, which always hit-tested with a tolerance of 0
  (#1971).
- Keep the named exports of PaperScript modules with a default export:
  `export default x` now sets `module.exports.default` instead of replacing the
  exports, and such modules are marked with `__esModule`. `import x` receives
  the default export, or the whole exports of CommonJS-style modules, and
  `import * as m` all exports, with CommonJS-style ones also as `m.default`.
  So `PaperScript.execute()` returns `{ default: x }` for `export default x`.
- Deprecate `Event#timeStamp` in milliseconds, and the `options.timeStamp` of
  `View#dispatchMouseEvent()` and `#dispatchKeyEvent()`, for the new `time`
  in seconds.
- Rename the `paper-sourced.js` build to `paper-hosted.js`, and `Project#source`
  to `Project#host`, to match `HostItem` and the host document that backs the
  items.
- Draw dashes with `setLineDash()`, which every canvas supports, and remove
  the dash emulation for canvases without it, along with the undocumented
  `paper.support.nativeDash` (#2350).
- Trace the results of boolean operations through a planar graph of the
  operands' curves, which each operation builds within one geometric
  tolerance: intersections within it merge into one vertex, curves that pass
  within it of a vertex are cut there, and coincident curves become one edge.
  Results are correct to within about five times that tolerance, under a
  thousandth of a unit on a drawing of 1,000 units, and stable under tiny
  moves of the operands. They can differ from before in where their contours
  start and how they are divided, but not in their areas. Holes come out
  oriented opposite to their outlines, and islands like outlines (#2292).
- `PathItem#resolveCrossings()` returns the filled outline of a path, without
  the inner loops that its fill rule covers (#2292).
- Make boolean operations faster than in 0.14.0 on all inputs measured, from
  about 15% on small operations up to 5.7× on large polygons (#2293, #2296,
  #2297, #2299, #2300, #2301, #2302, #2305).
- Draw the CSS blend modes as `'normal'` in old browsers whose canvas doesn't
  support them, such as Internet Explorer and the old Edge, instead of
  emulating them pixel by pixel. Paper.js's own modes, such as `'add'`, are
  still emulated (#2350).
- Remove the undocumented statics `Curve.getBounds(values)`, a leftover of
  old intersection code, and `Curve.getCurveLineIntersections()`, which
  nothing in the library calls.
- Drop the code for browsers without current DOM APIs, which only old IE, Edge
  and WebKit needed: MS pointer events, `srcElement`, `toElement`,
  `keyIdentifier`, `backingStorePixelRatio`, and the exception of
  `getBoundingClientRect()` for nodes outside the DOM (#2350).

### Fixed

- Hit-test strokes with `'miter'` and `'bevel'` joins next to smooth segments,
  which are joined round, as the stroke bounds already treat them (#2342).
- Update `Item#strokeBounds` after changing the stroke of items without a
  parent, such as shapes, texts, symbol items and groups, which kept the old
  stroke bounds (#2343).
- Fix `Path#handleBounds` of empty paths, which were infinite: they are an
  empty rectangle, as their `bounds` (#2345).
- Import the paragraphs of text items after their content, also from JSON that
  lists them first, as JSON written by other tools may.
- Keep gradients in the runs of text items through `#exportJSON()` and
  `#importJSON()`, and round their style values and those of their paragraphs
  to the `precision` of the export (#2348).
- Keep what scripts write to hosted items before they load, such as their
  `pivot` or an area text's `columns`, which loading replaced.
- Fix the stroke bounds of non-scaling strokes under non-uniform matrices,
  whose miters, bevels and square caps followed the untransformed angles.
- Fix `Item#strokeBounds` after scaling items that apply their matrix, such
  as paths and groups, when they were read before: the cached stroke bounds
  were scaled along, including the width of the stroke, which doesn't scale.
- Fix SVG export of `opacity` and `blendMode`, which aren't inherited, so
  children with the same values as their group lost them, and the defaults
  were written where the group differed.
- Fix the shadows of items that are both filled and stroked, which only cast
  the shadow of their fill, partly covered by the stroke (#892).
- Fix the shadows of text items, which only text with both a fill and a
  stroke drew (#2347).
- Fix the points at offsets of `PathFlattener` on straight curves, such as
  lines without handles, whose curve-time doesn't follow their length, which
  placed them off everywhere but at the ends.
- Fix SVG import of `<use>` elements, which now pass their styles and those of
  their parents on to the referenced element, as in SVG, instead of the styles
  of the place where it is defined, and skip circular references (#2090).
- Divide the operands of boolean operations at all their intersections, also
  where they only touch, which makes the results of near-coincident geometry
  more stable, and ends the endless loop of #1849.
- Fix `Curve#getTimeOf()` for points near the ends of straight curves, which it
  solved to times far from the ends, as it only tested the ends exactly.
- Fix boolean operations that backtracked while tracing their result, which could
  give a curve of it the handle of a dead end and make it bulge.
- Measure text in views without a canvas of their own, such as in workers, with a
  canvas from `CanvasProvider`, e.g. an `OffscreenCanvas`, so `PointText` has
  bounds there too.
- Fix PaperScript's exported variable declarations without semicolons, such as
  `export const a = 1`, which compiled to invalid code.
- Fix `Curve#classify()` reporting points of inflection, cusps and loops at the
  very ends of curves, which made boolean operations miss crossings at those
  vertices (#1879, #1387).
- Fix PaperScript's compound assignments of properties, such as
  `array[index()] += 1`, which evaluated their object and key twice.
- Fix PaperScript with a current Acorn provided as `self.acorn`, which parses
  all current syntax now, and its exports: of functions and classes, of renamed
  names (`export { a as b }`), of several declarations in a row, and of
  variables, which stay usable in the script itself.
- Fix intersections of curves and lines at the curves' ends, which were lost
  when the curve touched the line there, e.g. at a zero-length handle (#1848).
- Fix the orientation of the results of `PathItem#exclude()` and
  `#subtract()`, whose parts of the second path kept its reversed orientation,
  giving them negative areas (#2064).
- Fix `PathItem#interiorPoint` returning points on the path itself, such as a
  vertex shared with another path, which made boolean operations of paths that
  only touch keep or drop the wrong parts (#1837, #1979).
- Fix intersections and boolean operations of curves and paths that only touch,
  at coordinates beyond 16384, where the tolerance of their bounds checks got
  lost in floating point (#1940, #1882).
- Fix boolean operations on open paths that end where they start, which lost
  the curve between their ends (#1929, #1973, #1989, #2018).
- Fix boolean operations with `{ trace: false }` on closed paths, which could
  keep or drop the wrong parts depending on where the path started, and on
  compound paths, which threw an error (#1540, #1541, #1746, #1998, #2046).
- Document `Item#fullySelected`, which all items have, not only paths (#1687).
- Type options objects from their documented options, such as those of
  `Item#hitTest()`, `#exportSVG()` and `#rasterize()`, so misspelled options are
  errors in TypeScript (#1666).
- Type the setters of point, size, rectangle and color properties with the
  values they accept, such as `item.position = [10, 20]` and
  `item.fillColor = 'red'`. The typings now need TypeScript 4.3 (#1665).
- Handle the mouse events of `View#dispatchMouseEvent()` also outside the
  view's bounds, since the host decides which events belong to its drawing
  surface.
- Fix boolean operations on paths that touch or overlap along their edges,
  run close to each other, or cross near their vertices, which lost or added
  parts of their results (#1285, #1362, #1867, #1917, #1943, #1961, #2002,
  #2036, #2096, #2099).
- Fix `PathItem#resolveCrossings()` on paths with both overlaps and crossings,
  which lost parts of their outlines (#2290).
- Fix `Curve.getTimeOf()` at coordinates beyond about 2e8, where it didn't
  recognize points on the curve (#2291).
- Hit-test non-scaling strokes under non-uniform matrices where they're drawn,
  also next to corners, joins and caps, and with skewed or rotated matrices
  (#2334).
- Fix `Curve#strokeBounds` of curves without a path, which threw: without a
  path, there is no stroke, so they are the curve's bounds (#2344).
- Give `View#dispatchKeyEvent()` the characters of space, enter and tab, as the
  DOM's key events have them, instead of empty ones (#2346).
- Fix `paper.support.nativeBlendModes`, which listed the blend modes canvas
  accepted as `170` instead of `true`, and only knew the CSS blend modes where
  a canvas was available when Paper.js loaded. It lists the canvas composite
  modes and the CSS blend modes as native, and Paper.js's own modes as not,
  without testing canvas (#2349).
- Hit-test strokes at segments where the curves meet in the same direction,
  such as where a line runs into a curve, whatever the join, also across
  curves without length, as in rectangles rounded to half their height.
- Calculate `Curve#getTimesWithTangent()`, `#length` and `Curve.getPeaks()`
  precisely also far from the origin, from the curve's polynomial
  coefficients, which take the differences of the points first.

## `0.14.0`

### Added

- Add `options.handlers` to `PaperScript.execute()`, to export further global
  handlers next to `onFrame`, `onResize` and the tool's, for hosts that call
  them themselves, such as Scriptographer's `onStop`.
- Add `Tool#eventInterval`, as Scriptographer had it, to fire `onMouseDrag` again
  at an interval while the mouse button is held, also when the mouse doesn't
  move.
- Add `Project#scope`, `View#scope`, `Item#scope` and `Tool#scope`, to get from
  each of them to its `PaperScope` (#1634).
- Add `Group#isolated`, to draw a group or layer through a temporary canvas, so
  that the blend modes of its children, such as `'destination-out'`, only apply
  within it, like CSS's `isolation: isolate` (#474).
- Add `View#dispatchMouseEvent()` and `View#dispatchKeyEvent()`, to feed mouse
  and key events from hosts without a DOM, such as workers, through the same
  handling as the DOM's events, for tools, items and views.
- Add `settings.scaleStrokes`, to scale the stroke widths of paths and
  compound paths along with their content when matrices are applied (#2098,
  #1514).
- Add the `paper-sourced.js` build, in which a project's items can be backed
  by a host document through `Project#source`: items are created as light
  shells from the host's records, and load their content and children from
  the host on first access, so a script costs what it touches. Includes
  `HostItem`, for the host's own kinds of nodes (#2203).
- Add `Project#trackChanges` and `Project#takeChanges()`, to let hosts that
  keep their own document update only the items that changed, and export
  `ChangeFlag` (#2202).

### Changed

- `Path.RegularPolygon()` follows Illustrator: it stands on a flat bottom edge
  for any number of sides, and its segments run counterclockwise from its top
  vertex, or with an even number of sides, from the right end of its top edge.
  This changes the segment order of all regular polygons, and turns those with
  a multiple of 6 sides onto an edge (#1787).
- Hit-test transparent fills, as in SVG: only items without a fill color are
  not hit through their fill (#1157).
- `paper.install()` keeps what the target scope has already, such as the
  native `Event`, `MouseEvent` and `Symbol`, and PaperScript doesn't shadow
  existing globals with Paper.js's classes of the same name either (#1832,
  #1652).
- `Item#importJSON()` into an existing item resets the fields that the JSON
  leaves out, so the item ends up the same as a newly imported one, with its
  place in the scene graph and its event handlers kept (#1425, #1324).
- Canvases without `resize` get their CSS size from the view on every screen,
  not only at pixel ratios other than 1, where the page's CSS won (#2088).
- `#hitTestAll()` reports every segment and handle of a path within the
  tolerance, closest first, followed by its stroke or fill hit, instead of only
  the first hit per path (#1294).

### Fixed

- Create the tool in PaperScript for all of its global handlers, also for
  scripts that only define `onActivate()` or `onDeactivate()`, and document
  `Tool#onActivate` and `Tool#onDeactivate`.
- Keep `Key.modifiers` in sync with the flags of mouse events, so modifier keys
  pressed or released while the page didn't have the focus don't stay wrong
  (#1140).
- Keep Paper.js's own blend modes, which CSS doesn't have, such as
  `'destination-out'`, through SVG export and import, in a
  `data-paper-blend-mode` attribute (#1296).
- Throw a clear error when creating an item without a project, instead of a
  null access deep inside the constructor (#1889).
- Free the pixels of temporary canvases when they're released, which their pool
  kept allocated at their largest size for the life of the page.
- Keep the size of rasters in JSON, so imported rasters have their size and
  bounds before their image has loaded, or if it fails to load (#1598).
- Fix the frame timer of workers and Node.js running forever after any script,
  which kept hosts from seeing scripts end.
- Fix touch scrolling over empty parts of a canvas whose items have mouse
  handlers (#1930).
- Fix mouse events reaching items and views through elements that cover the
  canvas, such as menus. Drags still reach beyond them (#992).
- Fix the points of `#hitTestAll()` results of items inside transformed
  groups, which were in the items' own coordinates.
- Support `strokeScaling: false` on text, exactly for uniform scaling (#1703).
- Fix the view size of canvases inside elements with CSS transforms, which
  only scale the canvas on screen.
- Fix italic and oblique font weights in SVG export and import, which SVG
  keeps in `font-style` (#937).
- Fix `onFrame` in web workers, where views have no element (#2200).
- Fix `PaperScope#execute()` in web workers (#2201).

## `0.13.0`

### Added

- Add a `force` parameter to `View#update()`, to redraw the view even when
  nothing changed, e.g. after a web font has loaded (#1913).
- Add `View#fitBounds(rectangle[, fit])`, to fit a rectangle into the view.
  `fit` takes the values of CSS's `object-fit`: `'contain'` and `'cover'`
  (#1688).
- Add the `reuseImages` option to `#exportSVG()`, to export images shown by
  several rasters only once, and place them with `<use>` elements (#1993).
- Add `tracking` to the text styles: the space added after each character, in
  thousandths of an em, as in Adobe Illustrator and InDesign. `#exportSVG()` and
  `#importSVG()` write and read it as `letter-spacing` (#2066).
- Add `easeInSine`, `easeOutSine`, `easeInOutSine`, `easeInExpo`, `easeOutExpo`,
  `easeInOutExpo`, `easeInCirc`, `easeOutCirc` and `easeInOutCirc` to `Tween`
  (#1855).
- Add the `idPrefix` option to `#exportSVG()`, prepended to the generated ids of
  definitions, so that separately exported SVGs can be placed in one document
  (#1709).
- Add the `crossOrigin` option to `#importSVG()`, passed on to the rasters of
  `<image>` elements, so that canvases drawing them aren't tainted (#1094).
- Add `View#project` (#1634).
- Add `Point#clamp(min, max)`, e.g. to keep a point inside a rectangle with
  `point.clamp(rect.topLeft, rect.bottomRight)`.
- Use `OffscreenCanvas` in web-workers, so `Item#rasterize()`,
  `new Raster(size)`, items with opacity or blend modes, and CSS color names,
  which resolved to black, work there. `Raster#toDataURL()` remains unsupported
  in web-workers (#1643).

### Changed

- Time double-clicks from mousedown to mousedown and only within 3 pixels, as
  native `dblclick` events do, and don't take a third click for another
  double-click (#1451).
- Make `Rectangle#left`, `#right`, `#top` and `#bottom` move only their own
  side, as documented, and the corner points only their two sides, keeping the
  opposite ones where they are. They used to move the whole rectangle, unless
  another side was set before. This also applies to `Item#bounds`: setting a
  side or corner of an item's bounds now stretches the item. To move items,
  set `bounds.point`, `bounds.center`, `bounds.x` or `bounds.y` (#2024, #1147).
- Hit-test groups wherever one of their children is hit, as in Illustrator, so
  `hitTestAll()` always returns the groups above the hit items, and
  `hitTest(point, { class: Group })` finds the group under a point. Groups were
  only hit when all their children shared a fill (#2069).
- Let inline `style` declarations override presentation attributes in
  `#importSVG()`, as in CSS and browsers: `<rect fill="blue" style="fill: red">`
  now imports red (#1962).
- Keep the pixels of images in `#importSVG()` and scale them to their size in
  the SVG, instead of resampling them to that size, which made them blurry.
  `Raster#size` is now the image's own size, and images without a size are
  shown at it, as in browsers (#1963).
- Let `Item#clone()`, the boolean operations, `Item#rasterize()`,
  `Path#toShape()` and `Shape#toPath()` follow `settings.insertItems` when no
  `insert` option is passed, instead of always inserting their results. An
  options object without `insert` also inserts the clone by default now, as
  documented, e.g. `clone({ deep: false })` (#1721).
- Use jsdom's own `XMLSerializer` for `#exportSVG()` on Node.js, instead of a
  shim that returned HTML, so the output is valid XML with escaped attribute
  values, as in browsers. Empty elements are now self-closing (#1922).
- `Item#fitBounds(rectangle[, fit])` takes the values of CSS's `object-fit` as
  `fit`: `'contain'`, `'cover'` and `'fill'`, which stretches the item to the
  rectangle.
- Scale and align images in `#importSVG()` as their `preserveAspectRatio`
  describes, fitting them into their box uniformly and centered by default, as
  browsers do, instead of stretching them. `slice` is treated as `meet` (#1129).
- Let `Path#removeSegments(from, to)` wrap around on closed paths when `from` is
  larger than `to`, instead of removing nothing (#1881).
- Read the `href` of `<image>` elements in `#importSVG()` always as a URL, no
  longer as the id of a DOM element first.

### Deprecated

- The boolean `fill` parameter of `Item#fitBounds()`: use `'cover'` instead of
  `true`.

### Removed

- Remove the workaround for wrong `mouseout` coordinates in old versions of
  Chrome on Windows (#1811).
- Remove the CLA from the contribution guidelines, as it no longer exists
  (#2071).

### Fixed

- Fix `require('paper')` in the Node.js REPL (#2019, #1792).
- Fix loading PaperScript in bundles that leave the top-level `this` undefined,
  as in ES modules (#1480).
- Prevent source-map-loader from warning about the source map string in
  PaperScript (#1991).
- Fix replacing style colors that were set as strings, which threw in strict
  mode (#2049).
- Fix SVG path data with arc flags that aren't separated from the numbers
  after them, as SVGO writes them (#1808, #1885).
- Fix `#importSVG()` of gradients, fills, clip paths and `<use>` elements that
  reference definitions appearing later in the document (#1146, #1884, #1978).
- Fix `#importSVG()` of elements with numeric ids (#1754).
- Fix `#importSVG()` of rounded rectangles with only `rx` or `ry` (#1863).
- Fix `#exportSVG()` writing `fill-rule="none"`, `font-family="none"` etc. on
  groups with differently styled children (#1732).
- Fix `Curve#handleBounds`, which threw, to only include the curve's own
  points (#1992).
- Fix `Curve#getTimesWithTangent()` for curves without a cubic component,
  such as quadratic curves (#1870).
- Fix `Shape` JSON import with `type` after `radius` (#1820).
- Fix boolean operations with `trace: false` or `stroke: true` ignoring
  `options.insert` (#2028).
- Fix gradients drawn with `strokeScaling: false` (#1821, #1822).
- Fix the selection of items in symbol definitions being drawn (#1577).
- Fix `View#zoom` of mirrored views, which was 0 (#1411).
- Fix item mouse handlers that stopped working after removing items whose
  parent was already removed, or after moving items to another project
  (#2079, #1791).
- Fix key events with Control, Alt and Meta in Firefox and other browsers that
  fire no `keypress` for them (#1997, #1871).
- Fix the space key staying down after Option + Space on macOS.
- Fix key events not reaching a view that became visible after the focused one
  was hidden (#1953).
- Load in DOMs whose canvas has no 2D context, as jsdom without canvas in jest,
  and run there as in workers (#1805).
- Keep the original error as `cause` when jsdom or canvas fail to load on
  Node.js (#1759).
- Fix `#getItems()` and `#getItem()` with a match function or without options
  to search recursively, as documented, instead of matching only the top-level
  items.
- Fix `#importSVG()` of transforms and styles on `<use>` elements that
  reference groups (#978).
- Fix the `project` and `parent` options of the `Path.*` constructors. With
  `insert: false`, they no longer insert into the parent, as `new Path()`
  doesn't either (#2012).
- Fix the bounds of transformed circle and ellipse shapes (#1826).
- Fix `PointText#strokeBounds` to include the stroke, which got cut off when
  drawn with opacity (#1322).
- Fix the `Item#bounds` setter on items with zero width or height, which made
  their matrix non-invertible (#1794).
- Fix `#getItems()` with `overlapping`, which never matched shapes, rasters and
  texts, as their matrix was applied twice (#1300).
- Fix the bounds of items whose matrix cancels out the matrix of their parent
  (#1457).
- Fix the source URL and source map of PaperScript loaded from script tags,
  which were lost (#1753).
- Fix stroke hit-tests at the ends of paths with butt caps, which missed even
  the end points (#1460).
- Fix `Path#splitAt()` with locations that aren't on the path, which split
  the path at its start instead of returning `null`.
- Fix clipping with groups that are clipped themselves, as imported SVG with a
  `viewBox` is, which clipped with their own clip mask too (#1618).
- Fix `Item#hitTest()` and `#hitTestAll()` on items inside transformed
  groups, which took the point in their parent's coordinates instead of the
  documented global ones (#1803).
- Ignore `View#zoom` values that aren't positive numbers, which left the
  view's matrix without an inverse, so that `View#bounds` threw (#1433).
- Fix the hit-test tolerance of items inside transformed groups and of symbol
  items, which their transformations scaled. It is now in project
  coordinates, as documented (#1278).
- Limit the temporary canvases of items with opacity or blend modes to the
  visible area, so large groups no longer disappear or make zooming slow
  (#1644, #1920, #1925, #2001, #2029).
- Support SVG 2's plain `href` attribute in `#importSVG()`, besides
  `xlink:href`, for `<use>`, `<image>` and gradient links.
- Fix `#exportSVG()` of groups used as clip masks, which were exported as
  groups inside `<clipPath>`, where only shapes are allowed, so browsers
  clipped everything away (#1445, #1590).
- Keep the lines of multi-line text in `#exportSVG()` and `#importSVG()`, as
  `<tspan>` elements at their own baselines (#988).
- Fix shadows being cut off on items with a fill, a stroke and an opacity,
  which are drawn through a temporary canvas (#1628).
- Fix `#importSVG()` of `<use>` elements that place images, which weren't
  positioned and sized, as their rasters were cloned before the image loaded.
- Fix `Item#fitBounds()` and `View#fitBounds()` with empty rectangles or
  items: empty sides no longer collapse items, produce `NaN` coordinates with
  `'cover'`, or make the view throw; they are left out of the scaling.
- Fix `#importSVG()` of lengths in `in`, `cm`, `mm`, `pt` and `pc`, which were
  read as pixels (#1919).
- Fix `#importSVG()` of percentages inside nested `<svg>` elements, which
  referred to the size of the root instead of the nearest `<svg>` (#1404).
- Fix `#importSVG()` on Node.js of shapes without a fill, which were imported
  without one instead of black, as in browsers (#1229).
- Fix the quadratic time of `#exportSVG()` for groups with many children
  (#1353).
- Implement the documented `'pin-light'` blend mode, which drew nothing (#1527).
- Fix clip masks of items with a matrix and an opacity or blend mode, which
  clipped in the wrong place (#1594).
- Fix rasters and point texts used as clip masks, which clipped with the path
  drawn before them. They now clip with their rectangle and bounds (#1845).
- Fix the stroke bounds of sheared, mirrored and non-uniformly scaled paths with
  `applyMatrix: false`. The miter limit is now checked in the path's own
  coordinates, as canvas does (#2065).
- Fix symbol items overwriting the `globalMatrix` of their definition's item,
  which affected its stroke bounds and selection (#1684).
- Fix the view size of canvases with padding or border, which grew with each
  setup of a project for them (#1160, #2033).
- Fix setting `View#rotation` on mirrored views, which rotated the other way,
  and on non-uniformly scaled views, which got skewed (#1893).
- Fix touches outside of the view taking over its drag (#1875).
- Fix hit-tests of point texts ignoring the tolerance (#632).
- Fix removed selected items being kept by their project, which leaked memory
  (#1856).
- Fix the line width of selections, which used whatever line width the view's
  context was left with.
- Fix hit-tests of symbol items with `class`, `type` and `match` filters, which
  were applied to the definition's items instead (#1774).
- Leave `workspaces` and `resolutions` out of the published `package.json`,
  which made Yarn warn when installing paper (#1921).
- Fix stale `Item#globalMatrix` and `#localToGlobal()` results of items whose
  sibling was asked first after their parent was transformed, and of items
  moved to another parent or removed (#1750).
- Fix the points of mouse and touch events on canvases with padding or border,
  with a CSS size that differs from the view size, or under CSS transforms that
  scale them, which were offset or scaled (#549, #1729).
- Fix the sign of `Line#getSignedDistance()` for lines whose direction has
  two negative coordinates (#1880).
- Fix outdated bounds of nested groups after changes to items two or more
  levels down, and of groups containing placed symbols after changes to the
  symbol definition (#940).
- Docs: Mark the `path` argument of `PathItem#getIntersections()` as optional.
- Docs: Add `View#onKeyDown`, `View#onKeyUp`, `Point#negate()`,
  `Size#negate()`, `PaperScope#createCanvas()`, `#clear()` and `#remove()`.
- Docs: Correct the defaults of the hit-test options, the results of the math
  operator examples, `Raster#source` and `Item#guide`, and document
  `Path#reduce()`'s `simplify` option, nullable location getters, optional
  arguments, `ToolEvent#tool`, which items have children, how group styles,
  `getItems()` ordering, `Rectangle#selected` and `Tool#onMouseMove` work, and
  the `resize` canvas attribute (#2078, #2092, #2030, #1928, #1947, #1907,
  #1900, #2115, #1645, #1697, #1747, #1507, #604, #1330, #662).
- Docs: Add examples to the boolean path operations (#1007).
- Docs: Document that `new Path(pathData)` holds a single sub-path (#2057).
- Docs: Document that styles set on symbol items, or inherited by imported
  `<use>` elements, don't reach the symbol definition's items (#1329).
- Docs: Document using Paper.js with a bundler in the README (#1695).
- Docs: Move the documentation of `<symbol>` and `<use>` from
  `Project#importJSON()` to `Project#importSVG()`.

## `0.12.20`

### Fixed

- Keep the native `Symbol` in `PaperScope#install()`, which replaced it with
  the deprecated `paper.Symbol` alias of `SymbolDefinition`. `paper.Symbol`
  itself still works.
- Support jsdom 20 and newer in Node.js: find jsdom's internals where jsdom 28
  moved them, and run in worker mode without the canvas module again, which
  failed to load before.

### Changed

- Update `paper-jsdom` to jsdom 28, and `paper-jsdom-canvas` to jsdom 28 and
  canvas 3, which install on current Node.js versions. Both now require
  Node.js 20.19, 22.12 or 24 and newer.

## `0.12.19`

### Security

- Fix XSS in `#importSVG()`: imported SVG is now attached to a sandboxed iframe
  instead of the page while its styles are computed, so it can't run scripts or
  load resources (#2100).

### Changed

- `#importSVG()` is no longer affected by the page's style sheets. Style sheets
  inside the imported SVG still apply.

### Fixed

- Restore `settings.applyMatrix` and `settings.insertItems` when `#importSVG()`
  fails.
- Fix `new Path.Rectangle(rectangle, radius)`, `new Shape.Rectangle(rectangle,
  radius)` and `Item#fitBounds(rectangle, fill)` when the rectangle is given as
  an array or object literal.
- Fix `new Raster(source, position)` ignoring the position.
- Fix `new Path.Arc()` handling of `insert`: `{ insert: false }` shadowed
  `Path#insert()`, and `{ insert: true }` was ignored.
- Fix tweening of points, colors and relative values in `paper-core`, which
  relied on PaperScript.
- Fix setting `ToolEvent#count`, which had no effect.
- Fix `new Shape({ type: 'circle', radius })` without a size, which threw.
- Fix `View#getPixelSize()` returning `NaN` for views without an element, as in
  web workers, which broke `leading` for font sizes in units other than pixels.
- Only publish the intended files to npm, removing an accidental copy of the
  whole distribution from the package (12.3 MB → 6.2 MB unpacked).

## `0.12.18`

### Fixed

- Fix transformation in SvgImport (#1926).

### Added

- Implement `options.reduceAttributes` option for SVG export (#1895).
- Add setter for item.index (#1908).

## `0.12.17`

- Properly warning in Chrome Console by providing `{ willReadFrequently: true }`
  canvas context option where needed (#2008).

## `0.12.16`

### Fixed

- Fix `Item#rasterize()` bounds cache when reusing raster.
- Fix new warning in Chrome Console by providing `{ willReadFrequently: true }`
  canvas context option where needed (#1999, #2000, #2003).
- Fix `Path.*` constructor properties handling when passing `{ insert: true }`

### Changed

- Rename `Raster#setImageData()` to `#putImageData()`.
- Change `Raster#setImageData()` to also respect image size.
- Add separate `Numerical.ANGULAR_EPSILON` for `Path#arcTo()`

## `0.12.15`

### Fixed

- Fix NPM installation problem with `husky` introduced in `v0.12.13`

## `0.12.13`

### Fixed

- Fix faulty positioning regression in `Item#rasterize()` (#1905).

## `0.12.12`

### Fixed

- Fix installation problems on Windows by switching from NPM to Yarn for development (#1833).

### Changed

- Change `Item#raster({ resolution, insert })` to receive options object, while remaining backward compatible.
- Change `Raster#smoothing` to support the values `'low'`, `'medium'`, `'high'`
  and `'off'`. Setting to a boolean value is still supported, translating `false` →
  `'off'` and `true` → `'low'`.

### Added

- Allow reusing of raster items in `Item#rasterize({ raster })`: By providing an existing raster in `options.raster`, the raster and maybe even its underlying canvas can be reused, as long as the rasterized size doesn't change between rasterizations. This allows for big performance improvements.

## `0.12.11`

### Fixed

- Fix installation through Yarn (#1831).

## `0.12.9`

### Added

- Export `CanvasProvider` to allow experimenting with
  https://www.npmjs.com/package/canvaskit-wasm on Node.js

### Fixed

- Fix `Path.strokeBounds` that was incorrect for certain paths (#1824).
- Fix Gulp 3 issues to be able to run Travis CI tests on Node.js 10, 12, 13 and
  14.

## `0.12.8`

### Fixed

- TypeScript: Fix returned instance type (#1796).
- Fix `Path#strokeBounds` for open paths (#1817).
- Fix animation progress handling in `Tween.update()`.
- Fix setting `Item#scaling` to a new value after it was set to zero (#1816).
- SVG Import: Fully support SVG strings with leading line-breaks (#1813).
- Docs: Improve `Raster#initialize(object)` documentation (#1815, #1782).
- Docs: Fix `Item#getItem(options)` documentation.

## `0.12.7`

### Fixed

- PaperScript: Actually make `options.paperFeatures.moduleExports` work
  independently from `options.paperFeatures.operatorOverloading`.

## `0.12.6`

### Added

- PaperScript: Add option `options.paperFeatures.moduleExports` to control
  module exports conversion.

## `0.12.5`

### Added

- PaperScript: Add option `options.paperFeatures.operatorOverloading` to control
  operator overloading.

### Fixed

- Fix `new Raster(HTMLCanvasElement)` constructor (#1745).
- Handle `CurveLocation` on paths with only one segment.
- Fix recently introduced error in `CompoundPath.compare()` (#1769).
- Clamp opacity values to [0, 1] (#1814).
- Support closed `Path` items with blend mode and no segments (#1763).
- Fix error in `getCrossingSegments()` (#1773).
- SVG Import: Support SVG strings with leading line-breaks (#1813).
- Docs: Improve documentation for `Raster#drawImage(CanvasImageSource)` (#1784).

### Changed

- Use `'paper-'` prefix in generated view ids.

## `0.12.4`

### Added

- Allow paper core import in TypeScript (#1713).
- Boolean: Improve performance from `O(n^2)` to nearly `O(n)` by the use of the
  sweep and prune algorithm (#1737).
- Docs: Add support for nullable values.

### Fixed

- Fix `PathItem#getCrossing()` to not return overlaps (#1409).
- Fix regression in `Curve.getIntersections()` (#1638).
- Fix edge cases in `CurveLocation.isCrossing()` (#1419, #1263).
- Fix `SymbolItem#hitTestAll()` to return only one match per symbol item
  (#1680).
- Fix handling of negative `Shape` sizes (#1733).
- Fix parsing of RGB `Color` strings with percentages (#1736).
- Fix `Shape` bounds when passing position in constructor (#1686).
- Prevent nested group matrix from reset when transforming parent (#1711).
- Boolean: Fix edge cases in overlap detection (#1262).
- Boolean: Add check for paths with only one segment (#1351).
- Boolean: Correctly handle open filled paths (#1647).
- Boolean: Avoid winding number edge cases (#1619).
- Docs: Fix some documentation return types (#1679).

## `0.12.3`

### Added

- Add documentation for `Item#internalBounds`.

### Fixed

- Fix regression in `Color` change propagation (#1672, #1674).
- SVG Export: Fix viewport size of exported `Symbol` (#1668).
- Handle non-invertible matrices in `Item#contains()` (#1651).
- Improve documentation for `Item#clipMask` (#1673).
- Improve TypeScript definitions (#1659, #1663, #1664, #1667).

## `0.12.2`

### Fixed

- Fix drawing with compound-paths as clip-items (#1361).
- Fix drawing of path selection with small handle size (#1327).
- Do not ignore `Group#clipItem.matrix` in `Group#internalBounds` (#1427).
- Correctly calculate bounds with nested empty items (#1467).
- Fix color change propagation on groups (#1152).
- Fix `Path#arcTo()` where `from` and `to` points are equal (#1613).
- Improve `new Raster(size[, position])` constructor (#1621).
- SVG Export: Fix error when `Item#matrix` is not invertible (#1580).
- SVG Export: Include missing viewBox attribute (#1576).
- SVG Import: Use correct default values for gradients (#1632, #1660).
- SVG Import: Add basic `<switch/>` support (#1597).
- JSON Import: Prevent `Item#insert()` method from being overridden (#1392).
- PaperScript: Fix issues with increment/decrement operators (#1450, #1611).

## `0.12.1`

### Added

- Add TypeScript definition, automatically generated from JSDoc comments
  (#1612).
- Support `new Raster(size[, position])` constructor.
- Expose `Raster#context` accessor.
- Implement `Raster#clear()` method to clear associated canvas context.
- Node.js: Add support for Node.js v11 and v12.

### Fixed

- Fix parsing of CSS colors with spaces in parentheses (#1629).
- Improve `Color.random()` documentation.
- Fix `Tween#then()` documentation.

### Removed

- Node.js: Remove support for Node.js v6.

## `0.12.0`

### News

Another release, another new member on the team: Please welcome
[@arnoson](https://github.com/arnoson), who has worked hard on the all new
animation support, exposed through the `Tween` class and its various methods on
the `Item` class, see below for details:

### Added

- Add new `Tween` class and related methods on `Item`, to animate and
  interpolate their various properties, including colors, sub-properties, etc.:
  `Item#tween(from, to, options)`, `Item#tween(to, options)`,
  `Item#tween(options)`, `Item#tweenFrom(from, options)`,
  `Item#tweenTo(to, options)`

### Fixed

- Only draw Raster if image is not empty (#1320).
- Emit mousedrag events on correct items when covered by other items (#1465).
- Fix drawing issues of bounds and position with `Group#selectedColor` (#1571).
- Fix `Item.once()` to actually only emit event once.
- Various documentation fixes and improvements (#1399).

## `0.11.8`

### News

This is the first release in quite a while, and it was made possible thanks to
two new people on the team:

A warm welcome to [@sasensi](https://github.com/sasensi) and
[@sapics](https://github.com/sapics), the two new and very active maintainers /
contributors! :tada:

Their efforts mean that many issues are finally getting proper attention and
solid fixes, as we are paving the way for the upcoming release of `1.0.0`. Here
the fixes and additions from the past two weeks:

### Fixed

- Prevent `paper` object from polluting the global scope (#1544).
- Make sure `Path#arcTo()` always passes through the provide through point
  (#1477).
- Draw shadows on `Raster` images (#1437).
- Fix boolean operation edge case (#1506, #1513, #1515).
- Handle closed paths with only one segment in `Path#flatten()` (#1338).
- Remove memory leak on gradient colors (#1499).
- Support alpha channel in CSS colors (#1468, #1539, #1565).
- Improve color CSS string parsing and documentation.
- Improve caching of item positions (#1503).
- Always draw selected position in global coordinates system (#1545).
- Prevent empty `Symbol` items from causing issues with transformations (#1561).
- Better detect when a cached global matrix is not valid anymore (#1448).
- Correctly draw selected position when item is in a group with matrix not
  applied (#1535).
- Improve handling of huge amounts of segments in paths (#1493).
- Do not trigger error messages about passive event listeners on Chrome (#1501).
- Fix errors with event listeners on mobile (#1533).
- Prevent first mouse drag event from being emitted twice (#1553).
- Support optional arguments in translate and rotate statements in SVG Import
  (#1487).
- Make sure SVG import always applies imported attributes (#1416).
- Correctly handle `Raster` images positions in SVG import (#1328).
- Improve documentation for `Shape#toPath()` (#1374).
- Improve documentation of hit test coordinate system (#1430).
- Add documentation for `Item#locked` (#1436).
- Support Webpack bundling in Node.js server (#1482).
- Travis CI: Get unit tests to run correctly again.
- Travis CI: Remove Node 4 and add Node 9.

### Added

- `Curve#getTimesWithTangent()` and `Path#getOffsetsWithTangent()` as a way to
  get the curve-times / offsets where the path is tangential to a given vector.
- `Raster#smoothing` to control if pixels should be blurred or repeated when a
  raster is scaled up (#1521).
- Allow `PaperScript`to export from executed code, supporting `export default`,
  named exports, as well as `module.exports`.

## `0.11.5`

### Fixed

- Fix `Curve#isSelected()` to correctly reflect the state of `#handle1` (#1378).
- Key Events: Fix auto-filling issue on Chrome (#1358, #1365).
- Boolean: Check that overlaps are on the right path (#1321).
- Boolean: Add better filtering for invalid segments (#1385).

### Added

- Node.js: Add JPEG support to exportFrames() (#1166).

## `0.11.4`

### Changed

- Node.js: Add support for v8, and keep testing v4, v6, v7 in Travis CI.

## `0.11.3`

### Fixed

- Mouse Events: Fix item-based `doubleclick` events (#1316).
- Overhaul the caching of bounds and matrix decomposition, improving reliability
  of `Item#rotation` and `#scaling` and fixing situations caused by wrongly
  caching `Item#position` and `#bounds` values.
- Prevent consumed properties in object literal constructors from being set on
  the instance.

### Changed

- Make all functions and accessors enumerable on all Paper.js classes.

## `0.11.2`

### Fixed

- PaperScript: Fix a parsing error in math operations without white-space
  (#1314).

## `0.11.1`

### Fixed

- Bring back deactivation of Node.js modules on browsers. This has most probably
  broken Webpack bundling in `0.11.0`.

## `0.11.0`

### Changed

- Separate `paper` module on NPM into: `paper`, `paper-jsdom` and
 `paper-jsdom-canvas` (#1252):
    - `paper` is the main library, and can be used directly in a browser
      context, e.g. a web browser or worker.
    - `paper-jsdom` is a shim module for Node.js, offering headless use with SVG
      importing and exporting through [jsdom](https://github.com/tmpvar/jsdom).
    - `paper-jsdom-canvas` is a shim module for Node.js, offering canvas
      rendering through [Node-Canvas](https://github.com/Automattic/node-canvas)
      as well as SVG importing and exporting through
      [jsdom](https://github.com/tmpvar/jsdom).

### Added

- PaperScript: Support newer, external versions of Acorn.js for PaperScript
  parsing, opening the doors to ES 2015 (#1183, #1275).
- Hit Tests: Implement `options.position` to hit `Item#position` (#1249).
- Split `Item#copyTo()` into `#addTo()` and `#copyTo()`.

### Fixed

- Intersections: Bring back special handling of curve end-points (#1284).
- Intersections: Correctly handle `Item#applyMatrix = false` (#1289).
- Boolean: Bring back on-path winding handling (#1281).
- Boolean: Pass on options in `PathItem#subtract(path, options)` (#1221).
- Boolean: Implement `options.trace` as a way to perform boolean operations on
  the strokes / traces instead of the fills / areas of the involved paths
  (#1221).
- Boolean: Always return `CompoundPath items (#1221).
- Style: Fix handling of gradient matrices when `Item#applyMatrix = false`
  (#1238).
- Style: Prevent cleaning pre-existing styles when setting `Item#style` to an
  object (#1277).
- Mouse Events: Only handle dragItem if the hitItem responds to `mousedrag`
  events (#1247, #1286).
- Bounds: Clear parent's bounds cache when item's visibility changes (#1248).
- Bounds: Fix calculation of internal bounds with children and
  `Item#applyMatrix = false` (#1250).
- Hit-Tests: Fix issue with non-invertible matrices ( #1271).
- SVG Import: Improve handling of sizes in percent (#1242).
- Rectangle: Improve handling of dimension properties, dealing better with
  `left` / `top` / `right` / `bottom` / `center` values (#1147).
- Scene Graph: Do not allow inserting same item as child multiple times.
- Path: Fix handling of `insert = false` in `new Path.Constructor()`
  initialization (#1305).
- PaperScript: Fix positive unary operator.
- Docs: Fix parameter sequence in Matrix constructor (#1273).
- Docs: Add documentation for options.bound and options.matrix in `#exportSVG()`
  (#1254).
- Docs: Fix wrong `@link` references to bean properties.

## `0.10.3`

### Changed

- Node.js: Support v7, and keep testing v4 up to v7 in Travis CI.
- Node.js: Loosely couple Node.js / Electron code to `Canvas` module, and treat
  its absence like a headless web worker context in the browser (#1103).
- Clean up handling of `Item#_set()`, `#set()` and `#initialize()`:
    - Use `#_set()` for actually setting internal properties, e.g. on `Point`,
      `Size`, so that derived classes can reuse other parts without having to
      override each individual function (e.g. in `SegmentPoint`)
    - Define `#set()` as a shortcut to `#initialize()` on all basic types, to
      offer the same amount of flexibility when setting values, accepting object
      literals as well as lists of value arguments.
- SVG Export: Add support for shorter `h` / `v` commands for horizontal /
  vertical lines in SVG output.
- JSON Import / Export: Implement new and shorter segments array notation:
    - Close paths by including `true` as the last entry
    - Allow nested segment arrays to be passed to `PathItem.create()` as well as
      the `CompoundPath` constructor to create all sub-paths.
- Reflect `View#zoom` and `View#center` through matrix decomposition, and
  implement additional decomposed properties such as `#scaling` and `#rotation`.
- Reduce various internal epsilon values for general improved precision while
  maintaining reliability.
- Split `PathItem#resolveCrossings()` into `#resolveCrossings()` and
  `#reorient()` (#973).

### Added

- Implement `Path#divideAt(location)`, in analogy to `Curve#divideAt(location)`.
- Add `PathItem#compare()` as a way to compare the geometry of two paths to see
  if they describe the same shape, handling cases where paths start in different
  segments or use different amounts of curves to describe the same shape.
- Implement `Curve#hasLength()` as an optimized check for curve-length (#1109).
- Implement `Curve#classify()` to determine the type of cubic Bézier curve via
  discriminant classification, based on an approach described by Loop and Blinn,
  and use it to simplify curve self-intersection handling (#773, #1074, #1235).
- Add `Curve.getPeaks()` as a fast way to retrieve points that are often similar
  to the more costly curvature extrema for use in curve offsetting.
- Expose `Curve. getCurveLineIntersections()` for use in curve offsetting.
- Add `Line.getDistance()` and use it in `Curve.getOverlaps()` (#1253).
- Implement `Segment#isSmooth()` and use it in handling of stroke-joins.
- Bring back caching of `Item#rotation` and `#scaling`, but only allow matrix
  decomposition-based properties on items with `#applyMatrix = false`
  (#1004, #1177).

### Fixed

- Many improvements to boolean operations:
    - Improve performance of boolean operations when there no actual crossings
      between the paths, but paths may be contained within each other.
    - Improve path tracing approach by implementing a branching structure and
      sorting segments according to their reliability as starting points for
      traces (#1073).
    - Improve calculation and reliability of winding contributions.
    - Improve code that resolves crossings and reorients compound-paths based
      on how the sub-paths are nested.
    - Fix issue where unite operation wrongly fills inner path (#1075).
    - Better handle cases where one `Path` is open and the other closed (#1089).
    - Solve `null` exceptions during complex boolean operations (#1091).
    - Improve bidirectional curve-time rescaling in `divideLocations()` (#1191).
    - Improve handling of intersections between touching curves (#1165).
    - Improve reliability of `Curve#getIntersections()` (#1174).
    - Fix `getOverlaps()` to always return overlaps in correct sequence (#1223).
    - Improve handling of multiple crossings on the same curve.
- Improve tangent direction handling in `CurveLocation#isCrossing()`, by finding
  unambiguous vectors, taking the curve's loop, cusp, inflection, and "peak"
  points into account (#1073, #1074).
- Prevent `Path#getStrokeBounds(matrix)` from accidentally modifying segments
  (#1102).
- Improve compatibility with JSPM (#1104).
- SVG Import: Correctly handle multiple sequential move commands (#1134).
- SVG Export: Properly handle generated IDs (#1138).
- SVG Export: Support multiple gradient offsets at 0 (#1241).
- Fix imprecision in `Numerical.findRoot()` (#1149).
- PaperScript: Prevent invalid JavaScript in assignment operators (#1151).
- Hit Tests: Improve handling of SymbolItem in#hitTestAll() (#1199).
- Hit Tests: Fix stroke hit-testing for rounded shape items (#1207).
- Fix matrix cloning for groups with `#applyMatrix = false` ( #1225).
- Correctly handle offset in `Curve#divideAt(offset)` (#1230).
- Fix issue with `Curve#isStraight()` where handles were checked incorrectly
  for collinearity (#1269). 
- Fix `Line#getSide()` imprecisions when points are on the line.
- Docs: Fix documentation of `Project#hitTestAll()` (#536).
- Docs: Improve description of `option.class` value in `Project#hitTest()`
  (#632).

### Removed

- Remove `Numerical.TOLERANCE = 1e-6` as there is no internal use for it
  anymore.

## `0.10.2`

### Fixed

- Get published version to work correctly in Bower again.

## `0.10.1`

### Fixed

- Correct a few issues with documentation and NPM publishing that slipped
  through in the `0.10.0` release.

## `0.10.0`

### Preamble

This is a huge release for Paper.js as we aim for a version `1.0.0` release
later this year. As of this version, all notable changes are documented in the
change-log following common [CHANGELOG](http://keepachangelog.com/) conventions.
Paper.js now also adheres to [Semantic Versioning](http://semver.org/).

There are many items in the changelog (and many more items not in the changelog)
so here a high-level overview to frame the long list of changes:

- Boolean operations have been improved and overhauled for reliability and
  efficiency. These include the path functions to unite, intersect, subtract,
  exclude, and divide with another path.

- There was a large amount of work implementing test coverage under QUnit.

- Mouse and key handling has been re-engineered and extended to work with view.
  Many outstanding bugs have been fixed with mouse and key handling.

- Many SVG-handling enhancements and bug-fixes, including handling browser-
  specific interpretations of the SVG standard, have been added.

- There are API name changes for more consistency as well as some required by
  changes in the EcmaScript 6 standard (e.g., `Symbol` → `SymbolDefinition`).

- Even though it is not new, since version `0.9.22` Paper.js no longer resizes
  the canvas to match the view. The canvas must be resized independently.

Thank you all for using Paper.js, submitting bugs and ideas, and all those that
contribute to the code.

### Changed

- Significant overhaul and improvements of boolean path operations
  `PathItem#unite()`, `#subtract()`, `#intersect()`, `#exclude()`, `#divide()`:
    - Improve handling of self-intersecting paths and non-zero fill-rules.
    - Handle operations on identical paths.
    - Improve handling of near-collinear lines.
    - Handle self-intersecting paths that merely "touch" themselves.
    - Handle situations where all encountered intersections are part of overlaps.
- Methods that accepted a `time` parameter or boolean second parameter causing
  the argument to be interpreted as curve-time instead of offset are now
  separate functions with distinct names (#563):
    - `Curve#getNormalAt(time, true)` → `#getNormalAtTime(true)`
    - `Curve#divide()` → `#divideAt(offset)` / ` #divideAtTime(time)`
    - `Curve#split()` → `#splitAt(offset)` / `#splitAtTime(time)`
    - `Curve#getParameterAt(offset)` → `#getTimeAt(offset)`
    - `Curve#getParameterOf(point)` → `getTimeOf(point)`
    - `Curve#getPointAt(time, true)` → `#getPointAtTime(time)`
    - `Curve#getTangentAt(time, true)` → `#getTangentAtTime(time)`
    - `Curve#getNormalAt(time, true)` → `#getNormalAtTime(time)`
    - `Curve#getCurvatureAt(time, true)` → `#getCurvatureAtTime(time)`
    - `CurveLocation#parameter` → `#time`
    - `Path#split(offset/location)` → `#splitAt(offset/location)`
- Significant improvement of reliability of bezier fat-line clipping code in
  `PathItem#getIntersections()` and `#getCrossings()`.
- `PathItem#smooth()` now accepts an `options.type` string  specifying which
  smoothing algorithm to use: `'asymmetric'` (default), `'continuous'`,
  `'catmull-rom'`, and `'geometric'` (#338).
- `PathItem#flatten()`: argument has been changed from `tolerance` (maximum
  allowed distance between points) to `flatness` (maximum allowed error) (#618).
- Update internal Acorn JavaScript parser to `0.5.0`, the last small version.
- Transition to Gulp based build process.
- Update QUnit to `1.20.0`.
- Update to JSDOM `8.3.0`, to benefit from integrated image and canvas support.
- Complete refactoring of keyboard event handling to increase reliably when
  handling special keys.
- Complete refactoring of mouse-event handling on item and view, to better
  handle event propagation, default behavior and `Item#removeOn()` calls.
- Simplify and streamline the mouse-handling code on `Tool` (#595).
- Mouse handlers can to return `false` to call `event.stop()`, stopping event
  propagation and prevent the default browser behavior.
- `event.preventDefault()` is called by default after any handled mouse mouse
  events, except `'mousemove'`, and only on a `'mousedown'` event if the view
  or tool respond to `'mouseup'`.
- Switch to the new HTML5 Page Visibility API when detecting invisible documents
  and canvases.
- Rename `#windingRule` to `#fillRule` on `Item` and `Style`.
- Do not replace existing named child reference on `Item#children` with new one
  when the name is identical.
- Limit the effects of `#strokeScaling` to `PathItem` and `Shape` (#721).
- Throw an exception if arguments to `#smooth()` are segments or curves from
  incorrect paths.
- Rename `Matrix#concatenate()` to `#append()` and `preConcatenate()` to
  `#prepend()`.
- Make `Matrix#shiftless()` and `#orNullIfIdentity()` internal functions.
- De-bounce internal `View#update()` calls to minimize the number of times a
  canvas is redrawn (#830, #925).
- `Symbol` now clashes with ES6 definition of Symbol and has been changed
  (#770):
    - `Symbol` → `SymbolDefinition`
    - `PlacedSymbol` → `SymbolItem`
    - `Symbol#definition` → `SymbolDefinition#item`
    - `PlacedSymbol#symbol` → `SymbolItem#definition`
- Don't serialize deprecated `Style#font` property.
- Don't serialize text-styles in non-text items (#934).
- Changed argument `parameter` to `time` for Postscript-style drawing commands.
- `Item#clone()`: optional argument is now an options object with defaults
  `{insert: true, deep: true}`. `insert` controls whether the clone is inserted
  into the project and `deep` controls whether the item's children are cloned.
  The previous boolean optional argument is still interpreted as the `insert`
  option (#941).
- `Matrix` properties `#b` and `#c` have been reversed to match common standard.
- `#importSVG()`: improve handling of style inheritance for nested `<defs>`.
- Move `PaperScript#execute()` URL argument into `options.url` (#902).
- PaperScript: Only translate `==` to `equals() calls for `Point`, `Size` and
  `Color` (#1043).

### Added

- Use unified code-base for browsers, Node.js, Electron, and anything
  in-between, and enable npm install for browser use (#739).
- Start using automatic code testing and deployment of prebuilt versions through
  Travis CI.
- Reach JSHint compliance and include regular linting in Travis CI tests.
- Use QUnit tests for leaked globals.
- Define code format standards in .editorconfig file
- Add support for running without a canvas for Web Workers, Node.js
  (#561, #582, #634).
- Add support for all common mouse events to `View`.
- Add support for `'keydown'` and `'keyup'` events to `View` (#896).
- Add `View#requestUpdate()` function to minimize number of actual canvas
  redraw.
- Add `View#matrix` to allow matrix transformation to be accessed and modified
  directly on the view (#832).
- Multiple additions to SVG export (`#exportSVG()`):
    - Support `{ precision: value }` option.
    - Support `#fillRule` through the SVG `fill-rule` attribute.
    - Support `#blendMode` through the CSS `mix-blend-mode` attribute.
- Various additions to `#getItems()` on `Project` and `Item`:
    - Add support for `{ recursive: false }` as a way to prevent iterating over
      all children of children.
    - Add support for `{ match: function() {} }`, so the match function can be
      passed in combination with other options.
- Add `Item#copyAttributes()` and `Item#copyContent()`, and use them in
  `Item#clone()`.
- Add optional `insert` boolean argument to `Path#toShape()`, `Shape#toPath()`,
  `Item#rasterize()`. Default is to insert, set to `false` to prevent the
  created item from being inserted into the scene graph.
- Add visual item comparison to QUnit, through rasterization and Resemble.js
  diffing.
- Add many unit tests for known edge cases in boolean operations and curve
  intersections.
- Add `Project#addLayer()` and `Project#insertLayer()` (#903).
- Layers may now be given names and be accessed through `project.layers[name]`
  (#491).
- Add `Matrix#prepended()` and `#appended()` to return copies of the modified
  matrix.
- `Shape#hitTest()`: Add boolean option `options.stroke` (#911).
- Insert version number into docs.
- Support `Raster#onLoad()` events on `Raster#setImage()` now (#924).
- Add `Raster#onError()` event support (#849).
- Allow the control of automatic updating of the canvas through
  `View#autoUpdate` (default: `true`)(#921).
- Set `1px` default `strokeWidth` for SVG imports to fix IE/Edge default (#467).
- `ImportSVG()` passes imported SVG data to `onLoad` callback as second
  parameter.
- Add `#interpolate` for `Segment`, `Path`, and `CompoundPath` (#624).
- Implement `CompoundPath#flatten()`, `#simplify()`, `#smooth()` (#727).
- Implement `#hitTestAll()` to return all items that were hit (#536).
- `#importSVG()` implements `option.onError` callback (#969).
- `settings.insertItems` controls whether newly created items are inserted or
  not (default: `true`).
- Add `#importSVG()` `option.insert` (default: `true`) to control insertion
  (#763).
- Add new options to `#exportSVG()` to control output bounds and transformation
  matrix (#972).
- Allow `Item#position` to be selected via `Item#position.selected` (#980).
- Add `tolerance` argument to `Path#join(path, tolerance)`.
- Add `Curve#getOffsetAtTime(time)`, as the reverse of
  `Curve#getTimeAt(offset)`.
- Add `Raster#loaded` to reflect the loading state of its image.

### Fixed

- Fix calculations of `Item#strokeBounds` for all possible combinations of
  `Item#strokeScaling` and `Item#applyMatrix` for `Path`, `Shape` and
  `SymbolItem`, along with correct handling of such strokes in Item#hitTest()
  (#697, #856, #1014). 
- Make new code-base unified for Node.js/browser work with module bundlers like
  Webpack (#986).
- Improve hit-testing and `#contains()` checks on path with horizontal lines
  (#819).
- Improve reliability of `Path#getInteriorPoint()` in rare edge-cases.
- Handle non-reversible matrices in `Item#hitTest()` (#617).
- Fix various issues with adding and removing of segments in paths (#815).
- Support bubbling up of `doubleclick` events on `Group` (#834).
- Fix wrong `#key` values in key-events that do not match character (#881).
- Fix keyboard event handling of control and meta keyboard sequences and special
  character handling (#860).
- Handle incorrect mouse event on `ctrl-alt-del` key sequence on Chrome/Windows
  (#800).
- Do not rasterize items if the resulting raster will be empty (#828).
- Fix SVG serialization in JSDOM `7.0.0` and newer (#821).
- Correctly handle gradients in SVG import on Firefox (#666).
- Consistently interpret curves as straight or not-straight (#838).
- Switch blendMode to 'lighter' in Candy Crash example for better performance
  (#453).
- Don't block touch actions when using paper in JavaScript mode (#686).
- Convert touch event coordinates to project coordinates (#633).
- Fix exceptions when a top-level layer is selected.
- Don't allow layers to turn up in hit-tests (#608).
- Maintain `Raster#source` correctly on Node.js (#914).
- Boolean operations correctly handle open `Path` items within `CompoundPath`
  (#912).
- Don't modify an array of child items passed to `CompoundPath#insertChildren()`
  when it is a child items array of a `CompoundPath`.
- Correctly handle `#strokeScaling` in `Shape` hit-tests (#697).
- Support clip-masks in hit-testing (#671).
- Fix incorrect `#hitTest()` and `#contains()` cases (#819, #884).
- Update documentation to note appropriate use for `#simplify()` (#920).
- `#importSVG()` now supports percentage dimensions and
  `gradientUnits="objectBoundingBox"`. (#954, #650).
- `Group` items with clip-masks now calculate correct bounding boxes (#956).
- Calling `event.stopPropagation()` in `'mousedown'` handler no longer prevents
  `'mousedrag'` events (#952).
- Draw `Item` shadows when `#shadowBlur` is zero (#955).
- Fixes for web site examples (#967).
- Prevent `Item` bounds from permanently collapsing to 0 when applying non-
  invertible transformations (#558).
- Scaling shadows now works correctly with browser- and view-zoom (#831).
- `Path#arcTo()` correctly handles zero sizes.
- `#importSVG()` handles `onLoad` and `onError` callbacks for string inputs that
  load external resources (#827).
- `#importJSON()` and `#exportJSON()` now handle non-`Item` objects correctly
  (#392).
- `#exportSVG()` now exports empty paths if used as a clip-mask.
- `#importJSON()` no longer generates callstack exceeded exceptions (#764).
- Fix problems with group selection structures after `Group#importJSON()`
  (#785).
- Fix an issue in `Item#importJSON()` where `#parent` is `null` when calling it
  on existing, already inserted items (#1041).
- Correct issue when using paper-core in Node.js (#975).
- Fix `event.delta` on mousedrag events (#981).
- Improve handling of XML attribute namespaces for IE's XMLSerializer() (#984).
- Make sure `Item#removeChildren()` fully removes children (#991).
- Improve handling of event propagation on `View` and `Item` (#995).
- `#importSVG()`: Improve handling of viewBox.
- Make sure all named item lookup structures are kept in sync (#1009).
- Convert absolute local gradient URLs to relative ones (#1001).
- Fix TypeError in `Path#unite()` (#1000).
- Allow the selection of a `Path` item's bounds without selecting the segments
  (#769).
- Fix wrong indices in `Item#insertChildren()`, when inserting children that
  were previously inserted in the same parent (#1015).
- Add capability to `PathItem#closePath()` to handle imprecise SVG data due to
  rounding (#1045).
- Improve reliability of fat-line clipping for curves that are very similar
  (#904).
- Improve precision of `Numerical.solveQuadratic()` and
  `Numerical.solveCubic()` for edge-cases (#1085).

### Removed

- Canvas attributes "resize" and "data-paper-resize" no longer cause paper to
  resize the canvas when the viewport size changes; Additional CSS styles are
  required since `0.9.22`, e.g.:
  
  ```css
  /* Scale canvas with resize attribute to full size */
  canvas[resize] {
      width: 100%;
      height: 100%;
  }
  ```
- Legacy `Color` constructors (removed in `0.9.25`): `GrayColor`, `RgbColor`,
  `HsbColor`, `HslColor`, and `GradientColor`. These have been replaced
   with corresponding forms of the `Color` constructor.
- Undocumented function `Project#addChild()` that added a layer to a project.
  It is replaced by `Project#addLayer()` and `Project#insertLayer()`.

### Deprecated

- `#windingRule` on `Item` and `Style` → `#fillRule`
- `Curve#getNormalAt(time, true)` → `#getNormalAtTime(true)`
- `Curve#divide()` → `#divideAt(offset)` / `#divideAtTime(time)`
- `Curve#split()` → `#splitAt(offset)` / `#splitAtTime(time)`
- `Curve#getParameterAt(offset)` → `#getTimeAt(offset)`
- `Curve#getParameterOf(point)` → `getTimeOf(point)`
- `Curve#getPointAt(time, true)` → `#getPointAtTime(time)`
- `Curve#getTangentAt(time, true)` → `#getTangentAtTime(time)`
- `Curve#getNormalAt(time, true)` → `#getNormalAtTime(time)`
- `Curve#getCurvatureAt(time, true)` → `#getCurvatureAtTime(time)`
- `CurveLocation#parameter` → `#time`
- `Path#split(offset/location)` → `#splitAt(offset/location)`
- `Symbol` → `SymbolDefinition`
- `PlacedSymbol` → `SymbolItem`
- `Symbol#definition` → `SymbolDefinition#item`
- `PlacedSymbol#symbol` → `SymbolItem#definition`
- `Project#symbols` → `#symbolDefinitions`
- `Matrix#concatenate` → `#append`
- `Matrix#preConcatenate` → `#prepend`
- `Matrix#chain` → `#appended`
- `GradientStop#rampPoint` → `#offset`
