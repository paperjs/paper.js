import { Base, GradientStop } from '../internal.ts';
import type { GradientStopLike } from './GradientStop.ts';
import type { Color } from './Color.ts';
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts';
/**
 * What a gradient can be passed as, where a function takes one.
 */
export type GradientLike = Gradient | GradientStopLike[] | {
    stops?: GradientStopLike[];
    radial?: boolean;
};
/**
 * The Gradient object.
 *
 * @classexample {@paperscript height=300}
 * // Applying a linear gradient color containing evenly distributed
 * // color stops:
 *
 * // Define two points which we will be using to construct
 * // the path and to position the gradient color:
 * var topLeft = view.center - [80, 80];
 * var bottomRight = view.center + [80, 80];
 *
 * // Create a rectangle shaped path between
 * // the topLeft and bottomRight points:
 * var path = Path.rectangle({
 *     topLeft: topLeft,
 *     bottomRight: bottomRight,
 *     // Fill the path with a gradient of three color stops
 *     // that runs between the two points we defined earlier:
 *     fillColor: {
 *         gradient: {
 *             stops: ['yellow', 'red', 'blue']
 *         },
 *         origin: topLeft,
 *         destination: bottomRight
 *     }
 * });
 *
 * @classexample {@paperscript height=300}
 * // Create a circle shaped path at the center of the view,
 * // using 40% of the height of the view as its radius
 * // and fill it with a radial gradient color:
 * var path = Path.circle({
 *     center: view.center,
 *     radius: view.bounds.height * 0.4
 * });
 *
 * // Fill the path with a radial gradient color with three stops:
 * // yellow from 0% to 5%, mix between red from 5% to 20%,
 * // mix between red and black from 20% to 100%:
 * path.fillColor = {
 *     gradient: {
 *         stops: [['yellow', 0.05], ['red', 0.2], ['black', 1]],
 *         radial: true
 *     },
 *     origin: path.position,
 *     destination: path.bounds.rightCenter
 * };
 */
export declare class Gradient extends Base {
    #private;
    _id: number;
    _stops: GradientStop[];
    _radial: boolean;
    /**
     * Creates a Gradient object from the given stops, white to black if there
     * are none.
     *
     * @param stops the gradient stops, as gradient stops or any of the values
     *     that {@link GradientStop()} takes
     * @param radial whether the gradient is radial or linear
     */
    constructor(stops?: GradientStopLike[], radial?: boolean);
    /**
     * Creates a Gradient object using the properties in the given object.
     *
     * @param object the object describing the gradient's properties
     */
    constructor(object: Exclude<GradientLike, Gradient | GradientStopLike[]>);
    constructor(gradient: Exclude<GradientLike, Gradient>);
    /**
     * Sets the properties of the passed object literal on the gradient.
     *
     * @param props an object describing the properties to set
     */
    set(props: Exclude<GradientLike, Gradient | GradientStopLike[]>): this;
    _serialize(options: JSONOptions, dictionary: JSONDictionary): [string];
    /**
     * Called by various setters whenever a gradient value changes
     */
    _changed(): void;
    /**
     * Called by Color#gradient's setter.
     * This is required to pass on _changed() notifications to the owners.
     */
    _addOwner(color: Color): void;
    /**
     * Called by Color whenever this gradient stops being used.
     */
    _removeOwner(color: Color): void;
    /**
     * @return a copy of the gradient
     */
    clone(): Gradient;
    /**
     * The gradient stops on the gradient ramp.
     */
    get stops(): GradientStop[];
    set stops(stops: GradientStopLike[]);
    /**
     * Specifies whether the gradient is radial or linear.
     */
    get radial(): boolean;
    set radial(radial: boolean);
    /**
     * Checks whether the gradient is equal to the supplied gradient.
     *
     * @param gradient the gradient to compare with
     * @return {@true if they are equal}
     */
    equals(gradient: Gradient): boolean;
    /**
     * Returns the passed gradient if it is one already, or else a new gradient
     * created from the passed values, as {@link Gradient()} reads them.
     *
     * @param gradient the gradient, or the values describing one
     */
    static from(gradient: GradientLike): Gradient;
}
