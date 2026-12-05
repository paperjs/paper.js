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
// The functionality needed to convert a Paper.js DOM to a SVG DOM.
import { Formatter, Group, Item, Layer, Matrix, Point, PointText, Project, Rectangle, Shape, createSvgElement, getEffectReplacement, getGeometryHash, equals, getCombinedBounds, getDocument, getPathData, getJustificationSide, getUID, isZero, setSvgAttributes, svgNamespace, svgStyles, xlinkNamespace } from "../internal.js";
function getTransform(matrix, options, coordinates, center) {
    const attrs = {};
    let { translation } = matrix;
    if (coordinates) {
        // If the item supports x- and y- coordinates, we're taking out the
        // translation part of the matrix and move it to x, y attributes, to
        // produce more readable markup, and not have to use center points
        // in rotate(). To do so, SVG requires us to inverse transform the
        // translation point by the matrix itself, since they are provided
        // in local coordinates.
        let point;
        if (matrix.isInvertible()) {
            matrix = matrix._shiftless();
            point = matrix._inverseTransform(translation);
            translation = null;
        }
        else {
            point = new Point();
        }
        attrs[center ? 'cx' : 'x'] = point.x;
        attrs[center ? 'cy' : 'y'] = point.y;
    }
    if (!matrix.isIdentity()) {
        // See if we can decompose the matrix and can formulate it as a
        // simple translate/scale/rotate command sequence.
        const decomposed = matrix.decompose();
        if (decomposed) {
            const parts = [];
            const { rotation: angle, scaling: scale, skewing: skew } = decomposed;
            if (translation && !translation.isZero()) {
                parts.push(`translate(${options.formatter.point(translation)})`);
            }
            if (angle) {
                parts.push(`rotate(${options.formatter.number(angle)})`);
            }
            if (!isZero(scale.x - 1) || !isZero(scale.y - 1)) {
                parts.push(`scale(${options.formatter.point(scale)})`);
            }
            if (skew.x) {
                parts.push(`skewX(${options.formatter.number(skew.x)})`);
            }
            if (skew.y) {
                parts.push(`skewY(${options.formatter.number(skew.y)})`);
            }
            attrs.transform = parts.join(' ');
        }
        else {
            attrs.transform = `matrix(${matrix.values.join(',')})`;
        }
    }
    // The matrix of the element's transform, see exportGradient():
    options.elementMatrix = matrix;
    return attrs;
}
function exportGroup(item, options) {
    const attrs = getTransform(item._matrix, options);
    const node = createSvgElement('g', attrs, options.formatter);
    for (const child of item._children) {
        if (child.clipMask) {
            const clip = exportClip(child, options);
            setDefinition(child, clip, 'clip', options);
            setSvgAttributes(node, {
                'clip-path': `url(#${clip.id})`
            });
        }
        else {
            const childNode = exportSVG(child, options);
            if (childNode) {
                node.appendChild(childNode);
            }
        }
    }
    return node;
}
function exportClip(item, options) {
    const clip = createSvgElement('clipPath');
    function addItem(item) {
        if (item instanceof Group) {
            for (const child of item._children) {
                // As in Group#_draw(), leave out the clip items of nested
                // groups, which clips with all of their clipped content:
                if (!child._clipMask) {
                    addItem(child);
                }
            }
        }
        else {
            const node = exportSVG(item, options);
            if (node) {
                clip.appendChild(node);
            }
        }
    }
    // <clipPath> can only contain shapes, so flatten groups and apply
    // their transformations to their content, on a copy:
    if (item instanceof Group) {
        item = item.clone({ insert: false });
        item.matrix.apply(true, true);
    }
    addItem(item);
    return clip;
}
function exportRaster(item, options) {
    const attrs = getTransform(item._matrix, options, true);
    const { size, image } = item;
    const href = (options.embedImages === false && image && 'src' in image && image.src ||
        item.toDataURL());
    // Take into account that rasters are centered:
    attrs.x -= size.width / 2;
    attrs.y -= size.height / 2;
    if (options.reuseImages) {
        // Export each image only once into the definitions, along with
        // its size, as <use> can't size images:
        let node = getDefinition(href, 'image', options);
        if (!node) {
            node = createSvgElement('image', {
                width: size.width,
                height: size.height,
                href
            }, options.formatter);
            setDefinition(href, node, 'image', options);
        }
        attrs.href = `#${node.id}`;
        return createSvgElement('use', attrs, options.formatter);
    }
    else {
        attrs.width = size.width;
        attrs.height = size.height;
        attrs.href = href;
        return createSvgElement('image', attrs, options.formatter);
    }
}
function exportPath(item, options) {
    const { matchShapes } = options;
    const segmentsData = getSegmentsData(item);
    // Shapes have no segments that could keep their names and data:
    if (matchShapes && !segmentsData) {
        const shape = item.toShape(false);
        if (shape) {
            return exportShape(shape, options);
        }
    }
    const segments = item._segments;
    const { length } = segments;
    let type;
    const attrs = getTransform(item._matrix, options);
    if (matchShapes && length >= 2 && !item.hasHandles()) {
        if (length > 2) {
            type = item._closed ? 'polygon' : 'polyline';
            attrs.points = segments
                .map(segment => options.formatter.point(segment._point))
                .join(' ');
        }
        else {
            type = 'line';
            const start = segments[0]._point;
            const end = segments[1]._point;
            Object.assign(attrs, {
                x1: start.x,
                y1: start.y,
                x2: end.x,
                y2: end.y
            });
        }
    }
    else {
        type = 'path';
        attrs.d = getPathData(item, options.precision);
    }
    if (segmentsData) {
        attrs['data-paper-segments'] = segmentsData;
    }
    return createSvgElement(type, attrs, options.formatter);
}
function exportShape(item, options) {
    let type = item._type;
    let radius = item._radius;
    const attrs = getTransform(item._matrix, options, true, type !== 'rectangle');
    if (type === 'rectangle') {
        type = 'rect'; // SVG
        const { width, height } = item._size;
        attrs.x -= width / 2;
        attrs.y -= height / 2;
        attrs.width = width;
        attrs.height = height;
        if (radius.isZero()) {
            radius = null;
        }
    }
    if (radius) {
        if (type === 'circle') {
            attrs.r = radius;
        }
        else {
            attrs.rx = radius.width;
            attrs.ry = radius.height;
        }
    }
    return createSvgElement(type, attrs, options.formatter);
}
function exportCompoundPath(item, options) {
    const attrs = getTransform(item._matrix, options);
    const data = getPathData(item, options.precision);
    const segmentsData = getSegmentsData(item);
    if (data) {
        attrs.d = data;
    }
    if (segmentsData) {
        attrs['data-paper-segments'] = segmentsData;
    }
    return createSvgElement('path', attrs, options.formatter);
}
// Path data has no place for the names and data of segments, so store them
// as JSON, keyed by the index of the segment across all paths of the item:
function getSegmentsData(item) {
    const paths = item._getPaths();
    let entries = null;
    let index = 0;
    for (const path of paths) {
        for (const segment of path._segments) {
            const { _name: name, _data: data } = segment;
            const hasData = data && !equals(data, {});
            if (name || hasData) {
                const entry = {};
                if (name) {
                    entry.name = name;
                }
                if (hasData) {
                    entry.data = data;
                }
                entries ??= {};
                entries[index] = entry;
            }
            index++;
        }
    }
    return entries && JSON.stringify(entries);
}
function exportSymbolItem(item, options) {
    const attrs = getTransform(item._matrix, options, true);
    const definition = item._definition;
    let node = getDefinition(definition, 'symbol', options);
    const definitionItem = definition._item;
    const bounds = definitionItem.strokeBounds;
    if (!node) {
        node = createSvgElement('symbol', {
            viewBox: options.formatter.rectangle(bounds)
        });
        // The content leaves the styles that it doesn't set to each <use>
        // element, see SymbolItem:
        node.appendChild(exportSVG(definitionItem, { ...options, isInSymbol: true }));
        setDefinition(definition, node, 'symbol', options);
    }
    attrs.href = `#${node.id}`;
    attrs.x += bounds.x;
    attrs.y += bounds.y;
    attrs.width = bounds.width;
    attrs.height = bounds.height;
    attrs.overflow = 'visible';
    return createSvgElement('use', attrs, options.formatter);
}
function exportGradient(color, options) {
    // Gradients are in the coordinates of the item's parent, but SVG reads
    // them in those of the element, after its transform (#2410):
    // Items scaled to nothing have no inverse, but draw nothing either:
    const inverse = options.elementMatrix.inverted();
    if (inverse && !inverse.isIdentity()) {
        color = color.clone();
        color.transform(inverse);
    }
    // NOTE: As long as the fillTransform attribute is not implemented,
    // we need to create a separate gradient object for each gradient,
    // even when they share the same gradient definition.
    // http://www.svgopen.org/2011/papers/20-Separating_gradients_from_geometry/
    let gradientNode = getDefinition(color, 'color', options);
    if (!gradientNode) {
        const { gradient, origin, destination } = color;
        const radial = gradient._radial;
        let attrs;
        if (radial) {
            const { aspect } = color;
            let { highlight } = color;
            let center = origin;
            attrs = { r: origin.getDistance(destination) };
            if (aspect !== 1) {
                // An ellipse is a circle at 0, 0, rotated to the
                // gradient's axis and scaled across it:
                const { angle } = destination.subtract(origin);
                const local = new Matrix()
                    .translate(origin)
                    .rotate(angle)
                    .scale(1, aspect);
                center = new Point();
                if (highlight) {
                    highlight = local._inverseTransform(highlight);
                }
                attrs.gradientTransform = (`translate(${options.formatter.point(origin)}) ` +
                    `rotate(${options.formatter.number(angle)}) ` +
                    `scale(1,${options.formatter.number(aspect)})`);
            }
            attrs.cx = center.x;
            attrs.cy = center.y;
            if (highlight) {
                attrs.fx = highlight.x;
                attrs.fy = highlight.y;
            }
        }
        else {
            attrs = {
                x1: origin.x,
                y1: origin.y,
                x2: destination.x,
                y2: destination.y
            };
        }
        attrs.gradientUnits = 'userSpaceOnUse';
        gradientNode = createSvgElement(`${radial ? 'radial' : 'linear'}Gradient`, attrs, options.formatter);
        const stops = gradient._stops;
        for (let i = 0, l = stops.length; i < l; i++) {
            const { _color: stopColor, _offset: offset } = stops[i];
            const { alpha } = stopColor;
            attrs = {
                offset: offset == null ? i / (l - 1) : offset
            };
            if (stopColor) {
                attrs['stop-color'] = stopColor.toCSS(true);
            }
            // See applyStyle for an explanation of why there are separated
            // opacity / color attributes.
            if (alpha < 1) {
                attrs['stop-opacity'] = alpha;
            }
            gradientNode.appendChild(createSvgElement('stop', attrs, options.formatter));
        }
        setDefinition(color, gradientNode, 'color', options);
    }
    return `url(#${gradientNode.id})`;
}
function exportPattern(color, options) {
    // Patterns are placed in the coordinates of the item's parent too, see
    // exportGradient(). Exporting them changes elementMatrix, so restore
    // it after, for the other color of the element:
    const matrix = options.elementMatrix;
    // Items scaled to nothing have no inverse, but draw nothing either:
    const inverse = matrix.inverted();
    if (inverse && !inverse.isIdentity()) {
        color = color.clone();
        color.transform(inverse);
    }
    let patternNode = getDefinition(color, 'pattern', options);
    if (!patternNode) {
        const { pattern } = color;
        // Patterns without an area to repeat in draw nothing:
        const cell = pattern._getRepeat()?.bounds ?? new Rectangle();
        const { transform } = getTransform(color.matrix, options);
        // SVG draws the content of tiles relative to their top left
        // corner, so map the cell onto itself through viewBox:
        const attrs = {
            x: cell.x,
            y: cell.y,
            width: cell.width,
            height: cell.height,
            viewBox: options.formatter.rectangle(cell),
            patternUnits: 'userSpaceOnUse'
        };
        if (transform) {
            attrs.patternTransform = transform;
        }
        patternNode = createSvgElement('pattern', attrs, options.formatter);
        // SVG clips the content of patterns by their tiles, so write each tile
        // whose item reaches into the cell, in the order of drawing:
        const content = exportSVG(pattern._item, options);
        for (const offset of pattern._getOffsets(cell)) {
            if (offset.isZero()) {
                patternNode.appendChild(content);
            }
            else {
                const group = createSvgElement('g', getTransform(new Matrix().translate(offset), options), options.formatter);
                group.appendChild(content.cloneNode(true));
                patternNode.appendChild(group);
            }
        }
        setDefinition(color, patternNode, 'pattern', options);
    }
    options.elementMatrix = matrix;
    return `url(#${patternNode.id})`;
}
function exportShadow(item, options) {
    // Shadows as SVG 1.1 filters, which browsers and editors render, with
    // their region in percent of the element's bounds, as Illustrator drops
    // items with fractions. Items without width or height can't have one,
    // so leave their shadows out (#1003):
    const box = item.internalBounds;
    if (!box.width || !box.height) {
        return null;
    }
    const { shadowOffset: offset, shadowBlur } = item._style;
    // Only items with shadows export them, see Style#hasShadow():
    const color = item._style.shadowColor;
    // Canvas blurs with a standard deviation of half the shadow blur:
    const deviation = shadowBlur / 2;
    // Cover the item and its shadow in its own coordinates, with the
    // blur up to three times its standard deviation:
    const bounds = item.getStrokeBounds(new Matrix());
    const rect = bounds
        .unite(new Rectangle(bounds.point.add(offset), bounds.size))
        .expand(6 * deviation);
    const region = new Matrix()
        .scale(100 / box.width, 100 / box.height)
        .translate(box.point.negate())
        ._transformBounds(rect);
    const filter = createSvgElement('filter');
    function add(type, attrs) {
        filter.appendChild(createSvgElement(type, attrs, options.formatter));
    }
    for (const key of ['x', 'y', 'width', 'height']) {
        filter.setAttribute(key, `${options.formatter.number(region[key])}%`);
    }
    // SVG 1.1 renders a blur of 0 as nothing, so leave it out then:
    if (deviation > 0) {
        add('feGaussianBlur', {
            in: 'SourceAlpha',
            stdDeviation: deviation,
            result: 'blur'
        });
    }
    add('feOffset', {
        in: deviation > 0 ? 'blur' : 'SourceAlpha',
        dx: offset.x,
        dy: offset.y,
        result: 'offset'
    });
    add('feFlood', {
        'flood-color': color.toCSS(true),
        'flood-opacity': color.alpha,
        'result': 'color'
    });
    add('feComposite', {
        in: 'color',
        in2: 'offset',
        operator: 'in',
        result: 'shadow'
    });
    add('feComposite', {
        in: 'SourceGraphic',
        in2: 'shadow',
        operator: 'over'
    });
    setDefinition(item, filter, 'filter', options);
    return `url(#${filter.id})`;
}
function exportText(item, options) {
    const attrs = getTransform(item._matrix, options, true);
    const isPointText = item instanceof PointText;
    // SVG turns the letters of a text through `rotate`, which isn't a style.
    // The other texts write it on their pieces, with the direction of their
    // lines:
    if (isPointText && item.letterRotation) {
        attrs.rotate = item.letterRotation;
    }
    const node = createSvgElement('text', attrs, options.formatter);
    const story = item._story;
    const lines = item._getLayout();
    // A <tspan> with the attributes of the paragraph's or the run's styles
    // that are mixed in the text, and so not on the <text> itself:
    function createSpan(content, style, attributes, isParagraph) {
        const spanAttrs = { ...attributes };
        for (const entry of Object.values(svgStyles)) {
            const { property } = entry;
            if ((property in story._paragraphKeys) === isParagraph &&
                item[property] === undefined) {
                const value = style[property];
                if (value !== undefined) {
                    setAttributes(spanAttrs, [], entry, value, options);
                }
            }
        }
        // The runs' own rotation, where it is mixed in the text:
        if (isPointText && !isParagraph && item.letterRotation === undefined) {
            spanAttrs.rotate = style.letterRotation;
        }
        const span = createSvgElement('tspan', spanAttrs, options.formatter);
        if (content != null) {
            span.textContent = content;
        }
        return span;
    }
    // The line's content, in <tspan> elements for runs of mixed styles,
    // or as text, if they share them all:
    function addRuns(parent, line) {
        const runs = [];
        for (const piece of line.pieces) {
            const last = runs.at(-1);
            if (last?.style.equals(piece.style)) {
                last.content += piece.content;
            }
            else {
                runs.push({ content: piece.content, style: piece.style });
            }
        }
        const isMixed = runs.some(run => createSpan(null, run.style, null, false).attributes.length > 0);
        if (isMixed) {
            for (const run of runs) {
                parent.appendChild(createSpan(run.content, run.style, null, false));
            }
        }
        else {
            parent.textContent = runs.map(run => run.content).join('');
        }
    }
    if (isPointText) {
        // SVG text has no line breaks, so place each line in a <tspan> at
        // its own baseline, and where its justification and indents
        // anchor it. Use absolute y, as empty lines drop dy:
        if (lines.length > 1) {
            for (const line of lines) {
                const paragraph = story._getParagraph(line.start).style;
                const side = getJustificationSide(paragraph.justification, paragraph.direction);
                const span = createSpan(null, paragraph, {
                    x: (attrs.x +
                        line.x + (side === 'right'
                        ? line.width
                        : side === 'center'
                            ? line.width / 2
                            : 0)),
                    y: attrs.y + line.y
                }, true);
                addRuns(span, line);
                node.appendChild(span);
            }
        }
        else if (lines.length) {
            addRuns(node, lines[0]);
        }
    }
    else {
        // SVG 1.1 doesn't lay out area text or text on paths, so place
        // each line in a <tspan>, and each of its pieces in one at its
        // place, turned with its letters, from their start whatever the
        // text's justification anchors:
        const { justification } = item;
        const anchor = (justification &&
            justification !== 'left' &&
            { 'text-anchor': 'start' });
        for (const line of lines) {
            const span = createSvgElement('tspan', Object.assign({
                x: attrs.x + line.x,
                y: attrs.y + line.y
            }, anchor), options.formatter);
            for (const piece of line.pieces) {
                const angle = piece.rotation;
                const origin = new Point(piece.dx || 0, 0)
                    .rotate(angle)
                    .add(piece.x, line.y + piece.y);
                const pieceAttrs = {
                    x: attrs.x + origin.x,
                    y: attrs.y + origin.y
                };
                if (angle) {
                    pieceAttrs.rotate = angle;
                }
                span.appendChild(createSpan(piece.content, piece.style, pieceAttrs, false));
            }
            node.appendChild(span);
        }
    }
    return node;
}
const exporters = {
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
};
// The blend modes of CSS's mix-blend-mode, which other SVG viewers render.
// Paper.js's own ones go into an attribute that only it reads (#1296):
const cssBlendModes = new Set([
    'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
    'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference',
    'exclusion', 'hue', 'saturation', 'color', 'luminosity'
]);
// Set the attributes of the style entry with its value, or its CSS style:
function setAttributes(attrs, style, entry, value, options) {
    const { type, attribute } = entry;
    if (type === 'color' && value != null) {
        // Support for css-style rgba() values is not in SVG 1.1, so
        // separate the alpha value of colors with alpha into the
        // separate fill- / stroke-opacity attribute:
        const { alpha } = value;
        if (alpha < 1) {
            attrs[`${attribute}-opacity`] = alpha;
        }
    }
    if (type === 'style') {
        if (cssBlendModes.has(value)) {
            style.push(`${attribute}: ${value}`);
        }
        else {
            attrs['data-paper-blend-mode'] = value;
        }
    }
    else if (type === 'font') {
        // Paper.js combines the font style with the weight, while
        // SVG keeps it in its own attribute:
        const font = `${value}`.match(/^(.*?)\s*\b(italic|oblique)\b\s*(.*)$/i);
        attrs[attribute] = font
            ? `${font[1]} ${font[3]}`.trim() || 'normal'
            : value;
        if (font) {
            attrs['font-style'] = font[2].toLowerCase();
        }
    }
    else {
        attrs[attribute] =
            value == null
                ? 'none'
                : type === 'color'
                    ? value.gradient
                        ? exportGradient(value, options)
                        : value.pattern
                            ? exportPattern(value, options)
                            : // true for noAlpha, see above
                                value.toCSS(true)
                    : type === 'array'
                        ? value.join(',')
                        : type === 'lookup'
                            ? entry.toSVG[value]
                            : // Tracking is in thousandths of an em:
                                type === 'tracking'
                                    ? value && `${value / 1000}em`
                                    : value;
    }
}
function applyStyle(item, node, options, isRoot) {
    const attrs = {};
    const parent = isRoot ? null : item.parent;
    const parentStyle = parent ? (options.parentStyles[parent.id] ??= {}) : {};
    const isGroup = item instanceof Group;
    const style = [];
    // The style properties are read by their names:
    const values = item;
    const parentValues = parent;
    if (item._name != null) {
        attrs.id = item._name;
    }
    for (const entry of Object.values(svgStyles)) {
        // Get a given style only if it differs from the value on the parent
        // (A layer or group which can have style values in SVG).
        const { property } = entry;
        const value = values[property];
        // SVG reads gradients and patterns in the coordinates of the
        // elements that draw them, so they don't go on groups (#2410):
        const isPaintServer = (entry.type === 'color' &&
            value &&
            (value.gradient || value.pattern));
        if (parent && !(property in parentStyle)) {
            parentStyle[property] = parentValues[property];
        }
        // Skip undefined values, as found on groups with mixed children, and in
        // symbols, the values that items leave unset and the merged ones of
        // groups, as the <use> elements provide them:
        if (value !== undefined &&
            !(options.isInSymbol &&
                (isGroup || item._style._values[property] === undefined)) && (isPaintServer
            ? !isGroup
            : entry.exportFilter
                ? entry.exportFilter(item, value)
                : options.reduceAttributes === false ||
                    !parent ||
                    !equals(parentStyle[property], value))) {
            setAttributes(attrs, style, entry, value, options);
        }
    }
    // Groups don't draw shadows, so only export those of the item itself:
    const filter = (item._style._get('shadowColor', true) &&
        item.hasShadow() &&
        exportShadow(item, options));
    if (filter) {
        attrs.filter = filter;
    }
    if (style.length) {
        attrs.style = style.join(';');
    }
    if (!item._visible) {
        attrs.visibility = 'hidden';
    }
    return setSvgAttributes(node, attrs, options.formatter);
}
function getDefinition(item, type, options) {
    return options.definitions.svgs[getDefinitionKey(item, type)];
}
function setDefinition(item, node, type, options) {
    const { ids, svgs } = options.definitions;
    // Have different id ranges per type
    const typeId = (ids[type] = (ids[type] || 0) + 1);
    // Give the svg node an id, and link to it from the item's key.
    node.id = `${options.idPrefix || ''}${type}-${typeId}`;
    svgs[getDefinitionKey(item, type)] = node;
}
function getDefinitionKey(item, type) {
    // Use #__id for items that don't have internal #_id properties (Color),
    // and give them ids from their own private id pool named 'svg'.
    // Strings, e.g. the href of images, are their own keys.
    return `${type}-${typeof item === 'string'
        ? item
        : item._id || item.__id || (item.__id = getUID('svg'))}`;
}
function exportDefinitions(node, options) {
    let svg = node;
    const definitions = Object.values(options.definitions.svgs);
    if (definitions.length) {
        // We can only use svg nodes as definition containers. Wrap the node in
        // one if it's a single item of another type, from Item#exportSVG().
        // Some DOMs, such as jsdom, use uppercase values for nodeName:
        if (node.nodeName.toLowerCase() !== 'svg') {
            svg = createSvgElement('svg');
            svg.appendChild(node);
        }
        const defs = svg.insertBefore(createSvgElement('defs'), svg.firstChild);
        for (const definition of definitions) {
            defs.appendChild(definition);
        }
    }
    // Illustrator ignores filters without line breaks around them:
    return options.asString
        ? new (getDocument().defaultView.XMLSerializer)()
            .serializeToString(svg)
            .replace(/<defs>|<\/filter>|<\/defs>/g, '$&\n')
        : svg;
}
function exportSVG(item, options, isRoot) {
    const output = getEffectReplacement(item);
    if (output) {
        // Write the output of the item's effects in its place, expanded, and the
        // item itself as JSON, for svgImport to restore it from, as long as the
        // geometry written for it stays the same:
        const node = exportSVG(output, options, isRoot);
        node?.setAttribute('data-paper-item', JSON.stringify({
            check: getGeometryHash(node),
            item: item.exportJSON({ asString: false, precision: options.precision })
        }));
        return node;
    }
    // Subclasses of items that apps define export as the class they extend:
    let proto = Object.getPrototypeOf(item);
    while (proto && !Object.hasOwn(exporters, proto.className)) {
        proto = Object.getPrototypeOf(proto);
    }
    let node = proto && exporters[proto.className](item, options);
    if (node) {
        // Support processNode callback, to provide mechanism to handle
        // special attributes (e.g. inkscape:transform-center)
        const { processNode } = options;
        if (processNode) {
            node = processNode({ item, node }) || node;
        }
        const data = JSON.stringify(item._data);
        if (data && data !== '{}' && data !== 'null') {
            node.setAttribute('data-paper-data', data);
        }
        // Mark layers, so svgImport can tell them from groups (#483):
        if (item instanceof Layer) {
            node.setAttribute('data-paper-layer', '');
        }
    }
    return node && applyStyle(item, node, options, isRoot);
}
// Each export keeps its state in its own copy of the options, so that exports
// can run inside others, e.g. from processNode():
function setOptions(options) {
    return {
        ...options,
        formatter: new Formatter(options?.precision),
        // The definitions to export, see setDefinition():
        definitions: { ids: {}, svgs: {} },
        // Getting the style values of groups walks all their children, so
        // cache the values of parents during each export:
        parentStyles: {},
        // The matrix of the transform of the element being exported, see
        // getTransform():
        elementMatrix: new Matrix()
    };
}
// Export the items in an svg root element, sized to the bounds and
// transformed by the matrix of the options:
function exportRoot(items, view, bounds, options) {
    const mx = options.matrix || bounds === 'view' && view._matrix;
    const matrix = mx ? new Matrix(mx) : null;
    const rect = bounds === 'view'
        ? new Rectangle([0, 0], view.viewSize)
        : bounds === 'content'
            ? getCombinedBounds(items, matrix, { stroke: true }).rect
            : bounds && Rectangle.from(bounds);
    const attrs = {
        'version': '1.1',
        'xmlns': svgNamespace,
        'xmlns:xlink': xlinkNamespace
    };
    if (rect) {
        attrs.width = rect.width;
        attrs.height = rect.height;
        if (rect.x || rect.x === 0 || rect.y || rect.y === 0) {
            attrs.viewBox = options.formatter.rectangle(rect);
        }
    }
    const node = createSvgElement('svg', attrs, options.formatter);
    let parent = node;
    // If the view has a transformation, wrap all items in a group with
    // that transformation applied to.
    if (matrix && !matrix.isIdentity()) {
        parent = node.appendChild(createSvgElement('g', getTransform(matrix, options), options.formatter));
    }
    for (const item of items) {
        parent.appendChild(exportSVG(item, options, true));
    }
    return exportDefinitions(node, options);
}
export function exportItemSVG(item, exportOptions) {
    const options = setOptions(exportOptions);
    const { bounds } = options;
    return bounds || options.matrix
        ? exportRoot([item], item.view, bounds, options)
        : exportDefinitions(exportSVG(item, options, true), options);
}
export function exportProjectSVG(project, exportOptions) {
    const options = setOptions(exportOptions);
    return exportRoot(project._children, project.view, options.bounds !== undefined ? options.bounds : 'view', options);
}
