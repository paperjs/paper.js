# Migrating from Paper.js 0.17 to 1.0

Paper.js 1.0 is a rewrite of the library as ES modules in TypeScript. Most
scripts run as they are, but the way the library is loaded changed, the `getX()`
/ `setX()` methods are gone in favor of properties, and some argument forms and
deprecated APIs are removed. This guide lists every change that can break
existing code, with the old and the new form side by side. The
[change log](CHANGELOG.md) lists everything that is new.

## Loading the library

The package is ES modules only, with an `exports` map, and needs Node.js 22.22
or later. Its entries:

| Entry                           | Contains                                                         |
| ------------------------------- | ---------------------------------------------------------------- |
| `paper`                         | the library, with `paper` as its default export, the first scope |
| `paper/core`                    | the classes alone, without a scope created at import             |
| `paper/paperscript`             | PaperScript, on top of the library                               |
| `paper/node`                    | the library on Node.js, see below                                |
| `paper/hosted`                  | hosted projects, for hosts that keep their own document          |
| `paper/svg`                     | SVG import and export, for `use(svg)` with `paper/core`          |
| `paper/boolean`, `paper/offset` | the boolean operations and offsetting on plain path data         |
| `paper/smoothing`               | smoothing and simplifying of plain path data                     |

```js
// 0.17
const paper = require('paper')

// 1.0
import paper, { Path, Point } from 'paper'
// CommonJS still works through Node.js's require() of ES modules:
const paper = require('paper')
```

- Only the entries and the script files can be imported; deep imports of
  other files fail.
- The AMD export is gone.
- Without a bundler, the script files remain: `dist/paper-slim.js`,
  `dist/paper-full.js` with PaperScript, and `dist/paper-hosted.js` with
  PaperScript and hosted projects, each also as `.min.js`. They set the global
  `paper` as before. `dist/paper-core.js` is now called `dist/paper-slim.js`,
  and the `paper/dist/paper-core` import is gone: import `paper` instead.
- The examples and the docs no longer ship in the package.
- The code targets ES2022 and evergreen browsers.

## PaperScript

PaperScript is its own entry. `dist/paper-full.js` includes it as before.

```js
// 0.17: part of the library
paper.execute(code)

// 1.0
import paper from 'paper'
import { PaperScript } from 'paper/paperscript'
PaperScript.execute(code, paper)
```

- `paper.execute(code)` is gone: `PaperScript.execute(code, paper)` runs the code
  in the scope. With `dist/paper-full.js`, it is `paper.PaperScript.execute()`.

- Importing `paper/paperscript` no longer runs the page's
  `<script type="text/paperscript">` tags. Call `PaperScript.load()` once the
  page has loaded. `dist/paper-full.js` still runs them on its own.
- Code is parsed by acorn 8 as a module, so current JavaScript syntax works, and
  strict-mode errors apply at parse time, e.g. for `with` and legacy octals.
- Scripts with `src` load through `fetch`, asynchronously.
- Code is evaluated through `eval` in all browsers, so a content security policy
  has to allow `unsafe-eval`. In Chrome, `unsafe-inline` was needed before.
- `PaperScript.execute(code, scope, options)` takes the options `url`, `source`,
  `sourceMaps`, `offset`, `paperFeatures`, `handlerNames` (formerly `handlers`),
  `evaluate` and `importModule` (formerly `load`), and returns the script's
  exports, or a promise of them for code with top-level `await`.

## Node.js

`paper/node` replaces the `paper-jsdom` and `paper-jsdom-canvas` packages. It
renders through happy-dom and `@napi-rs/canvas`, which are optional peer
dependencies, instead of jsdom and node-canvas.

```js
// 0.17
const paper = require('paper-jsdom-canvas')

// 1.0
import paper, { GlobalFonts } from 'paper/node'
```

- `exportFrames()` and `exportImage()` of views on Node.js return promises, in
  place of the `onComplete` option and the `callback` argument.

    ```js
    // 0.17
    view.exportImage('out.png', () => console.log('done'))

    // 1.0
    await view.exportImage('out.png')
    ```

