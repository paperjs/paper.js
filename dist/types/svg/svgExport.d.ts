import { Formatter, Item, Matrix, Project } from '../internal.ts';
import type { SvgNode } from './svgElement.ts';
import type { RectangleLike } from '../basic/Rectangle.ts';
import type { Raster } from '../item/Raster.ts';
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
export type SvgDefinitions = {
    prefix: string;
    nodes: SvgNode[];
    byType: Record<string, Map<unknown, SvgNode>>;
    get?: (type: string, key: unknown) => SvgNode | undefined;
    add?: (type: string, key: unknown, node: SvgNode) => string;
};
/**
 * Exports a single item's SVG description for the live SVG renderer, without
 * recursing into live group children.
 *
 * @private
 */
export declare function exportSvgNode(item: Item, { formatter, definitions, getRasterHref }: {
    formatter: Formatter;
    definitions: SvgDefinitions;
    getRasterHref?: (item: Raster) => string;
}): SvgNode | null;
/**
 * Returns the formatted SVG `transform` attribute string for a matrix, or
 * `null` when it is the identity matrix.
 *
 * @private
 */
export declare function getSvgTransform(matrix: Matrix, formatter: Formatter): string | null;
export declare function exportItemSvg(item: Item, exportOptions?: SvgExportOptions): SVGElement | string | null;
export declare function exportProjectSvg(project: Project, exportOptions?: SvgExportOptions): SVGElement | string;
