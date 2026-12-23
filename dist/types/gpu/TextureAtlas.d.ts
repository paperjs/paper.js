import { Matrix, Rectangle } from '../internal.ts';
import type { Item } from '../item/Item.ts';
import type { Color } from '../style/Color.ts';
import type { TextItem } from '../text/TextItem.ts';
export interface AtlasRegion {
    u0: number;
    v0: number;
    uSpan: number;
    vSpan: number;
}
export interface AtlasPackInput {
    source: CanvasImageSource;
    srcW: number;
    srcH: number;
    repeat: boolean;
}
export interface RasterizedBitmap {
    canvas: HTMLCanvasElement | OffscreenCanvas;
    bounds: Rectangle;
    pixelW: number;
    pixelH: number;
}
/**
 * One-shot shelf-packed 2D texture atlas backed by a single canvas for WebGPU.
 * Packs Raster items, TextItem bitmaps, PatternDefinition tiles, and blurred
 * drop shadows tallest-first at full resolution, downscaling proportionally
 * only when the combined tiles exceed `maxDim x maxDim`.
 */
export declare class TextureAtlas {
    #private;
    canvas: HTMLCanvasElement | OffscreenCanvas | null;
    width: number;
    height: number;
    dirty: boolean;
    get maxDimension(): number;
    setMaxDimension(maxTexDim: number): void;
    dispose(): void;
    /**
     * Packs all input tiles in one pass with a 1-pixel border (clamped or
     * wrapped for repeating patterns) so bilinear filtering never bleeds across
     * neighbouring tiles.
     */
    packAll(items: readonly AtlasPackInput[]): (AtlasRegion | null)[];
    /**
     * Normalizes pixel-space regions into [0..1] UVs once final atlas dimensions
     * are known.
     */
    normalizeRegion(r: AtlasRegion): [number, number, number, number];
}
/**
 * Renders a {@link TextItem} onto a tight canvas at `scale` via `item._draw()`
 * with `dontShadow: true` so the GPU shader applies opacity, blend mode, and
 * shadows without mutating any item properties, and `skipOutlined: true` as
 * the letters with known outlines are drawn as paths, see
 * TextItem#_getOutlines().
 */
export declare function rasterizeTextItem(item: TextItem, rect: Rectangle, scale: number): RasterizedBitmap | null;
/**
 * Renders an item's blurred drop shadow onto a tight canvas via `item._draw()`
 * with `dontShadow: true` and core's `setShadow()`, returning the shadow bitmap
 * and its world-space rectangle without mutating the item. The shadow is drawn
 * in black, as the shader gives it its color.
 */
export declare function rasterizeShadowBitmap(item: Item, worldMatrix: Matrix, blur: number, offsetX: number, offsetY: number, scale: number): RasterizedBitmap | null;
/**
 * Returns whether all that is drawn in the bitmap has the given color, leaving
 * out faint pixels, whose colors aren't exact.
 */
export declare function hasSingleColor({ canvas, pixelW, pixelH }: RasterizedBitmap, color: Color): boolean;
