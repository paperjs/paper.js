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
  ChangeFlag,
  HitResult,
  Item,
  Line,
  Point,
  Style,
  TextRange,
  TextStory,
  drawRectangle,
  equals,
  getTextBox,
  getViewMatrix,
  itemKeys,
  paragraphKeys,
  registerClasses,
  serialize,
  setStyles,
  textStyleDefaults
} from '../internal.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { Project } from '../item/Project.ts'
import type { BoundsOptions } from '../item/Item.ts'
import type { PathItem } from '../path/PathItem.ts'
import type {
  StyleKey,
  StyleValues,
  TextStyleProperties
} from '../style/Style.ts'
import type { DrawParam } from '../item/draw.ts'
import type { HitTestOptions } from '../item/HitResult.ts'
import type { TextLine } from './layout.ts'
import type { TextRangeProps } from './TextRange.ts'
import type { StyledRange } from './TextStory.ts'
import type { JsonDictionary, JsonOptions } from '../core/serialization.ts'

const { max, PI } = Math

// The thickness of underlines and strikethroughs and the underline's distance
// below the baseline, as divisors of the font size, and the rise of the
// strikethrough above it, as a factor:
const thicknessDivisor = 15
const underlineDivisor = 8
const strikethroughRise = 0.3

// The directions that the lines of text run in:
export type TextOrientation = 'horizontal' | 'vertical'

/**
 * The TextItem type allows you to create typography. Its functionality is
 * inherited by different text item types such as {@link PointText},
 * {@link PathText} and {@link AreaText}. They each add a layer of
 * functionality that is unique to their type, but share the underlying
 * properties and functions that they inherit from TextItem.
 */
export class TextItem extends Item {
  // The fields of the layout that a subclass adds, see defineLayoutFields():
  declare _layoutFields: Record<string, unknown> | undefined
  // The internals of text items aren't private, as hosted shells are created
  // without the constructor, see DocumentHosting#loadContent().
  declare _orientation: TextOrientation
  declare _story: TextStory
  declare _layout: TextLine[] | null
  declare _fontMetrics: Record<
    string,
    { ascent: number; descent: number }
  > | null
  declare _visibleEnd: number

  _initializeContent(project: Project) {
    // The text's own style stands for its runs' and paragraphs' styles,
    // see #_getStyles(), so the story comes before the style:
    this._story = new TextStory([this])
    super._initializeContent(project)
  }

  // Styles that differ within the text are kept by run and by paragraph:
  _serialize(options: JsonOptions, dictionary: JsonDictionary) {
    const json = super._serialize(options, dictionary)
    const props = json[1]
    const story = this._story
    const content = story._content
    const runs = story._getRuns()
    const paragraphs = story._paragraphs

    // Adds the style values that differ from the defaults, serialized with the
    // item's options and dictionary, where gradients go:
    function serializeValue(
      values: Record<string, unknown>,
      style: Style,
      key: StyleKey
    ) {
      const value = style._get(key)
      if (value !== undefined && !equals(value, style._defaults[key])) {
        values[key] = serialize(value, options, false, dictionary)
      }
    }

    if (runs.length > 1) {
      // Each run's character properties as its own style has them, which is
      // quicker than reading them through a range. Those it doesn't set are
      // the defaults, which the JSON leaves out:
      props.runs = runs.map(run => {
        const { style } = run
        const values = style._values
        const json = { content: content.slice(run.start, run.end) }
        for (const key of Style.keys) {
          if (
            key in values &&
            !(paragraphKeys.has(key) || itemKeys.has(key))
          ) {
            serializeValue(json, style, key)
          }
        }
        return json
      })
      delete props.content
    }
    if (paragraphs.some(style => !style.equals(paragraphs[0]))) {
      props.paragraphs = paragraphs.map(style => {
        const json = {}
        for (const key of paragraphKeys) {
          serializeValue(json, style, key)
        }
        return json
      })
    }
    return json
  }

