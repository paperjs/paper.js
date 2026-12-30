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
import { PatternDefinition, SwatchDefinition, SymbolDefinition, addDefinitions } from "../internal.js";
/**
 * The definitions that the items in a project use, by their kind, see
 * {@link Project#definitions}. Each list is collected when it is read.
 *
 * @example
 * // Find a swatch by its name:
 * var ink = project.definitions.swatches.find(function(swatch) {
 *     return swatch.name === 'Ink';
 * });
 */
export class ProjectDefinitions {
    #project;
    /** @private */
    constructor(project) {
        this.#project = project;
    }
    /**
     * The symbol definitions that the items in the project use, also inside of
     * other symbols and of patterns. Definitions come after those that they use.
     */
    get symbols() {
        return this.#getDefinitions(SymbolDefinition);
    }
    /**
     * The pattern definitions that the fill and stroke colors of the items in the
     * project use, also those of ranges of text, and inside of symbols and other
     * patterns. Definitions come after those that they use.
     */
    get patterns() {
        return this.#getDefinitions(PatternDefinition);
    }
    /**
     * The swatch definitions that the fill and stroke colors of the items in the
     * project refer to, also those of ranges of text and in gradients, and inside
     * of symbols and patterns.
     */
    get swatches() {
        return this.#getDefinitions(SwatchDefinition);
    }
    #getDefinitions(ctor) {
        const { _hosting, _children } = this.#project;
        let definitions = _hosting?.getDefinitions(ctor.prototype.className);
        if (!definitions) {
            const used = new Set();
            for (const layer of _children) {
                addDefinitions(used, layer);
            }
            definitions = [...used];
        }
        return definitions.filter((definition) => definition instanceof ctor);
    }
}
