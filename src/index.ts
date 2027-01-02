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
 * The entry of the core library: the classes, and the first scope, which the
 * classes are installed on, as `paper`.
 *
 * @module paper
 */
import * as core from './core.ts'
import { PaperScope, getDocument, getWindow, inject } from './internal.ts'
import { boolean } from './boolean/index.ts'
import {
  canvasRenderer,
  CanvasView as CanvasViewClass
} from './renderers/canvas.ts'
import { offset } from './offset/index.ts'
import { svg } from './svg/index.ts'

// The full library has all the features that paper/core leaves to use():
core.use(
  canvasRenderer,
  boolean,
  offset,
  svg,
  core.effects,
  core.raster,
  core.tween
)

// Make the classes, namespaces and functions properties of every scope,
// enumerable for PaperScope#install() and PaperScript, which enumerate them.
// Base is of use to code that extends the library only, which imports it:
type Members = Omit<
  typeof core,
  'Base' | 'registerClasses' | 'use' | 'effects' | 'raster' | 'tween'
> & {
  CanvasView: typeof CanvasViewClass
  readonly document: Document | null
  readonly window: Window | null
}
const { Base, registerClasses, use, effects, raster, tween, ...classes } = core
const members: Members = {
  ...classes,
  CanvasView: CanvasViewClass,
  get document() {
    return getDocument()
  },
  get window() {
    return getWindow()
  }
}
inject(PaperScope.prototype, members, { enumerable: true })

declare module './scope/PaperScope.ts' {
  interface ScopeMembers extends Members {}
}

/**
 * The first scope, which is also the active one until another is created or
 * activated, see {@link PaperScope#activate()}.
 */
const paper = new PaperScope()

// The classes as types by the scope's name too, as in `let point: paper.Point`,
// which the declarations of earlier versions offered. TypeScript can't derive
// these from the classes, so they are listed, see the test in Modules.test.js:
declare namespace paper {
  export type Point = core.Point
  export type Size = core.Size
  export type Rectangle = core.Rectangle
  export type Matrix = core.Matrix
  export type Line = core.Line
  export type Project = core.Project
  export type ProjectDefinitions = core.ProjectDefinitions
  export type Item = core.Item
  export type Group = core.Group
  export type Layer = core.Layer
  export type Shape = core.Shape
  export type Raster = core.Raster
  export type SymbolItem = core.SymbolItem
  export type SymbolDefinition = core.SymbolDefinition
  export type HitResult = core.HitResult
  export type Effect = core.Effect
  export type EffectInstance = core.EffectInstance
  export type Segment = core.Segment
  export type Curve = core.Curve
  export type CurveLocation = core.CurveLocation
  export type PathItem = core.PathItem
  export type Path = core.Path
  export type CompoundPath = core.CompoundPath
  export type PenStop = core.PenStop
  export type PathFlattener = core.PathFlattener
  export type TextItem = core.TextItem
  export type PointText = core.PointText
  export type PathText = core.PathText
  export type AreaText = core.AreaText
  export type TextStory = core.TextStory
  export type TextRange = core.TextRange
  export type Color = core.Color
  export type Gradient = core.Gradient
  export type GradientStop = core.GradientStop
  export type PatternDefinition = core.PatternDefinition
  export type SwatchDefinition = core.SwatchDefinition
  export type Style = core.Style
  export type View = core.View
  export type CanvasView = CanvasViewClass
  export type Event = core.Event
  export type DrawEvent = core.DrawEvent
  export type KeyEvent = core.KeyEvent
  export type MouseEvent = core.MouseEvent
  export type Tool = core.Tool
  export type ToolEvent = core.ToolEvent
  export type ToolEffect = core.ToolEffect
  export type Tween = core.Tween
  export type Base = core.Base
  export type PaperScope = core.PaperScope
}

export default paper
export { CanvasViewClass as CanvasView }
export * from './core.ts'
