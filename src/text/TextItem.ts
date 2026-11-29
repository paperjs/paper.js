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
  Change,
  ChangeFlag,
  HitResult,
  Item,
  Line,
  Point,
  Style,
  TextRange,
  TextStory,
  equals,
  getTextBox,
  inject,
  registerClasses,
  serialize,
  setStyles,
  textStyleDefaults
} from '../internal.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { Project } from '../item/Project.ts'
import type { PathItem } from '../path/PathItem.ts'
import type {
  BaselinePosition,
  Direction,
  FontStyle,
  Hyphenation,
  Justification,
  LetterCase,
  LineWrap,
  JustificationRange,
  TabStop
} from '../style/Style.ts'
import type { DrawParam } from '../item/draw.ts'
import type { HitTestOptions } from '../item/HitResult.ts'
import type { TextLine } from './layout.ts'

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
  // The internals of text items aren't private, as hosted shells are created
  // without the constructor, see Item#_loadContent().
  declare _orientation: TextOrientation
  _story: TextStory
  _layout: TextLine[] | null
  _fontMetrics: Record<string, { ascent: number; descent: number }> | null
  _visibleEnd: number

  _initializeContent(project: Project) {
    // The text's own style stands for its runs' and paragraphs' styles,
    // see #_getStyles(), so the story comes before the style:
    this._story = new TextStory([this])
    super._initializeContent(project)
  }

  // Styles that differ within the text are kept by run and by paragraph:
  _serialize(options: any, dictionary: any) {
    const json = super._serialize(options, dictionary)
    const props = json[1]
    const story = this._story
    const content = story._content
    const runs = story._getRuns()
    const paragraphs = story._paragraphs
    const keys = story._paragraphKeys
    const itemKeys = story._itemKeys

    // Style values that differ from the defaults, serialized with the
    // item's options and dictionary, where gradients go:
    function serializeValue(json: any, style: Style, key: string) {
      const value = style[key]
      if (value !== undefined && !equals(value, style._defaults[key])) {
        json[key] = serialize(value, options, false, dictionary)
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
        for (const key in style._defaults) {
          if (key in values && !(key in keys || key in itemKeys)) {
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
        for (const key in keys) {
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
    return (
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
    if (flags & (ChangeFlag.GEOMETRY | ChangeFlag.STYLE)) {
      this._layout = this._fontMetrics = null
      const next = this.nextTextItem
      if (next) {
        next._changed(Change.GEOMETRY)
      }
    }
  }

  // A copy shows a copy of the story, on its own:
  copyContent(source: this) {
    super.copyContent(source)
    this._story = source._story._clone([this])
    this._orientation = source._orientation
    this._changed(Change.CONTENT)
  }

  // @override
  _getStyleDefaults(): Record<string, any> {
    return textStyleDefaults
  }

  // The text's own style stands for its story's runs' and paragraphs'
  // styles, and keeps only the properties of the text item itself:
  // @override
  _getStyles(style: Style, key: string): Style[] | null {
    const story = this._story
    return !(key in story._itemKeys)
      ? key in story._paragraphKeys
        ? story._paragraphs
        : story._runs.map(run => run.style)
      : null
  }

  /**
   * The direction the text's lines run in: `'horizontal'`, or `'vertical'`
   * from top to bottom, with the lines from right to left.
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
      this._changed(Change.GEOMETRY)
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
    this._changed(Change.GEOMETRY)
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
    for (let i = 0, l = joined.length; i < l; i++) {
      joined[i]._story = story
    }
    story._changed(Change.CONTENT)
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
  unlink(which?: 'both' | 'before' | 'after'): boolean {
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
        const start = this.visibleRange._start
        const own = new TextStory([this])
        own._runs[0].style = new Style(
          story._getRangeStyles('fontSize', start, start)[0],
          own
        )
        items.splice(index, 1)
        this._story = own
        story._changed(Change.CONTENT)
        this._changed(Change.CONTENT)
      } else {
        // Break the story where the items after the break start:
        const at = which === 'before' ? index : index + 1
        const start = items[at].visibleRange._start
        const moved = items.splice(at, items.length - at)
        const rest = story._extract(start, moved)
        for (let i = 0, l = moved.length; i < l; i++) {
          moved[i]._story = rest
        }
        story._changed(Change.CONTENT)
        rest._changed(Change.CONTENT)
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

  // The part of the story that the item shows, as [start, end], from where
  // the items before it end to where its layout ends:
  _getVisibleRange(): [number, number] {
    this._getLayout()
    return [this._getStart(), this._visibleEnd]
  }

  // The layout of the text, see #_layOut(), kept until the text changes:
  _getLayout(): TextLine[] {
    return (this._layout ??= this._layOut())
  }

  // The lines of the text, as measureLine() makes them, and where the visible
  // part of the story ends, as _visibleEnd:
  // @overridable
  _layOut(): TextLine[] {
    // To be overridden in sub-classes.
    return []
  }

  _getStart(): number {
    return this.previousTextItem?._getVisibleRange()[1] ?? 0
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

  // Draw the pieces of the text's layout, see #_getLayout(), each in its
  // style, at its place and angle:
  _draw(ctx: CanvasRenderingContext2D, param: DrawParam, viewMatrix: Matrix) {
    if (param.dontFinish || param.clip) {
      // The glyph outlines aren't known, so clip with the bounds (#1845):
      const rect = this.internalBounds
      if (!param.dontStart) {
        ctx.beginPath()
      }
      ctx.rect(rect.x, rect.y, rect.width, rect.height)
    } else if (this._story._content) {
      const story = this._story
      const lines = this._getLayout()
      let paragraph: ReturnType<TextStory['_getParagraph']> | null = null
      // Glyphs can only be stroked through the transformation, unlike paths,
      // so approximate non-scaling strokes by dividing the width and the
      // dashes by the scale (#1703):
      const scale = !this._style.strokeScaling && viewMatrix._getMeanScale()
      ctx.textAlign = 'left'
      for (let i = 0, l = lines.length; i < l; i++) {
        const line = lines[i]
        const { pieces } = line
        // Canvas orders the letters within the pieces by their paragraph's
        // direction, looked up once for all its lines:
        if (!paragraph || line.start > paragraph.end) {
          paragraph = story._getParagraph(line.start)
          const { direction } = paragraph.style
          if (ctx.direction !== direction) {
            ctx.direction = direction
          }
        }
        for (let j = 0, m = pieces.length; j < m; j++) {
          const piece = pieces[j]
          const { style, size } = piece
          const hasFill = style.hasFill()
          const hasStroke = style.hasStroke()
          const isStrokeFirst = hasStroke && style.paintOrder === 'stroke'
          let x = piece.dx || 0
          setStyles(this, ctx, param, viewMatrix, null, style)
          if (hasStroke && scale) {
            ctx.lineWidth /= scale
            ctx.setLineDash(ctx.getLineDash().map(dash => dash / scale))
            ctx.lineDashOffset /= scale
          }
          ctx.save()
          ctx.translate(piece.x, line.y + piece.y)
          if (piece.rotation) {
            ctx.rotate(piece.rotation * Math.PI / 180)
          }
          // Underlines and strikethroughs, in the fill color:
          if (hasFill) {
            const thickness = size / 15
            if (style.underline) {
              ctx.fillRect(x, size / 8, piece.width, thickness)
            }
            if (style.strikethrough) {
              ctx.fillRect(x, -size * 0.3, piece.width, thickness)
            }
          }
          ctx.scale(piece.scale.x, piece.scale.y)
          x /= piece.scale.x
          ctx.font = piece.font
          ctx.letterSpacing = piece.tracking
          // Cast the shadow of the first paint only, see paintItem():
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
      for (let i = 0, l = lines.length; i < l; i++) {
        const line = lines[i]
        const { pieces } = line
        for (let j = 0, m = pieces.length; j < m; j++) {
          const piece = pieces[j]
          const local = point
            .subtract(piece.x, line.y + piece.y)
            .rotate(-piece.rotation)
          const { left, top, right, bottom } = getTextBox(
            piece,
            piece.dx || 0,
            0
          )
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
    // The text items' content is their story's:
    for (const key of ['content', 'runs', 'paragraphs']) {
      inject(this.prototype, {
        get [key]() {
          return this._story[key]
        },
        set [key](value: any) {
          this._story[key] = value
        }
      })
    }
    for (const key of ['words', 'letters']) {
      inject(this.prototype, {
        get [key]() {
          return this._story[key]
        }
      })
    }
    for (const key of ['replace', 'getRange']) {
      inject(this.prototype, {
        [key](...args: any[]) {
          return this._story[key](...args)
        }
      })
    }
  }
}

// The members defined at runtime rather than in the class body:
export interface TextItem {
  /**
   * {@grouptitle Character Style}
   *
   * The font-family to be used in text content.
   *
   * @default 'sans-serif'
   */
  fontFamily: string

  /**
   * The font-weight to be used in text content.
   *
   * @default 'normal'
   */
  fontWeight: string | number

  /**
   * The font size of text content, as a number in pixels, or as a string with
   * optional units `'px'`, `'pt'` and `'em'`.
   *
   * @default 12
   */
  fontSize: number | string

  /**
   * The line height of text content: the distance from one line's baseline
   * to the next. Automatic, as `'auto'` (1.2) or another factor of the
   * letters' font size, each line moving down by its largest letters'; or
   * fixed, as a length with units as the font size takes them (`'18px'`,
   * `'12pt'`).
   *
   * @default 'auto'
   */
  lineHeight: number | string

  /**
   * The letter tracking of text content: the space added after each letter,
   * along the line, in thousandths of an em, as in Adobe Illustrator and
   * InDesign. A tracking of 100 adds a tenth of the font size.
   *
   * @default 0
   */
  letterTracking: number

  /**
   * The letter kerning of text content: the space added after a letter,
   * along the line, in thousandths of an em, in place of the font's own
   * kerning pair; `null` for the font's kerning.
   *
   * @default null
   */
  letterKerning: number | null

  /**
   * The font style of text content, as in CSS: upright or slanted. Together
   * with the {@link #fontWeight}, it says what a font's style name says, e.g.
   * `'Bold Italic'`.
   *
   * @values 'normal', 'italic', 'oblique'
   * @default 'normal'
   */
  fontStyle: FontStyle

  /**
   * The settings of a variable font's axes, by their tags: `{ wght: 600,
   * wdth: 80 }`. Kept for hosts that lay text out with its fonts; canvas
   * doesn't draw them.
   *
   * @default null
   */
  fontVariations: Record<string, number>

  /**
   * How far the letters move up from the baseline, in pixels.
   *
   * @default 0
   */
  baselineShift: number

  /**
   * Whether the letters are set as superscripts or subscripts: smaller, and
   * above or below the baseline.
   *
   * @values 'normal', 'superscript', 'subscript'
   * @default 'normal'
   */
  baselinePosition: BaselinePosition

  /**
   * How much the letters are scaled, as {@link Item#scaling}: one factor for
   * both directions, or a point with the horizontal and vertical ones.
   *
   * @default 1
   */
  letterScaling: number | number[]

  /**
   * The rotation of each letter about its origin on the baseline, in degrees.
   *
   * @default 0
   */
  letterRotation: number

  /**
   * The case the letters are drawn in: as written, as capitals, or with the
   * lowercase letters as small capitals, the font's own where it has them
   * (`fontFeatures: { smcp: true }`). The text itself keeps its case.
   *
   * @values 'normal', 'uppercase', 'small-caps'
   * @default 'normal'
   */
  letterCase: LetterCase

  /**
   * Whether the letters are underlined.
   *
   * @default false
   */
  underline: boolean

  /**
   * Whether the letters are struck through.
   *
   * @default false
   */
  strikethrough: boolean

  /**
   * The font's OpenType features, by their tags: `true` or `false` to turn
   * one on or off, a number to choose among alternates: `{ dlig: true, liga:
   * false, salt: 2 }`. Canvas doesn't draw them yet.
   *
   * @default null
   */
  fontFeatures: Record<string, boolean | number> | null

  /**
   * {@grouptitle Paragraph Style}
   *
   * The justification of text paragraphs.
   *
   * @values 'left', 'right', 'center', 'start', 'end', 'justify'
   * @default 'start'
   */
  justification: Justification

  /**
   * How the last line of a justified paragraph is aligned; `'justify'`
   * justifies it too.
   *
   * @values 'left', 'right', 'center', 'start', 'end', 'justify'
   * @default 'start'
   */
  justificationLast: Justification

  /**
   * How far justification may change the word spacing, the letter spacing
   * and the scaling of the glyphs, each as `{ min, desired, max }` in
   * percent: `{ wordSpacing: { min: 80, desired: 100, max: 133 } }`. Canvas
   * justifies by the word spacing alone.
   *
   * @default null
   */
  justificationRanges: {
    wordSpacing?: JustificationRange
    letterSpacing?: JustificationRange
    glyphScaling?: JustificationRange
  } | null

  /**
   * The indent where the paragraph's lines start: left in left-to-right text,
   * right in right-to-left text.
   *
   * @default 0
   */
  indentStart: number

  /**
   * The indent where the paragraph's lines end.
   *
   * @default 0
   */
  indentEnd: number

  /**
   * The indent of the paragraph's first line, added to its start indent.
   *
   * @default 0
   */
  indentFirstLine: number

  /**
   * The space above the paragraph. Between two paragraphs, the larger of this
   * one's and the space after the one before it is used.
   *
   * @default 0
   */
  spaceBefore: number

  /**
   * The space below the paragraph.
   *
   * @default 0
   */
  spaceAfter: number

  /**
   * Whether words are hyphenated at the ends of lines, as CSS `hyphens`:
   * `'none'` never, `'manual'` only at soft hyphens, `'auto'` wherever the
   * language allows, which canvas doesn't do yet. An object hyphenates
   * automatically with its options: the shortest word to hyphenate, the
   * fewest letters before and after a hyphen, whether words that mix capitals
   * and lowercase letters are hyphenated, the most hyphenated lines in a row,
   * and the zone at the end of ragged lines: `{ minWordLength, minBefore,
   * minAfter, mixedCase, maxLines, zone }`.
   *
   * @values 'none', 'manual', 'auto'
   * @default 'manual'
   */
  hyphenation:
    | Hyphenation
    | {
        minWordLength?: number
        minBefore?: number
        minAfter?: number
        mixedCase?: boolean
        maxLines?: number
        zone?: number
      }

  /**
   * How the lines of a paragraph in an area are broken: `'normal'` fills
   * each line as far as it goes, `'balance'` makes them all about as long,
   * and `'paragraph'` chooses the breaks over the whole paragraph, for the
   * most even lines. `'balance'` and `'paragraph'` keep the paragraph's
   * number of lines. Canvas does `'paragraph'` by evening out the last four
   * lines, when the last one is shorter than a third of the one before.
   *
   * @values 'normal', 'balance', 'paragraph'
   * @default 'normal'
   */
  lineWrap: LineWrap

  /**
   * The paragraph's tab stops: `[{ position, alignment, leader }]`, with
   * `alignment` one of `'left'`, `'center'`, `'right'` and `'decimal'`.
   * Canvas doesn't set tabs yet.
   *
   * @default null
   */
  tabStops: TabStop[] | null

  /**
   * The direction the paragraph's lines run in, which `'start'` and `'end'`
   * follow, and from which side their pieces are placed. Lines that mix
   * directions across styles aren't reordered by the Unicode bidirectional
   * algorithm: their pieces follow the paragraph's direction, and canvas
   * orders only the letters within each piece.
   *
   * @values 'ltr', 'rtl'
   * @default 'ltr'
   */
  direction: Direction

  /**
   * {@grouptitle Content}
   *
   * The text of the item's story, see {@link TextStory#content}.
   */
  content: string

  /**
   * Replaces the content from `start` to `end` of the item's story, see
   * {@link TextStory#replace(content, start, end)}.
   *
   * @param content the new content
   * @param start the index of the first character to replace
   * @param end the index after the last character to replace
   */
  replace(content: string, start: number, end: number): void

  /**
   * Returns the range of the item's story from `start` to `end`.
   *
   * @param start the index of its first character
   * @param end the index after its last character
   * @return the range of the item's story
   */
  getRange(start: number, end: number): TextRange

  /**
   * The runs of the item's story, see {@link TextStory#runs}.
   */
  get runs(): TextRange[]
  set runs(runs: (TextRange | Record<string, any>)[])

  /**
   * The paragraphs of the item's story, see {@link TextStory#paragraphs}.
   */
  get paragraphs(): TextRange[]
  set paragraphs(paragraphs: (TextRange | Record<string, any>)[])

  /**
   * The words of the item's story, see {@link TextStory#words}.
   */
  readonly words: TextRange[]

  /**
   * The letters of the item's story, see {@link TextStory#letters}.
   */
  readonly letters: TextRange[]
}
