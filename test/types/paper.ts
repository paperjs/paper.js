// The types of the entries, as apps use them:
import paper, {
  AreaText,
  Color,
  CompoundPath,
  Curve,
  Group,
  Path,
  PathItem,
  Point,
  PointText,
  Project,
  Raster,
  Rectangle,
  Segment,
  SwatchDefinition
} from 'paper'
import type {
  BlendMode,
  HitTestOptions,
  SelectablePoint,
  StrokeCap
} from 'paper'

new Project(new paper.Size(100, 100))
// Projects and setup() take a size as an array too:
new Project([100, 100])
paper.setup([100, 100])
paper.settings.segmentSize = 6
const path = Path.circle({ center: [50, 50], radius: 20, fillColor: 'red' })
const point: Point = path.position.add(10)
const bounds: Rectangle = path.bounds
const isInside: boolean = bounds.contains({ x: 0, y: 0, width: 5, height: 5 })
// @ts-expect-error: contains() reads rectangles only by their width
bounds.contains({ from: [5, 5], to: [6, 6] })
const cap: StrokeCap = 'round'
path.strokeCap = cap
// @ts-expect-error: not a cap
path.strokeCap = 'rounded'
const mode: BlendMode = 'multiply'
path.blendMode = mode
// @ts-expect-error: not a blend mode
path.blendMode = 'mix'
// Segments only read objects with a point as their properties:
path.add(new Segment({ point: [0, 0], handleOut: [5, 6] }))
// @ts-expect-error: not a segment without its point
path.add({ handleOut: [5, 6] })
const options: HitTestOptions = { fill: true, tolerance: 2 }
const hit = path.hitTest(point, options)
const color: Color | null = path.fillColor
console.log(bounds.width, hit?.type, color?.type)
if (color) {
  color.type = 'hsb'
  // @ts-expect-error: colors only convert to color spaces
  color.type = 'gradient'
}
// @ts-expect-error: not a type of hit
path.hitTest(point, { type: 'edge' })
// Handlers are called on their item, with its own type:
path.onMouseDown = function () {
  console.log(this.segments.length)
}
// Handlers receive the events of their types, also through on():
path.onFrame = event => console.log(event.delta)
path.on('mousedown', function (event) {
  console.log(event.point.x, this.segments.length)
})
paper.view.on('frame', event => console.log(event.count))
// The types of events are those that their classes document:
path.onClick = event => console.log(event.type === 'click')
// @ts-expect-error: not a type of mouse event
path.onClick = event => console.log(event.type === 'tap')
// The target of an item's mouse events is an item, that of a view's may be
// the view:
path.onMouseDown = event => console.log(event.target.fillColor)
// @ts-expect-error: views have no fill color
paper.view.onMouseDown = event => console.log(event.target.fillColor)
path.on('custom', () => {})
// @ts-expect-error: mouse events have no count
path.on('click', event => console.log(event.count))
path.once('mousedown', event => console.log(event.point.x))
// @ts-expect-error: mouse events have no count
path.once('click', event => console.log(event.count))
path.on({
  mousedown(event) {
    console.log(event.point.x, this.segments.length)
  },
  frame: event => console.log(event.count),
  custom() {}
})
// @ts-expect-error: mouse events have no count
path.off({ click: event => console.log(event.count) })
// Projects and tweens type the events of their handlers too:
paper.project.on('activate', previous => console.log(previous?.layers.length))
// Classes take handlers of their own events only, and return themselves:
Path.on('draw', function (event) {
  console.log(this.bounds, event)
}).line([0, 0], [10, 10])
Project.off('activate', previous => console.log(previous?.layers.length))
Path.on({ drawselection() {} })
// @ts-expect-error: not an event of classes
Path.on('mousedown', () => {})
// @ts-expect-error: internal
console.log(Path.NO_INSERT, Path.events)
// Inside of subclasses, where the types of events aren't known, and for
// custom events, on() takes any handler:
class Document extends Project {
  watch() {
    this.on('change', (event: { content: boolean }) => event.content)
    this.on('custom', (count: number) => count)
  }
}
new Document().watch()
const tween = path.tweenTo({ opacity: 0 }, 100)
tween.on('update', event => console.log(event.progress))
// @ts-expect-error: not a property of the event
tween.once('update', event => console.log(event.count))
const raster = new Raster()
Raster.load('image.png').then(loaded => console.log(loaded.size.width))
raster.load().then(loaded => console.log(loaded === raster))
raster.onLoad = function () {
  console.log(this.size.width)
}
if (raster.linked) {
  raster.embed()
}
// Text ranges and groups have the text style properties of text items:
const text = new PointText({ content: 'Paper', fontSize: 12 })
text.words[0].fontSize = 24
text.getRange(0, 1).fillColor = 'red'
new Group([text]).letterCase = 'small-caps'
// @ts-expect-error: not a letter case
text.letterCase = 'caps'
// Evaluators return null off the path or the curve:
// @ts-expect-error: possibly null
console.log(path.getPointAt(10).x)
const tangent: Point | null = path.getTangentAt(10)
console.log(tangent?.angle, path.firstCurve?.getNormalAtTime(2)?.x)
// Smoothing and simplifying take ranges of segments:
new CompoundPath([path.clone()]).smooth({ from: path.segments[0], to: 2 })
path.simplify({ tolerance: 1, from: path.segments[1] })
// @ts-expect-error: not a type of smoothing
path.smooth({ type: 'bezier' })
// @ts-expect-error: not an item or the segments of a path
new CompoundPath([path.clone()]).insertChildren(0, ['M0,0'])
path.toPath({ insert: false }).toShape(false)
// @ts-expect-error: not a boolean
path.toPath('insert')
// equals() takes the forms of the constructors too:
console.log(point.equals([20, 30]), color?.equals('red'), color?.equals(null))
// @ts-expect-error: not a point
point.equals('20, 30')
// @ts-expect-error: not a type of color
new Color('lab', 1, 0, 0)
// Constructors, factories and set() take the properties of their items:
new Path({ segments: [[0, 0], [10, 10]], strokeColor: 'black', closed: true })
Path.rectangle({ from: [0, 0], to: [10, 10], radius: 2, selected: true })
path.set({ fillColor: [1, 0, 0], position: [10, 10], onMouseDown: null })
// @ts-expect-error: not a property of paths
new Path({ fillColour: 'red' })
// Unknown properties are reported where they are, not at the first one:
new Path({
  strokeColor: 'red',
  // @ts-expect-error: not a property of paths
  foo: 1
})
new CompoundPath({
  fillColor: 'red',
  // @ts-expect-error: not a property of compound paths
  foo: 1
})
new Color({
  red: 1,
  // @ts-expect-error: not a component of colors
  foo: 1
})
// @ts-expect-error: read-only
path.set({ length: 10 })
// @ts-expect-error: not a property of paths or compound paths
PathItem.create({ pathData: 'M0,0h10', fillColour: 'red' })
// @ts-expect-error: not a property of text
new PointText({ content: 'Paper', segments: [] })
// SVG export and import take their documented options:
const svg = paper.project.exportSvg({ asString: true, bounds: 'content' })
paper.project.importSvg(svg as string, { expandShapes: true })
// @ts-expect-error: not an option
path.exportSvg({ asStrings: true })
// @ts-expect-error: not a type of curve
console.log(path.curves[0].classify().type === 'wave')
// Colors take objects that describe their components:
path.fillColor = { hue: 90, saturation: 1, brightness: 1 }
// @ts-expect-error: not a component
path.fillColor = { cyan: 1 }
// Or a swatch that they refer to:
const ink = new SwatchDefinition({ color: 'red', name: 'Ink' })
const inkName: string | null = ink.name
ink.name = null
// @ts-expect-error: project on a swatch definition is read-only
ink.project = paper.project
path.fillColor = { swatch: ink, tint: 0.5 }
const swatch: SwatchDefinition | null | undefined = path.fillColor?.swatch
console.log(swatch, inkName, paper.project.definitions.swatches)
new Curve(path.firstSegment!, path.lastSegment!)
// @ts-expect-error: curves of paths are created by the paths
new Curve(path, path.firstSegment!, path.lastSegment!)
// Arcs take one of their documented forms, also on compound paths:
path.arcTo([10, 10], [20, 0]).arcBy([10, 10], false)
new CompoundPath({}).arcTo([10, 10], [20, 20], 30, true, false)
// @ts-expect-error: a radius needs the rotation and flags
path.arcTo([10, 10], 20)
// Queries take their options and the properties to match:
paper.project.getItems({ class: Path, recursive: true, name: 'path' })
// @ts-expect-error: not a boolean
paper.project.getItems({ recursive: 'yes' })
const prevented: boolean = paper.view.dispatchKeyEvent('keydown', 'a')
console.log(prevented)
// @ts-expect-error: not a type of pointer
paper.view.dispatchMouseEvent('mousedown', [0, 0], { pointerType: 'finger' })
// @ts-expect-error: command is derived from control or meta
paper.view.dispatchKeyEvent('keydown', 'a', { modifiers: { command: true } })
// set() takes the forms of the constructors:
point.set([20, 30])
bounds.set([0, 0], [10, 10])
// @ts-expect-error: no points from strings
point.set('20, 30')

