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

// The functionality needed to convert an SVG DOM to a Paper.js DOM.

import {
  Color,
  Gradient,
  GradientStop,
  Group,
  Item,
  Layer,
  Matrix,
  Path,
  PathItem,
  PatternDefinition,
  Point,
  PointText,
  Project,
  Raster,
  Rectangle,
  Shape,
  Size,
  Style,
  SymbolDefinition,
  SymbolItem,
  camelize,
  createSvgElement,
  fetchText,
  getDocument,
  getGeometryHash,
  getScope,
  getStyles,
  getSvgAttribute,
  getWindow,
  importJSON,
  isPlainObject,
  svgStyles,
  transformItem
} from '../internal.ts'
import type { SvgStyleType } from './svgStyles.ts'
import type { TextRange } from '../text/TextRange.ts'
import type { BlendMode } from '../canvas/blendModes.ts'

const { min, max } = Math

export type SVGImportOptions = {
  expandShapes?: boolean
  crossOrigin?: string
  fetchImages?: boolean
  insert?: boolean
  applyMatrix?: boolean
  processItem?: (arg: { item: Item; node: Element }) => Item | void
}

// What SVG elements are imported as, and what their attributes apply to:
type Target = Item | SymbolDefinition | Color | GradientStop | TextRange
// Colors that scale to the bounds of their items, see getDefinition():
type ScaledColor = Color & { _scaleToBounds?: boolean }

// The options of an import, with its state, see importSVG():
type Options = SVGImportOptions & {
  // The element that the import starts from:
  root: Element
  definitions: Record<string, Target>
  // The ids of the elements that <use> elements or getDefinitionById() are
  // currently importing, to skip circular references, as SVG does:
  used: Set<string>
  // The size that percentages refer to:
  rootSize?: Size
}
// The computed styles of the node and of its parent, see getAttribute():
type Styles = { node?: CSSStyleDeclaration; parent?: CSSStyleDeclaration }
type Importer = (node: Element, type: string, options: Options) => Item | null
// NOTE: Parameter sequence for all apply*() functions is:
// (item, value, name, node) rather than (item, node, name, value),
// so we can omit the less likely parameters from right to left.
type Applier = (
  item: Target,
  value: string,
  name: string,
  node: Element,
  styles: Styles,
  options: Options
) => Item | void
// How lengths are read: `optional` ones are null when missing, and `relative`
// percentages are fractions of 1 instead of parts of the root size, as
// gradients with gradientUnits="objectBoundingBox" need them:
type LengthOptions = {
  optional?: boolean
  relative?: boolean
  fallback?: string
}

// The absolute units of CSS in px:
const units: Record<string, number> = {
  in: 96,
  pt: 96 / 72,
  pc: 96 / 6,
  cm: 96 / 2.54,
  mm: 96 / 25.4
}

function parseLength(value: string): number {
  const unit = /(in|pt|pc|cm|mm)\s*$/.exec(value)
  return parseFloat(value) * (unit ? units[unit[1]] : 1)
}

// Returns the length of the attribute, or of the fallback where it's missing.
// Of a sequence of numbers, parseFloat() reads the first one, which is enough:
function getValue(
  node: Element,
  options: Options,
  name: string,
  read?: LengthOptions & { optional?: false }
): number
function getValue(
  node: Element,
  options: Options,
  name: string,
  read: LengthOptions
): number | null
function getValue(
  node: Element,
  options: Options,
  name: string,
  { optional, relative, fallback }: LengthOptions = {}
): number | null {
  const value = getSvgAttribute(node, name) || fallback
  const length = value == null ? (optional ? null : 0) : parseLength(value)
  return value && /%\s*$/.test(value)
    ? length! /
      100 * (
        relative
          ? 1
          : options.rootSize![/x|^width/.test(name) ? 'width' : 'height']
      )
    : length
}

function getLengthPair(
  node: Element,
  options: Options,
  [name1, name2]: [string, string],
  read: LengthOptions
): [number, number] | null {
  const value1 = getValue(node, options, name1, read)
  const value2 = getValue(node, options, name2, read)
  return value1 == null || value2 == null ? null : [value1, value2]
}

function getPoint(
  node: Element,
  options: Options,
  names?: [string, string],
  read?: LengthOptions & { optional?: false }
): Point
function getPoint(
  node: Element,
  options: Options,
  names: [string, string],
  read: LengthOptions
): Point | null
function getPoint(
  node: Element,
  options: Options,
  names: [string, string] = ['x', 'y'],
  read: LengthOptions = {}
): Point | null {
  const pair = getLengthPair(node, options, names, read)
  return pair && new Point(pair)
}

function getSize(
  node: Element,
  options: Options,
  names?: [string, string],
  read?: LengthOptions & { optional?: false }
): Size
function getSize(
  node: Element,
  options: Options,
  names: [string, string],
  read: LengthOptions
): Size | null
function getSize(
  node: Element,
  options: Options,
  names: [string, string] = ['width', 'height'],
  read: LengthOptions = {}
): Size | null {
  const pair = getLengthPair(node, options, names, read)
  return pair && new Size(pair)
}

// Converts a string attribute value to the given type:
function convertValue(
  value: string,
  type: SvgStyleType,
  lookup?: Record<string, string | boolean> | null,
  options?: Options
): unknown {
  // Lookups have their own 'none', and that of dash arrays is an empty one:
  return type === 'lookup'
    ? lookup![value]
    : value === 'none'
      ? type === 'array'
        ? []
        : null
      : type === 'number'
        ? parseLength(value)
        : type === 'array'
          ? value.split(/[\s,]+/g).map(parseLength)
          : type === 'color'
            ? getDefinition(value, options!) || value
            : // Only the order of fill and stroke matters, without markers:
              type === 'order'
              ? /^(markers\s+)?stroke\b/.test(value)
                ? 'stroke'
                : 'fill'
              : value
}

