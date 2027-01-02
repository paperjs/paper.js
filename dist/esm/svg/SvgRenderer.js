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
import { ChangeFlag, CompoundPath, Formatter, Group, Matrix, SvgDefinitions, createSvgNodes, drawSceneOverlay, exportSvgNode, getDocument, getEffectReplacement, getSvgTransform, patchSvgNode, positionOverlay, resolveCanvasElement, setSvgAttribute, svgNamespace, xlinkNamespace } from "../internal.js";
// Non-CSS blend modes in svgExport write `data-paper-blend-mode`, which SVG
// viewers ignore and draw as `normal`.
const blendModeWarning = ('Paper.js SVG renderer: Blend modes outside CSS mix-blend-mode draw as ' +
    "'normal'.");
/**
 * Live SVG renderer for {@link View}. Keeps one SVG element per item
 * in a sibling `<svg>` placed over the view's canvas and updates changed items
 * in place. Selection, item `onDraw` handlers, and the tool's `draw` handler
 * render on a 2D overlay canvas above the `<svg>`.
 *
 * Blend modes outside CSS `mix-blend-mode` draw as `'normal'` with a single
 * warning. Best suited for scenes up to ~10,000 elements.
 */
export class SvgRenderer {
    name = 'svg';
    element;
    context = null;
    svg;
    #view;
    #document;
    #root;
    #overlay = null;
    #formatter = new Formatter();
    #definitions;
    #entries = new Map();
    #dirty = new Map();
    #dirtyAll = true;
    #drawnMatrix = null;
    #preventedItems = new Set();
    #focusPath = null;
    // The elements that dim what lies below and above the focused group, in each
    // of its owners:
    #dimmed = new Map();
    #warnedBlendMode = false;
    constructor(view, element) {
        this.#view = view;
        this.element = element;
        const document = element.ownerDocument ?? getDocument();
        this.#document = document;
        const svg = document.createElementNS(svgNamespace, 'svg');
        setSvgAttribute(svg, 'xmlns', svgNamespace);
        setSvgAttribute(svg, 'xmlns:xlink', xlinkNamespace);
        svg.setAttribute('version', '1.1');
        this.svg = svg;
        this.#root = document.createElementNS(svgNamespace, 'g');
        svg.appendChild(this.#root);
        this.#definitions = new LiveSvgDefinitions(svg);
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
        const formattedWidth = `${this.#formatter.number(width)}`;
        const formattedHeight = `${this.#formatter.number(height)}`;
        svg.setAttribute('width', formattedWidth);
        svg.setAttribute('height', formattedHeight);
        svg.setAttribute('viewBox', `0,0,${formattedWidth},${formattedHeight}`);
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
                this.#definitions.entriesByType.clip?.has(item))) {
            this.#markDirty(item._parent, ChangeFlag.COMPOSITE);
        }
        // Changes inside a group with effects invalidate the group's effect output,
        // and those of the paths of a compound path its one element:
        for (let parent = item._parent; parent; parent = parent._parent) {
            if (parent._effects?.length || parent instanceof CompoundPath) {
                this.#markDirty(parent, ChangeFlag.GEOMETRY);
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
                this.#definitions.beginFrame();
                this.#focusPath = project._getFocusPath(true);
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
            if (item._project !== project ||
                !item.isInserted() ||
                item._clipMask ||
                this.#isInsideEffect(item)) {
                this.#unmountItem(item);
            }
        }
        const syncContainer = (owner, parentElement) => {
            for (const item of owner._children) {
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
                if (entry?.isContainer) {
                    syncContainer(item, entry.element);
                }
            }
            this.#syncChildOrder(owner, parentElement);
        };
        syncContainer(project, this.#root);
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
                parentsToOrder.add(item._parent ?? project);
            }
        }
        // 2. Process remaining dirty items parents-first:
        const items = dirty.size > 1
            ? [...dirty.entries()].sort((first, second) => getDepth(first[0]) - getDepth(second[0]))
            : [...dirty.entries()];
        dirty.clear();
        for (const [item, flags] of items) {
            // Items inside of effects are part of their output, also those that were
            // just moved there:
            if (this.#isInsideEffect(item)) {
                this.#unmountItem(item);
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
                if (!wasContainer && entry.isContainer) {
                    // Group lost an effect replacement; mount its live children:
                    this.#mountChildren(item, entry);
                }
            }
        }
        // 3. Reconcile child element order only for containers with structure edits:
        for (const owner of parentsToOrder) {
            if (owner === project) {
                this.#syncChildOrder(project, this.#root);
            }
            else {
                const parentEntry = this.#entries.get(owner);
                if (parentEntry?.isContainer) {
                    this.#syncChildOrder(owner, parentEntry.element);
                }
            }
        }
    }
    #syncChildOrder(owner, parentElement) {
        const getElements = (items) => items.flatMap(item => item._clipMask ? [] : (this.#entries.get(item)?.element ?? []));
        const children = owner._children;
        const focused = this.#focusPath?.get(owner);
        let dimmed = this.#dimmed.get(owner);
        if (focused) {
            if (!dimmed) {
                dimmed = [0, 1].map(() => this.#document.createElementNS(svgNamespace, 'g'));
                this.#dimmed.set(owner, dimmed);
            }
            const { unfocusedOpacity } = this.#view._project._scope.settings;
            for (const element of dimmed) {
                setSvgAttribute(element, 'opacity', `${unfocusedOpacity}`);
            }
            const [below, above] = dimmed;
            const index = focused._index;
            orderElements(below, getElements(children.slice(0, index)));
            orderElements(above, getElements(children.slice(index + 1)));
            orderElements(parentElement, [below, ...getElements([focused]), above]);
        }
        else {
            orderElements(parentElement, getElements(children));
            dimmed?.forEach(element => element.remove());
            this.#dimmed.delete(owner);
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
            this.#mountChildren(item, entry);
        }
        return entry;
    }
    #mountChildren(item, entry) {
        for (const child of item._children) {
            if (!child._clipMask && !this.#entries.has(child)) {
                this.#mountTree(child);
            }
        }
        this.#syncChildOrder(item, entry.element);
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
        const nextElement = patchSvgNode(entry.element, entry.node, nextNode, this.#document, {
            replace: entry.isContainer !== nextIsContainer,
            patchChildren: !nextIsContainer
        });
        if (nextElement !== entry.element && this.#preventedItems.has(item)) {
            nextElement.style.display = 'none';
        }
        if (entry.isContainer && !nextIsContainer) {
            // Group gained an effect replacement; unmount its live children:
            for (const child of item._children) {
                this.#unmountItem(child);
            }
        }
        entry.element = nextElement;
        entry.node = nextNode;
        entry.isContainer = nextIsContainer;
    }
    #unmountItem(item) {
        const entry = this.#entries.get(item);
        if (entry) {
            entry.element.remove();
            this.#entries.delete(item);
        }
        this.#definitions.release(item);
        this.#preventedItems.delete(item);
        this.#dimmed.delete(item);
        if (item instanceof Group) {
            for (const child of item._children) {
                this.#unmountItem(child);
            }
        }
    }
    #clearScene() {
        this.#entries.clear();
        this.#dirty.clear();
        this.#dirtyAll = true;
        this.#root.textContent = '';
        this.#definitions.clear();
        this.#preventedItems.clear();
        this.#dimmed.clear();
    }
    #exportItem(item, flags) {
        const node = this.#definitions.track(item, flags !== ChangeFlag.TRANSFORM, () => exportSvgNode(item, {
            formatter: this.#formatter,
            definitions: this.#definitions
        }));
        if (node &&
            !this.#warnedBlendMode &&
            'data-paper-blend-mode' in node.attributes) {
            this.#warnedBlendMode = true;
            console.warn(blendModeWarning);
        }
        return node;
    }
    // Draws what the SVG DOM doesn't hold on a 2D overlay above <svg>: item
    // onDraw handlers, selection, and hosts that draw their own items:
    #drawOverlays(project, isViewDrawn) {
        const { overlay, prevented } = drawSceneOverlay(this.#view, this.element, this.#overlay, project, isViewDrawn, { anchor: this.svg });
        this.#overlay = overlay;
        // Hide the items that their onDraw handlers replaced, and show others again:
        if (prevented) {
            for (const item of [...this.#preventedItems, ...prevented]) {
                const entry = this.#entries.get(item);
                if (entry) {
                    entry.element.style.display = prevented.has(item) ? 'none' : '';
                }
            }
            this.#preventedItems = prevented;
        }
    }
}
export function createSvgRenderer() {
    return {
        name: 'svg',
        isSupported() {
            return !!getDocument();
        },
        create(view, target) {
            return new SvgRenderer(view, resolveCanvasElement(target));
        }
    };
}
export const svgRendererFactory = createSvgRenderer();
class LiveSvgDefinitions extends SvgDefinitions {
    entriesByType = {};
    #svg;
    #defs;
    #itemEntries = new Map();
    #active = null;
    #stale = null;
    #version = 0;
    constructor(svg) {
        super();
        this.#svg = svg;
        this.#defs = svg.ownerDocument.createElementNS(svgNamespace, 'defs');
    }
    beginFrame() {
        this.#version++;
    }
    // @override
    get(type, key) {
        const entry = this.entriesByType[type]?.get(key);
        if (!entry ||
            (this.#stale?.has(entry) && entry.version !== this.#version)) {
            return undefined;
        }
        this.#active?.add(entry);
        return entry.node;
    }
    // @override
    add(type, key, node) {
        const map = (this.entriesByType[type] ??= new Map());
        const existing = map.get(key);
        if (existing) {
            node.attributes.id = existing.id;
            existing.element = patchSvgNode(existing.element, existing.node, node, this.#defs.ownerDocument);
            existing.node = node;
            existing.version = this.#version;
            this.#stale?.delete(existing);
            this.#active?.add(existing);
            return existing.id;
        }
        const used = new Set([...map.values()].map(entry => entry.id));
        let index = 1;
        while (used.has(`${this.prefix}${type}-${index}`)) {
            index++;
        }
        const id = `${this.prefix}${type}-${index}`;
        node.attributes.id = id;
        const element = createSvgNodes(node, this.#defs.ownerDocument);
        if (!this.#defs.parentNode) {
            this.#svg.prepend(this.#defs);
        }
        this.#defs.appendChild(element);
        const entry = {
            id,
            type,
            key,
            node,
            element,
            users: new Set(),
            version: this.#version
        };
        map.set(key, entry);
        this.#active?.add(entry);
        return id;
    }
    track(item, refresh, callback) {
        const previous = this.#itemEntries.get(item);
        const next = new Set();
        let stale = null;
        if (previous && refresh) {
            for (const entry of previous) {
                if (entry.version !== this.#version) {
                    stale ??= new Set();
                    stale.add(entry);
                }
            }
        }
        this.#active = next;
        this.#stale = stale;
        try {
            return callback();
        }
        finally {
            this.#active = null;
            this.#stale = null;
            for (const entry of next) {
                entry.users.add(item);
            }
            if (previous) {
                for (const entry of previous) {
                    if (!next.has(entry)) {
                        this.#releaseUser(entry, item);
                    }
                }
            }
            if (next.size > 0) {
                this.#itemEntries.set(item, next);
            }
            else {
                this.#itemEntries.delete(item);
            }
        }
    }
    release(item) {
        const entries = this.#itemEntries.get(item);
        if (entries) {
            for (const entry of entries) {
                this.#releaseUser(entry, item);
            }
            this.#itemEntries.delete(item);
        }
    }
    clear() {
        this.entriesByType = {};
        this.#itemEntries.clear();
        this.#defs.textContent = '';
        this.#defs.remove();
    }
    #releaseUser(entry, item) {
        entry.users.delete(item);
        if (entry.users.size === 0) {
            entry.element.remove();
            this.entriesByType[entry.type]?.delete(entry.key);
            if (!this.#defs.firstChild) {
                this.#defs.remove();
            }
        }
    }
}
// Places the elements first in the parent and in this order, only moving those
// that aren't there yet:
function orderElements(parent, elements) {
    let expected = parent.firstElementChild;
    for (const element of elements) {
        if (element === expected) {
            expected = expected.nextElementSibling;
        }
        else {
            parent.insertBefore(element, expected);
        }
    }
}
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
