import { Color, HitResult, Item, Matrix, PathItem, Point, Rectangle, Size } from '../internal.ts';
import type { Handler } from './Item.ts';
import type { ItemProps } from './props.ts';
import type { PointLike } from '../basic/Point.ts';
import type { SizeLike } from '../basic/Size.ts';
import type { RectangleLike } from '../basic/Rectangle.ts';
import type { ColorLike } from '../style/Color.ts';
import type { Project } from './Project.ts';
import type { DrawParam } from './draw.ts';
export type RasterSmoothing = 'low' | 'medium' | 'high' | 'off';
type Image = HTMLImageElement | HTMLCanvasElement;
/**
 * The Raster item represents an image in a Paper.js project.
 */
export declare class Raster extends Item {
    _smoothing: RasterSmoothing;
    _size: Size;
    _loaded: boolean;
    _image: HTMLImageElement | null;
    _canvas: HTMLCanvasElement | null;
    _context: CanvasRenderingContext2D | null;
    _crossOrigin: string;
    _link: string | null;
    /**
     * Creates a new raster item from the passed argument, and places it in the
     * active layer. `source` can either be a DOM Image, a Canvas, or a string
     * describing the URL to load the image from, or the ID of a DOM element to
     * get the image from (either a DOM Image or a Canvas).
     *
     * @param [source] the source of the raster
     * @param [position] the center position at which the raster item is
     *     placed
     *
     * @example {@paperscript height=300} // Creating a raster using a url
     * var url = 'http://assets.paperjs.org/images/marilyn.jpg';
     * var raster = new Raster(url);
     *
     * // If you create a Raster using a url, you can use the onLoad
     * // handler to do something once it is loaded:
     * raster.onLoad = function() {
     *     console.log('The image has loaded.');
     * };
     *
     * @example // Creating a raster using the id of a DOM Image:
     *
     * // Create a raster using the id of the image:
     * var raster = new Raster('art');
     *
     * @example // Creating a raster using a DOM Image:
     *
     * // Find the element using its id:
     * var imageElement = document.getElementById('art');
     *
     * // Create the raster:
     * var raster = new Raster(imageElement);
     */
    constructor(source?: Image | string, position?: PointLike);
    /**
     * Creates a new empty raster of the given size, and places it in the
     * active layer.
     *
     * @param size the size of the raster
     * @param [position] the center position at which the raster item is
     *     placed
     *
     * @example {@paperscript height=150}
     * // Creating an empty raster and fill it with random pixels:
     * var width = 100;
     * var height = 100;
     *
     * // Create an empty raster placed at view center.
     * var raster = new Raster(new Size(width, height), view.center);
     *
     * // For all of its pixels...
     * for (var i = 0; i < width; i++) {
     *     for (var j = 0; j < height; j++) {
     *         // ...set a random color.
     *         raster.setPixel(i, j, Color.random());
     *     }
     * }
     */
    constructor(size: SizeLike, position?: PointLike);
    /**
     * Creates a new raster from an object description, and places it in the
     * active layer.
     *
     * @param object an object containing properties to be set on the raster
     *
     * @example {@paperscript height=300}
     * var raster = new Raster({
     *     source: 'http://assets.paperjs.org/images/marilyn.jpg',
     *     position: view.center
     * });
     *
     * raster.scale(0.5);
     * raster.rotate(10);
     */
    constructor(object: ItemProps<Raster>);
    _initializeContent(project: Project): void;
    _equals(item: Item): boolean;
    copyContent(source: this): void;
    /**
     * The size of the raster in pixels.
     */
    get size(): Size;
    set size(value: SizeLike);
    /**
     * The width of the raster in pixels.
     */
    get width(): number;
    set width(width: number);
    /**
     * The height of the raster in pixels.
     */
    get height(): number;
    set height(height: number);
    /**
     * The loading state of the raster image.
     */
    get loaded(): boolean;
    /**
     * Returns a promise that resolves with the raster once its image has
     * loaded, at once if it has already or if the raster has no image to load,
     * and that rejects if the image fails to load.
     *
     * @return a promise of the raster with its image loaded
     *
     * @example
     * var raster = new Raster('http://assets.paperjs.org/images/marilyn.jpg');
     * raster.load().then(function() {
     *     console.log(raster.size);
     * });
     */
    load(): Promise<this>;
    /**
     * Creates a raster from the source and returns a promise that resolves
     * with it once its image has loaded, see {@link #load()}.
     *
     * @param source the source of the raster, see the constructor
     * @param [position] the center position at which the raster item is
     *     placed
     * @return a promise of the raster with its image loaded
     */
    static load(source: Image | string, position?: PointLike): Promise<Raster>;
    /**
     * The `file://` URL of the file that the raster's image is linked to, in
     * hosts that place images from files without embedding them in the
     * document, see {@link Project#host}, or `null` for embedded images.
     * Changing the pixels of a linked image throws until {@link #embed()}
     * embeds it. Its pixels are those that the host shows, also while the file
     * is missing. Moving, scaling and rotating it keeps the link, and so do
     * copying it and its JSON: hosts that can't link to files embed its
     * pixels. In the browser, images aren't linked unless their JSON is.
     */
    get linked(): string | null;
    /**
     * Embeds the raster's linked image in the document, which cuts its link to
     * the file for good, see {@link #linked}. Does nothing for images that
     * aren't linked.
     */
    embed(): void;
    _assertEmbedded(): void;
    isEmpty(): boolean;
    /**
     * The resolution of the raster at its current size, in PPI (pixels per
     * inch).
     */
    get resolution(): Size;
    /**
     * The image element of the raster, or `null` where a canvas holds its
     * pixels, see {@link #canvas} and {@link #element}.
     * Note that for consistency, an {@link #onLoad} event will be triggered on
     * the raster even if the image has already finished loading before, or if
     * we are setting the raster to a canvas.
     */
    get image(): HTMLImageElement | null;
    set image(image: Image);
    set(props: ItemProps<this>, exclude?: Record<string, boolean>): this;
    /**
     * Internal version of {@link #image} that does not trigger events. This is
     * used by #image, but also in other places where underlying canvases are
     * replaced, resized, etc.
     */
    _setImage(image: Image | null): void;
    /**
     * The Canvas object of the raster. If the raster was created from an image,
     * accessing its canvas causes the raster to try and create one and draw the
     * image into it. Depending on security policies, this might fail, in which
     * case `null` is returned instead.
     */
    get canvas(): HTMLCanvasElement | null;
    set canvas(canvas: HTMLCanvasElement);
    /**
     * The Canvas 2D drawing context of the raster.
     */
    get context(): CanvasRenderingContext2D;
    set context(context: CanvasRenderingContext2D);
    _getContext(): CanvasRenderingContext2D;
    _changePixels(): CanvasRenderingContext2D;
    /**
     * The source of the raster, which can be set using a string describing the
     * URL to load the image from, or a data url. Reading this property will
     * return the url of the source image or a data-url.
     * To set the raster to a DOM Image or a Canvas, use {@link #image} or
     * {@link #canvas} instead. The ID of a DOM Image or Canvas element is only
     * accepted by the constructor.
     * Note that for consistency, an {@link #onLoad} event will be triggered on
     * the raster even if the image has already finished loading before.
     *
     * @example {@paperscript}
     * var raster = new Raster();
     * raster.source = 'http://paperjs.org/about/paper-js.gif';
     * raster.position = view.center;
     *
     * @example {@paperscript}
     * var raster = new Raster({
     *     source: 'http://paperjs.org/about/paper-js.gif',
     *     position: view.center
     * });
     */
    get source(): string | null;
    set source(source: string);
    /**
     * The crossOrigin value to be used when loading the image resource, in
     * order to support CORS. Note that this needs to be set before setting the
     * {@link #source} property in order to always work (e.g. when the image is
     * cached in the browser).
     *
     * @example {@paperscript}
     * var raster = new Raster({
     *     crossOrigin: 'anonymous',
     *     source: 'http://assets.paperjs.org/images/marilyn.jpg',
     *     position: view.center
     * });
     *
     * console.log(view.element.toDataURL('image/png').substring(0, 32));
     */
    get crossOrigin(): string;
    set crossOrigin(crossOrigin: string);
    /**
     * Determines if the raster is drawn with pixel smoothing when scaled up or
     * down, and if so, at which quality its pixels are to be smoothed. The
     * settings of this property control both the `imageSmoothingEnabled` and
     * `imageSmoothingQuality` properties of the `CanvasRenderingContext2D`
     * interface.
     *
     * By default, smoothing is enabled at `'low'` quality. It can be set to
     * `'off'` to scale the raster's pixels by repeating the nearest neighboring
     * pixels, or to `'low'`, `'medium'` or `'high'` to control the various
     * degrees of available image smoothing quality.
     *
     * For backward compatibility, it can also be set to `false` (= `'off'`)
     * or `true` (= `'low'`).
     *
     * @default 'low'
     * @values 'low', 'medium', 'high', 'off'
     *
     * @example {@paperscript}
     * var raster = new Raster({
     *     source: 'http://assets.paperjs.org/images/marilyn.jpg',
     *     smoothing: 'off'
     * });
     * raster.scale(5);
     */
    get smoothing(): RasterSmoothing;
    set smoothing(smoothing: RasterSmoothing | boolean);
    /**
     * The image or canvas that holds the pixels of the raster, once they are
     * loaded, or `null` until then.
     */
    get element(): Image | null;
    /**
     * Extracts a part of the Raster's content as a sub image, and returns it as
     * a Canvas object.
     *
     * @param rect the boundaries of the sub image in pixel coordinates
     *
     * @return the sub image as a Canvas object
     */
    getSubCanvas(rect: RectangleLike): HTMLCanvasElement;
    /**
     * Extracts a part of the raster item's content as a new raster item, placed
     * in exactly the same place as the original content.
     *
     * @param rect the boundaries of the sub raster in pixel coordinates
     *
     * @return the sub raster as a newly created raster item
     */
    getSubRaster(rect: RectangleLike): Raster;
    /**
     * Returns a Base 64 encoded `data:` URL representation of the raster.
     * If the raster shows an image that was loaded from a `data:` URL, that
     * URL is returned unchanged. Otherwise, the arguments are passed on to
     * `HTMLCanvasElement#toDataURL()` of the raster's {@link #canvas}.
     * In web-workers, where the canvas is an `OffscreenCanvas`, this is not
     * supported, and neither are {@link #source} and exporting the raster to
     * JSON, which rely on it. Use the canvas' asynchronous `convertToBlob()`
     * there instead.
     *
     * @param [type='image/png'] the image format to encode
     * @param [quality] the image quality between `0` and `1`, for formats that
     *     use lossy compression, such as `'image/jpeg'`
     * @return the `data:` URL of the raster
     */
    toDataURL(type?: string, quality?: number): string | null;
    /**
     * Draws an image on the raster.
     *
     * @param image the image to draw
     * @param point the offset of the image as a point in pixel coordinates
     */
    drawImage(image: CanvasImageSource, point: PointLike): void;
    /**
     * Calculates the average color of the image within the given path,
     * rectangle or point. This can be used for creating raster image effects.
     * Areas smaller than a pixel also take in some of the pixels around them,
     * as the image is sampled smoothly.
     *
     * @param [object] the path, rectangle or point to get the average color
     *     of, or none for the whole raster
     * @return the average color contained in the area covered by the specified
     *     path, rectangle or point
     */
    getAverageColor(object?: PathItem | RectangleLike | PointLike): Color | null;
    /**
     * {@grouptitle Pixels}
     * Gets the color of a pixel in the raster.
     *
     * @param x the x offset of the pixel in pixel coordinates
     * @param y the y offset of the pixel in pixel coordinates
     * @return the color of the pixel
     */
    getPixel(x: number, y: number): Color;
    /**
     * Gets the color of a pixel in the raster.
     *
     * @param point the offset of the pixel as a point in pixel coordinates
     * @return the color of the pixel
     */
    getPixel(point: PointLike): Color;
    /**
     * Sets the color of the specified pixel to the specified color.
     *
     * @param x the x offset of the pixel in pixel coordinates
     * @param y the y offset of the pixel in pixel coordinates
     * @param color the color that the pixel will be set to
     */
    setPixel(x: number, y: number, color: ColorLike): void;
    /**
     * Sets the color of the pixel at the specified point to the specified
     * color.
     *
     * @param point the offset of the pixel as a point in pixel coordinates
     * @param color the color that the pixel will be set to
     */
    setPixel(point: PointLike, color: ColorLike): void;
    /**
     * Clears the pixels of the raster.
     */
    clear(): undefined;
    /**
     * {@grouptitle Image Data}
     *
     * Creates a new, blank image data object of the given size, to fill and
     * pass to {@link #putImageData(data, point)} or
     * {@link #setImageData(data)}.
     *
     * @param size the size of the image data in pixels
     * @return the new image data
     */
    createImageData(size: SizeLike): ImageData;
    /**
     * Returns the image data of the pixels within the specified rectangle, or
     * of the whole raster if no rectangle or an empty one is passed.
     *
     * @param [rect] the area of the raster to get the image data of, in pixel
     *     coordinates
     * @return the image data of the specified area
     */
    getImageData(rect?: RectangleLike): ImageData;
    /**
     * Draws the image data into the raster at the given offset.
     *
     * @param data the image data to draw
     * @param point the offset of the image data as a point in pixel
     *     coordinates
     */
    putImageData(data: ImageData, point: PointLike): void;
    /**
     * Replaces the raster's pixels with the image data, and resizes the raster
     * to the size of the data.
     *
     * @param data the image data to set
     */
    setImageData(data: ImageData): void;
    _getBounds(matrix: Matrix | null): Rectangle;
    _hitTestSelf(point: Point): HitResult | null;
    _drawGeometry(ctx: CanvasRenderingContext2D, matrix: Matrix | null): void;
    _draw(ctx: CanvasRenderingContext2D, param: DrawParam, viewMatrix: Matrix): void;
    _canComposite(): boolean;
}
export declare function rasterizeItem(item: Item, options?: {
    resolution?: number;
    raster?: Raster;
    insert?: boolean;
}): Raster;
/**
 * The rasterizing of items, for `use(raster)` with `paper/core`, see the
 * `use()` function there.
 */
export declare const raster: {
    feature: {
        name: "raster";
        rasterizeItem: typeof rasterizeItem;
    };
};
export interface Raster {
    /**
     * {@grouptitle Event Handlers}
     *
     * The event handler function to be called when the underlying image has
     * finished loading and is ready to be used. This is also triggered when
     * the image is already loaded, or when a canvas is used instead of an
     * image.
     *
     * @example
     * var url = 'http://assets.paperjs.org/images/marilyn.jpg';
     * var raster = new Raster(url);
     *
     * // If you create a Raster using a url, you can use the onLoad
     * // handler to do something once it is loaded:
     * raster.onLoad = function() {
     *     console.log('The image has finished loading.');
     * };
     *
     * // As with all events in paper.js, you can also use this notation instead
     * // to install multiple handlers:
     * raster.on('load', function() {
     *     console.log('Now the image is definitely ready.');
     * });
     */
    get onLoad(): Handler<this> | null;
    set onLoad(func: Handler<this> | null);
    /**
     * The event handler function to be called when there is an error loading
     * the underlying image.
     */
    get onError(): Handler<this> | null;
    set onError(func: Handler<this> | null);
}
export {};
