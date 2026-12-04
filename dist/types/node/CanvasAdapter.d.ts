import { happyDom } from './peers.ts';
import type { ICanvasAdapter, ICanvasAdapterCaller, ICanvasRenderingContext2D, Blob } from 'happy-dom';
/**
 * Renders the canvases of a happy-dom window through @napi-rs/canvas, modeled
 * on @happy-dom/node-canvas-adapter.
 *
 * @private
 */
export declare class CanvasAdapter implements ICanvasAdapter {
    #private;
    getContext({ canvas, window }: ICanvasAdapterCaller, contextType: string, contextAttributes?: Record<string, unknown>): ICanvasRenderingContext2D | null;
    toDataURL({ canvas }: ICanvasAdapterCaller, type?: string, quality?: unknown): string;
    toBlob({ canvas, window }: ICanvasAdapterCaller, callback: (blob: Blob | null) => void, type?: string, quality?: unknown): void;
    /**
     * Decodes the image of an image element with @napi-rs/canvas, which draws
     * nothing until it's done, asynchronously.
     */
    decodeImage(image: InstanceType<typeof happyDom.HTMLImageElement>): Promise<void>;
}
