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

// The entry of the hosted library: the core library, Project#host and HostItem.
import { PaperScope, inject, use } from '../internal.ts'
import { hosted } from './Hosting.ts'
import { HostItem } from './HostItem.ts'

use(hosted)
inject(PaperScope.prototype, { HostItem }, { enumerable: true })

declare module '../scope/PaperScope.ts' {
  interface ScopeMembers {
    HostItem: typeof HostItem
  }
}

export * from '../index.ts'
export { default } from '../index.ts'
export { HostItem }
export type { Host, HostColumns } from './Hosting.ts'
