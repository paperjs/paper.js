/*
 * Paper.js - The Swiss Army Knife of Vector Graphics Scripting.
 * http://paperjs.org/
 *
 * Copyright (c) 2011 - 2026, Jürg Lehni & Jonathan Puckey
 * http://juerglehni.com/ & https://puckey.studio/
 *
 * Distributed under the MIT license. See LICENSE file for details.
 *
 * All rights reserved.
 */
import { Rectangle, Size, getDocument } from "../internal.js";
export function getStyles(element) {
    // If element is a document (nodeType == 9), use it directly
    const document = element.nodeType !== 9 ? element.ownerDocument : element;
    const view = document?.defaultView;
    return view?.getComputedStyle(element, '');
}
export function getOffset(element) {
    return getBounds(element).point;
}
export function getSize(element) {
    return getBounds(element, true).size;
}
/**
 * Returns the element's padding and border widths: `start` on the left and
 * top, and `total` as the horizontal and vertical sums.
 *
 * @private
 */
export function getInsets(element) {
    // Elements in a document always have styles:
    const style = getStyles(element);
    function get(side) {
        return (parseFloat(style[`padding${side}`]) +
            parseFloat(style[`border${side}Width`]));
    }
    const start = new Size(get('Left'), get('Top'));
    return { start, total: start.add(get('Right'), get('Bottom')) };
}
/**
 * Checks if element is visible in current viewport.
 *
 * @private
 */
export function isInView(element) {
    // See if the visible element's bounds intersect with the viewport:
    const bounds = getBounds(element, true);
    const { innerWidth, innerHeight } = element.ownerDocument.defaultView;
    return (!bounds.size.isZero() &&
        bounds.intersects(new Rectangle(0, 0, innerWidth, innerHeight)));
}
/**
 * Checks if element is inside the DOM.
 *
 * @private
 */
export function isInserted(element) {
    return getDocument().body.contains(element);
}
/**
 * Sets the given properties on the element, or its style, also under their
 * WebKit prefix where the browser only knows that one.
 *
 * @private
 */
export function setPrefixed(element, name, value) {
    if (typeof name === 'object') {
        for (const [key, value] of Object.entries(name)) {
            setPrefixed(element, key, value);
        }
    }
    else {
        const prefixed = `webkit${name[0].toUpperCase()}${name.substring(1)}`;
        const key = name in element ? name : prefixed in element ? prefixed : null;
        if (key) {
            ;
            element[key] = value;
        }
    }
}
function getBounds(element, viewport) {
    const rect = element.getBoundingClientRect();
    let x = rect.left;
    let y = rect.top;
    if (!viewport) {
        const view = element.ownerDocument.defaultView;
        x += view.scrollX;
        y += view.scrollY;
    }
    return new Rectangle(x, y, rect.width, rect.height);
}
// Returns the attribute of the element, or its 'data-paper-' version, e.g.
// 'canvas' or 'data-paper-canvas':
export function getPaperAttribute(element, name) {
    return (element.getAttribute(name) ||
        element.getAttribute('data-paper-' + name));
}
export function hasPaperAttribute(element, name) {
    return (element.hasAttribute(name) ||
        element.hasAttribute('data-paper-' + name));
}
