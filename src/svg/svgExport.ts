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

// The functionality needed to convert a Paper.js DOM to an SVG DOM.

import {
  Formatter,
  Group,
  Item,
  Layer,
  Matrix,
  PathItem,
  Point,
  PointText,
  Project,
  Rectangle,
  Shape,
  createSvgNodes,
  equals,
  getCombinedBounds,
  getDashPattern,
  getEffectReplacement,
  getGeometryHash,
  getJustificationSide,
  getJustifiedOffset,
  getPathData,
  getStrokeAlignment,
  isZero,
  paragraphKeys,
  serializeSvg,
  svgNamespace,
  svgStyles,
  transformItem,
  xlinkNamespace
} from '../internal.ts'
import type { SvgNode } from './svgElement.ts'
import type { SvgStyle } from './svgStyles.ts'
import type { RectangleLike } from '../basic/Rectangle.ts'
import type { Raster } from '../item/Raster.ts'
import type { SymbolItem } from '../item/SymbolItem.ts'
import type { Path } from '../path/Path.ts'
import type { CompoundPath } from '../path/CompoundPath.ts'
import type { TextItem } from '../text/TextItem.ts'
import type { TextLine } from '../text/layout.ts'
import type { Color } from '../style/Color.ts'
import type { Direction, Style, StyleKey } from '../style/Style.ts'
import type { View } from '../view/View.ts'
import type { DashPattern } from '../values/path.ts'

export type SvgExportOptions = {
  bounds?: 'view' | 'content' | RectangleLike
  matrix?: Matrix
  asString?: boolean
  precision?: number
  matchShapes?: boolean
  embedImages?: boolean
  reuseImages?: boolean
  idPrefix?: string
  reduceAttributes?: boolean
  processNode?: (arg: { item: Item; node: SvgNode }) => SvgNode | void
}

export type SvgDefinitions = {
  prefix: string
  nodes: SvgNode[]
  byType: Record<string, Map<unknown, SvgNode>>
  get?: (type: string, key: unknown) => SvgNode | undefined
  add?: (type: string, key: unknown, node: SvgNode) => string
}

// The options of an export with its state, see createOptions():
type Options = SvgExportOptions & {
  // The item that exportItemSvg() exports, whose styles are written in full:
  root?: Item
  isInSymbol?: boolean
  // Live renderer options: omit merged child styles on groups (leaves write
  // their own) and resolve raster hrefs via URLs / blob URLs:
  skipGroupStyles?: boolean
  getRasterHref?: (item: Raster) => string
  formatter: Formatter
  definitions: SvgDefinitions
  exportChild: ((item: Item, options: Options) => SvgNode | null) | null
  parentStyles: Record<number, Record<string, any>>
  elementMatrix: Matrix
}
type Attributes = Record<string, any>

// Returns the transform attribute of the matrix, with its translation in the
// coordinates of the `names` where the element has them:
function getTransform(
  matrix: Matrix,
  options: Options,
  names?: [string, string]
): Attributes {
  const attrs: Attributes = {}
  let { translation }: { translation: Point | null } = matrix
  if (names) {
    // Move the translation to the coordinates, for more readable markup,
    // inverse transformed, as they are in the element's own coordinates:
    let point: Point
    if (matrix.isInvertible()) {
      matrix = matrix._shiftless()
      point = matrix._inverseTransform(translation)!
      translation = null
    } else {
      point = new Point()
    }
    attrs[names[0]] = point.x
    attrs[names[1]] = point.y
  }
  if (!matrix.isIdentity()) {
    // See if we can decompose the matrix and can formulate it as a
    // simple translate/scale/rotate command sequence.
    const decomposed = matrix.decompose()
    if (decomposed) {
      const parts: string[] = []
      const { rotation: angle, scaling: scale, skewing: skew } = decomposed
      if (translation && !translation.isZero()) {
        parts.push(`translate(${options.formatter.point(translation)})`)
      }
      if (angle) {
        parts.push(`rotate(${options.formatter.number(angle)})`)
      }
      if (!isZero(scale.x - 1) || !isZero(scale.y - 1)) {
        parts.push(`scale(${options.formatter.point(scale)})`)
      }
      if (skew.x) {
        parts.push(`skewX(${options.formatter.number(skew.x)})`)
      }
      if (skew.y) {
        parts.push(`skewY(${options.formatter.number(skew.y)})`)
      }
      attrs.transform = parts.join(' ')
    } else {
      attrs.transform = `matrix(${matrix.values.join(',')})`
    }
  }
  // The matrix of the element's transform, see exportGradient():
  options.elementMatrix = matrix
  return attrs
}

