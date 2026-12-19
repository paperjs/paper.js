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
const { round } = Math;
/**
 * @private
 */
export class Formatter {
    precision;
    multiplier;
    /**
     * @param precision the amount of fractional digits
     */
    constructor(precision = 5) {
        this.precision = precision;
        this.multiplier = 10 ** precision;
    }
    /**
     * Rounds numbers to a precision of up to the amount of fractional digits,
     * for rendering them as strings.
     *
     * @param value the number to be converted to a string
     */
    number(value) {
        // It would be nice to use Number#toFixed() instead, but it pads with 0,
        // unnecessarily consuming space.
        // If precision is >= 16, don't do anything at all, since that appears
        // to be the limit of the precision (it actually varies).
        return this.precision < 16
            ? round(value * this.multiplier) / this.multiplier
            : value;
    }
    pair(value1, value2, separator = ',') {
        return this.number(value1) + separator + this.number(value2);
    }
    point(point, separator) {
        return this.pair(point.x, point.y, separator);
    }
    size(size, separator) {
        return this.pair(size.width, size.height, separator);
    }
    rectangle(rectangle, separator = ',') {
        return (this.point(rectangle, separator) +
            separator +
            this.size(rectangle, separator));
    }
    static instance = new Formatter();
}
