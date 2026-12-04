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
import { isZero } from "../util/numerical.js";
import { Formatter } from "../util/Formatter.js";
import { Base } from "../core/Base.js";
import { registerClasses } from "../core/serialization.js";
/**
 * The Size object is used to describe the size or dimensions of something,
 * through its {@link #width} and {@link #height} properties.
 *
 * Wherever a size is the only argument of a function, it can also be passed
 * as two numbers, e.g. `size.multiply(2, 3)`.
 *
 * @classexample
 * // Create a size that is 10pt wide and 5pt high,
 * // and use it to define a rectangle:
 * var size = new Size(10, 5);
 * console.log(size.width); // 10
 * console.log(size.height); // 5
 * var rect = new Rectangle(new Point(20, 15), size);
 * console.log(rect); // { x: 20, y: 15, width: 10, height: 5 }
 */
export class Size extends Base {
    constructor(width, height) {
        super();
        this.set(width, height);
    }
    /**
     * Sets the size to the passed values. Note that any sequence of parameters
     * that is supported by the various {@link Size()} constructors also work
     * for calls of `set()`.
     *
     * @param size the size, or its width
     * @param height the height, with a number as the first argument
     */
    set(size, height) {
        if (typeof size === 'number') {
            this._set(size, typeof height === 'number' ? height : size);
        }
        else if (size === undefined || size === null) {
            this._set(0, 0);
        }
        else {
            const obj = size;
            if (Array.isArray(obj)) {
                this._set(+obj[0], +(obj.length > 1 ? obj[1] : obj[0]));
            }
            else if ('width' in obj) {
                this._set(obj.width || 0, obj.height || 0);
            }
            else if ('x' in obj) {
                this._set(obj.x || 0, obj.y || 0);
            }
            else {
                this._set(0, 0);
            }
        }
        return this;
    }
    // See Point#_set() for an explanation of _set():
    _set(width, height) {
        this.width = width;
        this.height = height;
        return this;
    }
    equals(size) {
        return (size === this ||
            size && ((this.width === size.width &&
                this.height === size.height) || (Array.isArray(size) &&
                this.width === size[0] &&
                this.height === size[1])) ||
            false);
    }
    /**
     * Returns a copy of the size.
     */
    clone() {
        return new Size(this.width, this.height);
    }
    /**
     * @return a string representation of the size
     */
    toString() {
        const { instance } = Formatter;
        return `{ width: ${instance.number(this.width)}, height: ${instance.number(this.height)} }`;
    }
    _serialize(options) {
        const { formatter } = options;
        // See Point#_serialize()
        return [formatter.number(this.width), formatter.number(this.height)];
    }
    /**
     * The size's dimensions as an array, `[width, height]`, as
     * {@link Matrix#values} gives those of a matrix.
     */
    get values() {
        return [this.width, this.height];
    }
    add(size, height) {
        const other = Size.coerce(size, height);
        return new Size(this.width + other.width, this.height + other.height);
    }
    subtract(size, height) {
        const other = Size.coerce(size, height);
        return new Size(this.width - other.width, this.height - other.height);
    }
    multiply(size, height) {
        const other = Size.coerce(size, height);
        return new Size(this.width * other.width, this.height * other.height);
    }
    divide(size, height) {
        const other = Size.coerce(size, height);
        return new Size(this.width / other.width, this.height / other.height);
    }
    modulo(size, height) {
        const other = Size.coerce(size, height);
        return new Size(this.width % other.width, this.height % other.height);
    }
    /**
     * Returns a new size with both dimensions negated.
     * PaperScript uses it for the unary minus operator.
     * The object itself is not modified!
     *
     * @return the negation of the size as a new size
     *
     * @example
     * var size = new Size(12, -6);
     * var result = -size; // PaperScript
     * var result = size.negate(); // JavaScript
     * console.log(result); // {width: -12, height: 6}
     */
    negate() {
        return new Size(-this.width, -this.height);
    }
    /**
     * {@grouptitle Tests}
     * Checks if this size has both the width and height set to 0, within a
     * tolerance of 1e-12, unlike {@link #equals(size)}, which compares
     * exactly.
     *
     * @return {@true if both width and height are 0, within the tolerance}
     */
    isZero() {
        return isZero(this.width) && isZero(this.height);
    }
    /**
     * Checks if the width or the height of the size are NaN.
     *
     * @return {@true if the width or height of the size are NaN}
     */
    isNaN() {
        return isNaN(this.width) || isNaN(this.height);
    }
    /**
     * Returns the passed size if it is one already, or else a new size created
     * from the passed values, as {@link Size()} reads them. A number makes a
     * size only together with its height.
     *
     * @param size
     * @param height
     */
    static from(size, height) {
        if (size instanceof Size) {
            return size;
        }
        else if (typeof size === 'number' && typeof height !== 'number') {
            throw new TypeError(`Invalid size: ${size}. Pass [width, height].`);
        }
        else {
            return new Size(size, height);
        }
    }
    /**
     * Returns the passed size if it is one already, or else a new size created
     * from the passed values, where a single number stands for both dimensions,
     * as in `size.multiply(2)` and in radii.
     *
     * @param size
     * @param height
     */
    static coerce(size, height) {
        return typeof size === 'number' && height === undefined
            ? new Size(size, size)
            : Size.from(size, height);
    }
    /**
     * Returns a new size object with the smallest {@link #width} and
     * {@link #height} of the supplied sizes.
     *
     * @param size1
     * @param size2
     * @return the newly created size object
     *
     * @example
     * var size1 = new Size(10, 100);
     * var size2 = new Size(200, 5);
     * var minSize = Size.min(size1, size2);
     * console.log(minSize); // {width: 10, height: 5}
     *
     * @example
     * // Find the minimum of multiple sizes:
     * var size1 = new Size(60, 100);
     * var size2 = new Size(200, 5);
     * var size3 = new Size(250, 35);
     * [size1, size2, size3].reduce(Size.min) // {width: 60, height: 5}
     */
    static min(size1, size2) {
        const first = Size.from(size1);
        const second = Size.from(size2);
        return new Size(Math.min(first.width, second.width), Math.min(first.height, second.height));
    }
    /**
     * Returns a new size object with the largest {@link #width} and
     * {@link #height} of the supplied sizes.
     *
     * @param size1
     * @param size2
     * @return the newly created size object
     *
     * @example
     * var size1 = new Size(10, 100);
     * var size2 = new Size(200, 5);
     * var maxSize = Size.max(size1, size2);
     * console.log(maxSize); // {width: 200, height: 100}
     *
     * @example
     * // Find the maximum of multiple sizes:
     * var size1 = new Size(60, 100);
     * var size2 = new Size(200, 5);
     * var size3 = new Size(250, 35);
     * [size1, size2, size3].reduce(Size.max) // {width: 250, height: 100}
     */
    static max(size1, size2) {
        const first = Size.from(size1);
        const second = Size.from(size2);
        return new Size(Math.max(first.width, second.width), Math.max(first.height, second.height));
    }
    /**
     * Returns a size object with random {@link #width} and {@link #height}
     * values between `0` and `1`.
     *
     * @return the newly created size object
     *
     * @example
     * var maxSize = new Size(100, 100);
     * var randomSize = Size.random();
     * var size = maxSize * randomSize;
     */
    static random() {
        return new Size(Math.random(), Math.random());
    }
    /**
     * {@grouptitle Math Functions}
     *
     * Returns a new size with rounded {@link #width} and {@link #height}
     * values. The object itself is not modified!
     *
     *
     * @example
     * var size = new Size(10.2, 10.9);
     * var roundSize = size.round();
     * console.log(roundSize); // {x: 10, y: 11}
     */
    round() {
        return new Size(Math.round(this.width), Math.round(this.height));
    }
    /**
     * Returns a new size with the nearest greater non-fractional values to the
     * specified {@link #width} and {@link #height} values. The object itself is
     * not modified!
     *
     *
     * @example
     * var size = new Size(10.2, 10.9);
     * var ceilSize = size.ceil();
     * console.log(ceilSize); // {x: 11, y: 11}
     */
    ceil() {
        return new Size(Math.ceil(this.width), Math.ceil(this.height));
    }
    /**
     * Returns a new size with the nearest smaller non-fractional values to the
     * specified {@link #width} and {@link #height} values. The object itself is
     * not modified!
     *
     *
     * @example
     * var size = new Size(10.2, 10.9);
     * var floorSize = size.floor();
     * console.log(floorSize); // {x: 10, y: 10}
     */
    floor() {
        return new Size(Math.floor(this.width), Math.floor(this.height));
    }
    /**
     * Returns a new size with the absolute values of the specified
     * {@link #width} and {@link #height} values. The object itself is not
     * modified!
     *
     *
     * @example
     * var size = new Size(-5, 10);
     * var absSize = size.abs();
     * console.log(absSize); // {x: 5, y: 10}
     */
    abs() {
        return new Size(Math.abs(this.width), Math.abs(this.height));
    }
    static {
        registerClasses({ Size: this });
    }
}
/**
 * An internal version of Size that notifies its owner of each change
 * through setting itself again on the property that produced it.
 *
 * @private
 * @internal
 */
export class LinkedSize extends Size {
    #width;
    #height;
    // The property takes sizes, and holds numbers too for Shape#radius:
    #owner;
    #key;
    constructor(width, height, owner, key) {
        super();
        this.#width = width;
        this.#height = height;
        this.#owner = owner;
        this.#key = key;
    }
    // See Point#_set() for an explanation of _set():
    _set(width, height) {
        // Size's constructor calls this before the private fields exist:
        if (#width in this) {
            this.#width = width;
            this.#height = height;
            this.#owner[this.#key] = this;
        }
        return this;
    }
    // @ts-expect-error: Size declares width as a field, LinkedSize reads #width
    get width() {
        return this.#width;
    }
    set width(width) {
        this.#width = width;
        this.#owner[this.#key] = this;
    }
    // @ts-expect-error: See width
    get height() {
        return this.#height;
    }
    set height(height) {
        this.#height = height;
        this.#owner[this.#key] = this;
    }
}
