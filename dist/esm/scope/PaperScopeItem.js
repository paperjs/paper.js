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
import { Emitter, getScope, splice } from "../internal.js";
/**
 * A private base class for all classes that have lists and references in the
 * {@link PaperScope} ({@link Project}, {@link Tool}), so functionality can be
 * shared.
 *
 * @private
 */
export class PaperScopeItem extends Emitter {
    /**
     * Creates a PaperScopeItem object.
     */
    constructor(activate) {
        super();
        // Store reference to the currently active global paper scope:
        const scope = (this._scope = getScope());
        this._index = scope[this._list].push(this) - 1;
        // If the scope has no active item of this kind, activate this one:
        if (activate || !scope[this._reference]) {
            this.activate();
        }
    }
    activate() {
        if (this._index == null)
            return false;
        const scope = this._scope;
        const previous = scope[this._reference];
        if (previous && previous !== this) {
            previous.emit('deactivate');
        }
        scope[this._reference] = this;
        this.emit('activate', previous);
        return true;
    }
    isActive() {
        const scope = this._scope;
        return scope[this._reference] === this;
    }
    get scope() {
        return this._scope;
    }
    remove() {
        if (this._index == null)
            return false;
        const scope = this._scope;
        splice(scope[this._list], null, this._index, 1);
        // Clear the active reference if it was pointing to this:
        if (scope[this._reference] === this) {
            scope[this._reference] = null;
            this.emit('deactivate');
        }
        return true;
    }
    get view() {
        return this._scope.view;
    }
}
