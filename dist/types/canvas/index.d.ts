import { CanvasBackend, CanvasView } from '../internal.ts';
export { CanvasBackend, CanvasView };
/**
 * The Canvas 2D rendering backend, for `use(canvas)` with `paper/core`.
 */
export declare const canvas: {
    feature: {
        name: "canvas";
        backend: import("../internal.ts").ViewBackendFactory;
        CanvasView: typeof CanvasView;
    };
};