function exportGroup(item: Group, options: Options): SvgNode {
  const attrs = getTransform(item._matrix, options)
  const node = createNode('g', attrs, options.formatter)
  const { exportChild } = options
  if (exportChild) {
    for (const child of item._children) {
      if (child.clipMask) {
        const clip = exportClip(child, options)
        const id = addDefinition(options.definitions, 'clip', child, clip)
        node.attributes['clip-path'] = `url(#${id})`
      } else {
        const childNode = exportChild(child, options)
        if (childNode) {
          node.children.push(childNode)
        }
      }
    }
  } else {
    // Live renderer manages child elements directly; only resolve the group's
    // clip mask in O(1) via Group#_getClipItem():
    const clipItem = item._getClipItem()
    if (clipItem) {
      const clip = exportClip(clipItem, options)
      const id = addDefinition(options.definitions, 'clip', clipItem, clip)
      node.attributes['clip-path'] = `url(#${id})`
    }
  }
  return node
}

function exportClip(item: Item, options: Options): SvgNode {
  const clip = createNode('clipPath')
  // Definitions inside <defs> always export their full content recursively:
  const clipOptions =
    options.exportChild === exportSvg
      ? options
      : {
          ...options,
          exportChild: exportSvg,
          reduceAttributes: true,
          skipGroupStyles: false
        }

  function addItem(item: Item) {
    if (item instanceof Group) {
      for (const child of item._children) {
        // As in Group#_draw(), leave out the clip items of nested
        // groups, which clips with all of their clipped content:
        if (!child._clipMask) {
          addItem(child)
        }
      }
    } else {
      const node = clipOptions.exportChild!(item, clipOptions)
      if (node) {
        clip.children.push(node)
      }
    }
  }

  // <clipPath> can only contain shapes, so flatten groups and apply
  // their transformations to their content, on a copy:
  if (item instanceof Group) {
    item = transformItem(item.clone({ insert: false }), null, {
      recursively: true,
      setApplyMatrix: true
    })
  }
  addItem(item)
  return clip
}

function exportRaster(item: Raster, options: Options): SvgNode {
  const attrs = getTransform(item._matrix, options, ['x', 'y'])
  const { size, image } = item
  const href = (
    options.getRasterHref?.(item) ?? (
      options.embedImages === false && image && 'src' in image && image.src ||
      item.toDataURL()
    )
  )
  // Take into account that rasters are centered:
  attrs.x -= size.width / 2
  attrs.y -= size.height / 2
  if (options.reuseImages) {
    // Export each image only once into the definitions, along with
    // its size, as <use> can't size images:
    let node = getDefinition(options.definitions, 'image', href)
    if (!node) {
      node = createNode(
        'image',
        {
          width: size.width,
          height: size.height,
          href
        },
        options.formatter
      )
      addDefinition(options.definitions, 'image', href, node)
    }
    attrs.href = `#${node.attributes.id}`
    return createNode('use', attrs, options.formatter)
  } else {
    attrs.width = size.width
    attrs.height = size.height
    attrs.href = href
    return createNode('image', attrs, options.formatter)
  }
}

function exportPath(item: Path, options: Options): SvgNode {
  const { matchShapes } = options
  const segmentsData = getSegmentsData(item)
  // Shapes have no segments that could keep their names and data, and their
  // own coordinates, which the clip of aligned strokes can't follow:
  if (matchShapes && !segmentsData && !hasAlignedStroke(item)) {
    const shape = item.toShape(false)
    if (shape) {
      return exportShape(shape, options)
    }
  }
  const segments = item._segments
  const { length } = segments
  let type: string
  const attrs = getTransform(item._matrix, options)
  if (matchShapes && length >= 2 && !item.hasHandles()) {
    if (length > 2) {
      type = item._closed ? 'polygon' : 'polyline'
      attrs.points = segments
        .map(segment => options.formatter.point(segment._point))
        .join(' ')
    } else {
      type = 'line'
      const start = segments[0]._point
      const end = segments[1]._point
      Object.assign(attrs, {
        x1: start.x,
        y1: start.y,
        x2: end.x,
        y2: end.y
      })
    }
  } else {
    type = 'path'
    attrs.d = getPathData(item, options.precision)
  }
  if (segmentsData) {
    attrs['data-paper-segments'] = segmentsData
  }
  return createNode(type, attrs, options.formatter)
}

function exportShape(item: Shape, options: Options): SvgNode {
  const type = item._type
  const radius = item._radius
  const isRectangle = type === 'rectangle'
  const attrs = getTransform(
    item._matrix,
    options,
    isRectangle ? ['x', 'y'] : ['cx', 'cy']
  )
  if (isRectangle) {
    const { width, height } = item._size
    attrs.x -= width / 2
    attrs.y -= height / 2
    attrs.width = width
    attrs.height = height
  }
  if (typeof radius === 'number') {
    if (radius) {
      attrs.r = radius
    }
  } else if (!(isRectangle && radius.isZero())) {
    attrs.rx = radius.width
    attrs.ry = radius.height
  }
  return createNode(isRectangle ? 'rect' : type, attrs, options.formatter)
}

