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
import { Base, Change, ChangeFlag, Item, clearBoundsCache, getScope, getUID } from "../internal.js";
// The private base of SymbolDefinition and PatternDefinition, which hold an
// item outside of the scene graph that other items draw. The item refers back
// to its definition through Item#_symbol, which Item#_changed() notifies:
export class ItemDefinition extends Base {
    _id;
    // Set by the constructors of the subclasses:
    _item;
    project;
    // The subclasses set the item once their own fields exist, as setting it
    // calls #_changed():
    constructor() {
        super();
        this._id = getUID();
        this.project = getScope().project;
    }
    /**
     * Sets the properties of the passed object on the definition.
     *
     * @param props the properties to set
     */
    set(props) {
        return Object.assign(this, props);
    }
    // Called whenever the definition's item changes:
    _changed(flags) {
        const { project } = this;
        if (flags & ChangeFlag.GEOMETRY) {
            // Clear cached bounds of all items that this definition is linked to.
            clearBoundsCache(this);
        }
        if (flags & ChangeFlag.APPEARANCE) {
            // Its items may be drawn in any buffered group:
            project._bufferVersion++;
            project._changed(flags);
        }
        project._logChange('definition', this, flags);
    }
    get name() {
        return this._name;
    }
    set name(name) {
        if (this._key != null) {
            throw new Error('Unable to rename a definition of the host.');
        }
        this._name = name || null;
        this._changed(Change.ATTRIBUTE);
    }
    // Definitions that the host shares export as references to their keys:
    _serialize(options, dictionary) {
        return this._key != null
            ? ['@' + this._key]
            : this._serializeDefinition(options, dictionary);
    }
    // @overridable
    _serializeDefinition(options, dictionary) {
        // To be overridden in subclasses.
    }
    get item() {
        return this._item;
    }
    set item(item) {
        this._setItem(item);
    }
    _setItem(item) {
        // Make sure we're not stealing another definition's item
        if (item._symbol) {
            item = item.clone(false);
        }
        // Remove previous item's reference to this definition
        if (this._item) {
            this._item._symbol = null;
        }
        this._item = item;
        // Remove item from the scene graph, as it's embedded in the definition now.
        item.remove();
        item.selected = false;
        item._symbol = this;
        this._changed(Change.GEOMETRY);
    }
    static {
        this.prototype._name = null;
    }
}
