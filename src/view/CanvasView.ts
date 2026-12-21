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
  View,
  canvasBackendFactory,
  registerClasses
} from '../internal.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { Project } from '../item/Project.ts'

/**
 * A {@link View} backed by the Canvas 2D rendering backend.
 *
 * @private
 */
export class CanvasView extends View {
  // Canvas views always have their element and its context:
  declare _element: HTMLCanvasElement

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
    super(project, canvas, canvasBackendFactory)
  }
}
