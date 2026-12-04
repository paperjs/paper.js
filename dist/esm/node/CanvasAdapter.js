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
import { happyDom, napiCanvas } from "./peers.js";
/**
 * Renders the canvases of a happy-dom window through @napi-rs/canvas, modeled
 * on @happy-dom/node-canvas-adapter.
 *
 * @private
 */
export class CanvasAdapter {
    // The backing canvases of the window's canvases, and the decoded images by
    // the buffers of their image elements:
    #canvases = new WeakMap();
    #images = new WeakMap();
    getContext({ canvas, window }, contextType, contextAttributes) {
        const context = this.#getCanvas(canvas).getContext(contextType, contextAttributes);
        if (context && context.canvas !== canvas) {
            // Link the context to the window's canvas instead of the backing one,
            // and convert the window's image sources and image data to those of
            // @napi-rs/canvas, once:
            const { ImageData } = window;
            const { drawImage, createPattern, createImageData, getImageData, putImageData } = context;
            Object.defineProperty(context, 'canvas', { value: canvas });
            Object.assign(context, {
                drawImage: (image, ...args) => {
                    const source = this.#getSource(image);
                    if (source) {
                        Reflect.apply(drawImage, context, [source, ...args]);
                    }
                },
                createPattern: (image, repetition) => {
                    const source = this.#getSource(image);
                    return source ? createPattern.call(context, source, repetition) : null;
                },
                createImageData: (...args) => {
                    const { data, width, height } = Reflect.apply(createImageData, context, args);
                    return new ImageData(data, width, height);
                },
                getImageData: (...args) => {
                    const { data, width, height } = Reflect.apply(getImageData, context, args);
                    return new ImageData(data, width, height);
                },
                putImageData: (imageData, ...args) => {
                    const { data, width, height } = imageData;
                    Reflect.apply(putImageData, context, [
                        new napiCanvas.ImageData(data, width, height),
                        ...args
                    ]);
                }
            });
        }
        return context;
    }
    toDataURL({ canvas }, type, quality) {
        return this.#getCanvas(canvas).toDataURL(`image/${getFormat(type)}`, quality);
    }
    toBlob({ canvas, window }, callback, type, quality) {
        const format = getFormat(type);
        const backing = this.#getCanvas(canvas);
        const promise = format === 'png'
            ? backing.encode('png')
            : backing.encode(format, quality);
        promise.then(buffer => callback(new window.Blob([buffer], { type: `image/${format}` })), () => callback(null));
    }
    #getCanvas(canvas) {
        let backing = this.#canvases.get(canvas);
        if (!backing) {
            backing = napiCanvas.createCanvas(canvas.width, canvas.height);
            this.#canvases.set(canvas, backing);
            if (canvas instanceof happyDom.HTMLCanvasElement) {
                // Resize the backing canvas along with the element, which clears it
                // and resets its context, as in browsers:
                const { onSetAttribute } = happyDom.PropertySymbol;
                const element = canvas;
                const setAttribute = element[onSetAttribute];
                element[onSetAttribute] = (attribute, replacedAttribute) => {
                    setAttribute.call(canvas, attribute, replacedAttribute);
                    const { name } = attribute;
                    if (name === 'width' || name === 'height') {
                        backing[name] = canvas[name];
                    }
                };
            }
        }
        return backing;
    }
    /**
     * Decodes the image of an image element with @napi-rs/canvas, which draws
     * nothing until it's done, asynchronously.
     */
    decodeImage(image) {
        return this.#getImage(image[happyDom.PropertySymbol.buffer]).decode();
    }
    #getImage(buffer) {
        let image = this.#images.get(buffer);
        if (!image) {
            image = new napiCanvas.Image();
            image.src = buffer;
            this.#images.set(buffer, image);
        }
        return image;
    }
    #getSource(image) {
        const { HTMLImageElement, HTMLCanvasElement, HTMLVideoElement, OffscreenCanvas, ImageBitmap, PropertySymbol } = happyDom;
        if (image instanceof HTMLImageElement) {
            // Images draw nothing until they've loaded, as in browsers:
            const buffer = image[PropertySymbol.buffer];
            return buffer ? this.#getImage(buffer) : null;
        }
        else if (image instanceof HTMLCanvasElement ||
            image instanceof OffscreenCanvas ||
            image instanceof ImageBitmap) {
            return this.#getCanvas(image[PropertySymbol.canvas] ?? image);
        }
        else if (image instanceof HTMLVideoElement) {
            // Videos aren't supported:
            return null;
        }
        // Let the images and canvases of @napi-rs/canvas through:
        return image;
    }
}
// Fall back on PNG for the types that the encoder doesn't support, as browsers
// do:
function getFormat(type = '') {
    const format = /^image\/(jpeg|webp)$/.exec(type)?.[1];
    return format || 'png';
}
