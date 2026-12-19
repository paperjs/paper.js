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
  Size,
  View,
  Point,
  Rectangle,
  getCanvas,
  getContext,
  getInsets,
  getStyles,
  getWindow,
  hasPaperAttribute,
  registerClasses,
  releaseCanvas,
  resetContext,
  splitClip,
  releaseLargeCanvases
} from '../internal.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { Project } from '../item/Project.ts'
import type { ViewUpdate } from '../item/draw.ts'
import type { Picture } from './View.ts'

const { abs, ceil, floor, max, min, round } = Math

// How far a shift may be from whole pixels, in pixels:
const shiftEpsilon = 1e-6
// How long fast zooms draw at the next picture in each update, in
// milliseconds, and how many children of a layer they draw between looking
// at the time:
const sliceTime = 5
const sliceCount = 32
// How far ahead of a zoom its pictures are drawn at most, as a factor of the
// zoom, as they would be too coarse beyond that:
const maxAhead = 0.125

/**
 * @private
 */
export class CanvasView extends View {
  // Canvas views always have their element and its context:
  declare _element: HTMLCanvasElement
  declare _context: CanvasRenderingContext2D
  // The canvas that the active tool draws into, see #drawOverlay():
  _overlay: HTMLCanvasElement | null = null

  static {
    registerClasses({ CanvasView: this })
  }

  /**
   * Creates a view object that wraps a canvas element.
   *
   * @param canvas the Canvas object that this view should wrap
   */
  constructor(project: Project, canvas: HTMLCanvasElement)
  /**
   * Creates a view object that wraps a newly created canvas element.
   *
   * @param size the size of the canvas to be created
   */
  constructor(project: Project, size: SizeLike)
  constructor(project: Project, canvas: HTMLCanvasElement | SizeLike) {
    let element: HTMLCanvasElement
    // Canvas views are only created with a window, see View.create():
    if (canvas instanceof getWindow()!.HTMLCanvasElement) {
      element = canvas
    } else {
      // See if the arguments describe the view size:
      const size = Size.from(canvas)
      if (size.isZero()) {
        throw new Error(
          `Unable to create a CanvasView from '${canvas}'.`
        )
      }
      element = getCanvas(size) as HTMLCanvasElement
    }
    // Save context right away, and restore in remove(). Also restore() and
    // save() again in _setElementSize() to prevent accumulation of scaling.
    element.getContext('2d')!.save()
    super(project, element)
    // We can't be sure the canvas is clear
    this._needsUpdate = true
  }

  // @override
  remove(): boolean {
    this._context.restore()
    this.#dropOverview()
    this.#releaseKept()
    this.#spares.splice(0).forEach(releaseCanvas)
    this._overlay?.remove()
    this._overlay = null
    return super.remove()
  }

  // @override
  _setElementSize(width: number, height: number) {
    const pixelRatio = this._pixelRatio
    const element = this._element
    // Upscale the canvas if the pixel ratio is more than 1.
    super._setElementSize(width * pixelRatio, height * pixelRatio)
    // Set the size of non-resizable canvases through their style, as they
    // would appear too big on HiDPI screens otherwise. Also at a pixel
    // ratio of 1, so they behave the same on every screen (#2088):
    if (!hasPaperAttribute(element, 'resize')) {
      // With border-box sizing, the style includes padding and border:
      const { style } = element
      const insets =
        getStyles(element)!.boxSizing === 'border-box'
          ? getInsets(element).total
          : new Size()
      style.width = `${width + insets.width}px`
      style.height = `${height + insets.height}px`
    }
    if (pixelRatio !== 1) {
      // Scale the context to counter the fact that we've manually scaled
      // our canvas element.
      const ctx = this._context
      ctx.restore()
      ctx.save()
      ctx.scale(pixelRatio, pixelRatio)
    }
  }

  get context(): CanvasRenderingContext2D {
    return this._context
  }

