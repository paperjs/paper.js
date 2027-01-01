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
import { ChangeFlag, Color, Group, HitResult, Item, Line, Matrix, Point, Style, TextRange, TextStory, createPathItem, drawRectangle, equals, getTextBox, getViewMatrix, inject, itemKeys, moveItems, paragraphKeys, parseSvgPath, registerClasses, removeItems, serialize, setStyles, shouldInsert, textStyleDefaults, transformSegments } from "../internal.js";
const { max, PI } = Math;
// The outline of underlines and strikethroughs, scaled to their size:
const barOutline = parseSvgPath('M0,0h1v1h-1z');
// The thickness of underlines and strikethroughs and the underline's distance
// below the baseline, as divisors of the font size, and the rise of the
// strikethrough above it, as a factor:
const thicknessDivisor = 15;
const underlineDivisor = 8;
const strikethroughRise = 0.3;
/**
 * The TextItem type allows you to create typography. Its functionality is
 * inherited by different text item types such as {@link PointText},
 * {@link PathText} and {@link AreaText}. They each add a layer of
 * functionality that is unique to their type, but share the underlying
 * properties and functions that they inherit from TextItem.
 */
export class TextItem extends Item {
    _initializeContent(project) {
        // The text's own style stands for its runs' and paragraphs' styles,
        // see #_getStyles(), so the story comes before the style:
        this._story = new TextStory([this]);
        super._initializeContent(project);
    }
    // Styles that differ within the text are kept by run and by paragraph:
    _serialize(options, dictionary) {
        const json = super._serialize(options, dictionary);
        const props = json[1];
        const story = this._story;
        const content = story._content;
        const runs = story._getRuns();
        const paragraphs = story._paragraphs;
        // Adds the style values that differ from the defaults, or that symbol items
        // would replace, serialized with the item's options and dictionary, where
        // gradients go:
        function serializeValue(values, style, key) {
            const value = style._get(key);
            if (value !== undefined && (!equals(value, style._defaults[key]) ||
                options.isInDefinition && style._overridesInherited(key))) {
                values[key] = serialize(value, options, false, dictionary);
            }
        }
        if (runs.length > 1) {
            // Each run's character properties as its own style has them, which is
            // quicker than reading them through a range. Those it doesn't set are
            // the defaults, which the JSON leaves out:
            props.runs = runs.map(run => {
                const { style } = run;
                const values = style._values;
                const json = { content: content.slice(run.start, run.end) };
                for (const key of Style.keys) {
                    if (key in values &&
                        !(paragraphKeys.has(key) || itemKeys.has(key))) {
                        serializeValue(json, style, key);
                    }
                }
                return json;
            });
            delete props.content;
        }
        if (paragraphs.some(style => !style.equals(paragraphs[0]))) {
            props.paragraphs = paragraphs.map(style => {
                const json = {};
                for (const key of paragraphKeys) {
                    serializeValue(json, style, key);
                }
                return json;
            });
        }
        return json;
    }
    _equals(item) {
        const story1 = this._story;
        const story2 = item._story;
        const runs1 = story1._getRuns();
        const runs2 = story2._getRuns();
        const paragraphs1 = story1._paragraphs;
        const paragraphs2 = story2._paragraphs;
        for (const name in this._layoutFields) {
            const key = `_${name}`;
            if (!equals(this[key], item[key])) {
                return false;
            }
        }
        return (this._orientation === item._orientation &&
            equals(this.textPath, item.textPath) &&
            story1._content === story2._content &&
            runs1.length === runs2.length &&
            runs1.every((run, i) => {
                const other = runs2[i];
                return run.end === other.end && run.style.equals(other.style);
            }) &&
            paragraphs1.length === paragraphs2.length &&
            paragraphs1.every((style, i) => style.equals(paragraphs2[i])));
    }
    _changed(flags) {
        super._changed(flags);
        // The layout follows the content and the styles of the runs, and where
        // the text starts in its story, which the item before it decides:
        if (flags & (ChangeFlag.GEOMETRY | ChangeFlag.STROKE | ChangeFlag.PAINT)) {
            this._layout = this._fontMetrics = this._outlines = null;
            const next = this.nextTextItem;
            if (next) {
                next._changed(ChangeFlag.GEOMETRY);
            }
        }
    }
    // Hosts can set a style of its own for new text, see
    // Project#currentTextStyle:
    // @override
    _getCurrentStyle(project) {
        return project._currentTextStyle ?? super._getCurrentStyle(project);
    }
    // A copy shows a copy of the story, on its own:
    copyContent(source) {
        super.copyContent(source);
        this._story = source._story._clone([this]);
        this._orientation = source._orientation;
        for (const name in this._layoutFields) {
            const key = `_${name}`;
            this[key] = source[key];
        }
        this._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY);
    }
    // @override
    _getStyleDefaults() {
        return textStyleDefaults;
    }
    // The text's own style stands for its story's runs' and paragraphs'
    // styles, and keeps only the properties of the text item itself:
    // @override
    _getStyles(key) {
        const story = this._story;
        return itemKeys.has(key)
            ? null
            : paragraphKeys.has(key)
                ? story._paragraphs
                : story._runs.map(run => run.style);
    }
    // The colors are those of the story's runs. Linked text items share them, so
    // they follow the first, and move once where all the items do:
    // @override
    _transformColors(matrix, options) {
        const story = this._story;
        if (story._items[0] === this) {
            for (const { style } of story._runs) {
                style._transformColors(matrix, options);
            }
        }
    }
    /**
     * The direction the text's lines run in: `'horizontal'`, or `'vertical'`
     * from top to bottom, with the lines from right to left. Only a host lays
     * out vertical text: Paper.js itself draws it horizontally.
     *
     * @values 'horizontal', 'vertical'
     * @default 'horizontal'
     */
    get orientation() {
        return this._orientation;
    }
    set orientation(orientation) {
        if (orientation !== this._orientation) {
            this._orientation = orientation;
            this._changed(ChangeFlag.GEOMETRY);
        }
    }
    /**
     * The path that the text flows in ({@link AreaText}) or along
     * ({@link PathText}). It guides the text and isn't drawn itself.
     */
    get textPath() {
        return this._children && this._children[0] || null;
    }
    set textPath(path) {
        if (this._children) {
            removeItems(this);
            moveItems(this, undefined, path ? [path] : []);
        }
        this._changed(ChangeFlag.GEOMETRY);
    }
    // The text path is the text's child, but it guides the text instead of
    // being one of its parts, so text items show no children, and they're
    // never hit:
    // @override
    get children() {
        return null;
    }
    set children(items) {
        super.children = items;
    }
    // @override
    get firstChild() {
        return null;
    }
    // @override
    get lastChild() {
        return null;
    }
    // @override
    _hitTestChildren() {
        return null;
    }
    /**
     * {@grouptitle Linking}
     *
     * The story the text item shows: the text of all the text items linked
     * with it.
     */
    get story() {
        return this._story;
    }
    /**
     * Links the text item `next` after this one, so the story flows on into
     * it. Its own story joins the end of this one.
     *
     * @param next the text item to link
     * @return {@true if the text item was linked}
     */
    link(next) {
        const story = this._story;
        const other = next._story;
        if (other === story)
            return false;
        // Join the other story's content, styles and text items:
        const items = story._items;
        const joined = other._items;
        story._append(other);
        items.splice(items.indexOf(this) + 1, 0, ...joined);
        for (const item of joined) {
            item._story = story;
        }
        story._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY);
        return true;
    }
    /**
     * Checks whether the text item is linked with others.
     *
     * @return {@true if the text item is linked with others}
     */
    isLinked() {
        return this._story._items.length > 1;
    }
    /**
     * Unlinks the text item: `'both'` takes it out of its story, which flows
     * on through the others, `'before'` and `'after'` break the story into
     * two there.
     *
     * @param [which='both'] `'both'`, `'before'` or `'after'`
     * @return {@true if the text item was unlinked}
     */
    unlink(which) {
        const story = this._story;
        const items = story._items;
        const index = items.indexOf(this);
        which ||= 'both';
        if (items.length > 1 &&
            !(which === 'before' && index === 0 ||
                which === 'after' && index === items.length - 1)) {
            if (which === 'both') {
                // The item keeps the style its text started with, in a story of its
                // own:
                const [start, end] = this._getVisibleRange();
                const own = new TextStory([this]);
                own._runs[0].style = Style._create(story._getRangeStyles('fontSize', start, end)[0], own);
                own._paragraphs[0] = Style._create(story._getParagraph(start).style, own);
                items.splice(index, 1);
                this._story = own;
                story._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY);
                this._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY);
            }
            else {
                // Break the story where the items after the break start:
                const at = which === 'before' ? index : index + 1;
                const start = items[at].visibleRange._start;
                const moved = items.splice(at, items.length - at);
                const rest = story._extract(start, moved);
                for (const item of moved) {
                    item._story = rest;
                }
                story._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY);
                rest._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY);
            }
            return true;
        }
        return false;
    }
    /**
     * The text item after this one in its story, if any.
     */
    get nextTextItem() {
        const items = this._story._items;
        return items[items.indexOf(this) + 1] ?? null;
    }
    /**
     * The text item before this one in its story, if any.
     */
    get previousTextItem() {
        const items = this._story._items;
        return items[items.indexOf(this) - 1] ?? null;
    }
    /**
     * The range of the story that this text item shows, as its layout flows
     * the story through the linked text items: without the overflow, and
     * without what the ones before it show.
     */
    get visibleRange() {
        const [start, end] = this._getVisibleRange();
        return new TextRange(this._story, start, end);
    }
    // Returns the part of the story that the item shows, as [start, end], from
    // where the items before it end to where its layout ends:
    _getVisibleRange() {
        this._getLayout();
        return [this._getStart(), this._visibleEnd];
    }
    // Returns the layout of the text, see #_layOut(), kept until the text
    // changes. A host that lays out its texts gives it, as its document shows it:
    _getLayout() {
        return (this._layout ??= (this._project._hosting?.layOut(this) ??
            this._layOut()));
    }
    // Returns the lines of the text, as measureLine() makes them, and where the
    // visible part of the story ends, as _visibleEnd:
    // @overridable
    _layOut() {
        return [];
    }
    _getStart() {
        return this.previousTextItem?._getVisibleRange()[1] ?? 0;
    }
    // Returns the widest stroke of the layout, by which stroke bounds pad the
    // letters' boxes, half of it all around, as the glyph outlines aren't
    // known. Pad before transforming, as strokes of text always scale. Sharp
    // miter joins can stick out further:
    _getStrokeWidth(options) {
        let width = 0;
        if (options.stroke) {
            for (const { pieces } of this._getLayout()) {
                for (const { style } of pieces) {
                    const { stroke } = style._getPaint();
                    if (stroke) {
                        width = max(width, stroke.width);
                    }
                }
            }
        }
        return width;
    }
    isEmpty() {
        return !this._story._content;
    }
    /**
     * The lines of the text, as its layout breaks them: each a range of its
     * story, with its `baseline`, a {@link Line} along it, and its `bounds`,
     * in the text item's own coordinates. A {@link PathText}'s one line
     * follows its path: these describe it laid out straight.
     */
    get lines() {
        const story = this._story;
        return this._getLayout().map(line => {
            const range = new TextRange(story, line.start, line.end);
            range.baseline = new Line(new Point(line.x, line.y), new Point(line.x + line.width, line.y));
            range.bounds = getTextBox(line, line.x, line.y);
            return range;
        });
    }
    /**
     * Creates the outlines of the text's letters as paths, a compound path for
     * each run of its lines in the run's style, in a group with the text's
     * attributes. The letters' outlines are known for text in the fonts that
     * fontkit shapes, see `paper/fontkit`, so all its runs need to be set in
     * them, and none can mix directions, such as Hebrew with numbers.
     *
     * @option [options.insert=settings.insertItems] {Boolean} specifies
     *     whether the group should be inserted into the scene graph. When set
     *     to `true`, it is inserted above the text item
     *
     * @param [options] the options, or a boolean for `options.insert`
     * @return the group of the outlines
     */
    createOutlines(options) {
        if (!this._isOutlined()) {
            throw new Error('Unable to create outlines of text that fontkit does not shape, see paper/fontkit.');
        }
        const group = new Group({ insert: false });
        group.copyAttributes(this);
        // The runs keep their own styles, which the group's would replace:
        const paths = this._getOutlines()
            .filter(({ style, fillOnly }) => !fillOnly || style._getPaint().fill)
            .map(outline => createOutlinePath(outline, this));
        // Gradients and patterns are placed in the coordinates of the parent, of
        // the text so far, and of the group with its matrix from here on:
        const inverse = this._matrix.inverted();
        if (inverse) {
            for (const path of paths) {
                path._style._transformColors(inverse);
            }
        }
        group.addChildren(paths);
        if (shouldInsert(options)) {
            group.insertAbove(this);
        }
        return group;
    }
    // Returns whether fontkit shapes all the letters of the text's layout, so
    // that their outlines are known, see TextSetting#shaping:
    _isOutlined() {
        return this._getLayout().every(line => line.pieces.every(piece => piece.shaping));
    }
    // Returns the outlines of the runs that fontkit shapes in the text's layout,
    // kept until the text changes. They are placed as #_draw() places the
    // letters, with the outline of a glyph shared by all its places:
    _getOutlines() {
        if (!this._outlines) {
            const story = this._story;
            const outlines = [];
            let paragraph = null;
            for (const line of this._getLayout()) {
                if (!paragraph || line.start > paragraph.end) {
                    paragraph = story._getParagraph(line.start);
                }
                const { direction } = paragraph.style;
                for (const piece of line.pieces) {
                    const { shaping, style } = piece;
                    if (!shaping) {
                        continue;
                    }
                    const { typeface, size, spacing } = shaping;
                    const matrix = new Matrix()
                        .translate(piece.x, line.y + piece.y)
                        .rotate(piece.rotation);
                    // Underlines and strikethroughs, below the letters, see #_draw(),
                    // also without a fill, as symbols may provide one:
                    if (style.underline || style.strikethrough) {
                        const bars = [];
                        const addBar = (y) => {
                            bars.push({
                                outline: barOutline,
                                matrix: matrix
                                    .clone()
                                    .translate(piece.dx, y)
                                    .scale(piece.width, size / thicknessDivisor)
                            });
                        };
                        if (style.underline) {
                            addBar(size / underlineDivisor);
                        }
                        if (style.strikethrough) {
                            addBar(-size * strikethroughRise);
                        }
                        outlines.push({ style, glyphs: bars, fillOnly: true });
                    }
                    matrix.scale(piece.scale.x, piece.scale.y);
                    // The glyphs' outlines are in units of their em, upside up:
                    const unit = size / typeface.font.unitsPerEm;
                    const { glyphs, positions } = typeface.getRun(piece.content, direction);
                    const letters = [];
                    let x = piece.dx / piece.scale.x;
                    for (let i = 0; i < glyphs.length; i++) {
                        const { xAdvance, xOffset, yOffset } = positions[i];
                        const outline = typeface.getOutline(glyphs[i].id);
                        if (outline.length) {
                            letters.push({
                                outline,
                                matrix: matrix
                                    .clone()
                                    .translate(x + xOffset * unit, -yOffset * unit)
                                    .scale(unit, -unit)
                            });
                        }
                        x += xAdvance * unit + spacing;
                    }
                    if (letters.length) {
                        outlines.push({ style, glyphs: letters, fillOnly: false });
                    }
                }
            }
            this._outlines = outlines;
        }
        return this._outlines;
    }
    // The glyph outlines aren't known, so clip with the bounds (#1845):
    _drawGeometry(ctx, matrix) {
        drawRectangle(ctx, this.internalBounds, matrix);
    }
    // Draws the pieces of the text's layout, see #_getLayout(), each in its
    // style, at its place and angle:
    _draw(ctx, param) {
        if (this._story._content) {
            const story = this._story;
            const lines = this._getLayout();
            let paragraph = null;
            // Glyphs can only be stroked through the transformation, unlike paths,
            // so approximate non-scaling strokes by dividing the width and the
            // dashes by the scale (#1703):
            const scale = (!this._style.strokeScaling &&
                getViewMatrix(param)._getMeanScale());
            ctx.textAlign = 'left';
            for (const line of lines) {
                // Canvas orders the letters within the pieces by their paragraph's
                // direction, looked up once for all its lines:
                if (!paragraph || line.start > paragraph.end) {
                    paragraph = story._getParagraph(line.start);
                    const { direction } = paragraph.style;
                    if (ctx.direction !== direction) {
                        ctx.direction = direction;
                    }
                }
                for (const piece of line.pieces) {
                    const { style, size } = piece;
                    if (param.skipOutlined && piece.shaping) {
                        continue;
                    }
                    const { fill, stroke, paintOrder } = style._getPaint();
                    const hasFill = !!fill;
                    const hasStroke = !!stroke;
                    const isStrokeFirst = hasStroke && paintOrder === 'stroke';
                    let x = piece.dx;
                    ctx.save();
                    setStyles(this, ctx, param, null, style);
                    if (hasStroke && scale) {
                        ctx.lineWidth /= scale;
                        ctx.setLineDash(ctx.getLineDash().map(dash => dash / scale));
                        ctx.lineDashOffset /= scale;
                    }
                    ctx.translate(piece.x, line.y + piece.y);
                    if (piece.rotation) {
                        ctx.rotate(piece.rotation * PI / 180);
                    }
                    // Underlines and strikethroughs, in the fill color:
                    if (hasFill) {
                        const thickness = size / thicknessDivisor;
                        if (style.underline) {
                            ctx.fillRect(x, size / underlineDivisor, piece.width, thickness);
                        }
                        if (style.strikethrough) {
                            ctx.fillRect(x, -size * strikethroughRise, piece.width, thickness);
                        }
                    }
                    ctx.scale(piece.scale.x, piece.scale.y);
                    x /= piece.scale.x;
                    ctx.font = piece.font;
                    ctx.letterSpacing = piece.tracking;
                    // Cast the shadow of the first paint only, see drawOutlined():
                    if (isStrokeFirst) {
                        ctx.strokeText(piece.content, x, 0);
                        ctx.shadowColor = 'rgba(0,0,0,0)';
                    }
                    if (hasFill) {
                        ctx.fillText(piece.content, x, 0);
                        ctx.shadowColor = 'rgba(0,0,0,0)';
                    }
                    if (hasStroke && !isStrokeFirst) {
                        ctx.strokeText(piece.content, x, 0);
                    }
                    ctx.restore();
                }
            }
        }
    }
    _hitTestSelf(point, options) {
        if (options.fill) {
            // The glyph outlines aren't known, so hit the letters' boxes, also
            // within the tolerance around them (#632):
            const lines = this._getLayout();
            for (const line of lines) {
                for (const piece of line.pieces) {
                    const local = point
                        .subtract(piece.x, line.y + piece.y)
                        .rotate(-piece.rotation);
                    const { left, top, right, bottom } = getTextBox(piece, piece.dx, 0);
                    const closest = local.clamp(new Point(left, top), new Point(right, bottom));
                    // Transparent fills are hit too, see Path#_hitTestSelf():
                    if (piece.style.fillColor) {
                        const offset = local
                            .subtract(closest)
                            .divide(options._tolerancePadding);
                        if (offset.length <= 1)
                            return new HitResult('fill', this);
                    }
                }
            }
        }
        return null;
    }
    /**
     * {@grouptitle Content}
     *
     * The text of the item's story, see {@link TextStory#content}.
     */
    get content() {
        return this._story.content;
    }
    set content(content) {
        this._story.content = content;
    }
    /**
     * Replaces the content from `start` to `end`, or of a range, of the item's
     * story, see {@link TextStory#replace(content, start, end)}.
     *
     * @param content the new content
     * @param start the index of the first character to replace, or the range
     *     to replace
     * @param end the index after the last character to replace, or none to
     *     insert at `start`
     */
    replace(content, start, end) {
        this._story.replace(content, start, end);
    }
    /**
     * Returns the range of the item's story from `start` to `end`.
     *
     * @param start the index of its first character
     * @param end the index after its last character
     * @return the range of the item's story
     */
    getRange(start, end) {
        return this._story.getRange(start, end);
    }
    /**
     * The runs of the item's story, see {@link TextStory#runs}.
     */
    get runs() {
        return this._story.runs;
    }
    set runs(runs) {
        this._story.runs = runs;
    }
    /**
     * The paragraphs of the item's story, see {@link TextStory#paragraphs}.
     */
    get paragraphs() {
        return this._story.paragraphs;
    }
    set paragraphs(paragraphs) {
        this._story.paragraphs = paragraphs;
    }
    /**
     * The words of the item's story, see {@link TextStory#words}.
     */
    get words() {
        return this._story.words;
    }
    /**
     * The letters of the item's story, see {@link TextStory#letters}.
     */
    get letters() {
        return this._story.letters;
    }
    static {
        registerClasses({ TextItem: this });
        Object.assign(this.prototype, {
            _canApplyMatrix: false,
            _serializeFields: {
                ...Item.prototype._serializeFields,
                content: null,
                orientation: 'horizontal'
            },
            // The paragraphs follow the content, and colors aren't moved to the
            // point, whatever order objects give them in:
            _prioritize: ['applyMatrix', 'point', 'content', 'runs'],
            _orientation: 'horizontal',
            // TextItem has no handles, so share the cache of #handleBounds and
            // #bounds:
            _boundsOptions: { handle: false }
        });
    }
}
// Gives the text class the fields and accessors of its layout with their
// defaults, which its prototype, copyContent() and serialization share:
export function defineLayoutFields(ctor, fields) {
    const proto = ctor.prototype;
    for (const [name, value] of Object.entries(fields)) {
        const field = `_${name}`;
        proto[field] = value;
        inject(proto, {
            get [name]() {
                return this[field];
            },
            set [name](value) {
                this[field] = value;
                this._changed(ChangeFlag.GEOMETRY);
            }
        });
    }
    proto._layoutFields = fields;
    proto._serializeFields = {
        ...TextItem.prototype._serializeFields,
        textPath: null,
        ...fields
    };
}
// Creates the path of an outline of the text, with its letters in one compound
// path. Gradients that fit the text stay where they are in it:
export function createOutlinePath({ style, glyphs, fillOnly }, text) {
    const path = createPathItem({
        paths: glyphs.flatMap(({ outline, matrix }) => outline.map(({ segments, closed }) => ({
            segments: transformSegments(segments, matrix),
            closed
        }))),
        fillRule: 'nonzero'
    });
    path.style = style;
    for (const key of ['fillColor', 'strokeColor']) {
        const color = style._values[key];
        if (color instanceof Color) {
            path[key] = color._fitTo(text);
        }
    }
    if (fillOnly) {
        path.strokeColor = null;
    }
    return path;
}
