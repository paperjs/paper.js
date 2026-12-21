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
import { ChangeFlag, DrawEvent, Formatter, Group, Item, Matrix, Raster, createSvgNodes, drawOverlay, drawSelection, exportSvgNode, getDocument, getEffectReplacement, getSvgTransform, positionOverlay, removeSvgAttribute, resolveCanvasElement, setSvgAttribute, svgNamespace, xlinkNamespace } from "../internal.js";
// Non-CSS blend modes in svgExport write `data-paper-blend-mode`, which SVG
// viewers ignore and draw as `normal`.
const blendModeWarning = ('Paper.js SVG backend: Blend modes outside CSS mix-blend-mode draw as ' +
    "'normal'.");
/**
 * Live SVG rendering backend for {@link View}. Keeps one SVG element per item
 * in a sibling `<svg>` placed over the view's canvas and updates changed items
 * in place. Selection, item `onDraw` handlers, and the tool's `draw` handler
 * render on a 2D overlay canvas above the `<svg>`.
 *
 * Blend modes outside CSS `mix-blend-mode` draw as `'normal'` with a single
 * warning. Best suited for scenes up to ~10,000 elements.
 */
export class SvgBackend {
    name = 'svg';
    element;
    context = null;
    svg;
    #view;
    #document;
    #defs;
    #root;
    #overlay = null;
    #formatter = new Formatter();
    #entries = new Map();
    #dirty = new Map();
    #dirtyAll = true;
    #drawnMatrix = null;
    #preventedItems = new Set();
    #blobUrls = new Map();
    #warnedBlendMode = false;
    #removed = false;
    // Live <defs> store with monotonic ids and per-item reference counting:
    #defCounts = {};
    #defsByType = {};
    #itemDefs = new Map();
    #activeDefs = null;
    #staleDefs = null;
    #frameVersion = 0;
    #definitions;
    constructor(view, element) {
        this.#view = view;
        this.element = element;
        const doc = element.ownerDocument ?? getDocument();
        this.#document = doc;
        const svg = doc.createElementNS(svgNamespace, 'svg');
        setSvgAttribute(svg, 'xmlns', svgNamespace);
        setSvgAttribute(svg, 'xmlns:xlink', xlinkNamespace);
        svg.setAttribute('version', '1.1');
        this.svg = svg;
        this.#defs = doc.createElementNS(svgNamespace, 'defs');
        this.#root = doc.createElementNS(svgNamespace, 'g');
        svg.appendChild(this.#root);
        this.#definitions = {
            prefix: '',
            nodes: [],
            byType: {},
            get: (type, key) => this.#getDefinition(type, key),
            add: (type, key, node) => this.#addDefinition(type, key, node)
        };
    }
    resize(width, height, pixelRatio) {
        const { element, svg } = this;
        const pixelWidth = Math.max(1, Math.floor(width * pixelRatio));
        const pixelHeight = Math.max(1, Math.floor(height * pixelRatio));
        if (element.width !== pixelWidth) {
            element.width = pixelWidth;
        }
        if (element.height !== pixelHeight) {
            element.height = pixelHeight;
        }
        const w = `${this.#formatter.number(width)}`;
        const h = `${this.#formatter.number(height)}`;
        svg.setAttribute('width', w);
        svg.setAttribute('height', h);
        svg.setAttribute('viewBox', `0,0,${w},${h}`);
        positionOverlay(element, svg, width, height);
    }
    invalidate(item, flags) {
        // Selection draws on the 2D overlay without touching the SVG DOM:
        if (flags === ChangeFlag.SELECTION) {
            return;
        }
        if (!item) {
            this.#dirtyAll = true;
            return;
        }
        const bit = flags ?? ChangeFlag.STRUCTURE;
        // Detached items (e.g. inside definitions) notify their placements; only
        // track structural changes so removals still unmount their elements:
        if (flags !== undefined &&
            !(flags & ChangeFlag.STRUCTURE) &&
            !item.isInserted()) {
            return;
        }
        // Changes to a clip mask (including toggling clipMask off or removing it)
        // update the parent group's clip:
        if (item._parent && (item._clipMask ||
            (flags === undefined || flags & ChangeFlag.COMPOSITE) &&
                this.#defsByType.clip?.has(item))) {
            this.#markDirty(item._parent, ChangeFlag.COMPOSITE);
        }
        // Changes inside a group with effects invalidate the group's effect output:
        for (let parent = item._parent; parent; parent = parent._parent) {
            if (parent._effects?.length) {
                this.#markDirty(parent, ChangeFlag.GEOMETRY);
            }
        }
        if (item instanceof Raster &&
            (flags === undefined || flags & ChangeFlag.PIXELS)) {
            const record = this.#blobUrls.get(item);
            if (record) {
                record.version++;
                record.dirty = true;
            }
        }
        this.#markDirty(item, bit);
    }
    update(project, force) {
        const view = this.#view;
        if (!view._needsUpdate && !force) {
            this.#drawOverlays(project, false);
            return false;
        }
        if (project && !project._hosting) {
            project.emitChange();
        }
        view._needsUpdate = false;
        if (this.element.parentNode &&
            this.svg.previousElementSibling !== this.element) {
            const { width, height } = view._viewSize;
            positionOverlay(this.element, this.svg, width, height);
        }
        // Update the view matrix on the root <g> in one attribute write:
        if (!this.#drawnMatrix?.equals(view._matrix)) {
            this.#drawnMatrix = view._matrix.clone();
            const transform = getSvgTransform(view._matrix, this.#formatter);
            if (transform) {
                this.#root.setAttribute('transform', transform);
            }
            else {
                this.#root.removeAttribute('transform');
            }
        }
        if (project) {
            const hosting = project._hosting;
            if (!hosting || hosting.shouldDrawItems) {
                this.#frameVersion++;
                if (force || this.#dirtyAll) {
                    this.#syncAll(project, !!force);
                }
                else if (this.#dirty.size > 0) {
                    this.#syncDirty(project);
                }
            }
            else {
                this.#clearScene();
            }
        }
        else {
            this.#clearScene();
        }
        this.#drawOverlays(project, true);
        return true;
    }
    remove() {
        this.#removed = true;
        this.#clearScene();
        this.svg.remove();
        this.#overlay?.remove();
        this.#overlay = null;
    }
    #markDirty(item, flags) {
        this.#dirty.set(item, (this.#dirty.get(item) ?? 0) | flags);
    }
    #syncAll(project, force) {
        this.#dirtyAll = false;
        const dirty = this.#dirty;
        // Unmount items that were removed from this project:
        for (const item of [...this.#entries.keys()]) {
            if (item._project !== project || !item.isInserted() || item._clipMask) {
                this.#unmountItem(item);
            }
        }
        const syncContainer = (items, parentElement) => {
            let expected = parentElement.firstElementChild;
            for (const item of items) {
                if (item._clipMask) {
                    if (this.#entries.has(item)) {
                        this.#unmountItem(item);
                    }
                    continue;
                }
                let entry = this.#entries.get(item);
                if (!entry) {
                    entry = this.#mountItem(item);
                }
                else if (force || dirty.has(item)) {
                    this.#updateItem(item, entry, force ? ~0 : dirty.get(item));
                }
                if (entry) {
                    if (entry.element !== expected) {
                        parentElement.insertBefore(entry.element, expected);
                    }
                    else {
                        expected = expected.nextElementSibling;
                    }
                    if (entry.isContainer) {
                        syncContainer(item._children, entry.element);
                    }
                }
            }
        };
        syncContainer(project._children, this.#root);
        dirty.clear();
    }
    #syncDirty(project) {
        const dirty = this.#dirty;
        const parentsToOrder = new Set();
        // 1. Unmount removed items first:
        for (const [item, flags] of dirty) {
            if (item._project !== project || !item.isInserted()) {
                this.#unmountItem(item);
                dirty.delete(item);
            }
            else if (item._clipMask) {
                if (this.#entries.has(item)) {
                    this.#unmountItem(item);
                }
                if (item._parent) {
                    this.#markDirty(item._parent, ChangeFlag.COMPOSITE);
                }
                dirty.delete(item);
            }
            else if (flags & ChangeFlag.STRUCTURE) {
                const owner = item._parent ?? project;
                parentsToOrder.add(owner);
            }
        }
        // 2. Process remaining dirty items parents-first:
        const items = dirty.size > 1
            ? [...dirty.entries()].sort((a, b) => getDepth(a[0]) - getDepth(b[0]))
            : [...dirty.entries()];
        dirty.clear();
        for (const [item, flags] of items) {
            // Skip items whose ancestor is rendered as a non-container effect:
            if (this.#isInsideEffect(item)) {
                continue;
            }
            const entry = this.#entries.get(item);
            if (!entry) {
                const mounted = this.#mountTree(item);
                if (mounted) {
                    parentsToOrder.add(item._parent ?? project);
                }
            }
            else if (flags !== ChangeFlag.STRUCTURE) {
                const wasContainer = entry.isContainer;
                this.#updateItem(item, entry, flags);
                if (wasContainer && !entry.isContainer) {
                    // Group gained an effect replacement; unmount its live children:
                    for (const child of item._children) {
                        this.#unmountItem(child);
                    }
                }
                else if (!wasContainer && entry.isContainer) {
                    // Group lost an effect replacement; mount its live children:
                    for (const child of item._children) {
                        if (!child._clipMask) {
                            this.#mountTree(child);
                        }
                    }
                    parentsToOrder.add(item);
                }
            }
        }
        // 3. Reconcile child element order only for containers with structure edits:
        for (const owner of parentsToOrder) {
            if (owner === project) {
                this.#syncChildOrder(project._children, this.#root);
            }
            else {
                const parentEntry = this.#entries.get(owner);
                if (parentEntry?.isContainer) {
                    this.#syncChildOrder(owner._children, parentEntry.element);
                }
            }
        }
    }
    #syncChildOrder(items, parentElement) {
        let expected = parentElement.firstElementChild;
        for (const item of items) {
            if (item._clipMask) {
                continue;
            }
            const entry = this.#entries.get(item);
            if (entry) {
                if (entry.element !== expected) {
                    parentElement.insertBefore(entry.element, expected);
                }
                else {
                    expected = expected.nextElementSibling;
                }
            }
        }
    }
    #isInsideEffect(item) {
        for (let parent = item._parent; parent; parent = parent._parent) {
            const parentEntry = this.#entries.get(parent);
            if (parentEntry && !parentEntry.isContainer) {
                return true;
            }
        }
        return false;
    }
    #mountTree(item) {
        const entry = this.#mountItem(item);
        if (entry?.isContainer) {
            for (const child of item._children) {
                if (!child._clipMask) {
                    const childEntry = this.#entries.get(child) ?? this.#mountTree(child);
                    if (childEntry) {
                        entry.element.appendChild(childEntry.element);
                    }
                }
            }
        }
        return entry;
    }
    #mountItem(item) {
        const node = this.#exportItem(item, ~0);
        if (!node) {
            return undefined;
        }
        const element = createSvgNodes(node, this.#document);
        const entry = {
            element,
            node,
            isContainer: isLiveContainer(item)
        };
        this.#entries.set(item, entry);
        return entry;
    }
    #updateItem(item, entry, flags) {
        const nextNode = this.#exportItem(item, flags);
        if (!nextNode) {
            this.#unmountItem(item);
            return;
        }
        const nextIsContainer = isLiveContainer(item);
        const prevNode = entry.node;
        if (prevNode.tag !== nextNode.tag ||
            entry.isContainer !== nextIsContainer) {
            const nextElement = createSvgNodes(nextNode, this.#document);
            if (this.#preventedItems.has(item)) {
                nextElement.style.display = 'none';
            }
            entry.element.replaceWith(nextElement);
            entry.element = nextElement;
            entry.node = nextNode;
            entry.isContainer = nextIsContainer;
        }
        else {
            patchAttributes(entry.element, prevNode.attributes, nextNode.attributes);
            if (!nextIsContainer) {
                patchChildren(entry.element, prevNode.children, nextNode.children, this.#document);
            }
            entry.node = nextNode;
        }
    }
    #unmountItem(item) {
        const entry = this.#entries.get(item);
        if (entry) {
            entry.element.remove();
            this.#entries.delete(item);
        }
        this.#releaseItemDefs(item);
        this.#preventedItems.delete(item);
        if (item instanceof Raster) {
            const record = this.#blobUrls.get(item);
            if (record) {
                URL.revokeObjectURL(record.url);
                this.#blobUrls.delete(item);
            }
        }
        if (item instanceof Group) {
            for (const child of item._children) {
                this.#unmountItem(child);
            }
        }
    }
    #clearScene() {
        for (const item of [...this.#entries.keys()]) {
            this.#unmountItem(item);
        }
        this.#dirty.clear();
        this.#dirtyAll = true;
        this.#root.textContent = '';
        this.#defs.textContent = '';
        this.#defs.remove();
        this.#defsByType = {};
        this.#itemDefs.clear();
        for (const { url } of this.#blobUrls.values()) {
            URL.revokeObjectURL(url);
        }
        this.#blobUrls.clear();
        this.#preventedItems.clear();
    }
    #exportItem(item, flags) {
        const prevDefs = this.#itemDefs.get(item);
        const nextDefs = new Set();
        let stale = null;
        if (prevDefs && flags !== ChangeFlag.TRANSFORM) {
            for (const def of prevDefs) {
                if (def.version !== this.#frameVersion) {
                    stale ??= new Set();
                    stale.add(def);
                }
            }
        }
        this.#activeDefs = nextDefs;
        this.#staleDefs = stale;
        let node;
        try {
            node = exportSvgNode(item, {
                formatter: this.#formatter,
                definitions: this.#definitions,
                getRasterHref: raster => this.#getRasterHref(raster)
            });
        }
        finally {
            this.#activeDefs = null;
            this.#staleDefs = null;
        }
        for (const def of nextDefs) {
            def.users.add(item);
        }
        if (prevDefs) {
            for (const def of prevDefs) {
                if (!nextDefs.has(def)) {
                    this.#releaseDefUser(def, item);
                }
            }
        }
        if (nextDefs.size > 0) {
            this.#itemDefs.set(item, nextDefs);
        }
        else {
            this.#itemDefs.delete(item);
        }
        if (node &&
            !this.#warnedBlendMode &&
            'data-paper-blend-mode' in node.attributes) {
            this.#warnedBlendMode = true;
            console.warn(blendModeWarning);
        }
        return node;
    }
    #getDefinition(type, key) {
        const entry = this.#defsByType[type]?.get(key);
        if (!entry) {
            return undefined;
        }
        if (this.#staleDefs?.has(entry) && entry.version !== this.#frameVersion) {
            return undefined;
        }
        this.#activeDefs?.add(entry);
        return entry.node;
    }
    #addDefinition(type, key, node) {
        const map = (this.#defsByType[type] ??= new Map());
        const existing = map.get(key);
        if (existing) {
            node.attributes.id = existing.id;
            if (existing.node.tag !== node.tag) {
                const element = createSvgNodes(node, this.#document);
                existing.element.replaceWith(element);
                existing.element = element;
            }
            else {
                patchAttributes(existing.element, existing.node.attributes, node.attributes);
                patchChildren(existing.element, existing.node.children, node.children, this.#document);
            }
            existing.node = node;
            existing.version = this.#frameVersion;
            this.#staleDefs?.delete(existing);
            this.#activeDefs?.add(existing);
            return existing.id;
        }
        const count = (this.#defCounts[type] ?? 0) + 1;
        this.#defCounts[type] = count;
        const id = `${type}-${count}`;
        node.attributes.id = id;
        const element = createSvgNodes(node, this.#document);
        if (!this.#defs.parentNode) {
            this.svg.prepend(this.#defs);
        }
        this.#defs.appendChild(element);
        const entry = {
            id,
            type,
            key,
            node,
            element,
            users: new Set(),
            version: this.#frameVersion
        };
        map.set(key, entry);
        this.#activeDefs?.add(entry);
        return id;
    }
    #releaseItemDefs(item) {
        const defs = this.#itemDefs.get(item);
        if (defs) {
            for (const def of defs) {
                this.#releaseDefUser(def, item);
            }
            this.#itemDefs.delete(item);
        }
    }
    #releaseDefUser(def, item) {
        def.users.delete(item);
        if (def.users.size === 0) {
            def.element.remove();
            this.#defsByType[def.type]?.delete(def.key);
            if (!this.#defs.firstChild) {
                this.#defs.remove();
            }
        }
    }
    #getRasterHref(raster) {
        const { _image: image, _canvas: canvas } = raster;
        if (!canvas && image?.src) {
            return image.src;
        }
        if (canvas &&
            typeof canvas.toBlob === 'function' &&
            typeof URL?.createObjectURL === 'function') {
            const record = this.#blobUrls.get(raster);
            if (record && !record.dirty) {
                return record.url;
            }
            const version = (record?.version ?? 0) + 1;
            if (record) {
                record.version = version;
                record.dirty = false;
            }
            canvas.toBlob(blob => {
                if (!blob || this.#removed || !this.#entries.has(raster)) {
                    return;
                }
                const current = this.#blobUrls.get(raster);
                if (current && current.version > version) {
                    return;
                }
                const url = URL.createObjectURL(blob);
                if (current) {
                    URL.revokeObjectURL(current.url);
                }
                this.#blobUrls.set(raster, { url, version, dirty: false });
                const entry = this.#entries.get(raster);
                if (entry) {
                    entry.node.attributes.href = url;
                    setSvgAttribute(entry.element, 'href', url);
                }
            });
            if (record) {
                return record.url;
            }
        }
        return raster.toDataURL() ?? '';
    }
    // Draws what the SVG DOM doesn't hold on a 2D overlay above <svg>: item
    // onDraw handlers, selection, and hosts that draw their own items:
    #drawOverlays(project, isViewDrawn) {
        const view = this.#view;
        const hosting = project?._hosting;
        const hasDrawHandlers = (!!project &&
            (project._drawCount > 0 || Item._drawCount > 0));
        const hasSelection = !!project && project._selectionCount > 0;
        const nextPrevented = new Set();
        let draw = null;
        if (hosting && !hosting.shouldDrawItems) {
            draw = ctx => hosting.draw(ctx, view._matrix, view._pixelRatio, false);
        }
        else if (hasDrawHandlers || hasSelection) {
            const handlers = [];
            if (hasDrawHandlers) {
                const collect = (items, parentMatrix) => {
                    for (const item of items) {
                        if (!item._visible || item._clipMask) {
                            continue;
                        }
                        const worldMatrix = parentMatrix.appended(item._matrix);
                        if (item.responds('draw')) {
                            handlers.push({ item, worldMatrix });
                        }
                        if (item instanceof Group) {
                            collect(item._children, worldMatrix);
                        }
                    }
                };
                collect(project._children, new Matrix());
            }
            if (handlers.length || hasSelection) {
                draw = ctx => {
                    for (const { item, worldMatrix } of handlers) {
                        const matrix = view._matrix.appended(worldMatrix);
                        const event = new DrawEvent({
                            item,
                            context: ctx,
                            matrix,
                            pixelRatio: view._pixelRatio,
                            view
                        });
                        ctx.save();
                        matrix.applyToContext(ctx);
                        item.emit('draw', event);
                        ctx.restore();
                        if (event.prevented) {
                            nextPrevented.add(item);
                        }
                    }
                    if (hasSelection) {
                        const { handleSize } = project._scope.settings;
                        const version = project._updateVersion;
                        ctx.save();
                        ctx.lineWidth = 1;
                        for (const item of Object.values(project._selectionItems)) {
                            drawSelection(item, ctx, view._matrix, handleSize, version);
                        }
                        ctx.restore();
                    }
                };
            }
        }
        this.#overlay = drawOverlay(view, this.element, this.#overlay, isViewDrawn, draw, this.svg);
        // Hide items whose onDraw called event.preventDefault() and restore others:
        for (const item of this.#preventedItems) {
            if (!nextPrevented.has(item)) {
                const entry = this.#entries.get(item);
                if (entry) {
                    entry.element.style.display = '';
                }
            }
        }
        for (const item of nextPrevented) {
            if (!this.#preventedItems.has(item)) {
                const entry = this.#entries.get(item);
                if (entry) {
                    entry.element.style.display = 'none';
                }
            }
        }
        this.#preventedItems = nextPrevented;
    }
}
export function createSvgBackend() {
    return {
        name: 'svg',
        isSupported() {
            return !!getDocument();
        },
        create(view, target) {
            return new SvgBackend(view, resolveCanvasElement(target));
        }
    };
}
export const svgBackendFactory = createSvgBackend();
function isLiveContainer(item) {
    return item instanceof Group && !getEffectReplacement(item);
}
function getDepth(item) {
    let depth = 0;
    for (let parent = item._parent; parent; parent = parent._parent) {
        depth++;
    }
    return depth;
}
function patchAttributes(element, prev, next) {
    for (const name in prev) {
        if (!(name in next)) {
            removeSvgAttribute(element, name);
        }
    }
    for (const name in next) {
        const value = next[name];
        if (prev[name] !== value) {
            setSvgAttribute(element, name, value);
        }
    }
}
function patchChildren(element, prev, next, document) {
    if (!prev.length && !next.length) {
        return;
    }
    if (prev.length === 1 &&
        next.length === 1 &&
        typeof prev[0] === 'string' &&
        typeof next[0] === 'string') {
        if (prev[0] !== next[0]) {
            element.textContent = next[0];
        }
        return;
    }
    if (svgChildrenEqual(prev, next)) {
        return;
    }
    element.textContent = '';
    for (const child of next) {
        element.appendChild(typeof child === 'string'
            ? document.createTextNode(child)
            : createSvgNodes(child, document));
    }
}
function svgChildrenEqual(a, b) {
    if (a.length !== b.length) {
        return false;
    }
    for (let i = 0; i < a.length; i++) {
        const x = a[i];
        const y = b[i];
        if (typeof x === 'string' || typeof y === 'string') {
            if (x !== y) {
                return false;
            }
        }
        else {
            if (x.tag !== y.tag || !svgChildrenEqual(x.children, y.children)) {
                return false;
            }
            const xKeys = Object.keys(x.attributes);
            const yKeys = Object.keys(y.attributes);
            if (xKeys.length !== yKeys.length) {
                return false;
            }
            for (const key of xKeys) {
                if (x.attributes[key] !== y.attributes[key]) {
                    return false;
                }
            }
        }
    }
    return true;
}
