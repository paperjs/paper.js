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
import { Point, SegmentSelection, isZero } from "../internal.js";
/**
 * An internal version of Point that notifies its segment of each change
 *
 * @private
 * @internal
 */
export class SegmentPoint extends Point {
    // Not private, as Segment, Curve and Path read and write the coordinates
    // directly, for speed:
    _x;
    _y;
    #owner;
    constructor(point, owner, key) {
        super();
        let x = 0;
        let y = 0;
        let selected = false;
        if (Array.isArray(point)) {
            // Array-like
            x = point[0];
            y = point[1];
        }
        else if (point != null) {
            // So we don't have to modify the point argument which would cause
            // deoptimization:
            let pt = point;
            // If not Point-like already, read a Point from it
            if ((x = pt.x) === undefined) {
                pt = Point.from(point);
                x = pt.x;
            }
            y = pt.y;
            selected = pt.selected;
        }
        this._x = x;
        this._y = y;
        this.#owner = owner;
        owner[key] = this;
        // We need to set #selected = true after setting property on the owner
        // that references this point.
        if (selected) {
            this.selected = true;
        }
    }
    // See Point#_set() for an explanation of _set():
    _set(x, y) {
        // Point's constructor calls this before the private fields exist, and our
        // constructor sets the coordinates itself:
        if (#owner in this) {
            this._x = x;
            this._y = y;
            this.#owner._changed(this);
        }
        return this;
    }
    // @ts-expect-error: Point declares x as a field, SegmentPoint reads _x
    get x() {
        return this._x;
    }
    set x(x) {
        this._x = x;
        this.#owner._changed(this);
    }
    // @ts-expect-error: See x
    get y() {
        return this._y;
    }
    set y(y) {
        this._y = y;
        this.#owner._changed(this);
    }
    isZero() {
        // Provide our own version of Point#isZero() that does not use the x / y
        // accessors but the internal properties directly, for performance
        // reasons, since it is used a lot internally.
        return isZero(this._x) && isZero(this._y);
    }
    get selected() {
        return !!(this.#owner._selection & this.#getSelection());
    }
    set selected(selected) {
        this.#owner._changeSelection(this.#getSelection(), selected);
    }
    #getSelection() {
        const owner = this.#owner;
        return this === owner._point
            ? SegmentSelection.POINT
            : this === owner._handleIn
                ? SegmentSelection.HANDLE_IN
                : this === owner._handleOut
                    ? SegmentSelection.HANDLE_OUT
                    : 0;
    }
}
