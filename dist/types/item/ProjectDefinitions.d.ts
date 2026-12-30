import { PatternDefinition, SwatchDefinition, SymbolDefinition } from '../internal.ts';
import type { Project } from './Project.ts';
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
export declare class ProjectDefinitions {
    #private;
    /** @private */
    constructor(project: Project);
    /**
     * The symbol definitions that the items in the project use, also inside of
     * other symbols and of patterns. Definitions come after those that they use.
     */
    get symbols(): SymbolDefinition[];
    /**
     * The pattern definitions that the fill and stroke colors of the items in the
     * project use, also those of ranges of text, and inside of symbols and other
     * patterns. Definitions come after those that they use.
     */
    get patterns(): PatternDefinition[];
    /**
     * The swatch definitions that the fill and stroke colors of the items in the
     * project refer to, also those of ranges of text and in gradients, and inside
     * of symbols and patterns.
     */
    get swatches(): SwatchDefinition[];
}
