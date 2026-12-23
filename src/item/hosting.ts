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

// The hosting of a project by a host document, see Project#host, as core
// calls it. `paper/hosted` implements it, so core knows only these points:
import type { Item } from './Item.ts'
import type { Project, ProjectChange } from './Project.ts'
import type { Matrix } from '../basic/Matrix.ts'
import type { TextItem } from '../text/TextItem.ts'
import type { TextLine } from '../text/layout.ts'
import type { SymbolDefinition } from './SymbolDefinition.ts'
import type { PatternDefinition } from '../style/PatternDefinition.ts'
import type { SwatchDefinition } from '../style/SwatchDefinition.ts'
import type { Raster } from './Raster.ts'

// The definitions that hosts share with their documents:
export type HostDefinition =
  | SymbolDefinition
  | PatternDefinition
  | SwatchDefinition

export interface Hosting {
  // Whether the project draws the items, for hosts that don't, see
  // Project#host:
  shouldDrawItems: boolean
  // The item moves from this project to another one, before and after:
  leave(item: Item, project: Project): boolean
  arrive(item: Item, project: Project): void
  // The copy of an item of this project was made in another one:
  copied(copy: Item, project: Project): void
  changed(item: Item, flags: number): void
  // A script reaches the data of the item, which it may change in place:
  watchData(item: Item): void
  reordered(item: Item): void
  layOut(item: TextItem): TextLine[] | null
  // Embeds the linked image of a raster, see Raster#linked:
  embed(raster: Raster): void
  hasChanges(): boolean
  takeChanges(take: () => ProjectChange[] | null): ProjectChange[] | null
  // Returns the host's definitions of the type and the new ones of all types, or
  // null if the host doesn't list its own:
  getDefinitions(type: string): HostDefinition[] | null
  // Whether the host has definitions. Without them, `['@key']` in JSON is data:
  hasDefinitions: boolean
  // Returns the definition that JSON refers to as `['@key']`:
  getDefinition(key: string): HostDefinition
  draw(
    ctx: CanvasRenderingContext2D,
    matrix: Matrix,
    pixelRatio: number,
    shouldDrawTool: boolean
  ): void
}
