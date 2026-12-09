import { Emitter } from '../internal.ts';
import type { PaperScope } from './PaperScope.ts';
import type { View } from '../view/View.ts';
/**
 * A private base class for all classes that have lists and references in the
 * {@link PaperScope} ({@link Project}, {@link Tool}), so functionality can be
 * shared.
 *
 * @private
 */
export declare class PaperScopeItem extends Emitter {
    #private;
    _list: 'projects' | 'tools';
    _reference: 'project' | 'tool';
    _scope: PaperScope;
    _index: number | undefined;
    /**
     * Creates a PaperScopeItem object.
     */
    constructor(activate?: boolean);
    activate(): boolean;
    isActive(): boolean;
    get scope(): PaperScope;
    remove(): boolean;
    get view(): View;
}
