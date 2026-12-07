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

// The functionality needed to convert a SVG DOM to a Paper.js DOM.

import {
  Base,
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
  clamp,
  createSvgElement,
  fetchText,
  getDocument,
  getGeometryHash,
  getScope,
  getStyles,
  getSvgAttribute,
  getWindow,
  svgStyles
} from '../internal.ts'

export type SVGImportOptions = {
  expandShapes?: boolean
  crossOrigin?: string
  fetchImages?: boolean
  insert?: boolean
  applyMatrix?: boolean
  processItem?: (arg: { item: Item; node: Element }) => Item | void
}

// The options of an import, with its state, see importSVG():
type Options = SVGImportOptions & {
  definitions: Record<string, any>
  // The ids of the elements that <use> elements are importing, to skip
  // circular references, as SVG does:
  used: Record<string, boolean>
  // The size that percentages refer to:
  rootSize?: Size
}
type Styles = { node: any; parent: any }
type Importer = (
  node: Element,
  type: string,
  options: Options,
  isRoot?: boolean
) => any
// NOTE: Parameter sequence for all apply*() functions is:
// (item, value, name, node) rather than (item, node, name, value),
// so we can omit the less likely parameters from right to left.
type Applier = (
  item: any,
  value: any,
  name: string,
  node: Element,
  styles: Styles,
  options: Options
) => any

// The absolute units of CSS in px:
const units: Record<string, number> = {
  in: 96,
  pt: 96 / 72,
  pc: 96 / 6,
  cm: 96 / 2.54,
  mm: 96 / 25.4
}

// Define a couple of helper functions to easily read values from SVG
// objects, dealing with baseVal, and item lists.
// index is option, and if passed, causes a lookup in a list.

function parseLength(value: string): number {
  const unit = /(in|pt|pc|cm|mm)\s*$/.exec(value)
  return parseFloat(value) * (unit ? units[unit[1]] : 1)
}

function getValue(
  node: Element,
  options: Options,
  name: string,
  isString?: boolean,
  allowNull?: boolean,
  allowPercent?: boolean,
  defaultValue?: string
): any {
  // Interpret value as number. Never return NaN, but 0 instead.
  // If the value is a sequence of numbers, parseFloat will
  // return the first occurring number, which is enough for now.
  const value = getSvgAttribute(node, name) || defaultValue
  const res: any =
    value == null
      ? allowNull
        ? null
        : isString
          ? ''
          : 0
      : isString
        ? value
        : parseLength(value)
  // Support for dimensions in percentage of the root size. If root-size
  // is not set (e.g. during <defs>), just scale the percentage value to
  // 0..1, as required by gradients with gradientUnits="objectBoundingBox"
  return value && /%\s*$/.test(value)
    ? res /
      100 * (
        allowPercent
          ? 1
          : options.rootSize![/x|^width/.test(name) ? 'width' : 'height']
      )
    : res
}

// Only with allowNull, the point or size may be null:
function getPoint(
  node: Element,
  options: Options,
  nameX?: string,
  nameY?: string,
  allowNull?: false,
  allowPercent?: boolean,
  defaultX?: string,
  defaultY?: string
): Point
function getPoint(
  node: Element,
  options: Options,
  nameX: string,
  nameY: string,
  allowNull: boolean,
  allowPercent?: boolean
): Point | null
function getPoint(
  node: Element,
  options: Options,
  nameX?: string,
  nameY?: string,
  allowNull?: boolean,
  allowPercent?: boolean,
  defaultX?: string,
  defaultY?: string
): Point | null {
  const x = getValue(
    node, options, nameX || 'x', false,
    allowNull, allowPercent, defaultX
  )
  const y = getValue(
    node, options, nameY || 'y', false,
    allowNull, allowPercent, defaultY
  )
  return allowNull && (x == null || y == null) ? null : new Point(x, y)
}

function getSize(
  node: Element,
  options: Options,
  nameWidth?: string | null,
  nameHeight?: string | null,
  allowNull?: false,
  allowPercent?: boolean
): Size
function getSize(
  node: Element,
  options: Options,
  nameWidth: string | null,
  nameHeight: string | null,
  allowNull: boolean
): Size | null
function getSize(
  node: Element,
  options: Options,
  nameWidth?: string | null,
  nameHeight?: string | null,
  allowNull?: boolean,
  allowPercent?: boolean
): Size | null {
  const width = getValue(
    node, options, nameWidth || 'width', false,
    allowNull, allowPercent
  )
  const height = getValue(
    node, options, nameHeight || 'height', false,
    allowNull, allowPercent
  )
  return allowNull && (width == null || height == null)
    ? null
    : new Size(width, height)
}