- A view with `onFrame` no longer keeps the process running.
- The PDF and SVG canvases of node-canvas, the stream methods, and the
  `require()` hook for `.pjs` files are gone. The README shows how to run
  PaperScript on Node.js.
- Fonts are registered with `GlobalFonts`, exported by `paper/node`.
- Views decide whether to update by themselves from the environment, not from
  the user agent. With a DOM of your own on Node.js, such as jsdom, set
  `view.autoUpdate = false`.

## Properties instead of getter and setter methods

The argument-less methods that 0.17 generated for its properties are gone. Use
the properties, which were there before too.

| 0.17                                        | 1.0                                  |
| ------------------------------------------- | ------------------------------------ |
| `item.getPosition()`, `item.setPosition(p)` | `item.position`, `item.position = p` |
| `item.isVisible()`                          | `item.visible`                       |
| `path.getSegments()`                        | `path.segments`                      |
| `point.getLength()`, `point.getX()`         | `point.length`, `point.x`            |
| `view.getViewSize()`                        | `view.viewSize`                      |

- Getters that take arguments stay methods, e.g. `item.getBounds(options)`,
  `path.getPointAt(offset)`.
- Predicates stay methods too, e.g. `point.isZero()`, `path.isEmpty()`,
  `segment.isSmooth()`.
- `PathItem#getInteriorPoint()` is gone, see below, and `Raster#getElement()` is
  the `element` property.

## Arguments

Methods no longer accept the numbers of points, sizes and rectangles spread over
several arguments. Pass one point, size or rectangle per argument, as an object
or an array.

| 0.17                                      | 1.0                                             |
| ----------------------------------------- | ----------------------------------------------- |
| `new Segment(10, 20)`                     | `new Segment([10, 20])`                         |
| `path.cubicCurveTo(x1, y1, x2, y2, x, y)` | `path.cubicCurveTo([x1, y1], [x2, y2], [x, y])` |
| `item.hitTest(x, y, options)`             | `item.hitTest([x, y], options)`                 |
| `item.rotate(45, x, y)`                   | `item.rotate(45, [x, y])`                       |
| `new Path.Circle(x, y, radius)`           | `Path.circle([x, y], radius)`                   |
| `new Rectangle(point, width, height)`     | `new Rectangle(point, [width, height])`         |
| `color.add(0.1, 0.2, 0.3)`                | `color.add([0.1, 0.2, 0.3])`                    |
| `new PointText(x, y)`                     | `new PointText([x, y])`                         |
| `new Point('10, 20')`                     | `new Point(10, 20)`                             |

These forms stay:

- `(x, y)` where a point or size is the only argument of a method:
  `path.moveTo(10, 20)`, `point.add(1, 2)`, `item.translate(10, 0)`. Items
  take their point as one argument, `new PointText([x, y])`.
- The constructors `new Point(x, y)`, `new Size(width, height)`,
  `new Rectangle(x, y, width, height)` and `new Rectangle(point, size)`.
- Single numbers, e.g. `point.multiply(2)`.
- The documented pairs `scale(hor, ver, center)`, `shear()`, `skew()`,
  `getPixel(x, y)` and `setPixel(x, y, color)`.
- The object forms of the factories, e.g.
  `Path.circle({ center, radius, fillColor })`.

Some argument forms read differently now:

- `path.add(0, 0)` and `path.insert()` read every argument as a segment, so this
  adds two segments at the origin.
- `path.arcTo(to, radius, rotation, clockwise, large)` reads a number radius as
  both radii, and draws the SVG form whenever a rotation is given.
- `new Path({ x, y, strokeColor })` makes its segment of `x` and `y` and sets
  the other properties, which were dropped before.

## Factories for paths and shapes

The constructors of predefined paths and shapes are replaced by factory
methods.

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

## Classes