function exportCompoundPath(item: CompoundPath, options: Options): SvgNode {
  const attrs = getTransform(item._matrix, options)
  const data = getPathData(item, options.precision)
  const segmentsData = getSegmentsData(item)
  if (data) {
    attrs.d = data
  }
  if (segmentsData) {
    attrs['data-paper-segments'] = segmentsData
  }
  return createNode('path', attrs, options.formatter)
}

// Path data has no place for the names and data of segments, so store them
// as JSON, keyed by the index of the segment across all paths of the item:
function getSegmentsData(item: Path | CompoundPath): string | null {
  const paths = item._getPaths()
  let entries: Record<number, { name?: string; data?: object }> | null = null
  let index = 0
  for (const path of paths) {
    for (const segment of path._segments) {
      const { _name: name, _data: data } = segment
      const hasData = data && !equals(data, {})
      if (name || hasData) {
        const entry: { name?: string; data?: object } = {}
        if (name) {
          entry.name = name
        }
        if (hasData) {
          entry.data = data
        }
        entries ??= {}
        entries[index] = entry
      }
      index++
    }
  }
  return entries && JSON.stringify(entries)
}

function exportSymbolItem(item: SymbolItem, options: Options): SvgNode {
  const attrs = getTransform(item._matrix, options, ['x', 'y'])
  const definition = item._definition
  let node = getDefinition(options.definitions, 'symbol', definition)
  const definitionItem = definition._item
  const bounds = definitionItem.strokeBounds
  if (!node) {
    node = createNode('symbol', {
      viewBox: options.formatter.rectangle(bounds)
    })
    // The content leaves the styles that it doesn't set to each <use>
    // element, see SymbolItem:
    const symbolOptions = {
      ...options,
      isInSymbol: true,
      exportChild: exportSvg
    }
    const content = symbolOptions.exportChild(definitionItem, symbolOptions)
    if (content) {
      node.children.push(content)
    }
    addDefinition(options.definitions, 'symbol', definition, node)
  }
  attrs.href = `#${node.attributes.id}`
  attrs.x += bounds.x
  attrs.y += bounds.y
  attrs.width = bounds.width
  attrs.height = bounds.height
  attrs.overflow = 'visible'
  return createNode('use', attrs, options.formatter)
}

// Gradients and patterns are in the coordinates of the item's parent, but
// SVG reads them in those of the element, after its transform (#2410).
// Items scaled to nothing have no inverse, but draw nothing either:
function getElementColor(color: Color, options: Options): Color {
  const inverse = options.elementMatrix.inverted()
  if (inverse && !inverse.isIdentity()) {
    color = color.clone()
    color.transform(inverse)
  }
  return color
}

function exportGradient(color: Color, options: Options): string {
  color = getElementColor(color, options)
  // NOTE: As long as the fillTransform attribute is not implemented,
  // we need to create a separate gradient object for each gradient,
  // even when they share the same gradient definition.
  // http://www.svgopen.org/2011/papers/20-Separating_gradients_from_geometry/
  let gradientNode = getDefinition(options.definitions, 'color', color)
  if (!gradientNode) {
    const { gradient, origin, destination } = color
    const { radial } = gradient
    let attrs: Attributes
    if (radial) {
      const { aspect } = color
      let { highlight } = color
      let center = origin
      attrs = { r: origin.getDistance(destination) }
      if (aspect !== 1) {
        // An ellipse is a circle at 0, 0, rotated to the
        // gradient's axis and scaled across it:
        const { angle } = destination.subtract(origin)
        const local = new Matrix()
          .translate(origin)
          .rotate(angle)
          .scale(1, aspect)
        center = new Point()
        if (highlight) {
          highlight = local._inverseTransform(highlight)!
        }
        attrs.gradientTransform = (
          `translate(${options.formatter.point(origin)}) ` +
          `rotate(${options.formatter.number(angle)}) ` +
          `scale(1,${options.formatter.number(aspect)})`
        )
      }
      attrs.cx = center.x
      attrs.cy = center.y
      if (highlight) {
        attrs.fx = highlight.x
        attrs.fy = highlight.y
      }
    } else {
      attrs = {
        x1: origin.x,
        y1: origin.y,
        x2: destination.x,
        y2: destination.y
      }
    }
    attrs.gradientUnits = 'userSpaceOnUse'
    gradientNode = createNode(
      `${radial ? 'radial' : 'linear'}Gradient`,
      attrs,
      options.formatter
    )
    const { stops } = gradient
    for (const [i, { color: stopColor, offset }] of stops.entries()) {
      const { alpha } = stopColor
      attrs = {
        'offset': offset ?? i / (stops.length - 1),
        'stop-color': stopColor.toCss(true)
      }
      // See setAttributes() for why the opacity is separated from the color:
      if (alpha < 1) {
        attrs['stop-opacity'] = alpha
      }
      gradientNode.children.push(createNode('stop', attrs, options.formatter))
    }
    addDefinition(options.definitions, 'color', color, gradientNode)
  }
  return `url(#${gradientNode.attributes.id})`
}

