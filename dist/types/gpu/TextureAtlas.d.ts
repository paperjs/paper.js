import { Matrix, Rectangle } from '../internal.ts';
import type { Item } from '../item/Item.ts';
import type { Color } from '../style/Color.ts';
import type { Style } from '../style/Style.ts';
import type { TextItem } from '../text/TextItem.ts';
export interface AtlasRegion {
    u0: number;
    v0: number;
    uSpan: number;
    vSpan: number;
}
/** Text to be drawn straight into the atlas, or the part of it in `bounds`. */
export interface TextSource {
    item: TextItem;
    styles: readonly Style[];
    bounds: Rectangle;
}
export type AtlasSource = CanvasImageSource | TextSource;
export interface AtlasPackInput {
    source: AtlasSource;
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
 * Packs Raster items, TextItem drawings, PatternDefinition tiles, and blurred
 * drop shadows tallest-first at full resolution, downscaling proportionally
 * only when the combined tiles exceed `maxDim x maxDim`.
 */
export declare class TextureAtlas {
    #private;
    width: number;
    height: number;
    usedWidth: number;
    usedHeight: number;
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
    /** Draws all packed tiles onto one canvas. */
    draw(): HTMLCanvasElement | OffscreenCanvas;
    /**
     * Draws the packed tiles in the given rows onto a canvas of that size, as
     * Safari reads all of a canvas even if only a part of it is sent.
     */
    drawRows(top: number, height: number): HTMLCanvasElement | OffscreenCanvas;
    /**
     * Normalizes pixel-space regions into [0..1] UVs once final atlas dimensions
     * are known.
     */
    normalizeRegion(r: AtlasRegion): [number, number, number, number];
}
/**
 * Renders an item's blurred drop shadow onto a tight canvas via `item._draw()`
 * with `dontShadow: true` and core's `setShadow()`, returning the shadow bitmap
 * and its world-space rectangle without mutating the item. The shadow is drawn
 * in black, as the shader gives it its color.
 */
export declare function rasterizeShadowBitmap(item: Item, worldMatrix: Matrix, blur: number, offsetX: number, offsetY: number, scale: number, maxTexDim: number): RasterizedBitmap | null;
/**
 * Returns whether all that is drawn of the text has the given color, leaving
 * out faint pixels, whose colors aren't exact.
 */
export declare function hasSingleColor(source: TextSource, width: number, height: number, color: Color): boolean;
