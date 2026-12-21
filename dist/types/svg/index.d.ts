import { SvgBackend, createSvgBackend, exportItemSvg, exportProjectSvg, importSvg, loadSvg, svgBackendFactory } from '../internal.ts';
export { SvgBackend, createSvgBackend, svgBackendFactory };
/**
 * The import, export and live SVG rendering backend, for `use(svg)` with
 * `paper/core`.
 */
export declare const svg: {
    feature: {
        name: "svg";
        backend: import("../internal.ts").ViewBackendFactory;
        exportItemSvg: typeof exportItemSvg;
        exportProjectSvg: typeof exportProjectSvg;
        importSvg: typeof importSvg;
        loadSvg: typeof loadSvg;
    };
};
