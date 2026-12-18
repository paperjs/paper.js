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

import {
  Change,
  Color,
  Event,
  HitResult,
  Item,
  LinkedSize,
  Matrix,
  PathItem,
  Point,
  Rectangle,
  Size,
  addEvents,
  createDrawState,
  drawItem,
  drawRectangle,
  getAverageColor,
  getCanvas,
  getContext,
  getDocument,
  getScope,
  isPlainObject,
  registerClasses,
  releaseCanvas,
  setShadow
} from '../internal.ts'
import type { Handler } from './Item.ts'
import type { ItemProps } from './props.ts'
import type { PointLike } from '../basic/Point.ts'
import type { SizeLike } from '../basic/Size.ts'
import type { RectangleLike } from '../basic/Rectangle.ts'
import type { ColorLike } from '../style/Color.ts'
import type { Project } from './Project.ts'
import type { DrawParam } from './draw.ts'

const { ceil, floor } = Math

// The quality of the image smoothing of rasters:
export type RasterSmoothing = 'low' | 'medium' | 'high' | 'off'

type Image = HTMLImageElement | HTMLCanvasElement

/**
 * The Raster item represents an image in a Paper.js project.
 */
export class Raster extends Item {
  declare _smoothing: RasterSmoothing
  declare _size: Size
  declare _loaded: boolean
  declare _image: HTMLImageElement | null
  declare _canvas: HTMLCanvasElement | null
  declare _context: CanvasRenderingContext2D | null
  declare _crossOrigin: string
  declare _link: string | null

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
  constructor(source?: Image | string, position?: PointLike)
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
  constructor(size: SizeLike, position?: PointLike)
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
  constructor(object: ItemProps<Raster>)
  constructor(
    source?: Image | SizeLike | string | object,
    position?: PointLike
  ) {
    super(isPlainObject(source) ? source : getRasterProps(source), position)
  }

  _initializeContent(project: Project) {
    super._initializeContent(project)
    this._size = new Size()
    this._loaded = false
    this._link = null
  }

  _equals(item: Item): boolean {
    return this.source === (item as Raster).source
  }

  copyContent(source: this) {
    const image = source._image
    const canvas = source._canvas
    if (image) {
      // Through #image, so copies of loading images load too:
      this.image = image
    } else if (canvas) {
      // If the Raster contains a Canvas object, we need to create a new one
      // and draw this raster's canvas on it.
      const copyCanvas = getCanvas(source._size) as HTMLCanvasElement
      copyCanvas.getContext('2d')!.drawImage(canvas, 0, 0)
      this._setImage(copyCanvas)
    }
    // The cross-origin setting belongs with the image, which it loaded, and
    // the link with the file:
    this._crossOrigin = source._crossOrigin
    this._link = source._link
  }

  /**
   * The size of the raster in pixels.
   */
  get size(): Size {
    const { width, height } = this._size
    return new LinkedSize(width, height, this, 'size')
  }

  set size(value: SizeLike) {
    this._assertEmbedded()
    const size = Size.from(value)
    if (!size.equals(this._size)) {
      if (size.width > 0 && size.height > 0) {
        const { element } = this
        const canvas = getCanvas(size) as HTMLCanvasElement
        if (element) {
          canvas
            .getContext('2d')!
            .drawImage(element, 0, 0, size.width, size.height)
        }
        // NOTE: Setting canvas internally sets _size.
        this._setImage(canvas)
      } else {
        // Empty sizes need no canvas, so only reflect the size:
        this._setImage(null)
        this._size = size.clone()
      }
    }
  }

  /**
   * The width of the raster in pixels.
   */
  get width(): number {
    return this._size.width
  }

  set width(width: number) {
    this.size = new Size(width, this.height)
  }

  /**
   * The height of the raster in pixels.
   */
  get height(): number {
    return this._size.height
  }

  set height(height: number) {
    this.size = new Size(this.width, height)
  }

