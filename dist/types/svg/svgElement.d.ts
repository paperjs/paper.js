import type { Formatter } from '../util/Formatter.ts';
export declare const svgNamespace = "http://www.w3.org/2000/svg";
export declare const xlinkNamespace = "http://www.w3.org/1999/xlink";
/**
 * Creates an SVG element with the tag and the attributes, with their numbers
 * formatted by the formatter.
 *
 * @private
 */
export declare function createSvgElement(tag: string, attributes?: Record<string, any>, formatter?: Formatter): SVGElement;
/**
 * Returns the value of the node's attribute, read in its namespace if it has
 * one.
 *
 * @private
 */
export declare function getSvgAttribute(node: Element, name: string): string | null;
/**
 * Sets the attributes on the node, in their namespaces if they have one, with
 * their numbers formatted by the formatter.
 *
 * @private
 */
export declare function setSvgAttributes<T extends Element>(node: T, attributes: Record<string, any>, formatter?: Formatter): T;
/**
 * Returns a hash of the geometry of the element and its descendants, which
 * tells svgImport whether another editor changed what svgExport wrote for an
 * item that it restores, see `data-paper-item`.
 *
 * @private
 */
export declare function getGeometryHash(node: Element): string;