// Converts a string attribute value to the specified type
function convertValue(
  value: string,
  type: string,
  lookup?: Record<string, string> | null,
  options?: Options
): any {
  return value === 'none'
    ? null
    : type === 'number'
      ? parseLength(value)
      : type === 'array'
        ? value
          ? value.split(/[\s,]+/g).map(parseLength)
          : []
        : type === 'color'
          ? getDefinition(value, options!) || value
          : type === 'lookup'
            ? lookup![value]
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
  options: Options,
  isRoot?: boolean
): Group | null {
  const isClip = type === 'clippath' || type === 'mask'
  const isDefs = type === 'defs'
  // The attributes of patterns describe their tiles, see
  // importPattern():
  const isPattern = type === 'pattern'
  // Paper.js marks the groups of its layers, see svgExport:
  const ctor = node.hasAttribute('data-paper-layer') ? Layer : Group
  let item = new ctor()
  const project = item._project
  const currentStyle = project._currentStyle
  const parentSize = options.rootSize
  const children: Item[] = []
  if (!isClip && !isDefs && !isPattern) {
    item = applyAttributes(item, node, options, isRoot)
    // Style on items needs to be handled differently than all other
    // items: We first apply the style to the item, then use it as the
    // project's currentStyle, so it is used as a default for the
    // creation of all nested items. importSVG then needs to check for
    // items and avoid calling applyAttributes() again.
    project._currentStyle = new Style(item._style)
  }
  // Restore currentStyle and rootSize also when importing the content fails:
  try {
    if (type === 'svg' && !isRoot) {
      // Percentages inside nested <svg> elements refer to their size:
      options.rootSize = new Size(
        getValue(node, options, 'width', false, false, false, '100%'),
        getValue(node, options, 'height', false, false, false, '100%')
      )
    }
    if (isRoot) {
      // Import all defs first, since in SVG they can be in any location.
      // e.g. Affinity Designer exports defs as last.
      for (const defs of node.querySelectorAll('defs')) {
        importNode(defs, options, false)
      }
    }
    // Collect the children in an array and apply them all at once.
    for (const childNode of node.childNodes) {
      let child: any
      if (
        childNode.nodeType === 1 &&
        !/^defs$/i.test(childNode.nodeName) &&
        (child = importNode(childNode as Element, options, false)) &&
        !(child instanceof SymbolDefinition)
      ) {
        children.push(child)
      }
    }
    item.addChildren(children)
    // Clip paths are reduced (unboxed) and their attributes applied at the
    // end.
    if (isClip) {
      item = applyAttributes(item.reduce(), node, options, isRoot)
      if (
        type === 'mask' &&
        !isClipMask(item, getSvgAttribute(node, 'mask-type') === 'alpha')
      ) {
        console.warn(`Approximating SVG mask '${node.id}' as a clipping mask.`)
      }
    }
  } finally {
    project._currentStyle = currentStyle
    options.rootSize = parentSize
  }
  if (isClip || isDefs) {
    // We don't want the defs in the DOM. But we might want to use
    // Symbols for them to save memory?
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
  for (let i = 0, l = coords.length; i < l; i += 2) {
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
  const id = (getValue(node, options, 'href', true) || '').substring(1)
  const definition = getDefinitionById(id, options)
  const radial = type === 'radialgradient'
  let gradient: Gradient
  if (definition) {
    // Gradients are always wrapped in a Color object, so get the
    // gradient object from there.
    gradient = definition.gradient
    // Create a clone if radial setting is different:
    if (gradient._radial !== radial) {
      gradient = gradient.clone()
      gradient._radial = radial
    }
  } else {
    const stops: GradientStop[] = []
    for (const child of node.children) {
      stops.push(applyAttributes(new GradientStop(), child, options))
    }
    gradient = new Gradient(stops, radial)
  }
  let origin: Point
  let destination: Point
  let highlight: Point | null = null
  const scaleToBounds = (
    getValue(node, options, 'gradientUnits', true) !==
    'userSpaceOnUse'
  )
  // Allow percentages in all values if scaleToBounds is true:
  if (radial) {
    origin = getPoint(
      node, options, 'cx', 'cy',
      false, scaleToBounds, '50%', '50%'
    )
    destination = origin.add(
      getValue(node, options, 'r', false, false, scaleToBounds, '50%'), 0
    )
    highlight = getPoint(node, options, 'fx', 'fy', true, scaleToBounds)
  } else {
    origin = getPoint(
      node, options, 'x1', 'y1',
      false, scaleToBounds, '0%', '0%'
    )
    destination = getPoint(
      node, options, 'x2', 'y2',
      false, scaleToBounds, '100%', '0%'
    )
  }
  const color = applyAttributes(
    new Color(gradient, origin, destination, highlight), node,
    options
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
  const viewBox = getValue(node, options, 'viewBox', true)
  const matrix = new Matrix().translate(tile.point)
  if (viewBox) {
    const rect = new Rectangle(convertValue(viewBox, 'array'))
    matrix
      .scale(tile.size.divide(rect.size))
      .translate(rect.point.negate())
  }
  item.transform(matrix)
  // SVG clips the content of patterns by their tiles:
  const content = tile.contains(item.strokeBounds)
    ? item
    : new Group({
        children: [Path.rectangle(tile), item],
        clipped: true,
        insert: false
      })
  applyAttributes(
    new Color(new PatternDefinition(content, { size: tile.size })),
    node,
    options
  )
  // As with gradients, the color is only needed in definitions, which
  // applyAttributes() adds it to:
  return null
}

// NOTE: All importers are lowercase, since some DOMs, such as jsdom, use
// uppercase values for nodeName.
const importers: Record<string, Importer> = {
  '#document'(node, type, options, isRoot) {
    for (const child of node.childNodes) {
      if (child.nodeType === 1) {
        return importNode(child as Element, options, isRoot)
      }
    }
  },
  // https://www.w3.org/TR/SVG/struct.html#Groups
  'g': importGroup,
  // https://www.w3.org/TR/SVG/struct.html#NewDocument
  'svg': importGroup,
  'clippath': importGroup,
  // https://www.w3.org/TR/SVG/masking.html#Masking
  'mask': importGroup,
  // https://www.w3.org/TR/SVG/shapes.html#PolygonElement
  'polygon': importPoly,
  // https://www.w3.org/TR/SVG/shapes.html#PolylineElement
  'polyline': importPoly,
  // https://www.w3.org/TR/SVG/paths.html
  'path': importPath,
  // https://www.w3.org/TR/SVG/pservers.html#LinearGradients
  'lineargradient': importGradient,
  // https://www.w3.org/TR/SVG/pservers.html#RadialGradients
  'radialgradient': importGradient,
  // https://www.w3.org/TR/SVG/pservers.html#Patterns
  'pattern': importPattern,

  // https://www.w3.org/TR/SVG/struct.html#ImageElement
  'image'(node, type, options) {
    const source = getValue(node, options, 'href', true)
    // Untrusted SVG may link to local files or internal URLs:
    if (options.fetchImages === false && !/^data:/.test(source)) {
      return null
    }
    const raster = new Raster({ crossOrigin: options.crossOrigin, source })
    // NOTE: 'slice' is treated as 'meet', as it requires clipping.
    const align = (
      /none|x(Min|Mid|Max)Y(Min|Mid|Max)/.exec(
        getValue(node, options, 'preserveAspectRatio', true)
      ) ||
      [null, 'Mid', 'Mid']
    )
    raster.on('load', () => {
      // Keep the image's own pixels, and scale it to the size given
      // in SVG, instead of resampling it to that size. Without a
      // size, use the image's own, as browsers do (SVG 2):
      const imageSize = raster.size
      let size = getSize(node, options, null, null, true) ?? imageSize
      let point = getPoint(node, options)
      if (align[0] !== 'none') {
        // Scale uniformly, and align the image in its box:
        const factors: Record<string, number> = { Min: 0, Mid: 0.5, Max: 1 }
        const fitted = imageSize.multiply(
          Math.min(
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
  'symbol'(node, type, options, isRoot) {
    // The content of a symbol takes the style of each <use> element that
    // places it, not of where it is defined, see Style#_get(), so it starts
    // from no style at all:
    const { project } = getScope()
    const style = project._currentStyle
    project._currentStyle = new Style(null, null, project)
    try {
      // Symbols are no clip paths or definitions, which have no groups:
      return new SymbolDefinition(importGroup(node, type, options, isRoot)!)
    } finally {
      project._currentStyle = style
    }
  },

  // https://www.w3.org/TR/SVG/struct.html#DefsElement
  'defs': importGroup,

  // https://www.w3.org/TR/SVG/struct.html#UseElement
  'use'(node, type, options) {
    // Note the namespaced xlink:href attribute is just called href
    // as a property on node.
    const id = (getValue(node, options, 'href', true) || '').substring(1)
    const definition = getDefinitionById(id, options)
    const point = getPoint(node, options)
    let item: Item | null = null
    if (definition instanceof SymbolDefinition) {
      // When placing symbols, we need to take both point and matrix
      // into account. place() does the right thing:
      item = definition.place(point)
    } else if (definition && !options.used[id]) {
      // Import other items again in place, as they inherit the styles
      // of the <use> element instead of where they are defined, as from
      // a <g>, see importGroup(), and keep their own. Rasters are only
      // positioned once their image has loaded, which clones would miss:
      options.used[id] = true
      const { project } = getScope()
      const currentStyle = project._currentStyle
      project._currentStyle = new Style(
        applyAttributes(new Group(), node, options)._style
      )
      try {
        // The definition was found by its element:
        item = importNode(getElementById(id)!, options, false).translate(point)
      } finally {
        project._currentStyle = currentStyle
        delete options.used[id]
      }
    }
    return item
  },

  // https://www.w3.org/TR/SVG/shapes.html#InterfaceSVGCircleElement
  'circle'(node, type, options) {
    return Shape.circle(
      getPoint(node, options, 'cx', 'cy'),
      getValue(node, options, 'r')
    )
  },

  // https://www.w3.org/TR/SVG/shapes.html#InterfaceSVGEllipseElement
  'ellipse'(node, type, options) {
    // We only use object literal notation where the default one is not
    // supported (e.g. center / radius of Shape.ellipse()).
    return Shape.ellipse({
      center: getPoint(node, options, 'cx', 'cy'),
      radius: getSize(node, options, 'rx', 'ry')
    })
  },

  // https://www.w3.org/TR/SVG/shapes.html#RectElement
  'rect'(node, type, options) {
    // A missing rx or ry takes the value of the other one:
    const rx = getValue(node, options, 'rx', false, true)
    const ry = getValue(node, options, 'ry', false, true)
    return Shape.rectangle(
      new Rectangle(getPoint(node, options), getSize(node, options)),
      new Size(rx == null ? ry || 0 : rx, ry == null ? rx || 0 : ry)
    )
  },

  // https://www.w3.org/TR/SVG/shapes.html#LineElement
  'line'(node, type, options) {
    return Path.line(
      getPoint(node, options, 'x1', 'y1'),
      getPoint(node, options, 'x2', 'y2')
    )
  },

  'text': importText,

  // https://www.w3.org/TR/SVG/struct.html#SwitchElement
  // Conditional attributes are ignored and all children are rendered.
  'switch': importGroup
}

function importText(
  node: Element,
  type: string,
  options: Options,
  isRoot?: boolean
): Item {
  // NOTE: Lists of x, y, dx and dy, with one value per character, aren't
  // read, nor is lengthAdjust, and gradients on <tspan> elements aren't scaled
  // to the text's bounds:
  const text = new PointText(
    getPoint(node, options).add(getPoint(node, options, 'dx', 'dy'))
  )
  // Lines are placed in <tspan> elements with their own y, as exported by
  // Paper.js and other editors:
  const lineNodes = Array.from(node.children).filter(
    child => /^tspan$/i.test(child.nodeName) && child.hasAttribute('y')
  )
  const lines = lineNodes.length > 1 ? lineNodes : [node]
  // The <tspan> elements, outer ones first, with the part of the content that
  // they hold, in the content of their line before it is trimmed:
  const spans: { node: Element; start: number; end: number }[] = []
  const addSpans = (parent: Element, position: number): number => {
    for (const child of Array.from(parent.childNodes)) {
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
    const trimmed = lineText.trim()
    const from = lineText.length - lineText.trimStart().length
    const count = spans.length
    // A line's own <tspan> holds the styles of its paragraph:
    if (line !== node) {
      spans.push({ node: line, start: 0, end: lineText.length })
    }
    addSpans(line, 0)
    for (let i = count; i < spans.length; i++) {
      const span = spans[i]
      span.start = offset + clamp(span.start - from, 0, trimmed.length)
      span.end = offset + clamp(span.end - from, 0, trimmed.length)
    }
    contents.push(trimmed)
    offset += trimmed.length + 1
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
  const item = applyAttributes(text, node, options, isRoot)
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

// Attributes and Styles

function applyTransform(item: any, value: string, name: string, node: Element) {
  if (item.transform) {
    // https://www.w3.org/TR/SVG/types.html#DataTypeTransformList
    // Parse SVG transform string. First we split at /)\s*/, to separate
    // commands
    const transforms = (node.getAttribute(name) || '').split(/\)\s*/g)
    const matrix = new Matrix()
    for (const transform of transforms) {
      if (!transform) break
      // Command come before the '(', values after
      const parts = transform.split(/\(\s*/)
      const command = parts[0].trim()
      // Convert values to floats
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
    item.transform(matrix)
  }
}

function applyClipMask(
  item: any,
  value: string,
  name: string,
  node: Element,
  styles: Styles,
  options: Options
) {
  // https://www.w3.org/TR/SVG/masking.html#ClipPathProperty
  let clip = getDefinition(value, options)
  if (clip) {
    clip = clip.clone()
    clip.clipMask = true
    // If item is already a group, move the clip-path inside
    if (item instanceof Group) {
      item.insertChild(0, clip)
    } else {
      return new Group([clip, item])
    }
  }
}

function applyOpacity(item: any, value: string, name: string) {
  // https://www.w3.org/TR/SVG/painting.html#FillOpacityProperty
  // https://www.w3.org/TR/SVG/painting.html#StrokeOpacityProperty
  const color = item[name === 'fill-opacity' ? 'fillColor' : 'strokeColor']
  if (color) {
    color.alpha = parseFloat(value)
  }
}

// The primitives that svgExport writes for a shadow after its blur:
const shadowPrimitives = 'feOffset,feFlood,feComposite,feComposite'

// Reads a shadow from a <filter> with the primitives that svgExport writes
// for it, and only these, or returns null for any other filter:
function getFilterShadow(filter: Element | null) {
  const nodes = Array.from(filter?.children ?? [])
  const names = nodes.map(node => node.nodeName).join()
  const blur = (
    names === `feGaussianBlur,${shadowPrimitives}` &&
    nodes.shift()
  )
  if (!blur && names !== shadowPrimitives) {
    return null
  }
  const [offset, flood] = nodes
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

// Reads a shadow from a single CSS drop-shadow(), with its color before or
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

// Create apply-functions for attributes, and merge in those for SVGStyles.
// We need to define style attributes first, and merge in all others after,
// since transform needs to be applied after fill color, as transformations
// can affect gradient fills.
// Use Object.assign() to control sequence of attributes and have all entries
// in svgStyles (e.g. 'stroke') before the additional attributes below (e.g.
// 'stroke-opacity'). See issue #694.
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
      item[property] = convertValue(value, type, fromSVG, options)
      if (type === 'color') {
        // Do not use result of convertValue() above, since calling
        // the setter will convert a color and clone it if necessary
        const color = item[property]
        // Emulate SVG's gradientUnits="objectBoundingBox"
        if (color?._scaleToBounds) {
          const { bounds } = item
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
    if ('name' in item && value !== +value + '') {
      item.name = value
    }
  },

  'clip-path': applyClipMask,
  // Masks can only be approximated as clip masks, see isClipMask():
  'mask': applyClipMask,

  'gradientTransform': applyTransform,
  'patternTransform': applyTransform,
  'transform': applyTransform,

  'fill-opacity': applyOpacity,
  'stroke-opacity': applyOpacity,

  'visibility'(item, value) {
    if ('visible' in item) {
      item.visible = value === 'visible'
    }
  },

  'display'(item, value) {
    // NOTE: 'none' gets translated to null in getAttribute()
    if ('visible' in item) {
      item.visible = value !== null
    }
  },

  'filter'(item, value) {
    // Read shadows, as svgExport writes them, or as CSS drop-shadow().
    // Groups don't draw shadows, so leave them out (#1003):
    const shadow = (
      value &&
      !(item instanceof Group) &&
      'shadowColor' in item && (
        /^url\(/.test(value)
          ? getFilterShadow(getElementById(getDefinitionId(value)!))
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
      item.blendMode = value
    }
  },

  'font-style'(item, value) {
    // Paper.js combines the font style with the weight. Applied after
    // font-weight, which comes first as one of the svgStyles. Browsers
    // report the computed weight, so normal comes as 400:
    if ('fontWeight' in item && /^(italic|oblique)$/.test(value)) {
      const weight = `${item.fontWeight}`.replace(
        /\s*\b(italic|oblique)\b/gi,
        ''
      )
      item.fontWeight = /^(normal|400)$/.test(weight)
        ? value
        : `${weight} ${value}`
    }
  },

  'letter-spacing'(item, value) {
    // Convert to letter tracking, in thousandths of an em. 'normal' is
    // 0:
    if ('letterTracking' in item) {
      const amount = parseFloat(value) || 0
      item.letterTracking = (
        1000 * (
          /em$/.test(value)
            ? amount
            : amount / parseFloat(item.fontSize)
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
    if (item._color) {
      item._color.alpha = parseFloat(value)
    }
  },

  'offset'(item, value) {
    // https://www.w3.org/TR/SVG/pservers.html#StopElementOffsetAttribute
    if ('offset' in item) {
      const percent = value.match(/(.*)%$/)
      item.offset = percent ? percent[1] / 100 : parseFloat(value)
    }
  },

  'viewBox'(item, value, name, node, styles, options) {
    // https://www.w3.org/TR/SVG/coords.html#ViewBoxAttribute
    // viewBox will be applied both to the group that's created for the
    // content in SymbolDefinition#item, and the SymbolItem itself.
    const rect = new Rectangle(convertValue(value, 'array'))
    const size = getSize(node, options, null, null, true)
    let group: Item | undefined
    let matrix: Matrix | undefined
    if (item instanceof Group) {
      // This is either a top-level svg node, or the container for a
      // symbol.
      const scale = size?.divide(rect.size) ?? 1
      matrix = new Matrix().scale(scale).translate(rect.point.negate())
      group = item
    } else if (item instanceof SymbolDefinition) {
      // The symbol is wrapping a group. Note that viewBox was already
      // applied to the group, and the above code was executed for it.
      // All that is left to handle here for SymbolDefinition is
      // clipping. We can't do it at group level because
      // applyAttributes() gets called for groups before their
      // children are added, for styling reasons. See importGroup()
      if (size) {
        rect.size = size
      }
      group = item._item
    }
    if (group) {
      if (getAttribute(node, 'overflow', styles) !== 'visible') {
        // Add a clip path at the top of this symbol's group
        const clip = Shape.rectangle(rect)
        clip.clipMask = true
        group.addChild(clip)
      }
      if (matrix) {
        group.transform(matrix)
      }
    }
  }
} satisfies Record<string, Applier>)

function getAttribute(node: any, name: string, styles: Styles) {
  // Inline styles override presentation attributes, as in CSS. After
  // them, see if the given attribute is defined, and finally, if there is
  // a style applied through CSS rules, filtering out inheritance from
  // their parents.
  const style = camelize(name)
  let value = node.style?.[style]
  if (!value) {
    const attr = node.attributes[name]
    value = attr?.value
    if (!value && node.style && styles.node[style] !== styles.parent[style]) {
      value = styles.node[style]
    }
  }
  // Return undefined if attribute is not defined, but null if it's
  // defined as not set (e.g. fill / stroke).
  return !value ? undefined : value === 'none' ? null : value
}

/**
 * Converts various SVG styles and attributes into Paper.js styles and
 * attributes and applies them to the passed item.
 *
 * @param node an SVG node to read style and attributes from
 * @param item the item to apply the style and attributes to
 */
function applyAttributes(
  item: any,
  node: Element,
  options: Options,
  isRoot?: boolean,
  // Whether the item inherited the styles, which aren't set then:
  isInherited?: boolean
): any {
  // SVG attributes can be set both as styles and direct node
  // attributes, so we need to handle both.
  const parent = node.parentNode as Element
  const styles: Styles = {
    node: getStyles(node) ?? {},
    // Do not check for inheritance if this is root, to make the
    // default SVG settings stick.
    parent: !isRoot && getStyles(parent) || {}
  }
  // DOMs on Node.js, such as happy-dom and jsdom, don't compute SVG styles,
  // so start the root with SVG's initial fill, as it differs from the default
  // in Paper.js:
  if (isRoot && !styles.node.fill && 'fillColor' in item) {
    item.fillColor = 'black'
  }
  for (const [name, apply] of Object.entries(attributes)) {
    const value =
      isInherited && inheritedAttributes.has(name)
        ? undefined
        : getAttribute(node, name, styles)
    // 'clip-path' attribute returns a new item, support it here:
    item = (
      (
        value !== undefined &&
        apply(item, value, name, node, styles, options)
      ) ||
      item
    )
  }
  return item
}

function getDefinitionById(id: string, options: Options): any {
  // Definitions can be referenced before they appear in the document,
  // so import them on demand, see #1146:
  if (id && !options.definitions[id]) {
    const node = getElementById(id)
    if (node) {
      importNode(node, options, false)
    }
  }
  return options.definitions[id]
}

function getDefinitionId(value: string): string | undefined {
  // When url() comes from a style property, '#'' seems to be missing on
  // WebKit. We also get variations of quotes or no quotes, single or
  // double, so handle it all with one regular expression:
  const match = value?.match(/\((?:["'#]*)([^"')]+)/)
  const name = match?.[1]
  const window = getWindow()
  return name && window
    ? // This is required by Firefox, which can produce absolute
      // urls for local gradients, see #1001:
      name.replace(window.location.href.split('#')[0] + '#', '')
    : name
}

function getDefinition(value: string, options: Options): any {
  const id = getDefinitionId(value)
  let res = id && getDefinitionById(id, options)
  // Patch in support for SVG's gradientUnits="objectBoundingBox" through
  // Color#_scaleToBounds
  if (res?._scaleToBounds) {
    // Always create a clone, so it can be transformed when used.
    res = res.clone()
    res._scaleToBounds = true
  }
  return res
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

// Restore the names and data of segments as svgExport stores them, unless
// another editor changed the path so that their indices don't fit anymore:
function setSegmentsData(item: PathItem, node: Element) {
  const json = node.getAttribute('data-paper-segments')
  if (json) {
    const entries = JSON.parse(json)
    const paths = item._getPaths()
    const segments = paths.flatMap(path => path._segments)
    if (Math.max(...Object.keys(entries).map(Number)) < segments.length) {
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

// Restore the item that svgExport wrote as what its effects and stroke profile
// draw, from its JSON, unless another editor changed what it wrote since:
function restoreItem(node: Element): Item | null {
  const json = node.getAttribute('data-paper-item')
  if (json) {
    const { check, item } = JSON.parse(json)
    if (check === getGeometryHash(node)) {
      return Base.importJSON(item) as Item
    }
  }
  return null
}

let sandbox: HTMLIFrameElement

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
    const doc = sandbox.contentDocument!
    const meta = doc.createElement('meta')
    meta.httpEquiv = 'Content-Security-Policy'
    meta.content = "default-src 'none'; style-src 'unsafe-inline'"
    doc.head.appendChild(meta)
  }
  return sandbox.contentDocument!.body
}

function getElementById(id: string): Element | null {
  return getSandbox().ownerDocument.getElementById(id)
}

function importNode(node: Element, options: Options, isRoot?: boolean): any {
  // Some DOMs, such as jsdom, use uppercase values for nodeName:
  const type = node.nodeName.toLowerCase()
  const isElement = type !== '#document'
  let container: SVGElement | undefined
  let parent: Node | null = null
  let next: Node | null = null
  if (isRoot && isElement) {
    // Set rootSize to view size, as getSize() may refer to it (#1242).
    options.rootSize = getScope().view.size
    // Now set rootSize to the root element size, and fall-back to view.
    options.rootSize = (
      getSize(node, options, null, null, true) ??
      options.rootSize
    )
    // We need to move the SVG node to a live document, so default
    // styles are correctly inherited! For this we create and insert a
    // temporary SVG container into the sandbox, which is removed again
    // at the end.
    container = createSvgElement('svg', {
      // If no stroke-width is set, a default style on the parent
      // container is a sensible fall-back. Also, browsers have a
      // default miter-limit of 4, while Paper.js has 10
      style: 'stroke-width: 1px; stroke-miterlimit: 10'
    })
    parent = node.parentNode
    next = node.nextSibling
    container.appendChild(node)
    getSandbox().appendChild(container)
  }
  // Have items imported from SVG not bake in all transformations to their
  // content and children, as this is how SVG works too, but preserve the
  // current setting so we can restore it after. Also don't insert them
  // into the scene graph automatically, as we do so by hand.
  const { settings } = getScope()
  const { applyMatrix, insertItems } = settings
  const importer = importers[type]
  let item: any = null
  // Restore everything in `finally` blocks, so that a failing import
  // doesn't leave the node in the sandbox or the settings changed:
  try {
    settings.applyMatrix = false
    settings.insertItems = false
    let restored: Item | null = null
    try {
      restored = isElement ? restoreItem(node) : null
      item = restored ?? importer?.(node, type, options, isRoot) ?? null
    } finally {
      settings.insertItems = insertItems
      settings.applyMatrix = applyMatrix
    }
    // Restored items have their names, data and attributes already:
    if (item && !restored) {
      // Restore segment names and data before attributes can wrap
      // the path in a clip group:
      if (isElement && item instanceof PathItem) {
        setSegmentsData(item, node)
      }
      // Do not apply attributes if this is a #document node.
      // importGroup() and importText() apply them themselves, see there:
      // A <use> of an element passed its styles on to it instead:
      if (isElement && importer !== importGroup && importer !== importText) {
        item = applyAttributes(
          item,
          node,
          options,
          isRoot,
          type === 'use' && !(item instanceof SymbolItem)
        )
      }
      const data = isElement && getData(node)
      if (data) {
        item._data = data
      }
    }
    if (item) {
      // Support processItem callback, to provide mechanism to handle
      // special attributes (e.g. inkscape:transform-center). Skip
      // #document nodes, as their item is their root element's:
      const { processItem } = options
      if (isElement && processItem) {
        item = processItem({ item, node }) || item
      }
      if (options.expandShapes && item instanceof Shape) {
        item.remove()
        item = item.toPath()
      }
    }
  } finally {
    if (container) {
      //  After import, move things back to how they were:
      container.parentNode!.removeChild(container)
      if (parent) {
        if (next) {
          parent.insertBefore(node, next)
        } else {
          parent.appendChild(node)
        }
      }
    }
  }
  // Now if settings.applyMatrix was set, apply recursively and set
  // #applyMatrix = true on the item and all children.
  if (isRoot && item && (options.applyMatrix ?? applyMatrix)) {
    item.matrix.apply(true, true)
  }
  return item
}

// Take the layers out of the group imported for an svg root, with its
// transformation. Other content goes into a layer of its own, below them:
function takeLayers(root: Item): Layer[] | null {
  let layers: Layer[] | null = null
  if (isPlainGroup(root)) {
    // The export of a transformed view wraps the layers in a group of its own,
    // whose transformation they take on too:
    let group = root as Group
    const matrix = root._matrix.clone()
    let content = getContent(group)
    while (content.length === 1 && isPlainGroup(content[0])) {
      group = content[0] as Group
      matrix.append(group._matrix)
      content = getContent(group)
    }
    if (content.some(child => child instanceof Layer)) {
      group.removeChildren()
      const others = content.filter(child => !(child instanceof Layer))
      layers = content.filter(child => child instanceof Layer) as Layer[]
      if (others.length) {
        layers.unshift(new Layer({ children: others, insert: false }))
      }
      if (!matrix.isIdentity()) {
        for (const layer of layers) {
          layer.transform(matrix)
        }
      }
    }
  }
  return layers
}

// The children of a group, without the clip of an svg root's viewBox:
function getContent(group: Group): Item[] {
  return group._children.filter(child => !child.clipMask)
}

function isPlainGroup(item: Item): boolean {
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
  // Each import keeps its state in its own copy of the options:
  const importOptions: Options = { ...options, definitions: {}, used: {} }
  // Markup is parsed, other strings are the id of an element of the document,
  // using `[\s\S]` to also match the first tag on a later line:
  let node: any = source
  if (typeof source === 'string') {
    node = /^[\s\S]*</.test(source)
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
  }
  if (!node.nodeName) {
    throw new Error(`Unsupported SVG source: ${source}`)
  }
  let item = importNode(node, importOptions, true)
  // The layers of an SVG become the layers of the project importing it:
  const layers = owner instanceof Project ? takeLayers(item) : null
  item = layers || item
  if (importOptions.insert !== false) {
    for (const child of layers || [item]) {
      owner._insertItem(undefined, child)
    }
  }
  return item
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