`Item.extend()` is gone. Subclass with `class extends`, and register the class
with `registerClasses()` for it to come back from JSON.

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

`paper.Symbol` and `paper.PlacedSymbol`, the aliases deprecated since 0.10, are
gone: use `SymbolDefinition` and `SymbolItem`.

## TypeScript

The package ships its own declarations, written with the sources, in place of
`dist/paper.d.ts`. The classes are types by their names, and as before through
`paper`.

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

- The declarations say where values can be `null`, e.g. `Item#parent`,
  `Curve#next`, `View#element` and the evaluators of paths and curves. Apps
  with `strictNullChecks` need to check for it.
- Properties that take one of a set of strings are unions of their values, which
  the package exports as types, e.g. `StrokeCap`, `StrokeJoin`, `BlendMode`
  and `FillRule`. A plain `string` no longer fits them.
- The values of curves, as `Curve#values` returns them, are tuples of eight
  numbers.
- Handlers are typed by their event, and the `type` of events by the types they
  can have. The `target` of a view's mouse events is an item or the view.

## Removed APIs

| Removed                                                                                         | Use instead                                              |
| ----------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `Emitter#attach()`, `detach()`, `fire()`                                                        | `on()`, `off()`, `emit()`                                |
| `Item#appendTop()`, `appendBottom()`                                                            | `addChild()`, `insertChild(0, item)`                     |
| `Item#moveAbove()`, `moveBelow()`                                                               | `insertAbove()`, `insertBelow()`                         |
| `Item#transformContent`                                                                         | `applyMatrix`                                            |
| `Item#rasterize(resolution, insert)`                                                            | `rasterize({ resolution, insert })`                      |
| `Item#fitBounds(rectangle, true)`                                                               | `fitBounds(rectangle, 'cover')`                          |
| the `type` option of `matches()` and `hitTest()`                                                | the `class` option                                       |
| the styles `leading`, `tracking`, `font`, `windingRule`                                         | `lineHeight`, `letterTracking`, `fontFamily`, `fillRule` |
| `Project#options`                                                                               | `paper.settings`                                         |
| `Project#symbols`                                                                               | `symbolDefinitions`                                      |
| `settings.scaleStrokes`                                                                         | `transform(matrix, { strokes: true })`                   |
| `Shape#shape`, `SymbolDefinition#definition`, `SymbolItem#symbol`                               | `type`, `item`, `definition`                             |
| `Raster#ppi`                                                                                    | `resolution`                                             |
| `GradientStop#rampPoint`                                                                        | `offset`                                                 |
| `PatternDefinition#tile`, a rectangle                                                           | `size`, which takes the stroke bounds by default         |
| `CurveLocation#parameter`, `Curve#getParameterAt()`, `getParameterOf()`, the `isTime` arguments | `time`, `getTimeAt()`, `getTimeOf()`                     |
| `Path#split(index, time)`                                                                       | `splitAt(location)`                                      |
| `Event#timeStamp`                                                                               | `time`                                                   |
| `View#draw()`                                                                                   | `update()`                                               |
| `View#scrollBy(delta)`                                                                          | `translate()` with the negated delta                     |
| `PaperScope#browser`                                                                            | `agent`                                                  |
| `paper.DomEvent`, `DomElement`, `Http`                                                          | the DOM's own APIs                                       |
| the properties `nearestLocation`, `nearestPoint`, `intersections`, `crossings` of `Path`        | the methods of the same names                            |
| the arguments of `PathItem#getPathData()`                                                       | `pathData`                                               |
| the range of `Path#clear(start, end)`                                                           | `removeSegments(start, end)`                             |
| the `onExport` / `onImport` options of SVG                                                      | `processNode` / `processItem`                            |
| `TextItem#range()`, `TextStory#range()`                                                         | `getRange()`                                             |
| `PaperScope.getAttribute()`, `hasAttribute()`                                                   | the `data-paper-` attributes of the element              |
| `CurveLocation.expand()`                                                                        | none                                                     |
| `PathItem#interiorPoint`                                                                        | none                                                     |
| the static methods of `Curve` on curve values                                                   | the methods of curves, e.g. `curve.getPointAtTime(t)`    |
| `Curve#getValues(matrix)`, `Curve.getValues()`                                                  | `curve.values`                                           |

