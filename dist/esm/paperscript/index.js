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
import { PaperScope, inject } from "../internal.js";
import * as PaperScript from "./PaperScript.js";
// PaperScript joins the classes in the scope's namespace, which scripts see as
// their globals:
inject(PaperScope.prototype, { PaperScript }, { enumerable: true });
export { PaperScript };
