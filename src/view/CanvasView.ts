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
  getCanvas,
  getInsets,
  getStyles,
  getWindow,
  hasPaperAttribute,
  registerClasses
} from '../internal.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { Project } from '../item/Project.ts'

/**
 * @private
 */
export class CanvasView extends View {
  // Canvas views always have their element and its context:
  declare _element: HTMLCanvasElement
  declare _context: CanvasRenderingContext2D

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
      return false
    }
    const project = this._project
    // Hosts emit the change event after each unit of work instead, and what
    // its handlers change is drawn in this update:
    if (project && !project._hosting) {
      project.emitChange()
    }
    const ctx = this._context
    const size = this._viewSize
    // Only draw the area again in which items changed, where that's known:
    const update = project ? this._takeUpdate(force) : undefined
    const clips = update?.clips
    if (clips?.length === 0) {
      // All that changed lies outside of the view:
      this._needsUpdate = false
      return false
    }
    if (clips) {
      ctx.save()
      ctx.beginPath()
      for (const { x, y, width, height } of clips) {
        ctx.rect(x, y, width, height)
        ctx.clearRect(x, y, width, height)
      }
      ctx.clip()
    } else {
      ctx.clearRect(0, 0, size.width + 1, size.height + 1)
    }
    if (project) {
      // Forced updates follow changes that the buffers don't know of:
      if (force) {
        project._bufferVersion++
      }
      project.draw(ctx, this._matrix, this._pixelRatio, this, update)
    }
    if (clips) {
      ctx.restore()
    }
    // Only now, as drawing can change items, e.g. in draw handlers:
    this._needsUpdate = false
    return true
  }
}
