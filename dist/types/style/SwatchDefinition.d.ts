import { Color, Definition, Gradient } from '../internal.ts';
import type { ColorLike } from './Color.ts';
import type { GradientLike } from './Gradient.ts';
import type { Project } from '../item/Project.ts';
import type { JSONDictionary, JSONOptions } from '../core/serialization.ts';
/**
 * A swatch definition is a named color or gradient that colors refer to, see
 * {@link Color#swatch}. Changing the swatch's color or gradient changes all
 * the colors that refer to it, and with them the items that they fill and
 * stroke.
 *
 * @classexample {@paperscript}
 * // Two circles painted with the same swatch, which both change with it:
 * var ink = new SwatchDefinition({ color: 'red', name: 'Ink' });
 *
 * Path.circle({
 *     center: [80, 50],
 *     radius: 30,
 *     fillColor: { swatch: ink }
 * });
 * Path.circle({
 *     center: [180, 50],
 *     radius: 30,
 *     fillColor: { swatch: ink, tint: 0.5 }
 * });
 *
 * ink.color = 'blue';
 */
export declare class SwatchDefinition extends Definition {
    #private;
    /**
     * Creates a swatch definition.
     *
     * @param props the color or gradient of the swatch, and its name
     * @option [props.color] {Color} the color of a solid swatch
     * @option [props.gradient] {Gradient} the gradient of a gradient swatch
     * @option [props.name] {String} the name of the swatch
     */
    constructor(props?: {
        color?: ColorLike | null;
        gradient?: GradientLike | null;
        name?: string | null;
    });
    _serializeDefinition(options: JSONOptions, dictionary: JSONDictionary): [string];
    _getProps(): Record<string, unknown>;
    _changed(flags?: number): void;
    /**
     * Returns a copy of the swatch, which colors don't refer to.
     *
     * @return a copy of the swatch
     */
    clone(): SwatchDefinition;
    _unlink(): void;
    _addOwner(color: Color): void;
    _removeOwner(color: Color): void;
    _isReferable(): boolean;
    /**
     * The color of a solid swatch, or `null` for a gradient swatch. Setting it
     * makes the swatch a solid one.
     */
    get color(): Color | null;
    set color(color: ColorLike | null);
    /**
     * The gradient of a gradient swatch, or `null` for a solid swatch. Setting
     * it makes the swatch a gradient one. The colors that refer to it share it,
     * so changing its stops changes all of them.
     */
    get gradient(): Gradient | null;
    set gradient(gradient: GradientLike | null);
}
export interface SwatchDefinition {
    /**
     * The project that this swatch belongs to.
     *
     * @readonly
     */
    readonly project: Project;
    /**
     * The name of the swatch.
     */
    get name(): string | null;
    set name(name: string | null);
}
