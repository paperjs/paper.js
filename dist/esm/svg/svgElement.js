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
import { equals, getDocument } from "../internal.js";
// SVG related namespaces
export const svgNamespace = 'http://www.w3.org/2000/svg';
// xmlns attributes need the trailing slash, see #984:
const xmlnsNamespace = 'http://www.w3.org/2000/xmlns/';
export const xlinkNamespace = 'http://www.w3.org/1999/xlink';
// Mapping of attribute names to required namespaces:
const attributeNamespace = {
    'href': xlinkNamespace,
    'xmlns': xmlnsNamespace,
    'xmlns:xlink': xmlnsNamespace
};
const entities = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;'
};
/**
 * Serializes an SVG node description to an XML string, with no document.
 *
 * @private
 */
export function serializeSvg(node) {
    const escape = (value, isAttribute) => value.replace(isAttribute ? /[&"<>]/g : /[&<>]/g, char => entities[char]);
    function serialize(current, isRoot, hasXlink) {
        const { tag, attributes, children } = current;
        const usesXlink = hasXlink || 'xmlns:xlink' in attributes;
        let result = `<${tag}`;
        if (isRoot && !('xmlns' in attributes)) {
            result += ` xmlns="${svgNamespace}"`;
        }
        for (const [name, value] of Object.entries(attributes)) {
            const attrName = name === 'href' && usesXlink ? 'xlink:href' : name;
            result += ` ${attrName}="${escape(value, true)}"`;
        }
        if (children.length) {
            // Illustrator ignores filters without line breaks around them:
            result += tag === 'defs' ? '>\n' : '>';
            for (const child of children) {
                result +=
                    typeof child === 'string'
                        ? escape(child, false)
                        : serialize(child, false, usesXlink);
            }
            result += `</${tag}>`;
            if (tag === 'defs' || tag === 'filter') {
                result += '\n';
            }
        }
        else {
            result += '/>';
        }
        return result;
    }
    return serialize(node, true, false);
}
/**
 * Builds an SVG DOM tree from a node description in the given document.
 *
 * @private
 */
export function createSvgNodes(node, document = getDocument()) {
    function create(current, namespaces) {
        const element = document.createElementNS(svgNamespace, current.tag);
        // Collect xmlns:<prefix> declarations first so prefixed attributes on
        // the same element resolve their namespace too:
        let ownNamespaces = namespaces;
        for (const [name, value] of Object.entries(current.attributes)) {
            if (name.startsWith('xmlns:')) {
                if (ownNamespaces === namespaces) {
                    ownNamespaces = { ...namespaces };
                }
                ownNamespaces[name.slice(6)] = value;
            }
        }
        for (const [name, value] of Object.entries(current.attributes)) {
            const colon = name.indexOf(':');
            const namespace = (attributeNamespace[name] ?? (name.startsWith('xmlns:')
                ? xmlnsNamespace
                : colon > 0
                    ? ownNamespaces[name.slice(0, colon)]
                    : undefined));
            if (namespace) {
                element.setAttributeNS(namespace, name, value);
            }
            else {
                element.setAttribute(name, value);
            }
        }
        for (const child of current.children) {
            element.appendChild(typeof child === 'string'
                ? document.createTextNode(child)
                : create(child, ownNamespaces));
        }
        return element;
    }
    return create(node, {});
}
/**
 * Patches an existing SVG DOM element in place from `previous` to `next`, or
 * replaces it when the tag changes or `replace` is set. Returns the element
 * now in the DOM.
 *
 * @private
 */
export function patchSvgNode(element, previous, next, document, { replace = false, patchChildren = true } = {}) {
    if (replace || previous.tag !== next.tag) {
        const replacement = createSvgNodes(next, document);
        element.replaceWith(replacement);
        return replacement;
    }
    for (const name in previous.attributes) {
        if (!(name in next.attributes)) {
            removeSvgAttribute(element, name);
        }
    }
    for (const name in next.attributes) {
        const value = next.attributes[name];
        if (previous.attributes[name] !== value) {
            setSvgAttribute(element, name, value);
        }
    }
    if (patchChildren && !equals(previous.children, next.children)) {
        if (previous.children.length === 1 &&
            next.children.length === 1 &&
            typeof previous.children[0] === 'string' &&
            typeof next.children[0] === 'string') {
            element.textContent = next.children[0];
        }
        else {
            element.textContent = '';
            for (const child of next.children) {
                element.appendChild(typeof child === 'string'
                    ? document.createTextNode(child)
                    : createSvgNodes(child, document));
            }
        }
    }
    return element;
}
/**
 * Creates an SVG element with the tag and the attributes, with their numbers
 * formatted by the formatter.
 *
 * @private
 */
export function createSvgElement(tag, attributes, formatter) {
    return setSvgAttributes(getDocument().createElementNS(svgNamespace, tag), attributes ?? {}, formatter);
}
/**
 * Returns the value of the node's attribute, read in its namespace if it has
 * one.
 *
 * @private
 */
export function getSvgAttribute(node, name) {
    // SVG 2 replaces xlink:href with plain href, which takes precedence:
    const namespace = attributeNamespace[name];
    const value = namespace
        ? node.getAttribute(name) || node.getAttributeNS(namespace, name)
        : node.getAttribute(name);
    return value === 'null' ? null : value;
}
/**
 * Sets one SVG attribute on the node, in its namespace if it has one.
 *
 * @private
 */
export function setSvgAttribute(node, name, value) {
    const namespace = attributeNamespace[name];
    if (namespace) {
        node.setAttributeNS(namespace, name, value);
    }
    else {
        node.setAttribute(name, value);
    }
}
/**
 * Removes one SVG attribute from the node, in its namespace if it has one.
 *
 * @private
 */
export function removeSvgAttribute(node, name) {
    const namespace = attributeNamespace[name];
    if (namespace) {
        node.removeAttributeNS(namespace, name);
    }
    else {
        node.removeAttribute(name);
    }
}
/**
 * Sets the attributes on the node, in their namespaces if they have one, with
 * their numbers formatted by the formatter.
 *
 * @private
 */
export function setSvgAttributes(node, attributes, formatter) {
    for (const name in attributes) {
        let value = attributes[name];
        if (typeof value === 'number' && formatter) {
            value = formatter.number(value);
        }
        setSvgAttribute(node, name, value);
    }
    return node;
}
// The attributes that hold the geometry of the elements that svgExport writes:
const geometryAttributes = [
    'd', 'points', 'transform', 'x', 'y', 'width', 'height', 'cx', 'cy', 'r',
    'rx', 'ry', 'x1', 'y1', 'x2', 'y2'
];
/**
 * Returns a hash of the geometry of the element and its descendants, which
 * tells svgImport whether another editor changed what svgExport wrote for an
 * item that it restores, see `data-paper-item`.
 *
 * @private
 */
export function getGeometryHash(node) {
    // FNV-1a, over the geometry attributes of the elements in document order:
    let hash = 0x811c9dc5;
    const hashAttributes = (get) => {
        for (const name of geometryAttributes) {
            const value = get(name);
            if (value != null) {
                for (const char of `${name}=${value};`) {
                    hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193);
                }
            }
        }
    };
    if ('tag' in node) {
        const visit = (current) => {
            hashAttributes(name => current.attributes[name]);
            for (const child of current.children) {
                if (typeof child !== 'string') {
                    visit(child);
                }
            }
        };
        visit(node);
    }
    else {
        for (const element of [node, ...node.querySelectorAll('*')]) {
            hashAttributes(name => element.getAttribute(name));
        }
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
}