  /**
   * The loading state of the raster image.
   */
  get loaded(): boolean {
    return this._loaded
  }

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
  load(): Promise<this> {
    const image = this._image
    return new Promise((resolve, reject) => {
      const fail = () =>
        reject(new Error(`Unable to load the image '${this.source}'.`))
      // Images without a source never load, and complete ones that didn't
      // load are broken, with their error event already gone:
      if (this._loaded || !image?.src) {
        resolve(this)
      } else if (image.complete) {
        fail()
      } else {
        const handle = (event: Event) => {
          this.off('load', handle)
          this.off('error', handle)
          if (event.type === 'load') {
            resolve(this)
          } else {
            fail()
          }
        }
        this.on('load', handle)
        this.on('error', handle)
      }
    })
  }

  /**
   * Creates a raster from the source and returns a promise that resolves
   * with it once its image has loaded, see {@link #load()}.
   *
   * @param source the source of the raster, see the constructor
   * @param [position] the center position at which the raster item is
   *     placed
   * @return a promise of the raster with its image loaded
   */
  static load(source: Image | string, position?: PointLike): Promise<Raster> {
    return new Raster(source, position).load()
  }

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
  get linked(): string | null {
    return this._link
  }

  /**
   * Embeds the raster's linked image in the document, which cuts its link to
   * the file for good, see {@link #linked}. Does nothing for images that
   * aren't linked.
   */
  embed() {
    if (this._link) {
      this._project._hosting?.embed(this)
      this._link = null
      this._changed(Change.ATTRIBUTE)
    }
  }

  // Linked images only change in their files, see #linked:
  _assertEmbedded() {
    if (this._link) {
      throw new Error(
        'Unable to change an image linked to a file: call embed() first.'
      )
    }
  }

  isEmpty(): boolean {
    const { width, height } = this._size
    return width === 0 && height === 0
  }

  /**
   * The resolution of the raster at its current size, in PPI (pixels per
   * inch).
   */
  get resolution(): Size {
    const matrix = this._matrix
    const origin = new Point(0, 0).transform(matrix)
    const u = new Point(1, 0).transform(matrix).subtract(origin)
    const v = new Point(0, 1).transform(matrix).subtract(origin)
    return new Size(72 / u.length, 72 / v.length)
  }

  /**
   * The image element of the raster, or `null` where a canvas holds its
   * pixels, see {@link #canvas} and {@link #element}.
   * Note that for consistency, an {@link #onLoad} event will be triggered on
   * the raster even if the image has already finished loading before, or if
   * we are setting the raster to a canvas.
   */
  get image(): HTMLImageElement | null {
    return this._image
  }

  set image(image: Image) {
    this._assertEmbedded()
    const emit = (event?: globalThis.Event) => {
      const { view } = this
      const type = event?.type || 'load'
      if (view && this.responds(type)) {
        view.scope.activate()
        // Images that loaded before have no event of their own:
        this.emit(type, new Event(event ?? new globalThis.Event(type)))
      }
    }

    this._setImage(image)
    if (this._loaded) {
      // Emit load event with a delay, so behavior is the same as when it's
      // actually loaded, and the code has time to install its handlers.
      setTimeout(emit, 0)
    } else if (image) {
      // Trigger the load event on the image once it's loaded
      addEvents(image, {
        load: (event: globalThis.Event) => {
          // Ignore images that loaded after the raster moved on to another:
          if (this._image === image) {
            this._setImage(image)
            emit(event)
          }
        },
        error: (event: globalThis.Event) => {
          if (this._image === image) {
            emit(event)
          }
        }
      })
    }
  }

  set(props: ItemProps<this>, exclude?: Record<string, boolean>): this
  set(props: Record<string, any>, exclude?: Record<string, boolean>): this {
    // A size that comes with a source, as from #importJSON(), only holds the
    // place of the image's size until it has loaded, see #_setImage(), so
    // don't create a canvas for it:
    if (props?.source && props.size) {
      this._size = new Size(props.size)
      exclude = { size: true, ...exclude }
    }
    // The link to the file comes after the pixels, which it protects:
    const linked = props?.linked
    if (linked) {
      exclude = { linked: true, ...exclude }
    }
    super.set(props, exclude)
    if (linked) {
      this._link = linked
    }
    return this
  }

