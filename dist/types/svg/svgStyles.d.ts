import type { Item } from '../item/Item.ts';
export type SvgStyleType = 'string' | 'number' | 'color' | 'array' | 'lookup' | 'order' | 'font' | 'tracking' | 'style';
/**
 * How a style property of Paper.js maps to an SVG attribute.
 *
 * @private
 */
export interface SvgStyle {
    type: SvgStyleType;
    property: string;
    attribute: string;
    toSVG: Record<string, string> | null;
    fromSVG: Record<string, string | boolean> | null;
    exportFilter: ((item: Item, value: any) => boolean) | null;
}
/**
 * The style properties that SVG import and export convert, by their names.
 *
 * @private
 */
export declare const svgStyles: Record<string, SvgStyle>;
