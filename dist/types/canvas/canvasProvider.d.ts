type Canvas = HTMLCanvasElement | OffscreenCanvas;
type Size = {
    width: number;
    height: number;
};
type Options = CanvasRenderingContext2DSettings & {
    minimum?: boolean;
};
export declare const canvases: Canvas[];
/**
 * Returns a canvas of the given size, reusing one that was released if there
 * is one, or null in workers without OffscreenCanvas.
 *
 * @private
 * @option [options.minimum=false] {Boolean} reuse a released canvas that is at
 *     least as large, without resizing it, since resizing reallocates its
 *     pixels
 */
export declare function getCanvas({ width, height }: Size, options?: Options): Canvas | null;
/**
 * Returns the 2D context of a canvas of the given size, see getCanvas().
 *
 * @private
 */
export declare function getContext(size: Size, options?: Options): CanvasRenderingContext2D | null;
/**
 * Releases a canvas, or the canvas of a context, for getCanvas() to reuse.
 *
 * @private
 */
export declare function releaseCanvas(canvasOrContext: Canvas | CanvasRenderingContext2D | null): void;
export {};