  /**
   * Internal version of {@link #image} that does not trigger events. This is
   * used by #image, but also in other places where underlying canvases are
   * replaced, resized, etc.
   */
  _setImage(image: Image | null) {
    // The old canvas may belong to the caller, so leave it to the garbage
    // collector instead of releasing it for getCanvas() to reuse.
    // Due to similarities, we can handle both canvas and image types here.
    if (image && 'getContext' in image) {
      // A Canvas object
      this._image = null
      this._canvas = image
      this._loaded = true
      this._size = new Size(image.width, image.height)
    } else {
      // An Image object
      this._image = image
      this._canvas = null
      this._loaded = !!(image?.src && image.complete)
      // The width and height of an image give the size it is displayed at,
      // so its natural size comes first. While it is still loading, keep the
      // current size as a placeholder, such as the one from #importJSON()
      // (#1598), until the loaded image sets its own:
      if (!image || this._loaded) {
        this._size = image
          ? new Size(
              image.naturalWidth || image.width,
              image.naturalHeight || image.height
            )
          : new Size()
      }
    }
    this._context = null
    this._changed(Change.GEOMETRY | Change.PIXELS)
  }

  /**
   * The Canvas object of the raster. If the raster was created from an image,
   * accessing its canvas causes the raster to try and create one and draw the
   * image into it. Depending on security policies, this might fail, in which
   * case `null` is returned instead.
   */
  get canvas(): HTMLCanvasElement | null {
    if (!this._canvas) {
      // Rasters draw on canvases, which getCanvas() provides:
      const ctx = getContext(this._size)!
      // Since drawImage into canvas might fail based on security policies
      // wrap the call in try-catch and only set _canvas if we succeeded.
      try {
        if (this._image) {
          ctx.drawImage(this._image, 0, 0)
        }
        this._canvas = ctx.canvas as HTMLCanvasElement
      } catch {
        releaseCanvas(ctx)
      }
    }
    return this._canvas
  }

  // Setting the canvas is a simple alias to #image
  set canvas(canvas: HTMLCanvasElement) {
    this.image = canvas
  }

  /**
   * The Canvas 2D drawing context of the raster.
   */
  get context(): CanvasRenderingContext2D {
    // What scripts draw on the context can't be told from what they read:
    this._assertEmbedded()
    return this._getContext()
  }

  set context(context: CanvasRenderingContext2D) {
    this._assertEmbedded()
    this._context = context
  }

  _getContext(): CanvasRenderingContext2D {
    // The pixels of images that taint canvases can't be reached:
    return (this._context ??= this.canvas!.getContext('2d')!)
  }

  // Returns the context for changing the pixels, and notifies the changes
  // ahead, since they are only used afterwards for redrawing:
  _changePixels(): CanvasRenderingContext2D {
    this._assertEmbedded()
    const ctx = this._getContext()
    // The raster stops representing its image:
    this._image = null
    this._changed(Change.PIXELS)
    return ctx
  }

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
  get source(): string | null {
    const image = this._image
    return image?.src || this.toDataURL()
  }

  set source(source: string) {
    // Hosts without a document may provide the Image class:
    const document = getDocument()
    const image = document
      ? document.createElement('img')
      : new globalThis.Image()
    const crossOrigin = this._crossOrigin
    if (crossOrigin) {
      image.crossOrigin = crossOrigin
    }
    // Browsers don't support setting the source to `null`:
    if (source) {
      image.src = source
    }
    this.image = image
  }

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
  get crossOrigin(): string {
    const image = this._image
    return image?.crossOrigin || this._crossOrigin || ''
  }

  set crossOrigin(crossOrigin: string) {
    this._crossOrigin = crossOrigin
    const image = this._image
    if (image) {
      image.crossOrigin = crossOrigin
    }
  }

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
  get smoothing(): RasterSmoothing {
    return this._smoothing
  }

