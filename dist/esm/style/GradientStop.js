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
import { Base, Color, registerClasses, serialize } from "../internal.js";
/**
 * The GradientStop object.
 */
export class GradientStop extends Base {
    static {
        registerClasses({ GradientStop: this });
    }
    #color;
    // null or undefined where the gradient spreads its stops evenly:
    #offset;
    _owner;
    constructor(stop, offset) {
        super();
        const [color, value] = typeof stop !== 'object' || offset !== undefined
            ? [stop, offset] // (color, offset)
            : Array.isArray(stop) && typeof stop[0] !== 'number'
                ? stop // [color, offset], as arrays of numbers are colors
                : 'color' in stop || 'offset' in stop
                    ? [stop.color, stop.offset] // { color, offset }
                    : [stop];
        this.color = color ?? 'black';
        this.offset = value;
    }
    /**
     * @return a copy of the gradient-stop
     */
    clone() {
        return new GradientStop(this.#color.clone(), this.#offset);
    }
    _serialize(options, dictionary) {
        const color = this.#color;
        const offset = this.#offset;
        return serialize(offset == null ? [color] : [color, offset], options, true, dictionary);
    }
    _changed() {
        // Notify the gradient that uses this stop about the change, so it can
        // notify its gradient colors, which in turn will notify the items they
        // are used in:
        this._owner?._changed();
    }
    /**
     * The ramp-point of the gradient stop as a value between `0` and `1`, or
     * `null` or `undefined` where the gradient spreads its stops evenly.
     *
     * @example {@paperscript height=300}
     * // Animating a gradient's ramp points:
     *
     * // Create a circle shaped path at the center of the view,
     * // using 40% of the height of the view as its radius
     * // and fill it with a radial gradient color:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: view.bounds.height * 0.4
     * });
     *
     * path.fillColor = {
     *     gradient: {
     *         stops: [['yellow', 0.05], ['red', 0.2], ['black', 1]],
     *         radial: true
     *     },
     *     origin: path.position,
     *     destination: path.bounds.rightCenter
     * };
     *
     * var gradient = path.fillColor.gradient;
     *
     * // This function is called each frame of the animation:
     * function onFrame(event) {
     *     var blackStop = gradient.stops[2];
     *     // Animate the offset between 0.7 and 0.9:
     *     blackStop.offset = Math.sin(event.time * 5) * 0.1 + 0.8;
     *
     *     // Animate the offset between 0.2 and 0.4
     *     var redStop = gradient.stops[1];
     *     redStop.offset = Math.sin(event.time * 3) * 0.1 + 0.3;
     * }
     */
    get offset() {
        return this.#offset;
    }
    set offset(offset) {
        this.#offset = offset;
        this._changed();
    }
    /**
     * The color of the gradient stop.
     *
     * @example {@paperscript height=300}
     * // Animating a gradient's ramp points:
     *
     * // Create a circle shaped path at the center of the view,
     * // using 40% of the height of the view as its radius
     * // and fill it with a radial gradient color:
     * var path = Path.circle({
     *     center: view.center,
     *     radius: view.bounds.height * 0.4
     * });
     *
     * path.fillColor = {
     *     gradient: {
     *         stops: [['yellow', 0.05], ['red', 0.2], ['black', 1]],
     *         radial: true
     *     },
     *     origin: path.position,
     *     destination: path.bounds.rightCenter
     * };
     *
     * var redStop = path.fillColor.gradient.stops[1];
     * var blackStop = path.fillColor.gradient.stops[2];
     *
     * // This function is called each frame of the animation:
     * function onFrame(event) {
     *     // Animate the offset between 0.7 and 0.9:
     *     blackStop.offset = Math.sin(event.time * 5) * 0.1 + 0.8;
     *
     *     // Animate the offset between 0.2 and 0.4
     *     redStop.offset = Math.sin(event.time * 3) * 0.1 + 0.3;
     * }
     */
    get color() {
        return this.#color;
    }
    set color(color) {
        // Clear old color owner before setting new one:
        if (this.#color) {
            Color._setOwner(this.#color, null);
        }
        this.#color = Color._setOwner(Color.from(color), this, 'color');
        this._changed();
    }
    /**
     * Checks whether the gradient stop is equal to the supplied one.
     *
     * @param stop the gradient stop to compare with
     * @return {@true if they are equal}
     */
    equals(stop) {
        return (stop === this || (stop instanceof GradientStop &&
            this.#color.equals(stop.#color) &&
            // Both null and undefined mean an automatic offset:
            (this.#offset ?? null) === (stop.#offset ?? null)));
    }
}
