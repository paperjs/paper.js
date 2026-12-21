import { Item, Matrix, Project } from '../internal.ts';
import type { SvgNode } from './svgElement.ts';
import type { RectangleLike } from '../basic/Rectangle.ts';
export type SvgExportOptions = {
    bounds?: 'view' | 'content' | RectangleLike;
    matrix?: Matrix;
    asString?: boolean;
    precision?: number;
    matchShapes?: boolean;
    embedImages?: boolean;
    reuseImages?: boolean;
    idPrefix?: string;
    reduceAttributes?: boolean;
    processNode?: (arg: {
        item: Item;
        node: SvgNode;
    }) => SvgNode | void;
};
export declare function exportItemSvg(item: Item, exportOptions?: SvgExportOptions): SVGElement | string | null;
export declare function exportProjectSvg(project: Project, exportOptions?: SvgExportOptions): SVGElement | string;