  set smoothing(smoothing: RasterSmoothing | boolean) {
    this._smoothing =
      typeof smoothing === 'string' ? smoothing : smoothing ? 'low' : 'off'
    this._changed(Change.ATTRIBUTE)
  }

  /**
   * The image or canvas that holds the pixels of the raster, once they are
   * loaded, or `null` until then.
   */
  get element(): Image | null {
    // Only return the internal element if the content is actually ready.
    return this._canvas || (this._loaded ? this._image : null)
  }

  /**
   * Extracts a part of the Raster's content as a sub image, and returns it as
   * a Canvas object.
   *
   * @param rect the boundaries of the sub image in pixel coordinates
   *
   * @return the sub image as a Canvas object
   */
  getSubCanvas(rect: RectangleLike): HTMLCanvasElement {
    const area = Rectangle.from(rect)
    const ctx = getContext(area.size)!
    ctx.drawImage(
      this.canvas!,
      area.x,
      area.y,
      area.width,
      area.height,
      0,
      0,
      area.width,
      area.height
    )
    return ctx.canvas as HTMLCanvasElement
  }

  /**
   * Extracts a part of the raster item's content as a new raster item, placed
   * in exactly the same place as the original content.
   *
   * @param rect the boundaries of the sub raster in pixel coordinates
   *
   * @return the sub raster as a newly created raster item
   */
  getSubRaster(rect: RectangleLike): Raster {
    const area = Rectangle.from(rect)
    const raster = new Raster(Item.NO_INSERT)
    raster._setImage(this.getSubCanvas(area))
    raster.translate(area.center.subtract(this.size.divide(2)))
    raster._matrix.prepend(this._matrix)
    raster.insertAbove(this)
    return raster
  }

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
  toDataURL(type?: string, quality?: number): string | null {
    // See if the linked image is base64 encoded already, if so reuse it,
    // otherwise try using canvas.toDataURL()
    const src = this._image?.src
    if (src && /^data:/.test(src)) {
      return src
    }
    const { canvas } = this
    return canvas?.toDataURL(type, quality) ?? null
  }

  /**
   * Draws an image on the raster.
   *
   * @param image the image to draw
   * @param point the offset of the image as a point in pixel coordinates
   */
  drawImage(image: CanvasImageSource, point: PointLike) {
    const { x, y } = Point.from(point)
    this._changePixels().drawImage(image, x, y)
  }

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
  getAverageColor(object?: PathItem | RectangleLike | PointLike): Color | null {
    let bounds: Rectangle
    let path: PathItem | undefined
    if (!object) {
      bounds = this.bounds
    } else if (object instanceof PathItem) {
      path = object
      bounds = object.bounds
    } else if (
      Array.isArray(object)
        ? object.length === 2
        : 'length' in object || 'x' in object && !('width' in object)
    ) {
      // Points get a rectangle of 1px size around them:
      const { x, y } = Point.from(object as PointLike)
      bounds = new Rectangle(x - 0.5, y - 0.5, 1, 1)
    } else {
      bounds = Rectangle.from(object)
    }
    return getAverageColor(this, bounds, path)
  }

  /**
   * {@grouptitle Pixels}
   * Gets the color of a pixel in the raster.
   *
   * @param x the x offset of the pixel in pixel coordinates
   * @param y the y offset of the pixel in pixel coordinates
   * @return the color of the pixel
   */
  getPixel(x: number, y: number): Color
  /**
   * Gets the color of a pixel in the raster.
   *
   * @param point the offset of the pixel as a point in pixel coordinates
   * @return the color of the pixel
   */
  getPixel(point: PointLike): Color
  getPixel(point: PointLike | number, y?: number): Color {
    const { x, y: top } = Point.from(point, y)
    const { data } = this._getContext().getImageData(x, top, 1, 1)
    return new Color(Array.from(data, value => value / 255))
  }