// Importer functions for various SVG node types

function importGroup(
  node: Element,
  type: string,
  options: Options
): Item | null {
  const isClip = type === 'clippath' || type === 'mask'
  const isDefs = type === 'defs'
  const isRoot = node === options.root
  // Paper.js marks the groups of its layers, see svgExport:
  const ctor = node.hasAttribute('data-paper-layer') ? Layer : Group
  let item: Item = new ctor()
  const parentSize = options.rootSize
  const children: Item[] = []
  // The group's style is the default of its content, see importWithStyle().
  // The attributes of patterns describe their tiles, see importPattern():
  const style =
    isClip || isDefs || type === 'pattern'
      ? getScope().project._currentStyle
      : new Style(applyAttributes(item, node, options)._style)
  if (type === 'svg' && !isRoot) {
    // Percentages inside nested <svg> elements refer to their size:
    options.rootSize = new Size(
      getValue(node, options, 'width', { fallback: '100%' }),
      getValue(node, options, 'height', { fallback: '100%' })
    )
  }
  importWithStyle(style, () => {
    if (isRoot) {
      // Import all defs first, as they can be anywhere, e.g. last in the
      // exports of Affinity Designer:
      for (const defs of node.querySelectorAll('defs')) {
        importNode(defs, options)
      }
    }
    for (const childNode of node.childNodes) {
      let child: Item | null
      if (
        childNode.nodeType === 1 &&
        !/^defs$/i.test(childNode.nodeName) &&
        (child = importNode(childNode as Element, options))
      ) {
        children.push(child)
      }
    }
    item.addChildren(children)
    // Clip paths are reduced (unboxed) and their attributes applied at the end.
    if (isClip) {
      item = applyAttributes(item.reduce(), node, options)
      if (
        type === 'mask' &&
        !isClipMask(item, getSvgAttribute(node, 'mask-type') === 'alpha')
      ) {
        console.warn(`Approximating SVG mask '${node.id}' as a clipping mask.`)
      }
    }
  })
  options.rootSize = parentSize
  if (isClip || isDefs) {
    // We don't want the defs in the DOM:
    item.remove()
    return null
  }
  return item
}

// Masks are imported as clip masks, which is only exact when they consist
// of opaque, solid white shapes, or of any opaque shapes when their
// mask-type is 'alpha':
function isClipMask(item: Item, isAlpha: boolean): boolean {
  if (item.opacity !== 1) {
    return false
  }
  if (item instanceof Group) {
    return item._children.every(child => isClipMask(child, isAlpha))
  }
  const color = item.fillColor
  return (
    (item instanceof PathItem || item instanceof Shape) &&
    !item.hasStroke() &&
    !!color &&
    !color.gradient &&
    !color.pattern &&
    color.alpha === 1 && (
      // White in any color type:
      isAlpha || (
        color.brightness === 1 &&
        color.saturation === 0
      )
    )
  )
}

function importPoly(node: Element, type: string): Path {
  const coords = node.getAttribute('points')?.match(
    /[+-]?(?:\d*\.\d+|\d+\.?)(?:[eE][+-]?\d+)?/g
  ) ?? []
  const points: Point[] = []
  for (let i = 0; i < coords.length; i += 2) {
    points.push(new Point(parseFloat(coords[i]), parseFloat(coords[i + 1])))
  }
  const path = new Path(points)
  if (type === 'polygon') {
    path.closePath()
  }
  return path
}

function importPath(node: Element): PathItem {
  return PathItem.create(node.getAttribute('d') ?? '')
}

function importGradient(node: Element, type: string, options: Options): null {
  const id = (getSvgAttribute(node, 'href') ?? '').substring(1)
  const definition = getDefinitionById(id, options)
  const radial = type === 'radialgradient'
  let gradient: Gradient
  if (definition instanceof Color && definition.gradient) {
    // Gradients are always wrapped in a Color object, so get the
    // gradient object from there.
    gradient = definition.gradient
    // Create a clone if radial setting is different:
    if (gradient.radial !== radial) {
      gradient = gradient.clone()
      gradient.radial = radial
    }
  } else {
    const stops: GradientStop[] = []
    for (const child of node.children) {
      stops.push(applyAttributes(new GradientStop(), child, options))
    }
    if (stops.length < 2) {
      // SVG paints single-stop gradients as a solid fill of that stop's color,
      // and zero-stop gradients as transparent ('none'):
      const solid = stops.length
        ? stops[0].color.clone()
        : definition instanceof Color
          ? definition.clone()
          : new Color(0, 0, 0, 0)
      applyAttributes(solid, node, options)
      return null
    }
    gradient = new Gradient(stops, radial)
  }
  let origin: Point
  let destination: Point
  let highlight: Point | null = null
  const scaleToBounds = (
    getSvgAttribute(node, 'gradientUnits') !== 'userSpaceOnUse'
  )
  // Percentages are relative to the bounds if scaleToBounds is true:
  const get = (name: string, fallback: string) =>
    getValue(node, options, name, { relative: scaleToBounds, fallback })
  if (radial) {
    origin = new Point(get('cx', '50%'), get('cy', '50%'))
    destination = origin.add(get('r', '50%'), 0)
    highlight = getPoint(node, options, ['fx', 'fy'], {
      optional: true,
      relative: scaleToBounds
    })
  } else {
    origin = new Point(get('x1', '0%'), get('y1', '0%'))
    destination = new Point(get('x2', '100%'), get('y2', '0%'))
  }
  const color: ScaledColor = applyAttributes(
    new Color(gradient, origin, destination, highlight), node, options
  )
  color._scaleToBounds = scaleToBounds
  // We don't return the gradient, since we only need a reference to it in
  // definitions, which is created in applyAttributes()
  return null
}