function exportPattern(color: Color, options: Options): string {
  // Exporting patterns changes elementMatrix, so restore it after, for the
  // other color of the element:
  const matrix = options.elementMatrix
  color = getElementColor(color, options)
  let patternNode = getDefinition(options.definitions, 'pattern', color)
  if (!patternNode) {
    const { pattern } = color
    // Patterns without an area to repeat in draw nothing:
    const cell = pattern._getRepeat()?.bounds ?? new Rectangle()
    const { transform } = getTransform(color.matrix, options)
    // SVG draws the content of tiles relative to their top left
    // corner, so map the cell onto itself through viewBox:
    const attrs: Attributes = {
      x: cell.x,
      y: cell.y,
      width: cell.width,
      height: cell.height,
      viewBox: options.formatter.rectangle(cell),
      patternUnits: 'userSpaceOnUse'
    }
    if (transform) {
      attrs.patternTransform = transform
    }
    patternNode = createNode('pattern', attrs, options.formatter)
    // SVG clips the content of patterns by their tiles, so write each tile
    // whose item reaches into the cell, in the order of drawing:
    const patternOptions =
      options.exportChild === exportSvg
        ? options
        : { ...options, exportChild: exportSvg }
    const content = patternOptions.exportChild!(pattern._item, patternOptions)
    if (content) {
      for (const offset of pattern._getOffsets(cell)) {
        if (offset.isZero()) {
          patternNode.children.push(content)
        } else {
          patternNode.children.push(
            createNode(
              'g',
              getTransform(new Matrix().translate(offset), options),
              options.formatter,
              [content]
            )
          )
        }
      }
    }
    addDefinition(options.definitions, 'pattern', color, patternNode)
  }
  options.elementMatrix = matrix
  return `url(#${patternNode.attributes.id})`
}

function exportShadow(item: Item, options: Options): string | null {
  // Shadows as SVG 1.1 filters, which browsers and editors render, with
  // their region in percent of the element's bounds, as Illustrator drops
  // items with fractions. Items without width or height can't have one,
  // so leave their shadows out (#1003):
  const box = item.internalBounds
  if (!box.width || !box.height) {
    return null
  }
  const { shadowOffset: offset, shadowBlur } = item._style
  // Only items with shadows export them, see Style#hasShadow():
  const color = item._style.shadowColor!
  // Canvas blurs with a standard deviation of half the shadow blur:
  const deviation = shadowBlur / 2
  // Cover the item and its shadow in its own coordinates, with the
  // blur up to three times its standard deviation:
  const bounds = item.getStrokeBounds(new Matrix())
  const rect = bounds
    .unite(new Rectangle(bounds.point.add(offset), bounds.size))
    .expand(6 * deviation)
  const region = new Matrix()
    .scale(100 / box.width, 100 / box.height)
    .translate(box.point.negate())
    ._transformBounds(rect)
  const filter = createNode('filter')

  function add(type: string, attrs: Attributes) {
    filter.children.push(createNode(type, attrs, options.formatter))
  }

  for (const key of ['x', 'y', 'width', 'height'] as const) {
    filter.attributes[key] = `${options.formatter.number(region[key])}%`
  }

  // SVG 1.1 renders a blur of 0 as nothing, so leave it out then:
  if (deviation > 0) {
    add('feGaussianBlur', {
      in: 'SourceAlpha',
      stdDeviation: deviation,
      result: 'blur'
    })
  }
  add('feOffset', {
    in: deviation > 0 ? 'blur' : 'SourceAlpha',
    dx: offset.x,
    dy: offset.y,
    result: 'offset'
  })
  add('feFlood', {
    'flood-color': color.toCss(true),
    'flood-opacity': color.alpha,
    'result': 'color'
  })
  add('feComposite', {
    in: 'color',
    in2: 'offset',
    operator: 'in',
    result: 'shadow'
  })
  add('feComposite', {
    in: 'SourceGraphic',
    in2: 'shadow',
    operator: 'over'
  })
  const id = addDefinition(options.definitions, 'filter', item, filter)
  return `url(#${id})`
}

