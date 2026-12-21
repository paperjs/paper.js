import type { Formatter } from '../util/Formatter.ts';
export declare const svgNamespace = "http://www.w3.org/2000/svg";
export declare const xlinkNamespace = "http://www.w3.org/1999/xlink";
/**
 * Plain description of an SVG element and its children, used by SVG export
 * before serializing to a string or building DOM nodes.
 */
export interface SvgNode {
    tag: string;
    attributes: Record<string, string>;
    children: (SvgNode | string)[];
}
/**
 * Serializes an SVG node description to an XML string, with no document.
 *
 * @private
 */
export declare function serializeSvg(node: SvgNode): string;
/**
 * Builds an SVG DOM tree from a node description in the given document.
 *
 * @private
 */
export declare function createSvgNodes(node: SvgNode, document?: Document): SVGElement;
/**
 * Patches an existing SVG DOM element in place from `previous` to `next`, or
 * replaces it when the tag changes or `replace` is set. Returns the element
 * now in the DOM.
 *
 * @private
 */
export declare function patchSvgNode(element: SVGElement, previous: SvgNode, next: SvgNode, document: Document, { replace, patchChildren }?: {
    replace?: boolean;
    patchChildren?: boolean;
}): SVGElement;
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
 * Sets one SVG attribute on the node, in its namespace if it has one.
 *
 * @private
 */
export declare function setSvgAttribute(node: Element, name: string, value: string): void;
/**
 * Removes one SVG attribute from the node, in its namespace if it has one.
 *
 * @private
 */
export declare function removeSvgAttribute(node: Element, name: string): void;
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
export declare function getGeometryHash(node: Element | SvgNode): string;