  /**
   * Updates the view if there are changes. Note that when using built-in
   * event handlers for interaction, animation and load events, this method is
   * invoked for you automatically at the end.
   *
   * @param [force=false] whether to redraw the view even if nothing
   * has changed, e.g. after a web font used by text items has finished
   * loading, also in buffered groups, see {@link Group#buffered}
   * @return {@true if the view was updated}
   */
  // @override
  update(force?: boolean): boolean {
    if (!this._needsUpdate && !force) {
      this.#drawOverlay(false)
      return false
    }
    const project = this._project
    // Hosts emit the change event after each unit of work instead, and what
    // its handlers change is drawn in this update:
    if (project && !project._hosting) {
      project.emitChange()
    }
    // Fast zooms show the last picture scaled, and draw the next one in
    // steps, as long as nothing but the matrix of the view changes:
    const hasChanges = (
      !!force ||
      this._updateAll ||
      this._updateItems.size > 0 ||
      this._updateAreas.length > 0
    )
    if (
      project &&
      this._fastZoom &&
      this._partialUpdate &&
      !hasChanges &&
      (this._kept || this._drawnMatrix)
    ) {
      return this.#updateFast(project)
    }
    this.#dropNext()
    // The overview stays for the next fast zoom, until items change:
    if (hasChanges) {
      this.#dropOverview()
    }
    // The picture of a fast zoom that ended is scaled, so draw in full:
    this._updateAll ||= !!this._kept
    const ctx = this._context
    const size = this._viewSize
    // Only draw the area again in which items changed, where that's known:
    const update = project ? this._takeUpdate(force) : undefined
    const clips = update?.clips
    const isMoved = this.#isMoved
    this.#isMoved = false
    if (clips?.length === 0) {
      // All that changed lies outside of the view, or its picture moved and
      // covers it:
      this._needsUpdate = false
      this.#drawOverlay(isMoved)
      return isMoved
    }
    // Forced updates follow changes that the buffers don't know of:
    if (project && force) {
      project._bufferVersion++
    }
    if (!clips) {
      ctx.clearRect(0, 0, size.width + 1, size.height + 1)
      this.#releaseKept()
    }
    if (project) {
      const steps = this.#drawSteps(project, ctx, this._matrix, update)
      while (!steps.next().done) {
        // All in one go.
      }
    }
    if (!clips) {
      releaseLargeCanvases()
    }
    // Only now, as drawing can change items, e.g. in draw handlers:
    this._needsUpdate = false
    this.#drawOverlay(true)
    return true
  }

  // Whether the update that is under way moved the picture:
  #isMoved = false

  // The picture that fast zooms draw in steps, while they show the kept one
  // scaled:
  #next: Picture | null = null
  // A picture of all items, drawn first in a fast zoom, to show around the
  // kept one where that doesn't cover the view when zooming out. It is kept
  // for the next fast zooms until items change, as it takes too long to be
  // there for the start of a zoom:
  #overview: Picture | null = null
  // How many updates the last picture of a fast zoom took to draw, with a
  // guess for the first:
  #updates = 8
  // The matrix that the kept picture was last shown at:
  #shown: Matrix | null = null
  // Canvases of the size of the view for these pictures. Allocating them
  // takes Safari longer than a frame, so three are kept between zooms:
  #spares: CanvasRenderingContext2D[] = []

