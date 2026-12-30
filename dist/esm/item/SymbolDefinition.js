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
import { ChangeFlag, ItemDefinition, SymbolItem, countDrawHandlers, registerClasses } from "../internal.js";
/**
 * Symbols allow you to place multiple instances of an item in your project.
 * This can save memory, since all instances of a symbol simply refer to the
 * original item and it can speed up moving around complex objects, since
 * internal properties such as segment lists and gradient positions don't need
 * to be updated with every transformation.
 */
export class SymbolDefinition extends ItemDefinition {
    static {
        registerClasses({ SymbolDefinition: this });
    }
    // The inserted symbol items that place the definition, including those in
    // the items of other definitions, see SymbolItem#_installEvents():
    _placements = new Set();
    constructor(item, props) {
        super();
        if (item) {
            this._setItem(item);
        }
        this.set(props);
    }
    // @override
    _setItem(item) {
        this.#countDrawHandlers(-1);
        super._setItem(item);
        this.#countDrawHandlers(1);
    }
    #countDrawHandlers(sign) {
        if (this._item) {
            const items = this._item.getItems({ match: () => true });
            for (const item of [this._item, ...items]) {
                if (Object.hasOwn(item, '_callbacks') && item._callbacks.draw) {
                    countDrawHandlers(item, sign);
                }
            }
        }
    }
    // @override
    _changed(flags) {
        super._changed(flags);
        if (flags & ~ChangeFlag.METADATA) {
            // To the items that place it, the definition's item is their geometry,
            // unless only its paint changed:
            const placedFlags = flags & ~ChangeFlag.PAINT
                ? ChangeFlag.GEOMETRY
                : ChangeFlag.PAINT;
            this._notifyUsers(() => {
                for (const placement of this._placements) {
                    placement._changed(placedFlags);
                }
            });
        }
    }
    /**
     * Places an instance of the symbol in the project.
     *
     * @param position the point where the definition's origin is placed
     */
    place(position) {
        return new SymbolItem(this, position);
    }
}
