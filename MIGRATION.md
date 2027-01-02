# Migrating from Paper.js 0.17 to 1.0

Paper.js 1.0 is rewritten as ES modules in TypeScript. Most scripts run as they
are. The main changes are how the library is loaded, properties in place of the
`getX()` / `setX()` methods, fewer argument forms, and the removal of
deprecated APIs.

This guide lists every change that can break existing code. What is new is in
the [change log](CHANGELOG.md).

## Loading the library

The package is ES modules only and needs Node.js 22.22 or later. `paper` works
as before. The other entries are new, e.g. `paper/core` for smaller bundles,
see [Package Entries](README.md#package-entries).

```js
// 0.17
const paper = require('paper')

// 1.0
import paper, { Path, Point } from 'paper'
// or with require(), which returns the module's exports:
const { default: paper, Path, Point } = require('paper')
```

- Only the entries and the script files can be imported; deep imports of
  other files fail.
- The AMD export is gone.
- For use without a bundler, the script files set the global `paper` as
  before: `dist/paper-full.js` with PaperScript, `dist/paper-slim.js` without
  it (formerly `paper-core.js`), and `dist/paper-hosted.js`, each also as
  `.min.js`. Instead of `paper/dist/paper-core`, import `paper`.
- The examples and docs are no longer in the package.
- The code needs ES2022, as in all current browsers.

## Properties instead of getter and setter methods

The getter and setter methods of properties are gone. Use the properties, which
0.17 had too.

| 0.17                                        | 1.0                                  |
| ------------------------------------------- | ------------------------------------ |
| `item.getPosition()`, `item.setPosition(p)` | `item.position`, `item.position = p` |
| `item.getVisible()`                         | `item.visible`                       |
| `path.getSegments()`                        | `path.segments`                      |
| `point.getLength()`, `point.getX()`         | `point.length`, `point.x`            |
| `view.getViewSize()`                        | `view.viewSize`                      |

- Getters with arguments stay methods, e.g. `item.getBounds(options)` and
  `path.getPointAt(offset)`, and so do predicates, e.g. `point.isZero()`.
- `Raster#getElement()` becomes the `element` property.

## Arguments

Points, sizes and rectangles can no longer be spread over several number
arguments. Pass each as one argument, an object or an array. A single number
where a point or size is expected throws an error, so the old calls below fail
instead of reading the number as both coordinates.

| 0.17                                  | 1.0                                     |
| ------------------------------------- | --------------------------------------- |
| `new Segment(10, 20)`                 | `new Segment([10, 20])`                 |
| `item.hitTest(x, y, options)`         | `item.hitTest([x, y], options)`         |
| `item.rotate(45, x, y)`               | `item.rotate(45, [x, y])`               |
| `new Path.Circle(x, y, radius)`       | `Path.circle([x, y], radius)`           |
| `new Rectangle(point, width, height)` | `new Rectangle(point, [width, height])` |
| `color.add(0.1, 0.2, 0.3)`            | `color.add([0.1, 0.2, 0.3])`            |
| `new PointText(x, y)`                 | `new PointText([x, y])`                 |
| `new Point('10, 20')`                 | `new Point(10, 20)`                     |

`color.add(0.1, 0.2, 0.3)` is the exception: it still runs, and adds `0.1` to
every component.

These stay:

- `(x, y)` where a point or size is a method's only argument:
  `path.moveTo(10, 20)`, `point.add(1, 2)`, `item.translate(10, 0)`.
- The coordinates of curve commands, as canvas takes them:
  `cubicCurveTo(x1, y1, x2, y2, x, y)`, `quadraticCurveTo(x1, y1, x, y)`, and
  their `By` versions.
- The constructors `new Point(x, y)`, `new Size(width, height)`,
  `new Rectangle(x, y, width, height)` and `new Rectangle(point, size)`.
- Single numbers for both coordinates in arithmetic, translations, scale
  factors and radii, e.g. `point.multiply(2)`, `item.translate(10)`,
  `item.scale(2)` and `Path.circle(center, 10)`.
  `Point.coerce(2)` and `Size.coerce(2)` read them the same way.
- The documented pairs `scale(hor, ver, center)`, `shear()`, `skew()`,
  `getPixel(x, y)` and `setPixel(x, y, color)`.
- Object arguments, e.g. `Path.circle({ center, radius, fillColor })`.

Some arguments are read differently:

- `path.add()` and `path.insert()` read every argument as a segment, so
  `path.add(10, 20)` throws: pass `path.add([10, 20])`.
- `path.arcTo(to, radius, rotation, clockwise, large)` reads a number radius as
  both radii, and draws the SVG form whenever a rotation is given.
- `new Path({ x, y, strokeColor })` makes a segment of `x` and `y` and now
  also sets the other properties.

## Factories for paths and shapes

Factory methods replace the constructors of predefined paths and shapes.

```js
// 0.17
new Path.Circle({ center: [50, 50], radius: 20 })
new Shape.Rectangle(rectangle)

// 1.0
Path.circle({ center: [50, 50], radius: 20 })
Shape.rectangle(rectangle)
```

The factories are `Path.line()`, `circle()`, `rectangle()`, `ellipse()`,
`arc()`, `regularPolygon()` and `star()`, and `Shape.circle()`, `rectangle()`
and `ellipse()`. `Path.RoundRectangle` and `Path.Oval` are gone: use
`Path.rectangle({ rectangle, radius })` and `Path.ellipse()`.

## Names with acronyms

Names that Paper.js defines write acronyms in camel case, as `Json`, `Svg` and
`Css`. All caps stay for what the browser defines, such as `SVGElement` and
`toJSON()`.

```js
// 0.17
project.exportJSON()
item.importSVG(svg)
color.toCSS(true)

// 1.0
project.exportJson()
item.importSvg(svg)
color.toCss(true)
```

`exportJSON()`, `importJSON()`, `exportSVG()`, `importSVG()` and `toCSS()`
still work, but log a deprecation warning once.

## JSON

`exportJson()` now writes types as objects, so that lists are always plain data:

| 0.17                           | 1.0                                     |
| ------------------------------ | --------------------------------------- |
| `["Path", { "closed": true }]` | `{ "$Path": { "closed": true } }`       |
| `["Point", 10, 20]`            | `{ "$Point": [10, 20] }`                |
| `["#1"]`                       | `{ "$": 0 }`                            |
| `[["dictionary", { … }], …]`   | `{ "$definitions": [ … ], "$root": … }` |

Known fields stay short, as in `"fillColor": [1, 0, 0]`. Keys of plain data that
start with `$` get another one, which `importJson()` removes again.

Convert JSON of older versions before you import it:

```js
import { convertJson } from 'paper/legacy'
project.importJson(convertJson(json))
```

Without it, `project.importJson()` and `item.importJson()` throw an error. But
`paper.importJson()` can't tell old JSON from plain data, and returns it as
lists, e.g. `["Point", 10, 20]`.

`convertJson()` is only for JSON of versions before 1.0 and of its prereleases,
and doesn't recognize what is converted already. Register classes of your own
first, see [Classes](#classes).

## Definitions

The lists of the definitions that a project uses are now together in
`Project#definitions`, along with the new swatches:

```js
// 0.17
project.symbolDefinitions
project.patternDefinitions

// 1.0
project.definitions.symbols
project.definitions.patterns
project.definitions.swatches
```

`symbolDefinitions` and `patternDefinitions` still work, but log a deprecation
warning once.

## Pen profiles

Stroke profiles are now called pen profiles, and the pens have a `scale` and a
`ratio`:

| 0.17                                 | 1.0                |
| ------------------------------------ | ------------------ |
| `Path#strokeProfile`                 | `penProfile`       |
| `Path#getStrokeProfileAt(offset)`    | `getPenAt(offset)` |
| `StrokeProfileStop`                  | `PenStop`          |
| `StrokeProfileStop#width`, `#aspect` | `scale`, `ratio`   |

The pen only eases where the path has no corner now, and changes in straight
lines at corners and at the ends of open paths. Set `smooth: true` on a stop for
the easing of 0.17.

Reading `path.strokeProfile` throws an error that names `penProfile`. Converted
[JSON](#json) of 0.17 still loads, and looks the same. `Path#pen` is one pen for the whole path,
and `Segment#pen` the stop at a segment.

## PaperScript

PaperScript is its own entry. `dist/paper-full.js` still includes it.

```js
// 0.17: part of the library
paper.execute(code)

// 1.0
import paper from 'paper'
import { PaperScript } from 'paper/paperscript'
PaperScript.execute(code, paper)
```

- With `dist/paper-full.js`, call `paper.PaperScript.execute(code, paper)`.
- Importing `paper/paperscript` no longer runs the page's
  `<script type="text/paperscript">` tags. Call `PaperScript.load()` once the
  page has loaded. `dist/paper-full.js` still runs them on its own.
- Code is parsed as a module, so current JavaScript syntax works and strict
  mode applies: `with` and legacy octals are errors.
- Scripts with `src` load through `fetch`, asynchronously.
- Code runs through `eval` in all browsers, so a content security policy has to
  allow `unsafe-eval`. Chrome needed `unsafe-inline` before.
- The options `handlers` and `load` of `execute()` are now `handlerNames` and
  `importModule`. It returns the script's exports, or a promise of them for
  code with top-level `await`.
- `agent`, `support` and `Base` are no longer globals of scripts, and
  `paper.install()` doesn't install them. Use `paper.agent` and
  `paper.support`. `paper.Base` is gone: import `Base` from `paper`.

## Node.js

`paper/node` replaces the `paper-jsdom` and `paper-jsdom-canvas` packages. It
uses happy-dom and `@napi-rs/canvas` instead of jsdom and node-canvas; install
them alongside.

```js
// 0.17
const paper = require('paper-jsdom-canvas')

// 1.0
import paper, { GlobalFonts } from 'paper/node'
```

- `view.exportFrames()` and `exportImage()` return promises, instead of taking
  an `onComplete` option or a callback.

    ```js
    // 0.17
    view.exportImage('out.png', () => console.log('done'))

    // 1.0
    await view.exportImage('out.png')
    ```

- A view with `onFrame` no longer keeps the process running.
- node-canvas's PDF and SVG canvases, the stream methods and the `require()`
  hook for `.pjs` files are gone. The README shows how to run PaperScript on
  Node.js.
- Register fonts with `GlobalFonts`.
- Views tell from the environment whether to update by themselves. With a DOM of
  your own on Node.js, such as jsdom, set `view.autoUpdate = false`.

## Classes

`Item.extend()` is gone. Subclass with `class extends`, and register the class
with `registerClasses()` to import it from JSON.

```js
// 0.17
const Arrow = Path.extend({
    _class: 'Arrow',
    initialize: function (props) {
        Path.call(this, props)
    }
})

// 1.0
import { Path, registerClasses } from 'paper'
class Arrow extends Path {}
registerClasses({ Arrow })
```

`paper.Symbol` and `paper.PlacedSymbol`, deprecated since 0.10, are gone: use
`SymbolDefinition` and `SymbolItem`.

## TypeScript

The package ships its own declarations instead of `dist/paper.d.ts`. Import the
classes as types by name, or use them through `paper` as before.

```ts
// 0.17
import paper from 'paper'
let point: paper.Point
let cap: string = path.strokeCap

// 1.0
import paper, { Point } from 'paper'
import type { StrokeCap } from 'paper'
let point: Point // or paper.Point
let cap: StrokeCap = path.strokeCap
```

- The types say where values can be `null`, e.g. `Item#parent`, `Curve#next`,
  `View#element`, and `Path#getPointAt()` off the path. With
  `strictNullChecks`, check for it.
- Properties that take a fixed set of strings have union types, exported as
  e.g. `StrokeCap`, `StrokeJoin`, `BlendMode` and `FillRule`. A plain
  `string` no longer fits them.
- `Curve#values` is a tuple of eight numbers.
- Handlers are typed by their event. The `target` of a view's mouse events is
  an item or the view.
- `selected` is typed only on the points and rectangles that items, segments
  and curves return, as `SelectablePoint` and `SelectableRectangle`, not on
  every `Point` and `Rectangle`.

## Changed behavior

**Mouse and tool events**

- Views use the DOM's pointer events instead of touch and mouse events, so mice
  and pens work on touch devices too. The event names stay `mousedown`,
  `mousedrag` and so on.
- `event.event` is a `PointerEvent`, without `touches`. `MouseEvent` and
  `ToolEvent` have their own `button`, `buttons`, `pointerType` and
  `pressure`.
- Views listen on their own element, not the document, and capture the pointer
  while it is pressed. While nothing is pressed, they no longer see moves outside
  their element.
- Views no longer give their canvases an `id` such as `paper-view-0`.
- Items and views get `mouseleave` when a touch on them ends. Views get
  `mouseenter` once on entering, not again after every press and release.
- `event.modifiers` holds the modifier keys as they were when the event
  happened. `Key.modifiers` still has the current state.

**Items and geometry**

- `Item#pivot` is in the parent's coordinates, like `position`. This only
  matters for items that keep their matrix (shapes, rasters, symbol items, text,
  `applyMatrix: false`): convert their pivot with `localToGlobal()`.
- `Item#getBounds()` without arguments returns a plain `Rectangle`. `bounds` and
  `strokeBounds` still return linked ones.
- Boolean operations, `getIntersections()`, `getCrossings()` and `intersects()`
  compare items as they appear in the project, also if their parents keep
  different matrices with `applyMatrix: false`. Items without a parent are still
  taken in the coordinates of the other one: for a helper path in the
  coordinates of a transformed group, pass `insert: false`, or add it to that
  group.
- Rectangles start at the top left and ellipses at the right, as in SVG, so
  their dashes match exported `<rect>` and `<ellipse>` elements.
- `PathItem#reorient()` takes options, `reorient({ fillRule, clockwise })`, and
  uses the item's `fillRule` instead of always the even-odd rule:
  `reorient(true)` becomes `reorient({ fillRule: 'nonzero' })`. On an item with
  the default `'nonzero'` rule, `reorient()` becomes
  `reorient({ fillRule: 'evenodd' })` to keep its result. Sub-paths
  that touch or cross are replaced by the outline of the area they fill.
- Symbol definitions no longer center their items, and the `dontCenter`
  argument is gone. `place(point)` still puts the item's origin at the point.
- These are `null` instead of `undefined` when not set: `Item#name`,
  `Segment#name`, `Item#children` of items without children, and
  `Tool#minDistance`, `maxDistance` and `eventInterval`.
- When an item applies a matrix it kept, through `applyMatrix = true` or
  `item.matrix.apply()`, its strokes and dashes scale with it, so it looks the
  same. SVG import does this too: scaled strokes keep their width from the file.
- `Item#replaceWith()` returns a boolean instead of the item, and
  `Matrix#isInvertible()` a boolean instead of the determinant.
- The active layer stays active when it moves into another layer.
- Items keep their fill and stroke while they are clip masks, and show them
  again when `clipMask` or `clipped` is turned off, or the group is ungrouped.
  Set `fillColor = null` and `strokeColor = null` to remove them.
- A style set on a `SymbolItem` fills in what its definition's content leaves
  unset, as SVG's `<use>` does. It had no effect before.

**SVG**

- `importSvg()` no longer loads URLs or files. Use `loadSvg()`, which returns a
  promise: `importSvg(url, { onLoad })` becomes `await loadSvg(url)`, and
  errors reject the promise instead of calling `onError`.
- `Project#importSvg()` of SVG exported by Paper.js restores its layers as the
  project's layers, and returns them as an array instead of a group.
- A `<use>` keeps the styles of the element it uses, and adds its own only where
  that element has none, as browsers do.

**Text**

Text styles take their names from CSS where it has them:

- `features` becomes `fontFeatures`, keyed by tag: `{ dlig: true, liga: false }`.
- `capitals` becomes `letterCase`, with `'uppercase'` and `'small-caps'`.
- `justifyLast` becomes `justificationLast`, with `'justify'` instead of
  `'all'`. `justification` and `justificationLast` default to `'start'`, so
  right-to-left paragraphs align right.
- `justifySpacing` becomes `justificationRanges`, with `wordSpacing`,
  `letterSpacing` and `glyphScaling`, each as `{ min, desired, max }`.
- `startIndent`, `endIndent` and `firstLineIndent` become `indentStart`,
  `indentEnd` and `indentFirstLine`, and `tabs` becomes `tabStops`.
- `composer` merges into `lineWrap`, which takes `'paragraph'` instead of
  `'pretty'`.
- `hyphenation` is `'none'`, `'manual'` (the default: only at soft hyphens),
  `'auto'`, or an object. Its `wordsLongerThan`, `afterFirst`, `beforeLast`,
  `capitalized` and `limit` become `minWordLength`, `minBefore`, `minAfter`,
  `mixedCase` and `maxLines`.

**Tweens**

- `Tween#then()` returns a promise instead of the tween, so tweens can be
  awaited, and it calls every callback passed to it, not only the last. Call
  `start()` on the tween, not on what `then()` returns.

**Key events**

- Characters come from `keydown` events, as `event.key` gives them, instead of
  the deprecated `keypress`. With control or meta, keys keep their case, e.g.
  `'A'` for control-shift-a. Dead keys and input methods give no character.
- The key names of Internet Explorer and the old Edge (`Spacebar`, `Del`,
  `Win`, `Esc`) are no longer translated.

**Less common**

- Patterns no longer clip their item by its tile, whose `size` only sets how far
  apart the item repeats. Parts beyond the tile lie over the tiles around it, the
  left and top ones in front. To cut them off, clip the item with a rectangle of
  the tile's size. A pattern's `spacing` is `null` unless it is set.
- `Item#previewBounds` includes shadows, so `rasterize()` returns larger rasters
  for items with shadows.
- `Item#removeChildren(start, null)` removes up to the last child.
- A `null` `width` or `dashArray` in the options of `offset()`, `outline()` and
  `dash()` falls back to the item's.
- `offset()` and `outline()` use a `miterLimit` of `0` as given, instead of
  the default.
- Stroke profiles no longer level off at a smooth stop that lies between a
  smaller and a larger value, so such strokes get a different outline.
- `Project#selectedItems` lists items in drawing order, groups before their
  children, instead of in the order they were created.
- `Group#selected` (and `Layer#selected`) reads and sets only the group's own
  selection state when `true`, matching `Project#selectedItems` and
  `CompoundPath#selected`, while drawing its children's selection outlines.
  Setting `selected` to `false` on a group or compound path still deselects
  its descendants (just as `Path#selected = false` deselects its segments). Use
  `fullySelected` to select or check a group and all its descendants.

**Projects in another app** (`paper/hosted`)

- The host's `getItem(key)` is renamed `getContent(key)`.
- `Project#takeChanges()` and `hasChanges()` also report items whose `data`
  a script changed in place.
- Content loaded from the app takes the style the app gives it, not the
  project's current style.

## Removed APIs

| Removed                                               | Use instead                                            |
| ----------------------------------------------------- | ------------------------------------------------------ |
| `Emitter#attach()`, `detach()`, `fire()`              | `on()`, `off()`, `emit()`                              |
| `Item#appendTop()`, `appendBottom()`                  | `addChild()`, `insertChild(0, item)`                   |
| `Item#moveAbove()`, `moveBelow()`                     | `insertAbove()`, `insertBelow()`                       |
| `Item#transformContent`                               | `applyMatrix`                                          |
| `Item#rasterize(resolution, insert)`                  | `rasterize({ resolution, insert })`                    |
| `Item#fitBounds(rectangle, true)`                     | `fitBounds(rectangle, 'cover')`                        |
| the `type` option of `matches()` and `hitTest()`      | the `class` option                                     |
| the style `leading`                                   | `lineHeight`                                           |
| the style `tracking`                                  | `letterTracking`                                       |
| the style `font`                                      | `fontFamily`                                           |
| the style `windingRule`                               | `fillRule`                                             |
| `Project#options`                                     | `paper.settings`                                       |
| `Project#symbols`                                     | `definitions.symbols`                                  |
| `settings.scaleStrokes`                               | `transform(matrix, { strokes: true })`                 |
| `Shape#shape`                                         | `type`                                                 |
| `SymbolDefinition#definition`                         | `item`                                                 |
| `SymbolItem#symbol`                                   | `definition`                                           |
| `Raster#ppi`                                          | `resolution`                                           |
| `GradientStop#rampPoint`                              | `offset`                                               |
| `PatternDefinition#tile`                              | `size`, which defaults to the item's bounds            |
| `CurveLocation#parameter`                             | `time`                                                 |
| `Curve#getParameterAt()`, `getParameterOf()`          | `getTimeAt()`, `getTimeOf()`                           |
| the `isTime` arguments, as in `curve.divide(t, true)` | the `…AtTime()` methods, as in `curve.divideAtTime(t)` |
| `Path#split(index, time)`                             | `splitAt(location)`                                    |
| `Event#timeStamp`                                     | `time`                                                 |
| `View#draw()`                                         | `update()`                                             |
| `View#scrollBy(delta)`                                | `translate()` with the negated delta                   |
| `PaperScope#browser`                                  | `agent`                                                |
| `paper.DomEvent`, `DomElement`, `Http`                | the DOM's own APIs                                     |
| the arguments of `PathItem#getPathData()`             | `pathData`                                             |
| the range of `Path#clear(start, end)`                 | `removeSegments(start, end)`                           |
| the `onExport` / `onImport` options of SVG            | `processNode` / `processItem`                          |
| `TextItem#range()`, `TextStory#range()`               | `getRange()`                                           |
| `PaperScope.getAttribute()`, `hasAttribute()`         | the `data-paper-` attributes of the element            |
| `CurveLocation.expand()`                              | none                                                   |
| `PathItem#interiorPoint`, `getInteriorPoint()`        | none                                                   |
| `Curve#getValues(matrix)`, `Curve.getValues()`        | `curve.values`                                         |

In place of the static methods of `Curve`:

| Removed                                                     | Use instead                                                          |
| ----------------------------------------------------------- | -------------------------------------------------------------------- |
| `Curve.getPoint(v, t)` and its siblings                     | `curve.getPointAtTime(t)` and its siblings                           |
| `Curve.getPart()`, `Curve.subdivide()`                      | `curve.getPart(from, to)`                                            |
| `Curve.getNearestTime()`                                    | `curve.getNearestLocation(point)`                                    |
| `Curve.getOverlaps()`                                       | `curve.getIntersections(other)`, and `hasOverlap()` on its locations |
| `Curve.solveCubic()`                                        | `Numerical.solveCubic()`                                             |
| `Curve.getMonoCurves()`, `isFlatEnough()`, `getReversals()` | none                                                                 |
