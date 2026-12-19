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
import { ItemDefinition, SymbolItem, registerClasses, serialize } from "../internal.js";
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
    constructor(item, props) {
        super();
        if (item) {
            this._setItem(item);
        }
        this.set(props);
    }
    // @override
    _serializeDefinition(options, dictionary) {
        return dictionary.add(this, () => {
            const json = [this.className, this._item];
            if (this._name) {
                json.push({ name: this._name });
            }
            return serialize(json, options, false, dictionary);
        });
    }
    /**
     * Places an instance of the symbol in the project.
     *
     * @param position the point where the definition's origin is placed
     */
    place(position) {
        return new SymbolItem(this, position);
    }
    /**
     * Returns a copy of the symbol, with a copy of its item and its name.
     */
    clone() {
        return new SymbolDefinition(this._item.clone(false), {
            name: this._name
        });
    }
    /**
     * Checks whether the symbol's definition is equal to the supplied symbol.
     *
     * @param symbol the symbol definition to compare with
     * @return {@true if they are equal}
     */
    equals(symbol) {
        return (symbol === this ||
            (symbol instanceof SymbolDefinition && this._item.equals(symbol._item)));
    }
}
