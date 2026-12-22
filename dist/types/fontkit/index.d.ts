import type { Font, GlyphRun } from 'fontkit/core';
import type { Direction, FontStyle, Style } from '../style/Style.ts';
import type { BuiltPath } from '../values/svg.ts';
/**
 * The weight and style of a font that {@link fonts.add()} adds, as
 * {@link Style#fontWeight} and {@link Style#fontStyle} take them.
 */
export type FontOptions = {
    weight?: string | number;
    style?: FontStyle;
};
/**
 * A font that fontkit shapes, with the runs it shaped and the outlines of its
 * glyphs kept, in the units of its em, so that text of any size and at any
 * zoom shapes and outlines each only once.
 *
 * @private
 */
export declare class Typeface {
    #private;
    readonly font: Font;
    readonly weight: number;
    readonly style: FontStyle;
    constructor(font: Font, weight: number, style: FontStyle);
    getMetrics(size: number): {
        ascent: number;
        descent: number;
    };
    canShape(text: string, direction: Direction): boolean;
    getRun(text: string, direction: Direction): GlyphRun;
    getOutline(id: number): BuiltPath[];
}
/**
 * The fonts that fontkit shapes.
 */
export declare const fonts: {
    /**
     * Adds the font to the family, for the text that sets its
     * {@link Style#fontFamily} to it, and to the browser's fonts, so that
     * canvas and SVG draw the same letters. Text that is set in the family
     * already is laid out again.
     *
     * @param family the name of the family
     * @param source the URL of the font file, or its bytes: OpenType, TrueType
     *     or WOFF, see the formats above
     * @param options the font's `weight` and `style` in its family, `'normal'`
     *     by default
     */
    add(family: string, source: string | ArrayBuffer | Uint8Array<ArrayBuffer>, options?: FontOptions): Promise<void>;
};
declare function findTypeface(style: Style): Typeface | null;
/**
 * The fontkit text setting, for `use(fontkit)` with `paper/core`, see the
 * `use()` function there.
 */
export declare const fontkit: {
    feature: {
        name: "fontkit";
        findTypeface: typeof findTypeface;
    };
};
export {};