  /**
   * Sets the color of the specified pixel to the specified color.
   *
   * @param x the x offset of the pixel in pixel coordinates
   * @param y the y offset of the pixel in pixel coordinates
   * @param color the color that the pixel will be set to
   */
  setPixel(x: number, y: number, color: ColorLike): void
  /**
   * Sets the color of the pixel at the specified point to the specified
   * color.
   *
   * @param point the offset of the pixel as a point in pixel coordinates
   * @param color the color that the pixel will be set to
   */
  setPixel(point: PointLike, color: ColorLike): void
  setPixel(
    point: PointLike | number,
    y: number | ColorLike,
    color?: ColorLike
  ) {
    const hasCoordinates = typeof point === 'number'
    const offset = hasCoordinates
      ? new Point(point, y as number)
      : Point.from(point)
    const pixelColor = Color.from((hasCoordinates ? color : y) as ColorLike)
    const components = pixelColor._convert('rgb')
    const ctx = this._changePixels()
    const imageData = ctx.createImageData(1, 1)
    const { data } = imageData
    data[0] = components[0] * 255
    data[1] = components[1] * 255
    data[2] = components[2] * 255
    data[3] = pixelColor.alpha * 255
    ctx.putImageData(imageData, offset.x, offset.y)
  }

  /**
   * Clears the pixels of the raster.
   */
  // @override
  clear(): undefined {
    const size = this._size
    this._changePixels().clearRect(0, 0, size.width + 1, size.height + 1)
  }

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
  createImageData(size: SizeLike): ImageData {
    const { width, height } = Size.from(size)
    return this._getContext().createImageData(width, height)
  }

  /**
   * Returns the image data of the pixels within the specified rectangle, or
   * of the whole raster if no rectangle or an empty one is passed.
   *
   * @param [rect] the area of the raster to get the image data of, in pixel
   *     coordinates
   * @return the image data of the specified area
   */
  getImageData(rect?: RectangleLike): ImageData {
    let area = rect ? Rectangle.from(rect) : new Rectangle()
    if (area.isEmpty()) {
      area = new Rectangle(this._size)
    }
    return this._getContext().getImageData(
      area.x, area.y, area.width, area.height
    )
  }

  /**
   * Draws the image data into the raster at the given offset.
   *
   * @param data the image data to draw
   * @param point the offset of the image data as a point in pixel
   *     coordinates
   */
  putImageData(data: ImageData, point: PointLike) {
    const { x, y } = Point.from(point)
    this._changePixels().putImageData(data, x, y)
  }

  /**
   * Replaces the raster's pixels with the image data, and resizes the raster
   * to the size of the data.
   *
   * @param data the image data to set
   */
  setImageData(data: ImageData) {
    this.size = data
    this._changePixels().putImageData(data, 0, 0)
  }

  _getBounds(matrix: Matrix | null /* , options */): Rectangle {
    const { width, height } = this._size
    const rect = new Rectangle(-width / 2, -height / 2, width, height)
    return matrix ? matrix._transformBounds(rect) : rect
  }

  _hitTestSelf(point: Point): HitResult | null {
    return this._contains(point)
      ? new HitResult('pixel', this, {
          offset: point.add(this._size.divide(2)).floor()
        })
      : null
  }

