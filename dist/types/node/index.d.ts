import { CanvasView } from '../internal.ts';
/**
 * The view of `paper/node`: a canvas view that writes its image and the
 * frames of its animation to files.
 */
export declare class NodeCanvasView extends CanvasView {
    /**
     * Exports the view's animation as a sequence of image files, one for
     * each frame: it emits the `frame` event with the times of the given
     * frame rate rather than real ones, and writes the image of the view
     * after each.
     *
     * @option options.directory {String} the directory to write the files to
     * @option [options.fps=30] {Number} the frame rate of the animation
     * @option [options.amount=1] {Number} the amount of frames to export
     * @option [options.prefix='frame-'] {String} the prefix of the file
     *     names, which continue with the padded frame number
     * @option [options.padding] {Number} the amount of digits of the frame
     *     numbers, by default as many as the last frame needs
     * @option [options.format='png'] {String} the image format, `'png'` or
     *     `'jpeg'`
     * @option [options.onProgress] {Function} called after each frame, with
     *     an object describing the progress: `count`, `amount`, `percentage`,
     *     and the milliseconds `time` since the start and `delta` since the
     *     previous frame
     *
     * @param options the options of the export
     * @return a promise that resolves once all frames are written
     */
    exportFrames(options: {
        directory: string;
        fps?: number;
        amount?: number;
        prefix?: string;
        padding?: number;
        format?: 'png' | 'jpeg';
        onProgress?(progress: {
            count: number;
            amount: number;
            percentage: number;
            time: number;
            delta: number;
        }): void;
    }): Promise<void>;
    /**
     * Updates the view and writes its image to a file, as JPEG if the file
     * name ends in `.jpg` or `.jpeg`, and as PNG otherwise.
     *
     * @param path the path of the file to write
     * @return a promise that resolves once the file is written
     */
    exportImage(path: string): Promise<void>;
}
/**
 * The fonts of @napi-rs/canvas, to register fonts for text on Node.js, e.g.
 * `GlobalFonts.registerFromPath('fonts/Inter.ttf', 'Inter')`.
 */
export declare const GlobalFonts: import("@napi-rs/canvas").IGlobalFonts;
export * from '../index.ts';
export { default } from '../index.ts';
