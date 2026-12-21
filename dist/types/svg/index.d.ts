import { exportItemSvg, exportProjectSvg, importSvg, loadSvg } from '../internal.ts';
/**
 * The import and export of SVG, for `use(svg)` with `paper/core`, see the
 * `use()` function there.
 */
export declare const svg: {
    feature: {
        name: "svg";
        exportItemSvg: typeof exportItemSvg;
        exportProjectSvg: typeof exportProjectSvg;
        importSvg: typeof importSvg;
        loadSvg: typeof loadSvg;
    };
};