  // Clip with the raster's rectangle (#1845):
  _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null) {
    drawRectangle(ctx, this.internalBounds, matrix)
  }

  _draw(ctx: CanvasRenderingContext2D, param: DrawParam) {
    const { element } = this
    if (element && element.width > 0 && element.height > 0) {
      // Only draw if image is not empty (#1320).
      // Call setShadow() to make sure shadow is drawn (#1437).
      if (!param.dontShadow && this._style.hasShadow()) {
        setShadow(this, ctx, param)
      }

      // `Raster#smoothing` controls both the `imageSmoothingQuality` and
      // `imageSmoothingEnabled` canvas context properties:
      const smoothing = this._smoothing
      if (smoothing === 'off') {
        ctx.imageSmoothingEnabled = false
      } else {
        ctx.imageSmoothingQuality = smoothing
      }

      ctx.drawImage(element, -this._size.width / 2, -this._size.height / 2)
    }
  }

  _canComposite(): boolean {
    return true
  }

  static {
    registerClasses({ Raster: this })
    Object.assign(this.prototype, {
      _applyMatrix: false,
      _canApplyMatrix: false,
      // Raster doesn't make the distinction between the different bounds,
      // so use the same name for all of them
      _boundsOptions: { stroke: false, handle: false },
      _serializeFields: {
        ...Item.prototype._serializeFields,
        crossOrigin: null, // NOTE: Needs to be set before source to work!
        // The size comes before the source, so versions that don't treat it
        // as a placeholder, see #set(), apply it before the source too:
        size: new Size(),
        source: null,
        linked: null
      },
      // Prioritize `crossOrigin` over `source`:
      _prioritize: ['crossOrigin'],
      _smoothing: 'low'
    })
  }
}

// NOTE: Documentation is in Item#rasterize()
export function rasterizeItem(
  item: Item,
  options: { resolution?: number; raster?: Raster; insert?: boolean } = {}
): Raster {
  const { resolution, insert = getScope().settings.insertItems } = options
  const raster = options.raster ?? new Raster(Item.NO_INSERT)
  // What the item draws, with its effects:
  const bounds = item.previewBounds
  const scale = (resolution || item.view.resolution) / 72
  // Floor top-left corner and ceil bottom-right corner, to never
  // blur or cut pixels.
  const { left, top, right, bottom } = bounds
  const topLeft = new Point(floor(left), floor(top))
  const bottomRight = new Point(ceil(right), ceil(bottom))
  const boundsSize = new Size(bottomRight.subtract(topLeft))
  const rasterSize = boundsSize.multiply(scale)
  if (rasterSize.isZero()) {
    raster.size = rasterSize
  } else {
    // Clear reused rasters of the size, so we don't draw over old pixels, and
    // give others a blank canvas instead of their pixels scaled, as #size does:
    if (rasterSize.equals(raster._size)) {
      raster.clear()
    } else {
      raster._assertEmbedded()
      raster._setImage(getCanvas(rasterSize) as HTMLCanvasElement)
    }
    const ctx = raster.context
    const matrix = new Matrix().translate(topLeft.negate())
    ctx.save()
    // Draw with the resolution as the pixel ratio, as views do:
    ctx.scale(scale, scale)
    matrix.applyToContext(ctx)
    drawItem(item, ctx, {
      state: createDrawState(item._project._updateVersion),
      matrices: [matrix],
      pixelRatio: scale
    })
    ctx.restore()
  }
  raster._matrix.set(
    new Matrix()
      .translate(topLeft.add(boundsSize.divide(2)))
      // Take resolution into account and scale back to original size.
      .scale(1 / scale)
  )
  if (insert) {
    raster.insertAbove(item)
  }
  return raster
}

/**
 * The rasterizing of items, for `use(raster)` with `paper/core`, see the
 * `use()` function there.
 */
export const raster = {
  feature: {
    name: 'raster' as const,
    rasterizeItem
  }
}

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
  get onLoad(): Handler<this> | null
  set onLoad(func: Handler<this> | null)

  /**
   * The event handler function to be called when there is an error loading
   * the underlying image.
   */
  get onError(): Handler<this> | null
  set onError(func: Handler<this> | null)
}

// Reads the image, canvas, element id, size or source that a raster is created
// from as its props. Without any, it gets an empty image to load into later:
function getRasterProps(source?: Image | SizeLike | string | object): object {
  const object =
    typeof source === 'string'
      ? getDocument()?.getElementById(source)
      : typeof source === 'object'
        ? source
        : null
  if (object) {
    if ('getContext' in object || 'naturalHeight' in object) {
      return { image: object }
    }
    // See if the argument describes the raster size:
    const size = Size.from(object as SizeLike)
    if (!size.isZero()) {
      return { image: getCanvas(size) }
    }
  }
  return { source: source ?? null }
}
