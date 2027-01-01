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
import { Base, ColorUsers, GradientStop, SwatchDefinition, getUid, isPlainObject, registerClasses, serialize } from "../internal.js";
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
export class Gradient extends Base {
    static {
        registerClasses({ Gradient: this });
        // JSON refers to gradients, see #_serialize():
        this.prototype._compactSerialize = true;
    }
    _id;
    #stops;
    #radial;
    // The gradient colors and swatches that use this gradient:
    #users = new ColorUsers();
    constructor(stops, radial) {
        super();
        // Use UID here since Gradients are exported through dictionary.add().
        this._id = getUid();
        const props = isPlainObject(stops) ? stops : { stops, radial };
        this.stops = props.stops ?? ['white', 'black'];
        this.radial = !!props.radial;
    }
    /**
     * Sets the properties of the passed object literal on the gradient.
     *
     * @param props an object describing the properties to set
     */
    set(props) {
        Object.assign(this, props);
        return this;
    }
    _serialize(options, dictionary) {
        return dictionary.add(this, () => serialize([this.#stops, this.#radial], options, true, dictionary));
    }
    _changed() {
        // Notify the gradient colors, so they can notify the items they belong to.
        // Colors that refer to a swatch with the gradient hear of it from the
        // swatch, see SwatchDefinition#_changed():
        for (const user of this.#users) {
            if (user instanceof SwatchDefinition) {
                user._changed();
            }
            else if (user.swatch?.gradient !== this) {
                user._sourceChanged();
            }
        }
    }
    // Called by Color#gradient's setter and SwatchDefinition#gradient's, to pass
    // on _changed() notifications:
    _addUser(user) {
        this.#users.add(user);
    }
    _removeUser(user) {
        this.#users.delete(user);
    }
    /**
     * @return a copy of the gradient
     */
    clone() {
        return new Gradient(this.#stops.map(stop => stop.clone()), this.#radial);
    }
    /**
     * The gradient stops on the gradient ramp.
     */
    get stops() {
        return this.#stops;
    }
    set stops(stops) {
        if (stops.length < 2) {
            throw new Error('Unable to create a gradient with fewer than two stops.');
        }
        // If this gradient already contains stops, first remove their owner.
        if (this.#stops) {
            for (const stop of this.#stops) {
                stop._owner = undefined;
            }
        }
        // Copy the passed stops, and assign this gradient as their owner:
        this.#stops = stops.map(stop => {
            const copy = stop instanceof GradientStop
                ? stop.clone()
                : new GradientStop(stop);
            copy._owner = this;
            return copy;
        });
        this._changed();
    }
    /**
     * Specifies whether the gradient is radial or linear.
     */
    get radial() {
        return this.#radial;
    }
    set radial(radial) {
        this.#radial = !!radial;
        this._changed();
    }
    /**
     * Checks whether the gradient is equal to the supplied gradient.
     *
     * @param gradient the gradient to compare with
     * @return {@true if they are equal}
     */
    equals(gradient) {
        return (gradient === this || (gradient instanceof Gradient &&
            this.#radial === gradient.#radial &&
            this.#stops.length === gradient.#stops.length &&
            this.#stops.every((stop, index) => stop.equals(gradient.#stops[index]))));
    }
    /**
     * Returns the passed gradient if it is one already, or else a new gradient
     * created from the passed values, as {@link Gradient()} reads them.
     *
     * @param gradient the gradient, or the values describing one
     */
    static from(gradient) {
        return gradient instanceof Gradient ? gradient : new Gradient(gradient);
    }
}
