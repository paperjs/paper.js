import type { Color } from './Color.ts';
import type { SwatchDefinition } from './SwatchDefinition.ts';
/**
 * The colors and swatches that use a gradient, swatch or pattern, to tell them
 * of its changes. It doesn't keep them, so those that nothing else refers to
 * can be freed, and with them the items that they belong to.
 */
export declare class ColorUsers<T extends Color | SwatchDefinition = Color> {
    #private;
    add(user: T): void;
    delete(user: T): void;
    [Symbol.iterator](): Generator<T>;
}