  #updateFast(project: Project): boolean {
    const matrix = this._matrix
    let kept = (this._kept ??= this.#copyPicture())
    const overview = (this.#overview ??= this.#startOverview(project))
    // The overview is drawn first, then the next picture:
    if (!overview?.steps && !this.#next && !matrix.equals(kept.matrix)) {
      this.#next = this.#startPicture(project, this.#getNextMatrix(kept))
    }
    const drawing = overview?.steps ? overview : this.#next
    let isChanged = !this.#shown?.equals(matrix)
    if (drawing) {
      const end = performance.now() + sliceTime
      let isDone: boolean
      do {
        isDone = !!drawing.steps!.next().done
      } while (!isDone && performance.now() < end)
      drawing.updates++
      if (isDone) {
        drawing.steps = null
        // Take the next picture once it's complete:
        if (drawing === this.#next) {
          this.#spares.push(kept.ctx)
          kept = this._kept = drawing
          this.#updates = drawing.updates
          this.#next = null
        }
        isChanged = true
      }
    }
    if (isChanged) {
      this.#showPictures(kept, overview)
      this.#shown = matrix.clone()
    }
    // Go on in the next frame until the view shows where it is:
    const isPending = (
      !!this.#next ||
      !!overview?.steps ||
      !matrix.equals(kept.matrix)
    )
    this._needsUpdate = isPending
    if (isPending && !this._requested && this._autoUpdate) {
      this.requestUpdate()
    }
    this.#drawOverlay(isChanged)
    return isChanged
  }

  // Returns the matrix to draw the picture after the kept one for. While
  // zooming out, that is the zoom that the view has when the picture after
  // that one arrives, so that it covers the view until then: the zoom of
  // each update since the kept one was started, for twice as many updates as
  // a picture takes, around the point that the zoom left in place:
  #getNextMatrix(kept: Picture): Matrix {
    const matrix = this._matrix
    const fromInverse = kept.from.inverted()
    if (!fromInverse) {
      return matrix.clone()
    }
    const { a, tx, ty } = matrix.appended(fromInverse)
    return a < 1 - shiftEpsilon
      ? matrix
          .clone()
          .scale(
            max(a ** (2 * this.#updates / kept.updates), maxAhead),
            matrix.inverseTransform(new Point(tx / (1 - a), ty / (1 - a)))!
          )
      : matrix.clone()
  }

  // Starts a picture of the project for the given matrix, drawn in full:
  #startPicture(project: Project, matrix: Matrix): Picture {
    const ctx = this.#takeCanvas()
    ctx.scale(this._pixelRatio, this._pixelRatio)
    const update = {
      areas: [
        matrix.inverted()!._transformBounds(new Rectangle(this._viewSize))
      ],
      isMoved: true,
      padding: this._getPadding(matrix)
    }
    return {
      ctx,
      matrix,
      from: this._matrix.clone(),
      updates: 0,
      steps: this.#drawSteps(project, ctx, matrix, update, sliceCount)
    }
  }

  // Shows the kept picture at the zoom of the view, over the overview where
  // it doesn't cover the view:
  #showPictures(kept: Picture, overview: Picture | null) {
    const ratio = this._pixelRatio
    const matrix = this._matrix
    const ctx = this._context
    // Where a picture lies on the canvas, and how its transform maps it:
    const getPlace = (picture: Picture) => {
      const inverse = picture.matrix.inverted()
      if (!inverse) return null
      const { a, b, c, d, tx, ty } = matrix.appended(inverse)
      return { a, b, c, d, x: tx * ratio, y: ty * ratio }
    }
    const draw = (
      picture: Picture,
      place: NonNullable<ReturnType<typeof getPlace>>
    ) => {
      ctx.setTransform(place.a, place.b, place.c, place.d, place.x, place.y)
      ctx.drawImage(picture.ctx.canvas, 0, 0)
    }
    const keptPlace = getPlace(kept)
    const { width, height } = this._element
    const isAligned = (
      !!keptPlace &&
      abs(keptPlace.b) < shiftEpsilon &&
      abs(keptPlace.c) < shiftEpsilon &&
      abs(keptPlace.a - keptPlace.d) < shiftEpsilon
    )
    const isCovered = (
      isAligned &&
      keptPlace!.x <= shiftEpsilon &&
      keptPlace!.y <= shiftEpsilon &&
      keptPlace!.x + keptPlace!.a * width >= width - shiftEpsilon &&
      keptPlace!.y + keptPlace!.d * height >= height - shiftEpsilon
    )
    ctx.save()
    ctx.globalCompositeOperation = 'copy'
    if (overview && !overview.steps && !isCovered) {
      const overviewPlace = getPlace(overview)
      if (overviewPlace) {
        draw(overview, overviewPlace)
        if (keptPlace) {
          // Clear the place of the kept picture, as the overview would show
          // through where that has nothing. Where its edges cover pixels in
          // part, the overview stays under them, or they would show as a seam:
          const { a, b, c, d, x, y } = keptPlace
          if (isAligned) {
            const left = ceil(x)
            const top = ceil(y)
            ctx.setTransform(1, 0, 0, 1, 0, 0)
            ctx.clearRect(
              left,
              top,
              floor(x + a * width) - left,
              floor(y + d * height) - top
            )
          } else {
            ctx.setTransform(a, b, c, d, x, y)
            ctx.globalCompositeOperation = 'destination-out'
            ctx.fillRect(0, 0, width, height)
          }
          ctx.globalCompositeOperation = 'source-over'
        }
      }
    }
    if (keptPlace) {
      draw(kept, keptPlace)
    }
    ctx.restore()
  }