function exportText(item: TextItem, options: Options): SvgNode {
  const attrs = getTransform(item._matrix, options, ['x', 'y'])
  const isPointText = item instanceof PointText
  // SVG turns the letters of a text through `rotate`, which isn't a style.
  // The other texts write it on their pieces, with the direction of their
  // lines:
  if (isPointText && item.letterRotation) {
    attrs.rotate = item.letterRotation
  }
  const node = createNode('text', attrs, options.formatter)
  const story = item._story
  const lines = item._getLayout()

  // Creates a <tspan> with the attributes of the paragraph's or the run's
  // styles that are mixed in the text, and so not on the <text> itself. Runs
  // have their content, paragraphs hold the spans of their runs:
  function createSpan(
    style: Style,
    attributes: Attributes | null,
    content?: string
  ): SvgNode {
    const isRun = content != null
    const spanAttrs = { ...attributes }
    for (const entry of Object.values(svgStyles)) {
      // Styles have the item's properties among these as undefined:
      const property = entry.property as StyleKey
      if (
        paragraphKeys.has(property) !== isRun &&
        item._style._get(property) === undefined
      ) {
        const value = style._get(property)
        if (value !== undefined) {
          setAttributes(
            spanAttrs,
            [],
            entry,
            value,
            style._get('direction'),
            options
          )
        }
      }
    }
    // The runs' own rotation, where it is mixed in the text:
    if (isPointText && isRun && item.letterRotation === undefined) {
      spanAttrs.rotate = style.letterRotation
    }
    return createNode(
      'tspan',
      spanAttrs,
      options.formatter,
      content ? [content] : []
    )
  }

  // Adds the line's content to the parent, in <tspan> elements for runs of
  // mixed styles, or as text, if they share them all:
  function addRuns(parent: SvgNode, line: TextLine) {
    const runs: { content: string; style: Style }[] = []
    for (const piece of line.pieces) {
      const last = runs.at(-1)
      if (last?.style.equals(piece.style)) {
        last.content += piece.content
      } else {
        runs.push({ content: piece.content, style: piece.style })
      }
    }
    const spans = runs.map(run => createSpan(run.style, null, run.content))
    if (spans.some(span => Object.keys(span.attributes).length > 0)) {
      parent.children.push(...spans)
    } else {
      const content = runs.map(run => run.content).join('')
      if (content) {
        parent.children.push(content)
      }
    }
  }

  if (isPointText) {
    // SVG text has no line breaks, so place each line in a <tspan> at
    // its own baseline, and where its justification and indents
    // anchor it. Use absolute y, as empty lines drop dy. A single line
    // goes in the <text> itself:
    for (const line of lines) {
      const paragraph = story._getParagraph(line.start).style
      const side = getJustificationSide(
        paragraph.justification,
        paragraph.direction
      )
      const x = attrs.x + line.x + getJustifiedOffset(side, 0, line.width, 0)
      if (lines.length > 1) {
        const span = createSpan(paragraph, { x, y: attrs.y + line.y })
        addRuns(span, line)
        node.children.push(span)
      } else {
        addAttributes(node.attributes, { x }, options.formatter)
        addRuns(node, line)
      }
    }
  } else {
    // SVG 1.1 doesn't lay out area text or text on paths, so place
    // each line in a <tspan>, and each of its pieces in one at its
    // place, turned with its letters, from their start whatever the
    // text's justification anchors:
    const { justification } = item
    const anchor = (
      justification &&
      justification !== 'left' &&
      { 'text-anchor': 'start' }
    )
    for (const line of lines) {
      const span = createNode(
        'tspan',
        {
          x: attrs.x + line.x,
          y: attrs.y + line.y,
          ...anchor
        },
        options.formatter
      )
      for (const piece of line.pieces) {
        const angle = piece.rotation
        const origin = new Point(piece.dx, 0)
          .rotate(angle)
          .add(piece.x, line.y + piece.y)
        const pieceAttrs: Attributes = {
          x: attrs.x + origin.x,
          y: attrs.y + origin.y
        }
        if (angle) {
          pieceAttrs.rotate = angle
        }
        span.children.push(
          createSpan(piece.style, pieceAttrs, piece.content)
        )
      }
      node.children.push(span)
    }
  }
  return node
}

const exporters: Record<string, (item: any, options: Options) => SvgNode> = {
  Group: exportGroup,
  Layer: exportGroup,
  Raster: exportRaster,
  Path: exportPath,
  Shape: exportShape,
  CompoundPath: exportCompoundPath,
  SymbolItem: exportSymbolItem,
  PointText: exportText,
  PathText: exportText,
  AreaText: exportText
}

// The blend modes of CSS's mix-blend-mode, which other SVG viewers render.
// Paper.js's own ones go into an attribute that only it reads (#1296):
// The attributes of an item's element that apply to the item as a whole, see
// exportAlignedStroke():
const itemAttributes = [
  'id',
  'opacity',
  'style',
  'filter',
  'visibility',
  'data-paper-data'
]

const cssBlendModes = new Set([
  'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
  'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference',
  'exclusion', 'hue', 'saturation', 'color', 'luminosity'
])