// The classes are types by the scope's name too, as with 0.17's declarations:
const scopePoint: paper.Point = new paper.Point(1, 2)
const scopeItem: paper.Item = new paper.Path()
const scopeEvent: paper.MouseEvent | null = null
// @ts-expect-error functions and namespaces of the scope aren't types
const scopeKey: paper.Key | null = null
console.log(scopePoint, scopeItem, scopeEvent, scopeKey)

// Points and rectangles that belong to items, segments and curves can be
// selected, others can't:
const selectable = Path.circle({ center: [50, 50], radius: 10 })
selectable.position.selected = true
selectable.bounds.selected = true
selectable.segments[0].point.selected = true
selectable.curves[0].handle1.selected = true
const position: SelectablePoint = selectable.position
// @ts-expect-error: not a point that can be selected
new Point(0, 0).selected = true
// @ts-expect-error: not a rectangle that can be selected
new Rectangle(0, 0, 10, 10).selected = true
console.log(position)

// exportJson() returns a string, unless asked for the data:
const json: string = path.exportJson()
const data: Record<string, unknown> = path.exportJson({ asString: false })
const value: string = paper.exportJson({ a: 1 })
// @ts-expect-error: not a string
const object: string = paper.exportJson({ a: 1 }, { asString: false })
// Options with any asString still type-check:
const asString: boolean = Math.random() > 0.5
const either: string | Record<string, unknown> = path.exportJson({ asString })
const anything: unknown = paper.exportJson({ a: 1 }, { asString })
console.log(json, data, value, object, either, anything)

// Area text takes rectangles as rectangles, arrays or with x, y, width and
// height, and properties otherwise:
new AreaText(new Rectangle(20, 20, 160, 100))
new AreaText([20, 20, 160, 100])
new AreaText({ x: 20, y: 20, width: 160, height: 100 })
// @ts-expect-error: not a rectangle, nor properties
new AreaText({ point: [20, 20], size: [160, 100] })