  _equals(item: TextItem): boolean {
    const story1 = this._story
    const story2 = item._story
    const runs1 = story1._getRuns()
    const runs2 = story2._getRuns()
    const paragraphs1 = story1._paragraphs
    const paragraphs2 = story2._paragraphs
    for (const name in this._layoutFields) {
      const key = `_${name}` as keyof TextItem
      if (!equals(this[key], item[key])) {
        return false
      }
    }
    return (
      this._orientation === item._orientation &&
      equals(this.textPath, item.textPath) &&
      story1._content === story2._content &&
      runs1.length === runs2.length &&
      runs1.every((run, i) => {
        const other = runs2[i]
        return run.end === other.end && run.style.equals(other.style)
      }) &&
      paragraphs1.length === paragraphs2.length &&
      paragraphs1.every((style, i) => style.equals(paragraphs2[i]))
    )
  }

  _changed(flags: number) {
    super._changed(flags)
    // The layout follows the content and the styles of the runs, and where
    // the text starts in its story, which the item before it decides:
    if (flags & (ChangeFlag.GEOMETRY | ChangeFlag.STROKE | ChangeFlag.PAINT)) {
      this._layout = this._fontMetrics = null
      const next = this.nextTextItem
      if (next) {
        next._changed(ChangeFlag.GEOMETRY)
      }
    }
  }