// Sets the attributes of the style entry with its value, or its CSS style.
// The direction resolves justifications to their side, as SVG anchors text in
// its left-to-right base direction without `direction`, which we leave out:
// scripts mixed with right-to-left ones can order differently there.
function setAttributes(
  attrs: Attributes,
  style: string[],
  entry: SvgStyle,
  value: any,
  direction: Direction,
  options: Options
) {
  const { type, attribute } = entry
  if (entry.property === 'justification') {
    value = getJustificationSide(value, direction)
  }
  if (type === 'color' && value != null) {
    // Support for css-style rgba() values is not in SVG 1.1, so
    // separate the alpha value of colors with alpha into the
    // separate fill- / stroke-opacity attribute:
    const { alpha } = value
    if (alpha < 1) {
      attrs[`${attribute}-opacity`] = alpha
    }
  }
  if (type === 'style') {
    if (cssBlendModes.has(value)) {
      style.push(`${attribute}: ${value}`)
    } else {
      attrs['data-paper-blend-mode'] = value
    }
  } else {
    attrs[attribute] =
      value == null
        ? 'none'
        : type === 'color'
          ? value.gradient
            ? exportGradient(value, options)
            : value.pattern
              ? exportPattern(value, options)
              : // Hex, without the alpha, which goes into *-opacity:
                value.toCss(true)
          : type === 'array'
            ? value.join(',')
            : type === 'lookup'
              ? entry.toSvg![value]
              : // Tracking is in thousandths of an em:
                type === 'tracking'
                ? value && `${value / 1000}em`
                : value
  }
}

function applyStyle(item: Item, node: SvgNode, options: Options): SvgNode {
  const attrs: Attributes = {}
  // Top-level layers have no _parent, only the project as their parent, which
  // has no style:
  const parent = item === options.root ? null : item._parent
  const parentStyle = parent ? (options.parentStyles[parent.id] ??= {}) : {}
  const isGroup = item instanceof Group
  const style: string[] = []
  // The style properties are read by their names:
  const values: Record<string, any> = item
  const parentValues: Record<string, any> | null = parent
  // Dashes aligned to corners are written as the pattern fitted to the path.
  // SVG starts it over on each path, as canvas does, so a compound path of
  // several paths keeps the pattern as it is:
  const paths =
    item.dashAlignment === 'corners' ? item._getPathValues?.(null) : null
  const dashes =
    paths?.length === 1
      ? getDashPattern(paths[0], item.dashArray, 0, 'corners')
      : null

  if (item._name != null) {
    attrs.id = item._name
  }

  for (const entry of Object.values(svgStyles)) {
    // Get a given style only if it differs from the value on the parent
    // (A layer or group which can have style values in SVG).
    const { property } = entry
    if (
      isGroup &&
      options.skipGroupStyles &&
      property in item._style._defaults
    ) {
      continue
    }
    const value = dashes?.[property as keyof DashPattern] ?? values[property]
    // SVG reads gradients and patterns in the coordinates of the
    // elements that draw them, so they don't go on groups (#2410):
    const isPaintServer = (
      entry.type === 'color' &&
      value &&
      (value.gradient || value.pattern)
    )
    if (
      parent &&
      options.reduceAttributes !== false &&
      !(property in parentStyle)
    ) {
      parentStyle[property] = parentValues![property]
    }
    // Skip undefined values, as found on groups with mixed children, and in
    // symbols, the style values that items leave unset and the merged ones of
    // groups, as the <use> elements provide them (keep opacity/blendMode and
    // TextItem styles stored on the story):
    const key = property as StyleKey
    const isInheritedStyle = (
      options.isInSymbol &&
      property in item._style._defaults && (
        isGroup || (
          item._getStyles(key)?.every(s => s._values[key] === undefined) ??
          item._style._values[key] === undefined
        )
      )
    )
    if (
      value !== undefined &&
      !isInheritedStyle && (
        isPaintServer
          ? !isGroup
          : entry.exportFilter
            ? entry.exportFilter(item, value)
            : options.reduceAttributes === false ||
              !parent ||
              !equals(parentStyle[property], value)
      )
    ) {
      setAttributes(attrs, style, entry, value, values.direction, options)
    }
  }

  // Groups don't draw shadows, so only export those of the item itself:
  const filter = (
    item._style._getOwn('shadowColor') &&
    item.hasShadow() &&
    exportShadow(item, options)
  )
  if (filter) {
    attrs.filter = filter
  }

  if (style.length) {
    attrs.style = style.join(';')
  }

  if (!item._visible) {
    attrs.visibility = 'hidden'
  }

  addAttributes(node.attributes, attrs, options.formatter)
  return node
}

function createDefinitions(prefix = ''): SvgDefinitions {
  return { prefix, nodes: [], byType: {} }
}

