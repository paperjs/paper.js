import { Base, Color } from '../internal.ts';
import type { ColorLike } from './Color.ts';
import type { Gradient } from './Gradient.ts';
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts';
/**
 * What a gradient stop can be passed as, where a function takes one.
 */
export type GradientStopLike = GradientStop | ColorLike | [ColorLike, number?] | {
    color?: ColorLike;
    offset?: number;
};
/**
 * The GradientStop object.
 */
export declare class GradientStop extends Base {
    _color: Color;
    _offset: number | null | undefined;
    _owner: Gradient | undefined;
    /**
     * Creates a GradientStop object.
     *
     * @param color the color of the stop, black by default
     * @param offset the position of the stop on the gradient ramp as a value
     *     between `0` and `1`; `null` or `undefined` for automatic assignment.
     */
    constructor(color?: ColorLike, offset?: number | null);
    /**
     * Creates a GradientStop object from any of the values that
     * {@link Gradient#stops} accepts: a color, an array of a color and an
     * offset, or an object with these properties.
     *
     * @param stop the value describing the gradient stop
     */
    constructor(stop: GradientStopLike);
    /**
     * @return a copy of the gradient-stop
     */
    clone(): GradientStop;
    _serialize(options: JSONOptions, dictionary: JSONDictionary): any;
    /**
     * Called by various setters whenever a value changes
     */
    _changed(): void;
    /**
     * The ramp-point of the gradient stop as a value between `0` and `1`.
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
    get offset(): number;
    set offset(offset: number | null | undefined);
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
    get color(): Color;
    set color(color: ColorLike);
    /**
     * Checks whether the gradient stop is equal to the supplied one.
     *
     * @param stop the gradient stop to compare with
     * @return {@true if they are equal}
     */
    equals(stop: GradientStop): boolean;
}
