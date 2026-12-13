import { Rectangle } from '../internal.ts';
import type { Point } from '../basic/Point.ts';
import type { Size } from '../basic/Size.ts';
declare const blendModes: readonly ["normal", "multiply", "screen", "overlay", "soft-light", "hard-light", "color-dodge", "color-burn", "darken", "lighten", "difference", "exclusion", "hue", "saturation", "luminosity", "color", "add", "subtract", "average", "pin-light", "negation", "source-over", "source-in", "source-out", "source-atop", "destination-over", "destination-in", "destination-out", "destination-atop", "lighter", "darker", "copy", "xor"];
export type BlendMode = (typeof blendModes)[number];
/**
 * The blend modes by name, `true` for those that canvas supports natively.
 * Canvas supports its composite modes and the CSS blend modes, and draws modes
 * it doesn't support as 'normal', so only our own modes are emulated.
 *
 * @private
 */
export declare const nativeBlendModes: Record<BlendMode, boolean>;
/**
 * Composites the part of the source canvas that size covers, from its origin,
 * onto the destination at the offset, with the blend mode and alpha.
 *
 * @private
 */
export declare function blend(mode: BlendMode, srcContext: CanvasRenderingContext2D, dstContext: CanvasRenderingContext2D, alpha: number, offset: Point, size: Size, clips?: Rectangle[], origin?: {
    x: number;
    y: number;
}): void;
export {};