The static methods of `Curve` that worked on curve values have these methods of
curves in their place:

| Removed                                                                     | Use instead                                          |
| --------------------------------------------------------------------------- | ---------------------------------------------------- |
| `Curve.getPoint(v, t)` and its siblings                                     | `curve.getPointAtTime(t)` and its siblings           |
| `Curve.getPart()`, `Curve.subdivide()`                                      | `curve.getPart(from, to)`                            |
| `Curve.getNearestTime()`                                                    | `curve.getNearestLocation(point)`                    |
| `Curve.getOverlaps()`                                                       | `curve.getIntersections(other)`, with `hasOverlap()` |
| `Curve.getMonoCurves()`, `isFlatEnough()`, `getReversals()`, `solveCubic()` | none                                                 |

## Changed behavior

**Geometry and items**

- Rectangles and ellipses start at the segment SVG starts them with: the top
  left for rectangles, the right for ellipses. Dashes then match exported
  `<rect>` and `<ellipse>` elements.
- Symbol definitions keep their items in place instead of centering them, and
  the `dontCenter` argument is gone. `place(point)` still puts the item's origin
  at the point.
- `Item#pivot` is read and written in the coordinates of the item's parent, as
  `position` is. Nothing changes for items that apply their matrix, such as
  paths and groups. For shapes, rasters, symbol items, text and items with
  `applyMatrix: false`, convert a pivot in the item's own coordinates with
  `localToGlobal()`.
- `Item#getBounds()` without arguments returns a plain `Rectangle`. `bounds` and
  `strokeBounds` return linked ones, as before.
- `Item#replaceWith()` returns a boolean instead of the item, and
  `Matrix#isInvertible()` a boolean instead of the determinant.
- `Item#removeChildren(start, null)` removes the children up to the end.
- A style set on a `SymbolItem` now fills in the properties that its
  definition's content leaves unset, as SVG's `<use>` does. Before, it had no
  effect.
- The evaluators of paths, curves and curve locations, such as
  `Path#getPointAt()`, `Curve#getTangentAtTime()` and `CurveLocation#normal`,
  are typed to return `null` where they always did at runtime: off the path, or
  for curve-times outside 0 to 1.
- A `null` `width` or `dashArray` in the options of `offset()`, `outline()` and
  `dash()` falls back to the item's.
- Applying a matrix that an item kept, with `applyMatrix = true` or
  `matrix.apply()`, scales its strokes and dashes along, so the item looks the
  same as before. SVG import applies the file's transformations the same way,
  and draws scaled strokes at their width in the file.
- `PathItem#reorient()` takes an options object,
  `reorient({ fillRule, clockwise })`, and uses the item's own `fillRule` by
  default, where it always applied the even-odd rule. `reorient(true)` becomes
  `reorient({ fillRule: 'nonzero' })`, and `reorient()` on an item with the
  default `'nonzero'` rule becomes `reorient({ fillRule: 'evenodd' })` to keep
  its result.
- A `PatternDefinition` no longer clips its item by its tile, whose `size` only
  sets how far apart the item repeats. Parts that reach beyond the tile now lie
  over the tiles around it, the left and top ones in front. To keep them cut
  off, put the item in a clipped group with a rectangle of the tile's size as
  its clip mask. Its `spacing` is `null` unless it is set.
- `offset()` and `outline()` take a `miterLimit` of `0` as given, rather than
  falling back to the default or the item's.
- `PathItem#reorient()` replaces sub-paths that touch or cross each other by
  the outlines of the area that they fill.
- The values of a stroke profile pass through a smooth stop at a slant where
  they rise or fall through it, between a smaller and a larger stop, where they
  leveled off before. Strokes with such stops get a different outline.
