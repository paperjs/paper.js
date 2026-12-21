import { CanvasRenderer, CanvasView } from '../internal.ts';
export { CanvasRenderer, CanvasView };
/**
 * The Canvas 2D renderer, for `use(canvasRenderer)` with `paper/core`.
 */
export declare const canvasRenderer: {
    feature: {
        name: "canvasRenderer";
        renderer: import("../internal.ts").ViewRendererFactory;
        CanvasView: typeof CanvasView;
    };
};
