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
import { PaperScope, inject, use } from "../internal.js";
import { hosted } from "./Hosting.js";
import { HostItem } from "./HostItem.js";
use(hosted);
inject(PaperScope.prototype, { HostItem }, { enumerable: true });
export * from "../index.js";
export { default } from "../index.js";
export { HostItem };
