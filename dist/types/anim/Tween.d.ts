import { Emitter } from '../internal.ts';
import type { EventHandler, EventType } from '../core/Emitter.ts';
type Easing = (t: number) => number;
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
export declare class Tween extends Emitter {
    #private;
    static easings: Record<string, Easing>;
    object: object;
    type: string;
    easing: Easing;
    duration: number;
    running: boolean;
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
    constructor(object: object, from: object | null, to: object | null, duration: number, easing?: string | Easing, start?: boolean);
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
    then<T = object>(callback?: ((object: object) => T | PromiseLike<T>) | null): Promise<T>;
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
    start(): this;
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
    stop(): this;
    /**
     * Sets the tweened properties to their values at the progress, from 0 at
     * the start to 1 at the end, applying the easing, and emits the update
     * event. Progress at or beyond 1 completes the tween. Running tweens call
     * it on each frame; it does nothing on tweens that aren't running.
     *
     * @param progress the progress of the tween, from 0 to 1
     * @return this tween itself, so calls can be chained
     */
    update(progress: number): this;
    _handleFrame(time: number): void;
}
/**
 * The tweens of items, for `use(tween)` with `paper/core`, see the `use()`
 * function there.
 */
export declare const tween: {
    feature: {
        name: "tween";
        Tween: typeof Tween;
    };
};
export interface Tween {
    /**
     * {@grouptitle Event Handlers}
     *
     * The function to be called when the tween is updated. It receives an
     * object as its sole argument, containing the current progress of the
     * tweening and the factor calculated by the easing function.
     *
     * @example {@paperscript}
     * // Display tween progression values:
     * var circle = Path.circle({
     *     center: view.center,
     *     radius: 40,
     *     fillColor: 'blue'
     * });
     * var tween = circle.tweenTo(
     *     { fillColor: 'red' },
     *     {
     *         duration: 2000,
     *         easing: 'easeInCubic'
     *     }
     * );
     * var progressText = new PointText(view.center + [60, -10]);
     * var factorText = new PointText(view.center + [60, 10]);
     *
     * // Install event using onUpdate() property:
     * tween.onUpdate = function(event) {
     *     progressText.content = 'progress: ' + event.progress.toFixed(2);
     * };
     *
     * // Install event using on('update') method:
     * tween.on('update', function(event) {
     *     factorText.content = 'factor: ' + event.factor.toFixed(2);
     * });
     */
    onUpdate: ((event: {
        progress: number;
        factor: number;
    }) => void) | null;
    on<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this;
    on(type: string, func: (...args: any[]) => void): this;
    once<K extends EventType<this>>(type: K, func: EventHandler<this, K>): this;
    once(type: string, func: (...args: any[]) => void): this;
}
export {};
