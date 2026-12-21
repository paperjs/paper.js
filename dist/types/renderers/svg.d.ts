import { SvgRenderer, createSvgRenderer, svgRendererFactory } from '../svg/SvgRenderer.ts';
export { SvgRenderer, createSvgRenderer, svgRendererFactory };
/**
 * The live SVG renderer, for `use(svgRenderer)` with `paper` or
 * `paper/core`.
 */
export declare const svgRenderer: {
    feature: {
        name: "svgRenderer";
        renderer: import("../internal.ts").ViewRendererFactory;
    };
};