function importPattern(node: Element, type: string, options: Options): null {
  // SVG draws the content of tiles relative to their top left corner, or
  // maps the viewBox onto them. Patterns are no clip paths or definitions,
  // which have no groups:
  const item = importGroup(node, type, options)!
  const tile = new Rectangle(getPoint(node, options), getSize(node, options))
  const viewBox = getSvgAttribute(node, 'viewBox')
  const matrix = new Matrix().translate(tile.point)
  if (viewBox) {
    const rect = new Rectangle(convertValue(viewBox, 'array') as number[])
    matrix
      .scale(tile.size.divide(rect.size))
      .translate(rect.point.negate())
  }
  transformItem(item, matrix)
  // SVG clips the content of patterns by their tiles:
  const content = tile.contains(item.strokeBounds)
    ? item
    : new Group({
        children: [Path.rectangle(tile), item],
        clipped: true,
        insert: false
      })
  const color: ScaledColor = applyAttributes(
    new Color(new PatternDefinition(content, { size: tile.size })),
    node,
    options
  )
  // Emulate SVG's patternUnits="objectBoundingBox" when the content scales
  // with the tiles, through the viewBox or patternContentUnits. NOTE: Scaling
  // the color can't emulate content in user space on tiles in the bounds, the
  // default, or the reverse, which import unscaled:
  const isContentScaled = (
    !!viewBox ||
    getSvgAttribute(node, 'patternContentUnits') === 'objectBoundingBox'
  )
  color._scaleToBounds = (
    isContentScaled &&
    getSvgAttribute(node, 'patternUnits') !== 'userSpaceOnUse'
  )
  // As with gradients, the color is only needed in definitions, which
  // applyAttributes() adds it to:
  return null
}

// NOTE: All importers are lowercase, since some DOMs, such as jsdom, use
// uppercase values for nodeName.
const importers: Record<string, Importer> = {
  // https://www.w3.org/TR/SVG/struct.html#Groups
  g: importGroup,
  // https://www.w3.org/TR/SVG/struct.html#NewDocument
  svg: importGroup,
  clippath: importGroup,
  // https://www.w3.org/TR/SVG/masking.html#Masking
  mask: importGroup,
  // https://www.w3.org/TR/SVG/shapes.html#PolygonElement
  polygon: importPoly,
  // https://www.w3.org/TR/SVG/shapes.html#PolylineElement
  polyline: importPoly,
  // https://www.w3.org/TR/SVG/paths.html
  path: importPath,
  // https://www.w3.org/TR/SVG/pservers.html#LinearGradients
  lineargradient: importGradient,
  // https://www.w3.org/TR/SVG/pservers.html#RadialGradients
  radialgradient: importGradient,
  // https://www.w3.org/TR/SVG/pservers.html#Patterns
  pattern: importPattern,

  // https://www.w3.org/TR/SVG/struct.html#ImageElement
  image(node, type, options) {
    const source = getSvgAttribute(node, 'href') ?? ''
    // Untrusted SVG may link to local files or internal URLs:
    if (options.fetchImages === false && !/^data:/.test(source)) {
      return null
    }
    const raster = new Raster({ crossOrigin: options.crossOrigin, source })
    // NOTE: 'slice' is treated as 'meet', as it requires clipping.
    const align = (
      /none|x(Min|Mid|Max)Y(Min|Mid|Max)/.exec(
        getSvgAttribute(node, 'preserveAspectRatio') ?? ''
      ) ||
      [null, 'Mid', 'Mid']
    )
    const { rootSize } = options
    raster.on('load', () => {
      // Snapshot enclosing rootSize before importGroup restores parentSize:
      const imageOptions = { ...options, rootSize }
      // Keep the image's own pixels, and scale it to the size given
      // in SVG, instead of resampling it to that size. Without a
      // size, use the image's own, as browsers do (SVG 2):
      const imageSize = raster.size
      let size = (
        getSize(node, imageOptions, ['width', 'height'], { optional: true }) ??
        imageSize
      )
      let point = getPoint(node, imageOptions)
      if (align[0] !== 'none') {
        // Scale uniformly, and align the image in its box:
        const factors: Record<string, number> = { Min: 0, Mid: 0.5, Max: 1 }
        const fitted = imageSize.multiply(
          min(
            size.width / imageSize.width,
            size.height / imageSize.height
          )
        )
        point = point.add(
          size.subtract(fitted).multiply(
            [factors[align[1]], factors[align[2]]]
          )
        )
        size = fitted
      }
      // Since x and y start from the top left of an image, add
      // half of its size. We also need to take the raster's matrix
      // into account, which will be defined by the time the load
      // event is called.
      const center = point.add(size.divide(2))
      raster._matrix.append(
        new Matrix().translate(center).scale(size.divide(imageSize))
      )
    })
    return raster
  },

  // https://www.w3.org/TR/SVG/struct.html#SymbolElement
  symbol(node, type, options) {
    // The content of a symbol takes the style of each <use> element that
    // places it, not of where it is defined, see Style#_get(), so it starts
    // from no style at all. Symbols are no clip paths or definitions, which
    // have no groups:
    const definition = new SymbolDefinition(
      importWithStyle(new Style(), () => importGroup(node, type, options)!)
    )
    // As with gradients, the definition is only needed in definitions, which
    // applyAttributes() adds it to:
    applyAttributes(definition, node, options)
    return null
  },

  // https://www.w3.org/TR/SVG/struct.html#DefsElement
  defs: importGroup,

  // https://www.w3.org/TR/SVG/struct.html#UseElement
  use(node, type, options) {
    const id = (getSvgAttribute(node, 'href') ?? '').substring(1)
    const definition = getDefinitionById(id, options)
    const point = getPoint(node, options)
    let item: Item | null = null
    if (definition instanceof SymbolDefinition) {
      // When placing symbols, we need to take both point and matrix
      // into account. place() does the right thing:
      item = definition.place(point)
    } else if (definition && !options.used.has(id)) {
      // Import other items again in place, as they inherit the styles
      // of the <use> element instead of where they are defined, as from
      // a <g>, see importGroup(), and keep their own. Rasters are only
      // positioned once their image has loaded, which clones would miss:
      options.used.add(id)
      item = importWithStyle(
        new Style(applyAttributes(new Group(), node, options)._style),
        // The definition was found by its element:
        () => importNode(getElementById(id)!, options)?.translate(point) ?? null
      )
      options.used.delete(id)
    }
    return item
  },

  // https://www.w3.org/TR/SVG/shapes.html#InterfaceSVGCircleElement
  circle(node, type, options) {
    return Shape.circle(
      getPoint(node, options, ['cx', 'cy']),
      getValue(node, options, 'r')
    )
  },

  // https://www.w3.org/TR/SVG/shapes.html#InterfaceSVGEllipseElement
  ellipse(node, type, options) {
    // We only use object literal notation where the default one is not
    // supported (e.g. center / radius of Shape.ellipse()).
    return Shape.ellipse({
      center: getPoint(node, options, ['cx', 'cy']),
      radius: getSize(node, options, ['rx', 'ry'])
    })
  },

  // https://www.w3.org/TR/SVG/shapes.html#RectElement
  rect(node, type, options) {
    // A missing rx or ry takes the value of the other one:
    const rx = getValue(node, options, 'rx', { optional: true })
    const ry = getValue(node, options, 'ry', { optional: true })
    return Shape.rectangle(
      new Rectangle(getPoint(node, options), getSize(node, options)),
      new Size(rx == null ? ry || 0 : rx, ry == null ? rx || 0 : ry)
    )
  },

  // https://www.w3.org/TR/SVG/shapes.html#LineElement
  line(node, type, options) {
    return Path.line(
      getPoint(node, options, ['x1', 'y1']),
      getPoint(node, options, ['x2', 'y2'])
    )
  },

  text: importText,

  // https://www.w3.org/TR/SVG/struct.html#SwitchElement
  // Conditional attributes are ignored and all children are rendered.
  switch: importGroup
}