- `Item#name` and `Segment#name` are `null` once cleared, `Item#children`
  is `null` for items without children, and `Tool#minDistance`,
  `maxDistance` and `eventInterval` are `null` when not set. They were
  `undefined` before.
- `Project#selectedItems` lists the items in drawing order, with groups before
  their children, instead of the order they were created in.

**Text**

The text style properties take the names of CSS where it has them:

- `features` becomes `fontFeatures`, keyed by tag: `{ dlig: true, liga: false }`.
- `capitals` becomes `letterCase`, with `'uppercase'` and `'small-caps'`.
- `justifyLast` becomes `justificationLast`, with `'justify'` instead of
  `'all'`. `justification` and `justificationLast` default to `'start'`, so
  right-to-left paragraphs align to the right; left-to-right ones stay as they
  were.
- `justifySpacing` becomes `justificationRanges`, with `wordSpacing`,
  `letterSpacing` and `glyphScaling`, each as `{ min, desired, max }`.
- `startIndent`, `endIndent` and `firstLineIndent` become `indentStart`,
  `indentEnd` and `indentFirstLine`, and `tabs` becomes `tabStops`.
- `composer` merges into `lineWrap`, which takes `'paragraph'` instead of
  `'pretty'`.
- `hyphenation` is `'none'`, `'manual'` (the default, breaking only at soft
  hyphens) or `'auto'`, or an object with `minWordLength`, `minBefore`,
  `minAfter`, `mixedCase` and `maxLines` in place of `wordsLongerThan`,
  `afterFirst`, `beforeLast`, `capitalized` and `limit`.

**Tweens**

- `Tween#then()` returns a promise of what its callback returns, instead of
  the tween, so tweens can be awaited and chained like promises, and it calls
  all callbacks passed to it instead of only the last. Call `start()` on the
  tween itself, rather than on what `then()` returns.

**SVG**

- `importSVG()` imports markup, elements and the ids of elements, and no longer
  loads URLs or files. `loadSVG()` does, and returns a promise of the imported
  item, so `importSVG(url, { onLoad })` becomes `await loadSVG(url)`, and
  errors reject the promise instead of calling `onError`.
- `Project#importSVG()` of SVG that Paper.js exported makes its layers the
  project's layers again, and returns them as an array instead of a group.
- A `<use>` of an element keeps that element's own styles, and passes on its own
  only where the element sets none, as browsers draw it.

**Mouse and tool events**

- Views handle the DOM's pointer events instead of touch and mouse events, so a
  mouse or pen works on touch devices too. Paper.js's own event names stay
  `mousedown`, `mousedrag` and so on.
- `event.event` is a `PointerEvent`. Code that reads its `touches` needs to
  change. `MouseEvent` and `ToolEvent` have `button`, `buttons`, `pointerType`
  and `pressure` of their own.
- Views listen on their own element and capture the pointer while it is pressed,
  instead of listening on the document. While nothing is pressed, a view no
  longer sees moves over other elements.
- Items and views receive `mouseleave` when a touch on them ends, and views
  receive `mouseenter` once as the pointer enters, not again after every press
  and release.
- `event.modifiers` holds the state of the modifier keys when the event
  happened, rather than their current state. `Key.modifiers` still has the
  current one.

**Key events**

- Key events take their characters from the DOM's `keydown` events, as
  `event.key` gives them, instead of from `keypress` events, which browsers
  deprecated. Keys pressed with control or meta keep the case of their
  character, e.g. `'A'` for control-shift-a, and dead keys and the keys of
  input methods have no character.
- The key names that only Internet Explorer and the old Edge reported
  (`Spacebar`, `Del`, `Win`, `Esc`) are no longer translated.

**Hosted projects**

- `Project#takeChanges()` and `hasChanges()` also report items whose `data` a
  script changed in place.
- Content that loads from the host takes the style that the host gives it, not
  the project's current style.
- The host's `getItem(key)` is called `getContent(key)`, as it returns the
  content of the node.
