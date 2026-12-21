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

/**
 * The flags that describe what has changed in an item, as reported by
 * {@link Project#takeChanges()}. They are bit flags that can be combined.
 * All of them but `METADATA` change what the item draws.
 */
export const ChangeFlag = {
  /**
   * The item's place in the scene graph: inserted, removed or moved
   *
   * @property
   */
  STRUCTURE: 0x1,

  /**
   * The item's stored {@link Item#matrix}
   *
   * @property
   */
  TRANSFORM: 0x2,

  /**
   * The item's own content: segments, shape, text layout, raster size, or
   * the definition that a symbol item places
   *
   * @property
   */
  GEOMETRY: 0x4,

  /**
   * The geometry of the stroke, including whether there is one
   *
   * @property
   */
  STROKE: 0x8,

  /**
   * The fill and stroke colors, gradients and patterns
   *
   * @property
   */
  PAINT: 0x10,

  /**
   * How the item is composited: opacity, blend mode, visibility, clip mask,
   * guide, isolation, buffering, effects
   *
   * @property
   */
  COMPOSITE: 0x20,

  /**
   * What doesn't draw: name, locked, data
   *
   * @property
   */
  METADATA: 0x40,

  /**
   * Text content
   *
   * @property
   */
  CONTENT: 0x80,

  /**
   * Raster pixels
   *
   * @property
   */
  PIXELS: 0x100,

  /**
   * The selection of the item or of its segments, which draws over the items
   *
   * @property
   */
  SELECTION: 0x200,

  /**
   * The item's children: inserted, removed or reordered. Their own changes
   * tell what they draw
   *
   * @property
   */
  CHILDREN: 0x400
}

export const ItemSelection = {
  ITEM: 1,
  BOUNDS: 2,
  POSITION: 4,
  STROKE_BOUNDS: 8,
  // Set on paths while any of their segments is selected, see
  // Path#_updateSelection():
  SEGMENTS: 16
}

// The selection state of items, which their linked bounds and position change:
export type Selectable = {
  _selection: number
  _changeSelection(flag: number, selected: boolean): void
}

// Path#_segmentSelection is the addition of all segments' states, and is
// compared with SegmentSelection.ALL, the combination of all
// SegmentSelection values to see if all segments are fully selected.
export const SegmentSelection = {
  POINT: 1,
  HANDLE_IN: 2,
  HANDLE_OUT: 4,
  ALL: 1 | 2 | 4 // POINT | HANDLE_IN | HANDLE_OUT
}