  // A copy shows a copy of the story, on its own:
  copyContent(source: this) {
    super.copyContent(source)
    this._story = source._story._clone([this])
    this._orientation = source._orientation
    for (const name in this._layoutFields) {
      const key = `_${name}` as keyof this
      this[key] = source[key]
    }
    this._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY)
  }

  // @override
  _getStyleDefaults(): StyleValues {
    return textStyleDefaults
  }

  // The text's own style stands for its story's runs' and paragraphs'
  // styles, and keeps only the properties of the text item itself:
  // @override
  _getStyles(key: StyleKey): Style[] | null {
    const story = this._story
    return itemKeys.has(key)
      ? null
      : paragraphKeys.has(key)
        ? story._paragraphs
        : story._runs.map(run => run.style)
  }

  /**
   * The direction the text's lines run in: `'horizontal'`, or `'vertical'`
   * from top to bottom, with the lines from right to left. Only a host lays
   * out vertical text: Paper.js itself draws it horizontally.
   *
   * @values 'horizontal', 'vertical'
   * @default 'horizontal'
   */
  get orientation(): TextOrientation {
    return this._orientation
  }

  set orientation(orientation: TextOrientation) {
    if (orientation !== this._orientation) {
      this._orientation = orientation
      this._changed(ChangeFlag.GEOMETRY)
    }
  }

  /**
   * The path that the text flows in ({@link AreaText}) or along
   * ({@link PathText}). It guides the text and isn't drawn itself.
   */
  get textPath(): PathItem | null {
    return this._children && (this._children[0] as PathItem) || null
  }

  set textPath(path: PathItem | null) {
    this.removeChildren()
    if (path) {
      this.addChild(path)
    }
    this._changed(ChangeFlag.GEOMETRY)
  }

  // The text path is the text's child, but it guides the text instead of
  // being one of its parts, so text items show no children, and they're
  // never hit:
  // @override
  get children(): Item[] | null {
    return null
  }

  set children(items: Item[]) {
    super.children = items
  }

  // @override
  get firstChild(): Item | null {
    return null
  }

  // @override
  get lastChild(): Item | null {
    return null
  }

  // @override
  _hitTestChildren(): HitResult | null {
    return null
  }

  /**
   * {@grouptitle Linking}
   *
   * The story the text item shows: the text of all the text items linked
   * with it.
   */
  get story(): TextStory {
    return this._story
  }

  /**
   * Links the text item `next` after this one, so the story flows on into
   * it. Its own story joins the end of this one.
   *
   * @param next the text item to link
   * @return {@true if the text item was linked}
   */
  link(next: TextItem): boolean {
    const story = this._story
    const other = next._story
    if (other === story) return false
    // Join the other story's content, styles and text items:
    const items = story._items
    const joined = other._items
    story._append(other)
    items.splice(items.indexOf(this) + 1, 0, ...joined)
    for (const item of joined) {
      item._story = story
    }
    story._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY)
    return true
  }

  /**
   * Checks whether the text item is linked with others.
   *
   * @return {@true if the text item is linked with others}
   */
  isLinked(): boolean {
    return this._story._items.length > 1
  }

  /**
   * Unlinks the text item: `'both'` takes it out of its story, which flows
   * on through the others, `'before'` and `'after'` break the story into
   * two there.
   *
   * @param [which='both'] `'both'`, `'before'` or `'after'`
   * @return {@true if the text item was unlinked}
   */
  unlink(which?: 'both' | 'before' | 'after' | null): boolean {
    const story = this._story
    const items = story._items
    const index = items.indexOf(this)
    which ||= 'both'
    if (
      items.length > 1 &&
      !(
        which === 'before' && index === 0 ||
        which === 'after' && index === items.length - 1
      )
    ) {
      if (which === 'both') {
        // The item keeps the style its text started with, in a story of its
        // own:
        const [start, end] = this._getVisibleRange()
        const own = new TextStory([this])
        own._runs[0].style = Style._create(
          story._getRangeStyles('fontSize', start, end)[0],
          own
        )
        own._paragraphs[0] = Style._create(
          story._getParagraph(start).style,
          own
        )
        items.splice(index, 1)
        this._story = own
        story._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY)
        this._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY)
      } else {
        // Break the story where the items after the break start:
        const at = which === 'before' ? index : index + 1
        const start = items[at].visibleRange._start
        const moved = items.splice(at, items.length - at)
        const rest = story._extract(start, moved)
        for (const item of moved) {
          item._story = rest
        }
        story._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY)
        rest._changed(ChangeFlag.CONTENT | ChangeFlag.GEOMETRY)
      }
      return true
    }
    return false
  }

  /**
   * The text item after this one in its story, if any.
   */
  get nextTextItem(): TextItem | null {
    const items = this._story._items
    return items[items.indexOf(this) + 1] ?? null
  }

  /**
   * The text item before this one in its story, if any.
   */
  get previousTextItem(): TextItem | null {
    const items = this._story._items
    return items[items.indexOf(this) - 1] ?? null
  }

  /**
   * The range of the story that this text item shows, as its layout flows
   * the story through the linked text items: without the overflow, and
   * without what the ones before it show.
   */
  get visibleRange(): TextRange {
    const [start, end] = this._getVisibleRange()
    return new TextRange(this._story, start, end)
  }

  // Returns the part of the story that the item shows, as [start, end], from
  // where the items before it end to where its layout ends:
  _getVisibleRange(): [number, number] {
    this._getLayout()
    return [this._getStart(), this._visibleEnd]
  }

  // Returns the layout of the text, see #_layOut(), kept until the text
  // changes. A host that lays out its texts gives it, as its document shows it:
  _getLayout(): TextLine[] {
    return (this._layout ??= (
      this._project._hosting?.layOut(this) ??
      this._layOut()
    ))
  }

  // Returns the lines of the text, as measureLine() makes them, and where the
  // visible part of the story ends, as _visibleEnd:
  // @overridable
  _layOut(): TextLine[] {
    return []
  }

  _getStart(): number {
    return this.previousTextItem?._getVisibleRange()[1] ?? 0
  }

  // Returns the widest stroke of the layout, by which stroke bounds pad the
  // letters' boxes, half of it all around, as the glyph outlines aren't
  // known. Pad before transforming, as strokes of text always scale. Sharp
  // miter joins can stick out further:
  _getStrokeWidth(options: BoundsOptions): number {
    let width = 0
    if (options.stroke) {
      for (const { pieces } of this._getLayout()) {
        for (const { style } of pieces) {
          const { stroke } = style._getPaint()
          if (stroke) {
            width = max(width, stroke.width)
          }
        }
      }
    }
    return width
  }

  isEmpty(): boolean {
    return !this._story._content
  }

  /**
   * The lines of the text, as its layout breaks them: each a range of its
   * story, with its `baseline`, a {@link Line} along it, and its `bounds`,
   * in the text item's own coordinates. A {@link PathText}'s one line
   * follows its path: these describe it laid out straight.
   */
  get lines(): TextRange[] {
    const story = this._story
    return this._getLayout().map(line => {
      const range = new TextRange(story, line.start, line.end)
      range.baseline = new Line(
        new Point(line.x, line.y),
        new Point(line.x + line.width, line.y)
      )
      range.bounds = getTextBox(line, line.x, line.y)
      return range
    })
  }

  // The glyph outlines aren't known, so clip with the bounds (#1845):
  _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null) {
    drawRectangle(ctx, this.internalBounds, matrix)
  }

  // Draws the pieces of the text's layout, see #_getLayout(), each in its
  // style, at its place and angle:
  _draw(ctx: CanvasRenderingContext2D, param: DrawParam) {
    if (this._story._content) {
      const story = this._story
      const lines = this._getLayout()
      let paragraph: StyledRange | null = null
      // Glyphs can only be stroked through the transformation, unlike paths,
      // so approximate non-scaling strokes by dividing the width and the
      // dashes by the scale (#1703):
      const scale = (
        !this._style.strokeScaling &&
        getViewMatrix(param)._getMeanScale()
      )
      ctx.textAlign = 'left'
      for (const line of lines) {
        // Canvas orders the letters within the pieces by their paragraph's
        // direction, looked up once for all its lines:
        if (!paragraph || line.start > paragraph.end) {
          paragraph = story._getParagraph(line.start)
          const { direction } = paragraph.style
          if (ctx.direction !== direction) {
            ctx.direction = direction
          }
        }
        for (const piece of line.pieces) {
          const { style, size } = piece
          const { fill, stroke, paintOrder } = style._getPaint()
          const hasFill = !!fill
          const hasStroke = !!stroke
          const isStrokeFirst = hasStroke && paintOrder === 'stroke'
          let x = piece.dx
          ctx.save()
          setStyles(this, ctx, param, null, style)
          if (hasStroke && scale) {
            ctx.lineWidth /= scale
            ctx.setLineDash(ctx.getLineDash().map(dash => dash / scale))
            ctx.lineDashOffset /= scale
          }
          ctx.translate(piece.x, line.y + piece.y)
          if (piece.rotation) {
            ctx.rotate(piece.rotation * PI / 180)
          }
          // Underlines and strikethroughs, in the fill color:
          if (hasFill) {
            const thickness = size / thicknessDivisor
            if (style.underline) {
              ctx.fillRect(x, size / underlineDivisor, piece.width, thickness)
            }
            if (style.strikethrough) {
              ctx.fillRect(x, -size * strikethroughRise, piece.width, thickness)
            }
          }
          ctx.scale(piece.scale.x, piece.scale.y)
          x /= piece.scale.x
          ctx.font = piece.font
          ctx.letterSpacing = piece.tracking
          // Cast the shadow of the first paint only, see drawOutlined():
          if (isStrokeFirst) {
            ctx.strokeText(piece.content, x, 0)
            ctx.shadowColor = 'rgba(0,0,0,0)'
          }
          if (hasFill) {
            ctx.fillText(piece.content, x, 0)
            ctx.shadowColor = 'rgba(0,0,0,0)'
          }
          if (hasStroke && !isStrokeFirst) {
            ctx.strokeText(piece.content, x, 0)
          }
          ctx.restore()
        }
      }
    }
  }

  _hitTestSelf(point: Point, options: HitTestOptions): HitResult | null {
    if (options.fill) {
      // The glyph outlines aren't known, so hit the letters' boxes, also
      // within the tolerance around them (#632):
      const lines = this._getLayout()
      for (const line of lines) {
        for (const piece of line.pieces) {
          const local = point
            .subtract(piece.x, line.y + piece.y)
            .rotate(-piece.rotation)
          const { left, top, right, bottom } = getTextBox(piece, piece.dx, 0)
          const closest = local.clamp(
            new Point(left, top),
            new Point(right, bottom)
          )
          // Transparent fills are hit too, see Path#_hitTestSelf():
          if (piece.style.fillColor) {
            const offset = local
              .subtract(closest)
              .divide(options._tolerancePadding!)
            if (offset.length <= 1) return new HitResult('fill', this)
          }
        }
      }
    }
    return null
  }

  /**
   * {@grouptitle Content}
   *
   * The text of the item's story, see {@link TextStory#content}.
   */
  get content(): string {
    return this._story.content
  }

  set content(content: string) {
    this._story.content = content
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
  replace(
    content: string,
    start: number | { start: number; end: number },
    end?: number
  ) {
    this._story.replace(content, start, end)
  }

  /**
   * Returns the range of the item's story from `start` to `end`.
   *
   * @param start the index of its first character
   * @param end the index after its last character
   * @return the range of the item's story
   */
  getRange(start: number, end: number): TextRange {
    return this._story.getRange(start, end)
  }

  /**
   * The runs of the item's story, see {@link TextStory#runs}.
   */
  get runs(): TextRange[] {
    return this._story.runs
  }

  set runs(runs: (TextRange | TextRangeProps)[]) {
    this._story.runs = runs
  }

  /**
   * The paragraphs of the item's story, see {@link TextStory#paragraphs}.
   */
  get paragraphs(): TextRange[] {
    return this._story.paragraphs
  }

  set paragraphs(paragraphs: (TextRange | TextRangeProps)[]) {
    this._story.paragraphs = paragraphs
  }

  /**
   * The words of the item's story, see {@link TextStory#words}.
   */
  get words(): TextRange[] {
    return this._story.words
  }

  /**
   * The letters of the item's story, see {@link TextStory#letters}.
   */
  get letters(): TextRange[] {
    return this._story.letters
  }

  // Sets a field of the layout and notifies of the change, for PathText and
  // AreaText. Not #private, as hosted shells skip the constructor:
  _setLayoutField<K extends keyof this>(key: K, value: this[K]) {
    this[key] = value
    this._changed(ChangeFlag.GEOMETRY)
  }

  static {
    registerClasses({ TextItem: this })
    Object.assign(this.prototype, {
      _applyMatrix: false,
      _canApplyMatrix: false,
      _serializeFields: {
        ...Item.prototype._serializeFields,
        content: null,
        orientation: 'horizontal'
      },
      // The paragraphs follow the content, whatever order objects give them
      // in:
      _prioritize: ['applyMatrix', 'content', 'runs'],
      _orientation: 'horizontal',
      // TextItem has no handles, so share the cache of #handleBounds and
      // #bounds:
      _boundsOptions: { handle: false }
    })
  }
}

// The style properties, generated from Style's keys, see
// defineStyleAccessors():
export interface TextItem extends TextStyleProperties {}

// Gives the text class the fields of its layout with their defaults, which
// its prototype, copyContent() and serialization share:
export function defineLayoutFields(
  ctor: { prototype: TextItem },
  fields: Record<string, unknown>
) {
  const proto = ctor.prototype as Record<string, any>
  for (const [name, value] of Object.entries(fields)) {
    proto[`_${name}`] = value
  }
  proto._layoutFields = fields
  proto._serializeFields = {
    ...TextItem.prototype._serializeFields,
    textPath: null,
    ...fields
  }
}