function importText(node: Element, type: string, options: Options): Item {
  // NOTE: Lists of x, y, dx and dy, with one value per character, aren't
  // read, nor is lengthAdjust, and gradients on <tspan> elements aren't scaled
  // to the text's bounds:
  const text = new PointText(
    getPoint(node, options).add(getPoint(node, options, ['dx', 'dy']))
  )
  // Lines are placed in <tspan> elements with their own y, as exported by
  // Paper.js and other editors:
  const lineNodes = Array.from(node.children).filter(
    child => /^tspan$/i.test(child.nodeName) && child.hasAttribute('y')
  )
  const lines = lineNodes.length > 1 ? lineNodes : [node]
  // The <tspan> elements, outer ones first, with the part of the content that
  // they hold, in the text of their line, see getLineContent():
  const spans: { node: Element; start: number; end: number }[] = []
  const addSpans = (parent: Element, position: number): number => {
    for (const child of parent.childNodes) {
      if (child.nodeType === 1) {
        const element = child as Element
        const span = /^tspan$/i.test(element.nodeName) && {
          node: element,
          start: position,
          end: position
        }
        if (span) {
          spans.push(span)
        }
        position = addSpans(element, position)
        if (span) {
          span.end = position
        }
      } else {
        position += child.textContent?.length ?? 0
      }
    }
    return position
  }
  const contents: string[] = []
  let offset = 0
  for (const line of lines) {
    const lineText = line.textContent ?? ''
    const { content: lineContent, positions } = getLineContent(lineText)
    const count = spans.length
    // A line's own <tspan> holds the styles of its paragraph:
    if (line !== node) {
      spans.push({ node: line, start: 0, end: lineText.length })
    }
    addSpans(line, 0)
    for (let i = count; i < spans.length; i++) {
      const span = spans[i]
      span.start = offset + positions[span.start]
      span.end = offset + positions[span.end]
    }
    contents.push(lineContent)
    offset += lineContent.length + 1
  }
  const content = contents.join('\n')
  text.content = content
  // `rotate` turns the letters by one angle, or by a list of angles for one
  // letter each, of which the last one is for all letters that follow:
  const applyRotation = (element: Element, start: number, end: number) => {
    const angles = (element.getAttribute('rotate') ?? '')
      .split(/[\s,]+/)
      .map(parseFloat)
      .filter(isFinite)
    let index = 0
    for (let i = start; i < end && index < angles.length;) {
      const size = String.fromCodePoint(content.codePointAt(i)!).length
      const isLast = index === angles.length - 1
      // Line breaks aren't letters:
      if (content[i] !== '\n') {
        text.getRange(i, isLast ? end : i + size).letterRotation =
          angles[index++]
      }
      i += size
    }
  }
  // Apply the text's own attributes first, as setting its style sets that of
  // all its runs, then those of its <tspan> elements to their runs:
  const item = applyAttributes(text, node, options)
  applyRotation(node, 0, content.length)
  for (const { node: span, start, end } of spans) {
    if (start < end) {
      applyAttributes(text.getRange(start, end), span, options)
      // Pieces with a place of their own are turned along their lines, as on
      // paths, which point text can't follow:
      if (
        lines.includes(span) ||
        !(span.hasAttribute('x') || span.hasAttribute('y'))
      ) {
        applyRotation(span, start, end)
      }
    }
  }
  return item
}

// SVG leaves out the white space at the start and the end of a line, and
// renders line breaks with the white space around them as one space, as
// between the elements of pretty-printed SVG. Returns the content of the line,
// with the positions in it of those in the text:
function getLineContent(text: string): {
  content: string
  positions: number[]
} {
  let content = ''
  const positions: number[] = []
  // Takes the text up to `end` into the content, or leaves it out:
  const take = (end: number, isKept: boolean) => {
    for (let i = positions.length; i < end; i++) {
      positions.push(content.length)
      if (isKept) {
        content += text[i]
      }
    }
  }
  for (const { 0: space, index } of text.matchAll(/\s*\n\s*|^\s+|\s+$/g)) {
    const end = index + space.length
    take(index, true)
    take(end, false)
    if (index > 0 && end < text.length) {
      content += ' '
    }
  }
  take(text.length, true)
  positions.push(content.length)
  return { content, positions }
}

