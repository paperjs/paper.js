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
import { Emitter, cloneValue, defineEvents, registerClasses } from "../internal.js";
const { PI, cos, sin, sqrt } = Math;
/**
 * Allows tweening `Object` properties between two states for a given
 * duration. To tween properties on Paper.js {@link Item} instances,
 * {@link Item#tween(from, to, options)} can be used, which returns created
 * tween instance.
 *
 * @see Item#tween(from, to, options)
 * @see Item#tween(to, options)
 * @see Item#tween(options)
 * @see Item#tweenTo(to, options)
 * @see Item#tweenFrom(from, options)
 */
export class Tween extends Emitter {
    static easings = {
        // no easing, no acceleration
        linear(t) {
            return t;
        },
        // accelerating from zero velocity
        easeInQuad(t) {
            return t * t;
        },
        // decelerating to zero velocity
        easeOutQuad(t) {
            return t * (2 - t);
        },
        // acceleration until halfway, then deceleration
        easeInOutQuad(t) {
            return t < 0.5
                ? 2 * t * t
                : -1 + 2 * (2 - t) * t;
        },
        // accelerating from zero velocity
        easeInCubic(t) {
            return t * t * t;
        },
        // decelerating to zero velocity
        easeOutCubic(t) {
            return --t * t * t + 1;
        },
        // acceleration until halfway, then deceleration
        easeInOutCubic(t) {
            return t < 0.5
                ? 4 * t * t * t
                : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1;
        },
        // accelerating from zero velocity
        easeInQuart(t) {
            return t * t * t * t;
        },
        // decelerating to zero velocity
        easeOutQuart(t) {
            return 1 - --t * t * t * t;
        },
        // acceleration until halfway, then deceleration
        easeInOutQuart(t) {
            return t < 0.5
                ? 8 * t * t * t * t
                : 1 - 8 * --t * t * t * t;
        },
        // accelerating from zero velocity
        easeInQuint(t) {
            return t * t * t * t * t;
        },
        // decelerating to zero velocity
        easeOutQuint(t) {
            return 1 + --t * t * t * t * t;
        },
        // acceleration until halfway, then deceleration
        easeInOutQuint(t) {
            return t < 0.5
                ? 16 * t * t * t * t * t
                : 1 + 16 * --t * t * t * t * t;
        },
        // accelerating from zero velocity
        easeInSine(t) {
            return 1 - cos(t * PI / 2);
        },
        // decelerating to zero velocity
        easeOutSine(t) {
            return sin(t * PI / 2);
        },
        // acceleration until halfway, then deceleration
        easeInOutSine(t) {
            return (1 - cos(t * PI)) / 2;
        },
        // accelerating from zero velocity
        easeInExpo(t) {
            return t === 0 ? 0 : 2 ** (10 * t - 10);
        },
        // decelerating to zero velocity
        easeOutExpo(t) {
            return t === 1 ? 1 : 1 - 2 ** (-10 * t);
        },
        // acceleration until halfway, then deceleration
        easeInOutExpo(t) {
            return t === 0 || t === 1
                ? t
                : t < 0.5
                    ? 2 ** (20 * t - 10) / 2
                    : 1 - 2 ** (10 - 20 * t) / 2;
        },
        // accelerating from zero velocity
        easeInCirc(t) {
            return 1 - sqrt(1 - t * t);
        },
        // decelerating to zero velocity
        easeOutCirc(t) {
            return sqrt(1 - --t * t);
        },
        // acceleration until halfway, then deceleration
        easeInOutCirc(t) {
            return t < 0.5
                ? (1 - sqrt(1 - 4 * t * t)) / 2
                : (1 + sqrt(1 - 4 * --t * t)) / 2;
        }
    };
    object;
    type;
    easing;
    duration;
    running = false;
    // The functions to call when the tween completes, see then():
    #callbacks = [];
    #completed = false;
    #startTime = null;
    #keys;
    #parsedKeys;
    #from;
    #to;
    /**
     * Creates a new tween.
     *
     * @param object the object to tween the properties on
     * @param from the state at the start of the tweening, or `null` for the
     *     current state
     * @param to the state at the end of the tweening, or `null` for the
     *     current state
     * @param duration the duration of the tweening
     * @param [easing='linear'] the type of the easing
     *     function or the easing function
     * @param [start=true] whether to start tweening automatically
     */
    constructor(object, from, to, duration, easing, start) {
        super();
        this.object = object;
        const isFunction = typeof easing === 'function';
        this.type = isFunction
            ? 'function'
            : typeof easing === 'string'
                ? easing
                : 'linear';
        this.easing = isFunction ? easing : Tween.easings[this.type];
        if (!this.easing) {
            throw new Error(`Unknown easing: '${easing}'.`);
        }
        this.duration = duration;
        const state = from ?? to;
        this.#keys = state ? Object.keys(state) : [];
        this.#parsedKeys = this.#parseKeys(this.#keys);
        this.#from = this.#getState(from);
        this.#to = this.#getState(to);
        if (start !== false) {
            this.start();
        }
    }
    /**
     * Calls the function when the tween completes, with the tweened object,
     * and returns a promise of its result, so tweens can be awaited and
     * chained. Unlike the callbacks of promises, the function is called right
     * in the frame that completes the tween, before it is drawn, so that the
     * next tween can follow without a gap.
     *
     * @param [callback] the function to call when the tween completes
     * @return a promise of the result of the function, or of the object
     *
     * @example {@paperscript}
     * // Tweens chaining:
     * var circle = Path.circle({
     *     center: view.center,
     *     radius: 40,
     *     fillColor: 'blue'
     * });
     * // Tween color from blue to red.
     * var tween = circle.tweenTo({ fillColor: 'red' }, 2000);
     * // When the first tween completes...
     * tween.then(function() {
     *     // ...tween color back to blue.
     *     circle.tweenTo({ fillColor: 'blue' }, 2000);
     * });
     */
    then(callback) {
        return new Promise((resolve, reject) => {
            const complete = (object) => {
                try {
                    resolve(callback ? callback(object) : object);
                }
                catch (error) {
                    reject(error);
                }
            };
            if (this.#completed) {
                complete(this.object);
            }
            else {
                this.#callbacks.push(complete);
            }
        });
    }
    /**
     * Starts tweening.
     *
     * @example {@paperscript}
     * // Manually start tweening.
     * var circle = Path.circle({
     *     center: view.center,
     *     radius: 40,
     *     fillColor: 'blue'
     * });
     * var tween = circle.tweenTo(
     *     { fillColor: 'red' },
     *     { duration: 2000, start: false }
     * );
     * tween.start();
     */
    start() {
        this.#startTime = null;
        this.#completed = false;
        this.running = true;
        if (this.duration) {
            this.#animate(true);
        }
        else {
            // Without a duration, the tween completes right away:
            this.update(1);
        }
        return this;
    }
    /**
     * Stops tweening.
     *
     * @example {@paperscript}
     * // Stop a tween before it completes.
     * var circle = Path.circle({
     *     center: view.center,
     *     radius: 40,
     *     fillColor: 'blue'
     * });
     * // Start tweening from blue to red for 2 seconds.
     * var tween = circle.tweenTo({ fillColor: 'red' }, 2000);
     * // After 1 second...
     * setTimeout(function(){
     *     // ...stop tweening.
     *     tween.stop();
     * }, 1000);
     */
    stop() {
        this.running = false;
        this.#animate(false);
        return this;
    }
    /**
     * Sets the tweened properties to their values at the progress, from 0 at
     * the start to 1 at the end, applying the easing, and emits the update
     * event. Progress at or beyond 1 completes the tween. Running tweens call
     * it on each frame; it does nothing on tweens that aren't running.
     *
     * @param progress the progress of the tween, from 0 to 1
     * @return this tween itself, so calls can be chained
     */
    update(progress) {
        if (this.running) {
            if (progress >= 1) {
                // Always finish the animation.
                progress = 1;
                this.stop();
                this.#completed = true;
            }
            const factor = this.easing(progress);
            const getValue = (value) => typeof value === 'function' ? value(factor, progress) : value;
            for (const key of this.#keys) {
                const from = getValue(this.#from[key]);
                const to = getValue(this.#to[key]);
                // Some paper objects have math functions (e.g.: Point,
                // Color) which can directly be used to do the tweening.
                const value = from && to && from.multiply && to.multiply
                    ? to.subtract(from).multiply(factor).add(from)
                    : (to - from) * factor + from;
                this.#setProperty(this.#parsedKeys[key], value);
            }
            if (this.responds('update')) {
                this.emit('update', { progress, factor });
            }
            if (this.#completed) {
                const callbacks = this.#callbacks;
                this.#callbacks = [];
                for (const callback of callbacks) {
                    callback(this.object);
                }
            }
        }
        return this;
    }
    // Running tweens on objects with frame events, such as items, update on
    // each of their frames:
    #animate(animate) {
        const object = this.object;
        if (this.duration && object.constructor.events?.frame) {
            object[animate ? 'on' : 'off']('frame', this.#handleFrame);
        }
    }
    #handleFrame = (event) => {
        const time = event.time * 1000;
        // The first frame starts the tween, also when its time is 0:
        this.#startTime ??= time;
        this.update((time - this.#startTime) / this.duration);
    };
    #getState(state) {
        const result = {};
        for (const key of this.#keys) {
            const path = this.#parsedKeys[key];
            const current = this.#getProperty(path);
            // Clone upfront so in-place setters (e.g. Matrix) don't mutate the
            // saved snapshot before we restore it.
            const saved = cloneValue(current);
            let value;
            if (state) {
                const resolved = this.#resolveValue(current, state[key]);
                // Temporarily set the resolved value, so we can retrieve the
                // value that the property coerces it to.
                this.#setProperty(path, resolved);
                // Clone the value if possible to prevent future changes.
                value = cloneValue(this.#getProperty(path));
                this.#setProperty(path, saved);
            }
            else {
                value = saved;
            }
            result[key] = value;
        }
        return result;
    }
    #resolveValue(current, value) {
        if (value) {
            if (Array.isArray(value) && value.length === 2) {
                const operator = value[0];
                return operator?.match?.(/^[+\-*/]=/)
                    ? this.#calculate(current, operator[0], value[1])
                    : value;
            }
            else if (typeof value === 'string') {
                const match = value.match(/^[+\-*/]=(.*)/);
                if (match) {
                    const parsed = JSON.parse(match[1].replace(/(['"])?([a-zA-Z0-9_]+)(['"])?:/g, '"$2": '));
                    return this.#calculate(current, value[0], parsed);
                }
            }
        }
        return value;
    }
    #calculate(left, operator, right) {
        // Use the math functions of objects that have them (e.g.: Point,
        // Color), and the operator itself for numbers.
        const name = {
            '+': 'add',
            '-': 'subtract',
            '*': 'multiply',
            '/': 'divide'
        }[operator];
        if (name && left?.[name]) {
            return left[name](right);
        }
        switch (operator) {
            case '+':
                return left + right;
            case '-':
                return left - right;
            case '*':
                return left * right;
            case '/':
                return left / right;
        }
    }
    #parseKeys(keys) {
        const parsed = {};
        for (const key of keys) {
            const path = key
                // Convert from JS property access notation to JSON pointer:
                .replace(/\.([^.]*)/g, '/$1')
                // Expand array property access notation ([])
                .replace(/\[['"]?([^'"\]]*)['"]?\]/g, '/$1');
            parsed[key] = path.split('/');
        }
        return parsed;
    }
    #getProperty(path, offset = 0) {
        let { object } = this;
        for (let i = 0, l = path.length - offset; i < l && object; i++) {
            object = object[path[i]];
        }
        return object;
    }
    #setProperty(path, value) {
        const destination = this.#getProperty(path, 1);
        if (destination) {
            destination[path.at(-1)] = value;
        }
    }
    static {
        registerClasses({ Tween: this });
        defineEvents(this, {
            onUpdate: {}
        });
    }
}
/**
 * The tweens of items, for `use(tween)` with `paper/core`, see the `use()`
 * function there.
 */
export const tween = {
    feature: {
        name: 'tween',
        Tween
    }
};