  // Draws what an update needs to draw in steps, see Project#_drawSteps():
  *#drawSteps(
    project: Project,
    ctx: CanvasRenderingContext2D,
    matrix: Matrix,
    update?: ViewUpdate,
    count?: number
  ): Generator<void> {
    const ratio = this._pixelRatio
    let parts = update?.clips
    if (!parts) {
      // Where the last draw had items larger than the canvases that drawing
      // keeps, draw all of the view in pieces that fit too:
      if (update && project._needsPieces) {
        parts = splitClip(new Rectangle(this._viewSize), ratio)
      }
      project._needsPieces = false
    }
    if (parts) {
      // Draw each part on its own, so that items only take canvases of the
      // size of the part that they cover:
      const { isMoved, padding } = update!
      const inverse = matrix.inverted()!
      for (const clip of parts) {
        const { x, y, width, height } = clip
        ctx.save()
        ctx.beginPath()
        ctx.rect(x, y, width, height)
        ctx.clip()
        ctx.clearRect(x, y, width, height)
        yield* project._drawSteps(
          ctx,
          matrix,
          ratio,
          this,
          { areas: [inverse._transformBounds(clip)], clip, isMoved, padding },
          count
        )
        ctx.restore()
      }
    } else {
      yield* project._drawSteps(ctx, matrix, ratio, this, update, count)
    }
  }

  // Starts the overview, at the zoom that shows all items, or the view's if
  // that is smaller:
  #startOverview(project: Project): Picture | null {
    const { width, height } = this._viewSize
    const content = this.#getContent(project)
    if (content) {
      const scale = min(
        width / content.width,
        height / content.height,
        this._matrix.a
      )
      const { x, y } = content.center
      const matrix = this._matrix
        .clone()
        .set(scale, 0, 0, scale, width / 2 - scale * x, height / 2 - scale * y)
      return this.#startPicture(project, matrix)
    }
    return null
  }

  // Returns the bounds of all items, if there are any:
  #getContent(project: Project): Rectangle | undefined {
    let content: Rectangle | undefined
    for (const layer of project._children) {
      const bounds = layer.getPreviewBounds()
      if (!bounds.isEmpty()) {
        content = content?.unite(bounds) ?? bounds
      }
    }
    return content
  }

  // Returns the picture that the view shows as one to scale, which the last
  // update drew:
  #copyPicture(): Picture {
    const ctx = this.#takeCanvas()
    ctx.drawImage(this._element, 0, 0)
    const matrix = this._drawnMatrix!
    return { ctx, matrix, from: matrix, updates: 1, steps: null }
  }

  // Returns a clear canvas of the size of the view's, a spare one where
  // there is one:
  #takeCanvas(): CanvasRenderingContext2D {
    const { width, height } = this._element
    const ctx = this.#spares.pop()
    const canvas = ctx?.canvas
    if (canvas?.width === width && canvas.height === height) {
      // A picture that was dropped while it was drawn leaves its clip and
      // saved states behind:
      resetContext(ctx!)
      return ctx!
    }
    releaseCanvas(ctx ?? null)
    return getContext({ width, height })!
  }

  // Drops the pictures that are being drawn:
  #dropNext() {
    this.#dropPicture(this.#next)
    this.#next = null
    if (this.#overview?.steps) {
      this.#dropOverview()
    }
    this.#shown = null
  }

  #dropOverview() {
    this.#dropPicture(this.#overview)
    this.#overview = null
  }

  // Ends the drawing of a picture and keeps its canvas for the next ones:
  #dropPicture(picture: Picture | null) {
    if (picture) {
      picture.steps?.return(undefined)
      this.#spares.push(picture.ctx)
    }
  }

  #releaseKept() {
    this.#dropNext()
    this.#dropPicture(this._kept)
    this._kept = null
    this.#spares.splice(3).forEach(releaseCanvas)
  }

  // Shifts by whole pixels move the canvas itself, without a loss, as long
  // as the picture covers half of what the view shows of the items:
  // @override
  _movePicture(matrix: Matrix, drawn: Matrix): Rectangle[] | null {
    const ratio = this._pixelRatio
    const element = this._element
    const { width, height } = this._viewSize
    const { a, b, c, d, tx, ty } = matrix.appended(drawn.inverted()!)
    const isWhole = (value: number) => abs(value - round(value)) < shiftEpsilon
    const isShift = (
      b === 0 &&
      c === 0 &&
      abs(a - 1) < shiftEpsilon &&
      abs(d - 1) < shiftEpsilon &&
      isWhole(tx * ratio) &&
      isWhole(ty * ratio)
    )
    if (!isShift) {
      return null
    }
    // The part of the view that the picture covers, on whole pixels:
    const getStart = (value: number) =>
      value > shiftEpsilon ? ceil(value - shiftEpsilon) : 0
    const getEnd = (value: number, size: number) =>
      value < size - shiftEpsilon ? floor(value + shiftEpsilon) : size
    const left = getStart(tx * ratio)
    const top = getStart(ty * ratio)
    const right = getEnd((tx + width) * ratio, element.width)
    const bottom = getEnd((ty + height) * ratio, element.height)
    // Empty areas of the view don't count, so that a picture that has all
    // items is kept however small it gets:
    const content = this.#getContent(this._project!)
    if (content) {
      const getArea = ({ width, height }: Rectangle) => (
        max(width, 0) * max(height, 0)
      )
      const shown = matrix
        ._transformBounds(content)
        .scale(ratio, [0, 0])
        .intersect(0, 0, element.width, element.height)
      const covered = shown.intersect(left, top, right - left, bottom - top)
      if (getArea(covered) < getArea(shown) / 2) {
        return null
      }
    }
    const ctx = this._context
    ctx.save()
    ctx.globalCompositeOperation = 'copy'
    ctx.setTransform(1, 0, 0, 1, round(tx * ratio), round(ty * ratio))
    ctx.drawImage(element, 0, 0)
    ctx.restore()
    this.#isMoved = true
    // The strips above, below, left and right of the picture, with a pixel
    // more on each side for antialiasing:
    return [
      new Rectangle(0, 0, element.width, top),
      new Rectangle(0, bottom, element.width, element.height - bottom),
      new Rectangle(0, top, left, bottom - top),
      new Rectangle(right, top, element.width - right, bottom - top)
    ]
      .filter(strip => strip.width > 0 && strip.height > 0)
      .map(({ x, y, width, height }) =>
        new Rectangle(x - 1, y - 1, width + 2, height + 2).scale(
          1 / ratio,
          [0, 0]
        )
      )
  }

  // Lets the active tool draw into a canvas of its own over the view's, see
  // Tool#onDraw, after the view was drawn or when the tool asks for it. What
  // it draws often follows the project, e.g. the handles of a selection:
  #drawOverlay(isViewDrawn: boolean) {
    const tool = this._project?._scope.tool
    const shouldDraw = !!tool?.responds('draw')
    let overlay = this._overlay
    if (shouldDraw && !overlay) {
      overlay = this._overlay =
        this._element.ownerDocument.createElement('canvas')
      Object.assign(overlay.style, {
        position: 'absolute',
        pointerEvents: 'none'
      })
      isViewDrawn = true
    }
    if (overlay && (isViewDrawn || this._needsOverlay)) {
      if (shouldDraw) {
        // Follow the canvas, which may have moved or changed its size. This
        // follows its offset, but not CSS transforms, nor moves in the layout
        // until the next update:
        const element = this._element
        if (overlay.previousElementSibling !== element) {
          element.after(overlay)
        }
        const { start } = getInsets(element)
        const { width, height } = this._viewSize
        const ratio = this._pixelRatio
        Object.assign(overlay.style, {
          left: `${element.offsetLeft + start.width}px`,
          top: `${element.offsetTop + start.height}px`,
          width: `${width}px`,
          height: `${height}px`,
          zIndex: getStyles(element)!.zIndex
        })
        const ctx = overlay.getContext('2d')!
        const pixelWidth = width * ratio
        const pixelHeight = height * ratio
        if (overlay.width === pixelWidth && overlay.height === pixelHeight) {
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          ctx.clearRect(0, 0, pixelWidth, pixelHeight)
        } else {
          // Setting the size clears it too:
          overlay.width = pixelWidth
          overlay.height = pixelHeight
        }
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
        tool!._draw(ctx, ratio, this)
      } else {
        overlay.remove()
        this._overlay = null
      }
    }
    this._needsOverlay = false
  }
}
