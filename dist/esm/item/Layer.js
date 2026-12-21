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
import { Group, registerClasses } from "../internal.js";
/**
 * The Layer item represents a layer in a Paper.js project.
 *
 * The layer which is currently active can be accessed through
 * {@link Project#activeLayer}.
 * An array of all layers in a project can be accessed through
 * {@link Project#layers}.
 */
export class Layer extends Group {
    constructor(...args) {
        super(...args);
        if (!this._parent && this.isInserted()) {
            this.activate();
        }
    }
    // The owner of top-level layers is the project, if they are inserted in it:
    _getOwner() {
        return this._parent || (this._index != null ? this._project : null);
    }
    isInserted() {
        return this._parent ? super.isInserted() : this._index != null;
    }
    /**
     * Activates the layer.
     *
     * @example
     * var firstLayer = project.activeLayer;
     * var secondLayer = new Layer();
     * console.log(project.activeLayer == secondLayer); // true
     * firstLayer.activate();
     * console.log(project.activeLayer == firstLayer); // true
     */
    activate() {
        this._project._activeLayer = this;
    }
    // Removing the active layer hands the active state on, see Item#_remove(),
    // but moving it among the layers of its project keeps it active:
    // @override
    _insertAt(item, offset) {
        const project = this._project;
        const isActive = project._activeLayer === this;
        const inserted = super._insertAt(item, offset);
        if (isActive && item._getOwner() === project) {
            this.activate();
        }
        return inserted;
    }
    _hitTestSelf() {
        return null;
    }
    // Has the layer's area texts lay out again, after adding the item to
    // the ones that they wrap around, or removing it, see Item#textWrap:
    _updateTextWrap(item, remove) {
        if (item) {
            const items = (this._textWrapItems ??= {});
            if (item._textWrap && !remove) {
                items[item.id] = item;
            }
            else {
                delete items[item.id];
            }
        }
        this._textWrapVersion++;
        this._project._view?._invalidate();
    }
    static {
        registerClasses({ Layer: this });
        this.prototype._textWrapVersion = 0;
    }
}
