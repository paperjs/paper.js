import { exportItemSVG, exportProjectSVG, importSVG, loadSVG } from '../internal.ts';
/**
 * The import and export of SVG, for `use(svg)` with `paper/core`, see the
 * `use()` function there.
 */
export declare const svg: {
    feature: {
        name: "svg";
        exportItemSVG: typeof exportItemSVG;
        exportProjectSVG: typeof exportProjectSVG;
        importSVG: typeof importSVG;
        loadSVG: typeof loadSVG;
    };
};