function getDefinition(
  definitions: SvgDefinitions,
  type: string,
  key: unknown
): SvgNode | undefined {
  return definitions.get
    ? definitions.get(type, key)
    : definitions.byType[type]?.get(key)
}

// Adds the node to the definitions, with an id in the range of its type, for
// the object or the href that it defines:
function addDefinition(
  definitions: SvgDefinitions,
  type: string,
  key: unknown,
  node: SvgNode
): string {
  if (definitions.add) {
    return definitions.add(type, key, node)
  }
  const map = (definitions.byType[type] ??= new Map())
  const id = `${definitions.prefix}${type}-${map.size + 1}`
  node.attributes.id = id
  map.set(key, node)
  definitions.nodes.push(node)
  return id
}

function exportDefinitions(
  node: SvgNode,
  options: Options
): SVGElement | string {
  let svg = node
  const { nodes } = options.definitions
  if (nodes.length) {
    // We can only use svg nodes as definition containers. Wrap the node in
    // one if it's a single item of another type, from Item#exportSvg():
    if (svg.tag !== 'svg') {
      svg = createNode('svg', undefined, undefined, [node])
    }
    svg.children.unshift(createNode('defs', undefined, undefined, nodes))
  }
  return options.asString ? serializeSvg(svg) : createSvgNodes(svg)
}

function exportSvg(item: Item, options: Options): SvgNode | null {
  // Write the output of the item's effects in its place, expanded, and shapes
  // with aligned strokes as paths, see exportAlignedStroke(), with the item
  // itself stored:
  const output = (
    getEffectReplacement(item) ?? (
      item instanceof Shape && hasAlignedStroke(item)
        ? item.toPath(false)
        : null
    )
  )
  if (output) {
    const node = exportSvg(output, options)
    if (node) {
      storeItem(item, node, options)
    }
    return node
  }
  // Subclasses of items that apps define export as the class they extend:
  let proto = Object.getPrototypeOf(item)
  while (proto && !Object.hasOwn(exporters, proto.className)) {
    proto = Object.getPrototypeOf(proto)
  }
  let node = proto && exporters[proto.className](item, options)
  if (node) {
    // Support processNode callback, to provide mechanism to handle
    // special attributes (e.g. inkscape:transform-center)
    const { processNode } = options
    if (processNode) {
      node = processNode({ item, node }) || node
    }
    const data = JSON.stringify(item._data)
    if (data && data !== '{}' && data !== 'null') {
      node.attributes['data-paper-data'] = data
    }
    // Mark layers, so svgImport can tell them from groups (#483):
    if (item instanceof Layer) {
      node.attributes['data-paper-layer'] = ''
    }
  }
  if (node) {
    applyStyle(item, node, options)
    if (item instanceof PathItem && hasAlignedStroke(item)) {
      node = exportAlignedStroke(item, node, options)
      storeItem(item, node, options)
    }
  }
  return node
}

// Stores the item as JSON on the node written for it, for svgImport to restore
// it from, as long as the geometry written for it stays the same:
function storeItem(item: Item, node: SvgNode, options: Options) {
  node.attributes['data-paper-item'] = JSON.stringify({
    check: getGeometryHash(node),
    item: item.exportJson({ asString: false, precision: options.precision })
  })
}

function hasAlignedStroke(item: Item): boolean {
  return item.hasStroke() && getStrokeAlignment(item) !== 'center'
}

// SVG can't align strokes, so write them as on canvas, see strokeItem(): twice
// as wide, clipped to the inside of the path, or to the outside of it under
// the even-odd rule. As that clip would hide the fill too, outside strokes go
// on an element of their own then, grouped with the fill:
function exportAlignedStroke(
  item: PathItem,
  node: SvgNode,
  options: Options
): SvgNode {
  const { formatter } = options
  const isInside = getStrokeAlignment(item) === 'inside'
  let data = getPathData(item, options.precision)
  if (!isInside) {
    const { x, y, width, height } = item.getStrokeBounds(new Matrix())
    data = `M${formatter.point({ x, y })}h${formatter.number(width)}v${
      formatter.number(height)
    }h${formatter.number(-width)}z${data}`
  }
  const clip = createNode('clipPath', undefined, undefined, [
    createNode('path', {
      'd': data,
      'clip-rule': isInside ? item.fillRule : 'evenodd'
    })
  ])
  const id = addDefinition(options.definitions, 'clip', clip, clip)
  const attrs = {
    'stroke-width': item.strokeWidth * 2,
    'clip-path': `url(#${id})`
  }
  if (isInside || !item.hasFill()) {
    addAttributes(node.attributes, attrs, formatter)
    return node
  }
  // The group takes what applies to the item as a whole:
  const group = createNode('g')
  for (const name of itemAttributes) {
    if (name in node.attributes) {
      group.attributes[name] = node.attributes[name]
      delete node.attributes[name]
    }
  }
  const stroke: SvgNode = {
    tag: node.tag,
    attributes: { ...node.attributes },
    children: []
  }
  delete stroke.attributes['data-paper-segments']
  node.attributes.stroke = 'none'
  addAttributes(stroke.attributes, { fill: 'none', ...attrs }, formatter)
  group.children.push(
    ...(item.paintOrder === 'stroke' ? [stroke, node] : [node, stroke])
  )
  return group
}