// Attributes and Styles

function applyTransform(
  item: Target,
  value: string,
  name: string,
  node: Element
) {
  if ('transform' in item) {
    // https://www.w3.org/TR/SVG/types.html#DataTypeTransformList
    // Split into commands, each with its values after the '(':
    const transforms = (node.getAttribute(name) || '').split(/\)\s*/g)
    const matrix = new Matrix()
    for (const transform of transforms) {
      if (!transform) break
      const parts = transform.split(/\(\s*/)
      const command = parts[0].trim()
      const v = parts[1].split(/[\s,]+/g).map(parseFloat)
      switch (command) {
        case 'matrix':
          matrix.append(new Matrix(v[0], v[1], v[2], v[3], v[4], v[5]))
          break
        case 'rotate':
          matrix.rotate(v[0], new Point(v[1] || 0, v[2] || 0))
          break
        case 'translate':
          matrix.translate(v[0], v[1] || 0)
          break
        case 'scale':
          matrix.scale(v)
          break
        case 'skewX':
          matrix.skew(v[0], 0)
          break
        case 'skewY':
          matrix.skew(0, v[0])
          break
      }
    }
    // Items transform as SVG describes it, whatever the settings say:
    if (item instanceof Item) {
      transformItem(item, matrix)
    } else {
      item.transform(matrix)
    }
  }
}

function applyClipMask(
  item: Target,
  value: string,
  name: string,
  node: Element,
  styles: Styles,
  options: Options
) {
  // https://www.w3.org/TR/SVG/masking.html#ClipPathProperty
  const definition = getDefinition(value, options)
  if (definition instanceof Item) {
    const clip = definition.clone()
    clip.clipMask = true
    // If item is already a group, move the clip-path inside
    if (item instanceof Group) {
      item.insertChild(0, clip)
    } else {
      return new Group([clip, item as Item])
    }
  }
}

function applyOpacity(item: Target, value: string, name: string) {
  // https://www.w3.org/TR/SVG/painting.html#FillOpacityProperty
  // https://www.w3.org/TR/SVG/painting.html#StrokeOpacityProperty
  const color = (
    'fillColor' in item &&
    item[name === 'fill-opacity' ? 'fillColor' : 'strokeColor']
  )
  if (color) {
    color.alpha = parseFloat(value)
  }
}

// The primitives that svgExport writes for a shadow after its blur:
const shadowPrimitives = 'feOffset,feFlood,feComposite,feComposite'

// Reads the shadow of a <filter> with the primitives that svgExport writes for
// it, and only these, or null for any other filter:
function getFilterShadow(filter: Element | null) {
  const nodes = Array.from(filter?.children ?? [])
  const names = nodes.map(node => node.nodeName).join()
  const hasBlur = names === `feGaussianBlur,${shadowPrimitives}`
  if (!hasBlur && names !== shadowPrimitives) {
    return null
  }
  const blur = hasBlur ? nodes[0] : null
  const [offset, flood] = nodes.slice(hasBlur ? 1 : 0)
  const color = new Color(flood.getAttribute('flood-color') || 'black')
  const opacity = flood.getAttribute('flood-opacity')
  if (opacity) {
    color.alpha *= parseFloat(opacity)
  }
  return {
    color,
    // Canvas blurs with a standard deviation of half the shadow blur:
    blur: blur ? 2 * parseFloat(blur.getAttribute('stdDeviation') ?? '') : 0,
    offset: new Point(
      parseFloat(offset.getAttribute('dx') ?? '') || 0,
      parseFloat(offset.getAttribute('dy') ?? '') || 0
    )
  }
}

// Reads the shadow of a single CSS drop-shadow(), with its color before or
// after its lengths, of which its blur radius equals the shadow blur:
function getCssShadow(value: string) {
  const match = value.match(/^\s*drop-shadow\((.*)\)\s*$/)
  const color = match?.[1].match(
    /(?:rgba?|hsla?)\([^)]*\)|#[0-9a-f]+|\b[a-z]+\b/i
  )
  const lengths = match?.[1].replace(color?.[0] ?? '', '').match(/-?[\d.]+/g)
  return lengths && lengths.length >= 2
    ? {
        color: new Color(color?.[0] ?? 'black'),
        blur: parseFloat(lengths[2]) || 0,
        offset: new Point(parseFloat(lengths[0]), parseFloat(lengths[1]))
      }
    : null
}

// The appliers of the attributes, those of the styles first, as transforms
// affect gradient fills, and 'stroke' comes before 'stroke-opacity' (#694):
const attributes: Record<string, Applier> = {}
// The attributes of styles that the content of groups inherits, and that of
// <use> elements too, see importers.use:
const inheritedAttributes = new Set<string>()

for (const entry of Object.values(svgStyles)) {
  const { attribute, property, type, fromSVG } = entry
  if (property in Style.prototype) {
    inheritedAttributes.add(attribute)
  }
  attributes[attribute] = function (item, value, name, node, styles, options) {
    if (property in item) {
      // The style properties are set by their names:
      const values: Record<string, any> = item
      values[property] = convertValue(value, type, fromSVG, options)
      if (type === 'color') {
        // Do not use result of convertValue() above, since calling
        // the setter will convert a color and clone it if necessary
        const color: ScaledColor | null = values[property]
        // Emulate SVG's gradientUnits="objectBoundingBox"
        if (color?._scaleToBounds) {
          const { bounds } = item as Item
          color.transform(
            new Matrix().translate(bounds.point).scale(bounds.size)
          )
        }
      }
    }
  }
}

