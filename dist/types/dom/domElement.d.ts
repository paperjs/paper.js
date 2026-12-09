import { Size } from '../internal.ts';
import type { Point } from '../basic/Point.ts';
export declare function getStyles(element: Element | Document): CSSStyleDeclaration | undefined;
export declare function getOffset(element: Element): Point;
export declare function getSize(element: Element): Size;
/**
 * Returns the element's padding and border widths: `start` on the left and
 * top, and `total` as the horizontal and vertical sums.
 *
 * @private
 */
export declare function getInsets(element: Element): {
    start: Size;
    total: Size;
};
/**
 * Checks if element is visible in current viewport.
 *
 * @private
 */
export declare function isInView(element: Element): boolean;
/**
 * Checks if element is inside the DOM.
 *
 * @private
 */
export declare function isInserted(element: Element): boolean;
/**
 * Sets the given properties on the element, or its style, also under their
 * WebKit prefix where the browser only knows that one.
 *
 * @private
 */
export declare function setPrefixed(element: object, name: string | Record<string, unknown>, value?: unknown): void;
export declare function getPaperAttribute(element: Element, name: string): string | null;
export declare function hasPaperAttribute(element: Element, name: string): boolean;