// Each export keeps its state in its own copy of the options, so that exports
// can run inside others, e.g. from processNode():
function createOptions(options?: SvgExportOptions): Options {
  return {
    ...options,
    formatter: new Formatter(options?.precision),
    definitions: createDefinitions(options?.idPrefix),
    exportChild: exportSvg,
    // Getting the style values of groups walks all their children, so
    // cache the values of parents during each export:
    parentStyles: {},
    // The matrix of the transform of the element being exported, see
    // getTransform():
    elementMatrix: new Matrix()
  }
}

// Exports the items in an svg root element, sized to the bounds and
// transformed by the matrix of the options:
function exportRoot(
  items: Item[],
  view: View,
  bounds: SvgExportOptions['bounds'],
  options: Options
): SVGElement | string {
  const matrix = options.matrix || bounds === 'view' && view._matrix || null
  const rect =
    bounds === 'view'
      ? new Rectangle([0, 0], view.viewSize)
      : bounds === 'content'
        ? getCombinedBounds(
            items,
            item => matrix?.appended(item._matrix) ?? null,
            { stroke: true }
          ).rect
        : bounds && Rectangle.from(bounds)
  // DOMs write the namespaces first, so the string does too:
  const attrs: Attributes = {
    'xmlns': svgNamespace,
    'xmlns:xlink': xlinkNamespace,
    'version': '1.1'
  }
  if (rect) {
    attrs.width = rect.width
    attrs.height = rect.height
    attrs.viewBox = options.formatter.rectangle(rect)
  }
  const node = createNode('svg', attrs, options.formatter)
  let parent = node
  // Wrap all items in a group with the matrix as its transformation:
  if (matrix && !matrix.isIdentity()) {
    parent = createNode('g', getTransform(matrix, options), options.formatter)
    node.children.push(parent)
  }
  for (const item of items) {
    const child = options.exportChild!(item, options)
    if (child) {
      parent.children.push(child)
    }
  }
  return exportDefinitions(node, options)
}

/**
 * Exports a single item's SVG description for the live SVG renderer, without
 * recursing into live group children.
 *
 * @private
 */
export function exportSvgNode(
  item: Item,
  {
    formatter,
    definitions,
    getRasterHref
  }: {
    formatter: Formatter
    definitions: SvgDefinitions
    getRasterHref?: (item: Raster) => string
  }
): SvgNode | null {
  return exportSvg(item, {
    formatter,
    definitions,
    getRasterHref,
    exportChild: null,
    reduceAttributes: false,
    skipGroupStyles: true,
    parentStyles: {},
    elementMatrix: new Matrix()
  })
}

/**
 * Returns the formatted SVG `transform` attribute string for a matrix, or
 * `null` when it is the identity matrix.
 *
 * @private
 */
export function getSvgTransform(
  matrix: Matrix,
  formatter: Formatter
): string | null {
  if (matrix.isIdentity()) {
    return null
  }
  const attrs = getTransform(matrix, {
    formatter,
    definitions: createDefinitions(),
    exportChild: null,
    parentStyles: {},
    elementMatrix: matrix
  })
  return attrs.transform ?? null
}

export function exportItemSvg(
  item: Item,
  exportOptions?: SvgExportOptions
): SVGElement | string | null {
  const options = { ...createOptions(exportOptions), root: item }
  const { bounds } = options
  if (bounds || options.matrix) {
    return exportRoot([item], item.view, bounds, options)
  } else {
    const node = exportSvg(item, options)
    return node && exportDefinitions(node, options)
  }
}

export function exportProjectSvg(
  project: Project,
  exportOptions?: SvgExportOptions
): SVGElement | string {
  const options = createOptions(exportOptions)
  return exportRoot(
    project._children,
    project.view,
    options.bounds ?? 'view',
    options
  )
}

function createNode(
  tag: string,
  attributes?: Attributes,
  formatter?: Formatter,
  children: (SvgNode | string)[] = []
): SvgNode {
  const formatted: Record<string, string> = {}
  if (attributes) {
    addAttributes(formatted, attributes, formatter)
  }
  return { tag, attributes: formatted, children }
}

function addAttributes(
  target: Record<string, string>,
  attributes: Attributes,
  formatter?: Formatter
) {
  for (const [name, value] of Object.entries(attributes)) {
    target[name] = `${
      typeof value === 'number' && formatter ? formatter.number(value) : value
    }`
  }
}