Object.assign(attributes, {
  'id'(item, value, name, node, styles, options) {
    options.definitions[value] = item
    // Item names can't consist only of numbers, see #1754:
    if ('name' in item && value !== String(Number(value))) {
      item.name = value
    }
  },

  'fill-opacity': applyOpacity,
  'stroke-opacity': applyOpacity,

  'visibility'(item, value) {
    if ('visible' in item) {
      item.visible = value === 'visible'
    }
  },

  'display'(item, value) {
    if ('visible' in item) {
      item.visible = value !== 'none'
    }
  },

  'filter'(item, value) {
    // Read shadows, as svgExport writes them, or as CSS drop-shadow().
    // Groups don't draw shadows, so leave them out (#1003):
    const id = value && getDefinitionId(value)
    const shadow = (
      value &&
      !(item instanceof Group) &&
      'shadowColor' in item && (
        /^url\(/.test(value)
          ? id && getFilterShadow(getElementById(id))
          : getCssShadow(value)
      )
    )
    if (shadow) {
      item.shadowColor = shadow.color
      item.shadowBlur = shadow.blur
      item.shadowOffset = shadow.offset
    }
  },

  // Paper.js's own blend modes, which CSS doesn't have, see svgExport:
  'data-paper-blend-mode'(item, value) {
    if ('blendMode' in item) {
      item.blendMode = value as BlendMode
    }
  },

  'font-style'(item, value) {
    // Paper.js combines the font style with the weight. Applied after
    // font-weight, which comes first as one of the svgStyles. Browsers
    // report the computed weight, so normal comes as 400:
    if ('fontWeight' in item) {
      const weight = `${item.fontWeight}`.replace(
        /\s*\b(italic|oblique)\b/gi,
        ''
      )
      if (/^(italic|oblique)$/i.test(value)) {
        const style = value.toLowerCase()
        item.fontWeight = /^(normal|400)$/.test(weight)
          ? style
          : `${weight} ${style}`
      } else if (value === 'normal') {
        item.fontWeight = weight || 'normal'
      }
    }
  },

  'letter-spacing'(item, value) {
    // Convert to letter tracking, in thousandths of an em. 'normal' is 0:
    if ('letterTracking' in item) {
      const amount = parseFloat(value) || 0
      item.letterTracking = (
        1000 * (
          /em$/.test(value)
            ? amount
            : amount / parseFloat(`${item.fontSize}`)
        )
      )
    }
  },

  'stop-color'(item, value) {
    // https://www.w3.org/TR/SVG/pservers.html#StopColorProperty
    if ('color' in item) {
      item.color = value
    }
  },

  'stop-opacity'(item, value) {
    // https://www.w3.org/TR/SVG/pservers.html#StopOpacityProperty
    // NOTE: It is important that this is applied after stop-color!
    if (item instanceof GradientStop) {
      item.color.alpha = parseFloat(value)
    }
  },

  'offset'(item, value) {
    // https://www.w3.org/TR/SVG/pservers.html#StopElementOffsetAttribute
    if ('offset' in item) {
      item.offset = parseFloat(value) / (/%$/.test(value) ? 100 : 1)
    }
  },

  // Wrap items with clip-path/mask after element-level styles, filters and
  // opacities have applied, before transforms wrap the clipped group:
  'clip-path': applyClipMask,
  // Masks can only be approximated as clip masks, see isClipMask():
  'mask': applyClipMask,

  'gradientTransform': applyTransform,
  'patternTransform': applyTransform,
  'transform': applyTransform,

  'viewBox'(item, value, name, node, styles, options) {
    // https://www.w3.org/TR/SVG/coords.html#ViewBoxAttribute
    // This is either a top-level svg node, or the container for a symbol:
    if (item instanceof Group) {
      const rect = new Rectangle(convertValue(value, 'array') as number[])
      const size = getSize(node, options, ['width', 'height'], {
        optional: true
      })
      if (getAttribute(node, 'overflow', styles) !== 'visible') {
        // Clip the group to the viewBox:
        const clip = Shape.rectangle(rect)
        clip.clipMask = true
        item.addChild(clip)
      }
      transformItem(
        item,
        new Matrix()
          .scale(size?.divide(rect.size) ?? 1)
          .translate(rect.point.negate())
      )
    }
  }
} satisfies Record<string, Applier>)

function getAttribute(node: Element, name: string, styles: Styles) {
  // Inline styles override presentation attributes, as in CSS. After
  // them, see if the given attribute is defined, and finally, if there is
  // a style applied through CSS rules, filtering out inheritance from
  // their parents.
  const { style } = node as Partial<ElementCSSInlineStyle>
  let value: string | null | undefined = (
    style?.getPropertyValue(name) ||
    node.getAttribute(name)
  )
  if (!value && style) {
    const computed = styles.node?.getPropertyValue(name)
    if (computed !== styles.parent?.getPropertyValue(name)) {
      value = computed
    }
  }
  return value
}

// Applies the SVG styles and attributes of the node to the item, which the
// 'clip-path' attribute can wrap in a group, leaving out the `skipped` ones:
function applyAttributes<T extends Target>(
  item: T,
  node: Element,
  options: Options,
  skipped?: Set<string>
): T extends Item ? Item : T {
  const isRoot = node === options.root
  const styles: Styles = {
    node: getStyles(node),
    // Do not check for inheritance if this is root, to make the
    // default SVG settings stick.
    parent: isRoot ? undefined : getStyles(node.parentNode as Element)
  }
  // DOMs on Node.js, such as happy-dom and jsdom, don't compute SVG styles,
  // so start the root with SVG's initial fill, as it differs from the default
  // in Paper.js:
  if (isRoot && !styles.node?.getPropertyValue('fill') && 'fillColor' in item) {
    item.fillColor = 'black'
  }
  let result: Target = item
  for (const [name, apply] of Object.entries(attributes)) {
    const value = (
      !skipped?.has(name) &&
      getAttribute(node, name, styles)
    )
    // 'clip-path' attribute returns a new item, support it here:
    if (value) {
      result = apply(result, value, name, node, styles, options) || result
    }
  }
  return result as T extends Item ? Item : T
}

function getDefinitionById(id: string, options: Options): Target | undefined {
  // Definitions can be referenced before they appear in the document,
  // so import them on demand, see #1146. Guard against cyclic references:
  if (id && !options.definitions[id] && !options.used.has(id)) {
    const node = getElementById(id)
    if (node) {
      importNode(node, options)
    }
  }
  return options.definitions[id]
}

function getDefinitionId(value: string): string | undefined {
  // When url() comes from a style property, '#' seems to be missing on
  // WebKit. We also get variations of quotes or no quotes, single or
  // double, so handle it all with one regular expression:
  const match = value.match(/\((?:["'#]*)([^"')]+)/)
  const name = match?.[1]
  const window = getWindow()
  return name && window
    ? // This is required by Firefox, which can produce absolute
      // urls for local gradients, see #1001:
      name.replace(window.location.href.split('#')[0] + '#', '')
    : name
}

function getDefinition(value: string, options: Options): Target | undefined {
  const id = getDefinitionId(value)
  const definition = id ? getDefinitionById(id, options) : undefined
  // Patch in support for SVG's gradientUnits="objectBoundingBox" through
  // Color#_scaleToBounds, with a clone that can be transformed when used:
  if (
    definition instanceof Color &&
    (definition as ScaledColor)._scaleToBounds
  ) {
    const color: ScaledColor = definition.clone()
    color._scaleToBounds = true
    return color
  }
  return definition
}

// Returns the element's data: its data-* attributes with camelized names,
// as in `dataset`, merged with Paper.js's own JSON in data-paper-data:
function getData(node: Element): Record<string, any> | null {
  let data: Record<string, any> | null = null
  const json = node.getAttribute('data-paper-data')
  for (const { name, value } of node.attributes) {
    const match = name.match(/^data-(?!paper-)(.+)$/)
    if (match) {
      data ??= {}
      data[camelize(match[1])] = value
    }
  }
  return json ? Object.assign(data ?? {}, JSON.parse(json)) : data
}

// Restores the names and data of segments as svgExport stores them, unless
// another editor changed the path so that their indices don't fit anymore:
function setSegmentsData(item: PathItem, node: Element) {
  const json = node.getAttribute('data-paper-segments')
  if (json) {
    const entries = JSON.parse(json)
    const paths = item._getPaths()
    const segments = paths.flatMap(path => path._segments)
    if (max(...Object.keys(entries).map(Number)) < segments.length) {
      for (const [index, entry] of Object.entries<any>(entries)) {
        const segment = segments[+index]
        if (entry.name) {
          segment.name = entry.name
        }
        if (entry.data) {
          segment._data = entry.data
        }
      }
    }
  }
}

// Restores the item that svgExport wrote as what its effects and stroke profile
// draw, from its JSON, unless another editor changed what it wrote since:
function restoreItem(node: Element, options: Options): Item | null {
  const json = node.getAttribute('data-paper-item')
  if (json) {
    const { check, item } = JSON.parse(json)
    // Stored items can hold rasters that link to files or URLs too:
    if (
      check === getGeometryHash(node) &&
      !(options.fetchImages === false && hasLinkedRaster(item))
    ) {
      // Restore against clean Paper defaults so enclosing SVG styles (e.g.
      // black default fill on a <defs> wrapper <svg>) don't leak into items:
      return importWithStyle(new Style(), () => importJSON(item) as Item)
    }
  }
  return null
}

// Checks if the JSON of items holds a raster with an image to fetch:
function hasLinkedRaster(json: unknown): boolean {
  return Array.isArray(json)
    ? json[0] === 'Raster' &&
      typeof json[1]?.source === 'string' &&
      !/^data:/.test(json[1].source) ||
      json.some(hasLinkedRaster)
    : isPlainObject(json) && Object.values(json as object).some(hasLinkedRaster)
}

let sandbox: HTMLIFrameElement | undefined

function getSandbox(): HTMLElement {
  // Imported SVG nodes are attached to a document so that their styles
  // can be computed. Use a sandboxed iframe instead of the page itself,
  // so nothing in the SVG can run code or load resources (#2100).
  // Recreate it if it was removed from the page, as its document is
  // gone then too.
  if (!sandbox?.contentDocument) {
    const document = getDocument()!
    sandbox = document.createElement('iframe')
    // Without 'allow-scripts', no scripts or event handlers can run.
    // 'allow-same-origin' gives us access to the iframe's document.
    sandbox.setAttribute('sandbox', 'allow-same-origin')
    // Don't use `display: none`, as browsers then stub some SVG APIs:
    sandbox.style.cssText = (
      'position: absolute; visibility: hidden;' +
      ' width: 0; height: 0; border: 0'
    )
    document.body.appendChild(sandbox)
    const sandboxDocument = sandbox.contentDocument!
    const meta = sandboxDocument.createElement('meta')
    meta.httpEquiv = 'Content-Security-Policy'
    meta.content = "default-src 'none'; style-src 'unsafe-inline'"
    sandboxDocument.head.appendChild(meta)
  }
  return sandbox.contentDocument!.body
}

function getElementById(id: string): Element | null {
  return getSandbox().ownerDocument.getElementById(id)
}

function importNode(node: Element, options: Options): Item | null {
  // Some DOMs, such as jsdom, use uppercase values for nodeName:
  const type = node.nodeName.toLowerCase()
  // Have items imported from SVG not bake in all transformations to their
  // content and children, as this is how SVG works too, but preserve the
  // current setting so we can restore it after. Also don't insert them
  // into the scene graph automatically, as we do so by hand.
  const { settings } = getScope()
  const { applyMatrix, insertItems } = settings
  const importer = importers[type]
  const { id } = node
  const wasUsed = !!id && options.used.has(id)
  let item: Item | null
  let restored: Item | null = null
  if (id && !wasUsed) {
    options.used.add(id)
  }
  try {
    settings.applyMatrix = false
    settings.insertItems = false
    restored = restoreItem(node, options)
    item = restored ?? importer?.(node, type, options) ?? null
  } finally {
    if (id && !wasUsed) {
      options.used.delete(id)
    }
    settings.insertItems = insertItems
    settings.applyMatrix = applyMatrix
  }
  // Restored items have their names, data and attributes already:
  if (item && !restored) {
    // Restore segment names and data before attributes can wrap
    // the path in a clip group:
    if (item instanceof PathItem) {
      setSegmentsData(item, node)
    }
    // importGroup() and importText() apply them themselves, see there.
    // A <use> of an element passed its styles on to it instead:
    if (importer !== importGroup && importer !== importText) {
      item = applyAttributes(
        item,
        node,
        options,
        type === 'use' && !(item instanceof SymbolItem)
          ? inheritedAttributes
          : undefined
      )
    }
    const data = getData(node)
    if (data) {
      item._data = data
    }
  }
  if (item) {
    // Support processItem callback, to provide mechanism to handle
    // special attributes (e.g. inkscape:transform-center):
    const { processItem } = options
    if (processItem) {
      item = processItem({ item, node }) || item
    }
    if (options.expandShapes && item instanceof Shape) {
      item.remove()
      item = item.toPath()
    }
  }
  return item
}

// Takes the layers out of the group imported for an svg root, with its
// transformation. Other content goes into a layer of its own, below them:
function takeLayers(root: Item): Layer[] | null {
  let layers: Layer[] | null = null
  if (isPlainGroup(root)) {
    // The export of a transformed view wraps the layers in a group of its own,
    // whose transformation they take on too:
    let group = root
    const matrix = root._matrix.clone()
    let content = getContent(group)
    while (content.length === 1 && isPlainGroup(content[0])) {
      group = content[0]
      matrix.append(group._matrix)
      content = getContent(group)
    }
    if (content.some(child => child instanceof Layer)) {
      group.removeChildren()
      const others = content.filter(child => !(child instanceof Layer))
      layers = content.filter((child): child is Layer => child instanceof Layer)
      if (others.length) {
        layers.unshift(new Layer({ children: others, insert: false }))
      }
      if (!matrix.isIdentity()) {
        for (const layer of layers) {
          transformItem(layer, matrix)
        }
      }
    }
  }
  return layers
}

// Returns the children of a group, without the clip of an svg root's viewBox:
function getContent(group: Group): Item[] {
  return group._children.filter(child => !child.clipMask)
}

function isPlainGroup(item: Item): item is Group {
  return item instanceof Group && !(item instanceof Layer)
}

export function importSVG(
  source: SVGElement | string,
  options: SVGImportOptions | undefined,
  owner: Item | Project
): Item | Layer[] | null {
  if (!source) {
    return null
  }
  // Markup is parsed, other strings are the id of an element of the document,
  // using `[\s\S]` to also match the first tag on a later line:
  const node: Element | Document | null =
    typeof source !== 'string'
      ? source
      : /^[\s\S]*</.test(source)
        ? new (getDocument()!.defaultView!.DOMParser)().parseFromString(
            source.trim(),
            'image/svg+xml'
          )
        : getDocument()!.getElementById(source)
  if (!node) {
    throw new Error(
      `Unable to find the SVG element '${
        source
      }', use loadSVG() to load files.`
    )
  }
  if (!node.nodeName) {
    throw new Error(`Unsupported SVG source: '${source}'.`)
  }
  // A parsed document is imported as its root element, with its state in its
  // own copy of the options:
  const root = 'documentElement' in node ? node.documentElement : node
  const importOptions: Options = {
    ...options,
    root,
    definitions: {},
    used: new Set(),
    // Percentages refer to the view's size where the root has none (#1242):
    rootSize: getScope().view.size
  }
  importOptions.rootSize = (
    getSize(root, importOptions, ['width', 'height'], { optional: true }) ??
    importOptions.rootSize
  )
  // Import the root in a live document, so that its styles are computed, in
  // a container with the defaults of Paper.js, as browsers have a miter
  // limit of 4:
  const container = createSvgElement('svg', {
    style: 'stroke-width: 1px; stroke-miterlimit: 10'
  })
  const { parentNode, nextSibling } = root
  container.appendChild(root)
  getSandbox().appendChild(container)
  let item: Item | null
  try {
    item = importNode(root, importOptions)
  } finally {
    container.remove()
    parentNode?.insertBefore(root, nextSibling)
  }
  if (item && (importOptions.applyMatrix ?? getScope().settings.applyMatrix)) {
    transformItem(item, null, { recursively: true, setApplyMatrix: true })
  }
  // The layers of an SVG become the layers of the project importing it:
  const layers = item && owner instanceof Project ? takeLayers(item) : null
  if (item && importOptions.insert !== false) {
    for (const child of layers || [item]) {
      owner._insertItem(undefined, child)
    }
  }
  return layers || item
}

// NOTE: Documentation is in Project#loadSVG()
export async function loadSVG(
  source: string | File,
  options: SVGImportOptions | undefined,
  owner: Item | Project
): Promise<Item | Layer[] | null> {
  const scope = getScope()
  const svg =
    typeof source === 'string' ? await fetchText(source) : await source.text()
  // Import in the scope that started loading:
  scope.activate()
  return importSVG(svg, options, owner)
}

// Imports content with `style` as the project's current style, which the
// items created take as their default, and restores it also on failure:
function importWithStyle<T>(style: Style, importContent: () => T): T {
  const { project } = getScope()
  const currentStyle = project._currentStyle
  project._currentStyle = style
  try {
    return importContent()
  } finally {
    project._currentStyle = currentStyle
  }
}
