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
import { Color, DrawEvent, Group, Item, ItemSelection, Matrix, PixelCover, Point, Rectangle, Size, SymbolItem, blend, clamp, drawPathSelection, getCanvas, getContext, getDashPattern, getInheritedKey, getPathSegments, getStrokeAlignment, getWindow, isInheritingStyle, keepInherited, nativeBlendModes, releaseCanvas, maxKeptArea, resetContext, withInheritedStyle } from "../internal.js";
const { PI, abs, hypot, max, min } = Math;
const zeroPoint = new Point();
const pathCoords = [];
const positionDeltas = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export const defaultSelectedColor = '#009dec';
export function getDimming(project) {
    const path = project._getFocusPath(true);
    const phases = ['below', 'inside', 'above'];
    return (path && {
        path,
        opacity: clamp(project._scope.settings.unfocusedOpacity, 0, 1),
        // Leave out the sides on which nothing is drawn:
        phases: phases.filter(phase => (phase === 'inside' ||
            [...path].some(([owner, child]) => (child && (phase === 'below'
                ? child._index > 0 || child._parent?.responds('draw')
                : child._index < owner._children.length - 1)))))
    });
}
// Returns the range of the children to draw in the phase of the dimming,
// including the one that leads to the group, which skips itself where it isn't
// drawn, see drawItem():
export function getDrawnRange(owner, dimming) {
    const phase = dimming?.phase;
    const index = phase && dimming.path.get(owner)?._index;
    return {
        from: index != null && phase !== 'below' ? index : 0,
        to: index != null && phase !== 'above' ? index + 1 : owner._children.length
    };
}
// Yields the context and the parameters to draw each phase of the dimming
// with. What lies below the group is then faded in place, as the canvas holds
// nothing else yet, while what lies above it needs a canvas of its own:
export function* drawPhases(ctx, param) {
    const { dimming } = param;
    if (dimming) {
        const { width, height } = ctx.canvas;
        for (const phase of dimming.phases) {
            const above = phase === 'above' ? takeLargeContext(new Size(width, height)) : null;
            above?.setTransform(ctx.getTransform());
            yield [
                above ?? ctx,
                Object.assign(Object.create(param), { dimming: { ...dimming, phase } })
            ];
            if (phase !== 'inside') {
                ctx.save();
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.globalAlpha = dimming.opacity;
                if (above) {
                    ctx.drawImage(above.canvas, 0, 0);
                    keepLargeContext(above);
                }
                else {
                    ctx.globalCompositeOperation = 'destination-in';
                    ctx.fillStyle = 'black';
                    ctx.fillRect(0, 0, width, height);
                }
                ctx.restore();
            }
        }
    }
    else {
        yield [ctx, param];
    }
}
export function createDrawState(version) {
    return {
        version,
        isolations: 0,
        hasLargeIsolations: false,
        needsPieces: false
    };
}
// The shared canvases, for each depth of nesting, so that none is drawn into
// after it was drawn from:
const sharedShelves = [];
// In Chrome, each image drawn from a canvas of more than about 32 MB waits
// for the GPU, so the shared canvases stay well below that:
export const maxPageSize = 2048;
// Items above this area gain little from sharing a canvas, of which they
// would take most. They draw through the large canvases instead:
const maxSharedArea = maxPageSize * maxPageSize / 4;
// Canvases of the size of the shared ones, for the items that views draw
// through a canvas of their own that is too large for releaseCanvas() to keep
// its pixels. Allocating these anew for each item and update takes Safari
// tens of milliseconds, so a few are kept until a view draws all without
// them, see releaseLargeCanvases():
const largeCanvases = [];
const maxLargeCanvases = 3;
let hasTakenLarge = false;
// Releases the large canvases if none was taken since the last call, for
// views to call after drawing all:
export function releaseLargeCanvases() {
    if (!hasTakenLarge) {
        largeCanvases.splice(0).forEach(releaseCanvas);
    }
    hasTakenLarge = false;
}
function takeLargeContext(size) {
    hasTakenLarge = true;
    const index = largeCanvases.findIndex(({ canvas }) => size.equals(canvas));
    const [ctx] = index >= 0 ? largeCanvases.splice(index, 1) : [];
    if (ctx) {
        resetContext(ctx);
    }
    return ctx ?? getContext(size);
}
// Keeps the large canvas, in place of the oldest if there are enough:
function keepLargeContext(ctx) {
    if (largeCanvases.push(ctx) > maxLargeCanvases) {
        releaseCanvas(largeCanvases.shift());
    }
}
// Returns the size of the shared canvases for a canvas that is drawn into.
// Items that cover it take a pixel more, see drawItem():
function getPageSize({ width, height }) {
    return new Size(min(width + 1, maxPageSize), min(height + 1, maxPageSize));
}
// Draws the items that need a canvas of their own, and those inside of them,
// into shared canvases, before the project draws them from there in their
// place among the others. In Chrome, each change between drawing into a
// canvas and drawing from it waits for the GPU, which this does once for each
// depth of nesting instead of once for each item.
// This happens in steps, one for each item, for callers that spread a draw
// across frames. Those pass shelves of their own, as another draw in between
// would fill the shared ones again, and release them once they are through,
// see releaseShelves():
export function* drawIsolatedItems(items, ctx, param, shelves = sharedShelves) {
    const isolation = (param.isolation = { tasks: [], depth: 0 });
    const collecting = Object.assign(Object.create(param), { isCollecting: true });
    for (const item of items) {
        drawItem(item, ctx, collecting);
    }
    const size = getPageSize(ctx.canvas);
    for (const [depth, tasks] of isolation.tasks.entries()) {
        // Groups without such items of their own leave their depth empty:
        if (!tasks?.length) {
            continue;
        }
        const shelf = (shelves[depth] ??= {
            pages: [],
            size,
            ctx: null,
            x: 0,
            y: 0,
            height: 0
        });
        if (!size.equals(shelf.size)) {
            shelf.pages.splice(0).forEach(releaseCanvas);
            shelf.size = size;
        }
        shelf.ctx = null;
        const first = tasks[0];
        const taskParam = Object.assign(Object.create(param), {
            isCollecting: false,
            target: { item: first.item, shelf },
            matrices: [first.matrix]
        });
        for (const { item, ctx, param: itemParam, matrix, strokeMatrix } of tasks) {
            const drawParam = itemParam === collecting
                ? taskParam
                : Object.assign(Object.create(itemParam), {
                    isCollecting: false,
                    target: taskParam.target,
                    matrices: taskParam.matrices
                });
            drawParam.target.item = item;
            drawParam.matrices[0] = matrix;
            drawItem(item, ctx, drawParam, strokeMatrix);
            yield;
        }
        // Release the canvases that this draw didn't need:
        const count = shelf.ctx ? shelf.pages.indexOf(shelf.ctx) + 1 : 0;
        shelf.pages.splice(count).forEach(releaseCanvas);
    }
}
// Releases the canvases of shelves that a draw in steps had for itself:
export function releaseShelves(shelves) {
    for (const shelf of shelves.splice(0)) {
        shelf?.pages.forEach(releaseCanvas);
    }
}
// Whether an item draws its children directly into the canvas that it is
// drawn into, one after the other, so that it can be drawn in steps of some
// of them, see Project#_drawSteps(). The others need them all at once: on a
// canvas of their own, in a draw handler or as the input of effects:
export function canDrawInSteps(item) {
    return (item instanceof Group &&
        item._opacity === 1 &&
        item._blendMode === 'normal' &&
        !item.isolated &&
        !item._buffered &&
        !item.responds('draw') &&
        !item.getEffectOutput() &&
        !item._style._getPaint().shadow);
}
// Returns the bounds of what the item draws, in the coordinates of the canvas.
// Items only cache their bounds in the coordinates of their parent, where
// strokes that don't scale have their width too. Take these where the way
// from there only scales evenly and shifts, as in views that zoom and scroll,
// which keeps them exact:
function getViewBounds(item, matrix, viewMatrix, parentMatrix) {
    const outer = viewMatrix?.appended(parentMatrix) ?? parentMatrix;
    const [a, b, c, d] = outer._values;
    return b === 0 && c === 0 && abs(a) === abs(d)
        ? outer._transformBounds(item.getPreviewBounds())
        : item.getPreviewBounds(matrix);
}
// Returns the place of an area of the given size on the shelf's canvas that
// is being filled, moving on to the next one when it is full, or null if the
// area is larger than these canvases, or too large to share one:
function takeArea(shelf, { width, height }) {
    const { pages, size } = shelf;
    if (width > size.width ||
        height > size.height ||
        width * height > maxSharedArea) {
        return null;
    }
    if (shelf.x + width > size.width) {
        shelf.x = 0;
        shelf.y += shelf.height;
        shelf.height = 0;
    }
    if (!shelf.ctx || shelf.y + height > size.height) {
        const index = shelf.ctx ? pages.indexOf(shelf.ctx) + 1 : 0;
        const ctx = pages[index];
        if (ctx) {
            ctx.clearRect(0, 0, size.width, size.height);
        }
        shelf.ctx = pages[index] ??= getContext(size);
        shelf.x = shelf.y = shelf.height = 0;
    }
    const origin = new Point(shelf.x, shelf.y);
    shelf.x += width;
    shelf.height = max(shelf.height, height);
    return origin;
}
// Returns the area that an item covers when its project draws it, in project
// coordinates, with what its selection draws around it:
export function getDrawnBounds(item, parentMatrix, padding) {
    let bounds = item.getPreviewBounds();
    // Groups hold selected items too, once there are any, and a selected group
    // draws the selection of its children. Hosts load theirs while they are
    // drawn, so the project is only asked now:
    const isSelected = (padding && (item._selection ||
        item._project._selectionCount > 0 && (item._children ||
            hasSelectedAncestor(item))));
    if (isSelected) {
        bounds = bounds.unite((item instanceof Group &&
            (item._selection & ItemSelection.ITEM || hasSelectedAncestor(item)))
            ? getUnclippedHandleBounds(item)
            : item.getBounds({ handle: true }));
        if (item._selection & ItemSelection.POSITION) {
            bounds = bounds.include(item.position);
        }
    }
    if (!parentMatrix.isIdentity()) {
        bounds = parentMatrix._transformBounds(bounds, bounds);
    }
    return isSelected ? bounds.expand(padding * 2) : bounds;
}
export function getViewMatrix(param) {
    const globalMatrix = param.matrices.at(-1);
    return param.viewMatrix
        ? param.viewMatrix.appended(globalMatrix)
        : globalMatrix;
}
// Sets the styles of path-like items on the canvas context, also for text,
// which passes the style of each of its runs:
export function setStyles(item, ctx, param, strokeMatrix, style = item._style) {
    const { fill, stroke } = style._getPaint();
    if (fill) {
        ctx.fillStyle = fill
            ._toPaint(item)
            ._toCanvasStyle(ctx, item._matrix, strokeMatrix);
    }
    if (stroke) {
        setStrokeStyle(item, ctx, stroke, stroke.width, strokeMatrix);
    }
    // The shadow is the item's, also for text, which passes the styles of
    // its runs. Items whose shadow is cast when compositing them don't
    // draw it, see drawItem():
    if (!param.dontShadow && item._style._getPaint().shadow) {
        setShadow(item, ctx, param);
    }
}
function setStrokeStyle(item, ctx, stroke, width, strokeMatrix) {
    ctx.strokeStyle = stroke.color
        ._toPaint(item)
        ._toCanvasStyle(ctx, item._matrix, strokeMatrix);
    ctx.lineWidth = width;
    ctx.lineJoin = stroke.join;
    ctx.lineCap = stroke.cap;
    ctx.miterLimit = stroke.miterLimit;
    if (stroke.dashArray) {
        ctx.setLineDash(stroke.dashArray);
        ctx.lineDashOffset = stroke.dashOffset;
    }
}
// Fills and strokes the geometry of Path, CompoundPath and Shape, keeping a
// Path2D outline across redraws when it isn't transformed per view:
export function drawOutlined(item, ctx, param, strokeMatrix) {
    const paint = item._style._getPaint();
    const { stroke } = paint;
    const fill = paint.fill?._toPaint(item);
    if (fill || stroke) {
        // Hosts and workers without a window provide Path2D globally. Not where
        // drawn through the stroke matrix, which changes with the view:
        const Path2D = !strokeMatrix && (getWindow()?.Path2D ?? globalThis.Path2D);
        let outline = Path2D ? item._outline : undefined;
        if (Path2D) {
            // Items drawn again without changing keep their outline. The first draw
            // after a change only marks them, so items that change on each frame
            // don't build outlines they never reuse:
            if (outline === null) {
                outline = item._outline = new Path2D();
                item._drawGeometry(outline, null);
            }
            else if (!outline) {
                item._outline = null;
            }
        }
        if (!outline) {
            ctx.beginPath();
            item._drawGeometry(ctx, strokeMatrix ?? null);
        }
        const matrix = item._matrix;
        const isStrokeFirst = !!stroke && paint.paintOrder === 'stroke';
        const alignment = stroke ? getStrokeAlignment(item) : 'center';
        const hasShadow = !param.dontShadow && !!paint.shadow;
        if (fill) {
            ctx.fillStyle = fill._toCanvasStyle(ctx, matrix, strokeMatrix);
        }
        if (stroke) {
            setStrokeStyle(item, ctx, stroke, 
            // Aligned strokes are centred strokes of twice the width, clipped to
            // one side of the path, see strokeItem():
            alignment === 'center' ? stroke.width : stroke.width * 2, strokeMatrix);
        }
        if (hasShadow) {
            setShadow(item, ctx, param);
        }
        const outlineArg = outline || undefined;
        // If shadowColor is defined, clear it after the first paint, so it
        // won't be applied to both fill and stroke.
        if (isStrokeFirst) {
            strokeItem(item, ctx, strokeMatrix, alignment, !!fill && !outlineArg, outlineArg);
            if (hasShadow) {
                ctx.shadowColor = 'rgba(0,0,0,0)';
            }
        }
        if (fill) {
            // Elliptical radial gradients are drawn as circles, through
            // the matrix that stretches them, see Color#_toCanvasStyle():
            const ellipse = fill._getEllipseMatrix(matrix, strokeMatrix);
            if (ellipse) {
                // An outline would be filled through the matrix too, so define the
                // geometry on the context before it's applied:
                if (outlineArg) {
                    ctx.beginPath();
                    item._drawGeometry(ctx, null);
                }
                ctx.save();
                ellipse.applyToContext(ctx);
                ctx.fillStyle = fill._toCanvasStyle(ctx, matrix, strokeMatrix, ellipse);
            }
            const { fillRule } = paint;
            if (outlineArg && !ellipse) {
                ctx.fill(outlineArg, fillRule);
            }
            else {
                ctx.fill(fillRule);
            }
            if (ellipse) {
                ctx.restore();
            }
            if (hasShadow) {
                ctx.shadowColor = 'rgba(0,0,0,0)';
            }
        }
        if (stroke && !isStrokeFirst) {
            strokeItem(item, ctx, strokeMatrix, alignment, false, outlineArg);
        }
    }
}
// Strokes the path defined on the canvas context. Dashes aligned to corners
// are fitted to each path of the item, so each is stroked on its own with its
// pattern, and the item's geometry is defined again for a fill after it. The
// item keeps the patterns until it changes, except where the stroke matrix
// fits them to the view, one for each dash array of symbol items.
// Aligned strokes are clipped to the inside or the outside of the item's
// geometry:
function strokeItem(item, ctx, strokeMatrix, alignment, isFillAfter, outline) {
    const { fillRule, stroke } = item._style._getPaint();
    const matrix = strokeMatrix ?? null;
    const isAligned = alignment !== 'center';
    if (isAligned) {
        ctx.save();
        if (alignment === 'inside') {
            if (outline) {
                ctx.clip(outline, fillRule);
            }
            else {
                ctx.clip(fillRule);
            }
        }
        else {
            // The outside is the canvas around the geometry, under the even-odd
            // rule. Define the geometry again after it, for the stroke:
            ctx.beginPath();
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
            ctx.restore();
            item._drawGeometry(ctx, matrix);
            ctx.clip('evenodd');
            ctx.beginPath();
            item._drawGeometry(ctx, matrix);
        }
    }
    let dashes = null;
    if (stroke?.dashArray && stroke.dashAlignment === 'corners') {
        if (matrix) {
            dashes = getAlignedDashes(item, matrix);
        }
        else {
            const key = getInheritedKey(['dashArray']);
            const results = (item._alignedDashes ??= new Map());
            dashes = (results.get(key) ??
                keepInherited(results, key, getAlignedDashes(item, null)));
        }
    }
    if (dashes) {
        for (const { path, pattern } of dashes) {
            ctx.beginPath();
            drawPathValues(ctx, path);
            ctx.setLineDash(pattern.dashArray);
            ctx.lineDashOffset = pattern.dashOffset;
            ctx.stroke();
        }
        if (isFillAfter) {
            ctx.beginPath();
            item._drawGeometry(ctx, matrix);
        }
    }
    else if (outline) {
        ctx.stroke(outline);
    }
    else {
        ctx.stroke();
    }
    if (isAligned) {
        ctx.restore();
    }
}
// Returns the paths of the item with their dash patterns aligned to their
// corners, or null if it has no paths:
function getAlignedDashes(item, matrix) {
    const { dashArray } = item._style;
    return (item._getPathValues?.(matrix).map(path => ({
        path,
        pattern: getDashPattern(path, dashArray, 0, 'corners')
    })) ?? null);
}
// Draws the path, transformed by the matrix if there is one:
export function drawPathValues(ctx, path, matrix) {
    const segments = getPathSegments(path);
    if (!segments.length)
        return;
    let length = 0;
    for (const [[x, y], [inX, inY], [outX, outY]] of segments) {
        pathCoords[length++] = x + inX;
        pathCoords[length++] = y + inY;
        pathCoords[length++] = x;
        pathCoords[length++] = y;
        pathCoords[length++] = x + outX;
        pathCoords[length++] = y + outY;
    }
    matrix?.transform(pathCoords, pathCoords, length / 2);
    ctx.moveTo(pathCoords[2], pathCoords[3]);
    const end = path.closed ? length : length - 6;
    for (let i = 0; i < end; i += 6) {
        const j = (i + 6) % length;
        const x = pathCoords[j + 2];
        const y = pathCoords[j + 3];
        // Straight sides are lines, as paths draw them:
        if (pathCoords[j] === x &&
            pathCoords[j + 1] === y &&
            pathCoords[i + 4] === pathCoords[i + 2] &&
            pathCoords[i + 5] === pathCoords[i + 3]) {
            ctx.lineTo(x, y);
        }
        else {
            ctx.bezierCurveTo(pathCoords[i + 4], pathCoords[i + 5], pathCoords[j], pathCoords[j + 1], x, y);
        }
    }
    if (path.closed) {
        ctx.closePath();
    }
}
export function setShadow(item, ctx, param, viewMatrix = getViewMatrix(param)) {
    // In Canvas, shadows unfortunately ignore all transformations
    // completely. As almost no browser supports ctx.currentTransform,
    // we need to calculate our own here, and then use it to transform
    // the shadow-blur and offset accordingly.
    // Only items with shadows draw them, see Style#_getPaint():
    const { color, blur, offset } = item._style._getPaint().shadow;
    const pixelRatio = param.pixelRatio || 1;
    const [a, b, c, d] = viewMatrix._values;
    const { x, y } = offset;
    ctx.shadowColor = color._toCanvasStyle(ctx);
    ctx.shadowBlur = abs(blur) * pixelRatio * hypot(a, b);
    ctx.shadowOffsetX = (a * x + c * y) * pixelRatio;
    ctx.shadowOffsetY = (b * x + d * y) * pixelRatio;
}
// Adds the geometry of the item, or of what its effects make of it, to the
// current path of the context, through its matrix, or `parentMatrix` appended
// with it. Items that aren't drawn add none:
export function drawGeometry(item, ctx, parentMatrix) {
    if (isDrawn(item)) {
        // The output of the effects sits in the item's coordinates, through its
        // own matrix, see Item#effects:
        const output = item.getEffectOutput();
        const target = output ?? item;
        const matrix = output ? item._matrix.appended(output._matrix) : item._matrix;
        const mx = parentMatrix
            ? parentMatrix.appended(matrix)
            : matrix._orNullIfIdentity();
        target._drawGeometry?.(ctx, mx);
    }
}
// Clips the context with the geometry of the item, unless the item isn't drawn:
export function clipToGeometry(item, ctx) {
    if (isDrawn(item)) {
        ctx.beginPath();
        drawGeometry(item, ctx);
        // The fill rule of compound paths (#1361):
        ctx.clip(item.fillRule);
    }
}
// Adds the rectangle to the current path of the context, through the matrix
// if there is one:
export function drawRectangle(ctx, rect, matrix) {
    if (matrix) {
        const corners = matrix._transformCorners(rect);
        ctx.moveTo(corners[0], corners[1]);
        for (let i = 2; i < 8; i += 2) {
            ctx.lineTo(corners[i], corners[i + 1]);
        }
        ctx.closePath();
    }
    else {
        ctx.rect(rect.x, rect.y, rect.width, rect.height);
    }
}
function isDrawn(item) {
    return item._visible && item._opacity !== 0 && item._matrix.isInvertible();
}
export function drawItem(item, ctx, param, parentStrokeMatrix) {
    const { state } = param;
    // Bail out if no actual drawing is required, or when collecting the items
    // that need a canvas of their own, for those that plainly don't:
    if (!item._visible ||
        item._opacity === 0 ||
        param.isCollecting &&
            item._opacity === 1 &&
            item._blendMode === 'normal' &&
            !(item instanceof Group) &&
            !item._style._getPaint().shadow) {
        return;
    }
    // Keep calculating the current global matrix, by keeping a history
    // and pushing / popping as we go along.
    const { matrices } = param;
    const matrix = item._matrix;
    const parentMatrix = matrices.at(-1);
    // Views skip the items outside of the area that they draw, and keep the
    // area of each item for when it changes, see View#_invalidate(). Unchanged
    // items keep theirs, but those of groups change with their children:
    const { areas } = param;
    if (areas && param.updateMatrix && !item._clipMask) {
        let bounds = item._drawnBounds;
        const isMoved = param.isMoved || !bounds;
        if (isMoved || item._children) {
            bounds = item._drawnBounds = getDrawnBounds(item, parentMatrix, param.padding);
        }
        if (!intersectsAny(bounds, areas)) {
            // Leave out the selections of the item and its children too, see
            // isItemShown():
            item._skippedVersion = state.version;
            // Its children don't know yet that they are drawn elsewhere:
            if (isMoved && item._children) {
                item._drawnBounds = null;
            }
            return;
        }
        if (isMoved && !param.isMoved && item._children) {
            param = Object.assign(Object.create(param), { isMoved });
        }
    }
    const isIdentity = matrix.isIdentity();
    const globalMatrix = isIdentity
        ? parentMatrix
        : parentMatrix.appended(matrix);
    // If the item is not invertible, do not draw it. It appears to be a
    // good idea generally to not draw in such circumstances, e.g. SVG
    // handles it the same way.
    if (!globalMatrix.isInvertible()) {
        return;
    }
    // Only keep track of transformation if told so. See Project#draw()
    matrices.push(globalMatrix);
    if (param.updateMatrix) {
        // Remember the parent's global matrix that this one is built from,
        // see Item#globalMatrix. Layers start from identity, not a parent.
        item._globalMatrix = globalMatrix;
        item._parentGlobalMatrix = item._parent && parentMatrix;
    }
    // If the item has a blendMode or is defining an opacity, draw it on
    // a temporary canvas first and composite the canvas afterwards.
    // Paths with an opacity < 1 that both define a fillColor
    // and strokeColor also need to be drawn on a temporary canvas
    // first, since otherwise their stroke is drawn half transparent
    // over their fill.
    const blendMode = item._blendMode;
    const opacity = clamp(item._opacity, 0, 1);
    const isNormalBlend = blendMode === 'normal';
    const isNativeBlend = !isNormalBlend && nativeBlendModes[blendMode];
    const paint = item._style._getPaint();
    // Canvas fills and strokes separately, so items with both can only
    // cast the shadow of one. Draw them on a temporary canvas, and cast
    // the shadow when compositing it, which native blending can. Groups
    // don't draw the shadows of their children, so read the item's own
    // (#892). The fill and stroke of text are those of its runs:
    const hasShadow = ((isNormalBlend || isNativeBlend) &&
        !!paint.shadow &&
        item.hasFill() &&
        item.hasStroke());
    // Get the transformation matrix for non-scaling strokes, set on the item
    // itself:
    const needsStrokeMatrix = (!parentStrokeMatrix &&
        item._canScaleStroke &&
        !!paint.stroke &&
        !paint.stroke.scaling);
    const hasEffects = item._hasEffects();
    let viewMatrix = needsStrokeMatrix || hasEffects ? getViewMatrix(param) : undefined;
    const strokeMatrix = parentStrokeMatrix
        ? parentStrokeMatrix.appended(matrix)
        : needsStrokeMatrix
            ? viewMatrix
            : null;
    const effectMatrix = strokeMatrix ?? (hasEffects ? viewMatrix : null);
    // Determine if we can draw directly, or if we need to draw into a
    // separate canvas and then composite onto the main canvas.
    const isDirect = (!hasShadow && (
    // e.g. CompoundPath
    (isNormalBlend &&
        opacity === 1 &&
        !(item instanceof Group && item.isolated)) ||
        // If native blending is possible, see if the item allows it
        (isNativeBlend || isNormalBlend && opacity < 1) &&
            item._canComposite() &&
            // The output of effects is drawn as an item of its own, which sets
            // its own opacity and blend mode:
            !item._getEffectOutput(effectMatrix)));
    const { isolation, target } = param;
    if (isolation && param.isCollecting) {
        // Find the items to draw into shared canvases inside of groups first,
        // then add this one after the deepest of them. Our own blend modes
        // read the pixels of their canvas, and buffered groups keep theirs:
        const outer = isolation.depth;
        isolation.depth = 0;
        if (item instanceof Group && !item._buffered) {
            item._draw(ctx, param);
        }
        matrices.pop();
        let { depth } = isolation;
        if (!isDirect && (isNormalBlend || isNativeBlend) && !item._buffered) {
            ;
            (isolation.tasks[depth++] ??= []).push({
                item,
                ctx,
                param,
                matrix: parentMatrix,
                strokeMatrix: parentStrokeMatrix
            });
        }
        isolation.depth = max(outer, depth);
        return;
    }
    // The owners of the focused group take part in all phases of the dimming, or
    // go through them on their own canvas. The group is only drawn inside:
    const { dimming } = param;
    const phase = dimming?.phase;
    const focused = dimming?.path.get(item);
    const isInPhases = !!focused && isDirect;
    if (phase &&
        phase !== 'inside' &&
        focused !== undefined &&
        !isInPhases) {
        matrices.pop();
        return;
    }
    const isTarget = target?.item === item;
    const pixelRatio = param.pixelRatio || 1;
    // Set when drawing into a temporary canvas, not directly:
    let mainCtx;
    let itemOffset;
    let prevOffset;
    let itemSize;
    let buffer = null;
    let isFresh = false;
    let isLarge = false;
    // Where the item was drawn into a shared canvas, see drawIsolatedItems():
    const area = isolation && item._drawnArea?.version === state.version
        ? item._drawnArea
        : null;
    if (area) {
        isFresh = true;
        mainCtx = ctx;
        prevOffset = param.offset;
        ({ ctx, offset: itemOffset, size: itemSize } = area);
    }
    else if (!isDirect) {
        state.isolations++;
        // Buffered groups drawn by a view keep their temporary canvas, and
        // only draw into it again when it's stale, see Group#buffered.
        // A clip item isn't part of the group, nor is a symbol item that provides
        // its style, so their changes wouldn't make the buffer stale:
        buffer =
            item._buffered && param.view && !param.clipItem && !isInheritingStyle()
                ? (item._buffer ??= {})
                : null;
        viewMatrix = getViewMatrix(param);
        isFresh = (!!buffer &&
            buffer.version === param.bufferVersion &&
            viewMatrix.equals(buffer.matrix));
        // Apply the parent's global matrix to the calculation of correct
        // bounds, with what effects and shadows draw (#1628).
        let bounds = isFresh
            ? buffer.bounds
            : getViewBounds(item, viewMatrix, param.viewMatrix, parentMatrix);
        if (buffer) {
            buffer.matrix = viewMatrix;
            buffer.version = param.bufferVersion;
            buffer.bounds = bounds;
        }
        // Only cover the part of the bounds that is visible on the canvas
        // that we're drawing into (#1644). NOTE: Item#rasterize() doesn't
        // set param.offset, so new Point() turns it into 0, 0.
        const { canvas } = ctx;
        const { offset } = param;
        bounds = bounds.intersect(offset?.x ?? 0, offset?.y ?? 0, canvas.width / pixelRatio, canvas.height / pixelRatio);
        // Views draw in pieces what doesn't fit the canvases that are kept, see
        // CanvasView#update():
        if (max(bounds.width, bounds.height) * pixelRatio > maxPageSize) {
            state.needsPieces = true;
        }
        // Nor more than the part of the view that an update draws, with two
        // pixels around it: where a canvas cuts a curve, its antialiasing differs.
        // Shadows are cast by all of the item, and buffers are kept:
        if (param.clip && !hasShadow && !buffer) {
            bounds = bounds.intersect(param.clip.expand(4));
        }
        if (bounds.width <= 0 || bounds.height <= 0) {
            // Item won't be drawn so its global matrix needs to be removed
            // from the stack (#1561).
            matrices.pop();
            return;
        }
        // Store previous offset and save the main context, so we can
        // draw onto it later.
        prevOffset = param.offset;
        // Floor the offset and ceil the size, so we don't cut off any
        // antialiased pixels when drawing onto the temporary canvas.
        const { left, top, width, height } = bounds;
        itemOffset = param.offset = new Point(left, top).floor();
        itemSize = new Size(width, height)
            .ceil()
            .add(1)
            .multiply(pixelRatio)
            .ceil();
        // Set ctx to the context of the temporary canvas, so we draw onto
        // it, instead of the mainCtx. It may be larger than itemSize,
        // since only that part of it is composited:
        mainCtx = ctx;
        if (buffer) {
            let bufferCanvas = buffer.canvas;
            isFresh = (isFresh &&
                itemOffset.equals(buffer.offset) &&
                itemSize.equals(buffer.size));
            if (!bufferCanvas ||
                bufferCanvas.width < itemSize.width ||
                bufferCanvas.height < itemSize.height) {
                // In Chrome, OffscreenCanvas stays fast with many paths
                // where a detached canvas element doesn't:
                bufferCanvas = buffer.canvas = globalThis.OffscreenCanvas
                    ? new OffscreenCanvas(itemSize.width, itemSize.height)
                    : getCanvas(itemSize);
                isFresh = false;
            }
            buffer.offset = itemOffset;
            buffer.size = itemSize;
            ctx = bufferCanvas.getContext('2d');
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            if (!isFresh) {
                ctx.clearRect(0, 0, bufferCanvas.width, bufferCanvas.height);
            }
        }
        else if (isTarget) {
            const { shelf } = target;
            const origin = takeArea(shelf, itemSize);
            if (!origin) {
                // The item is drawn in its place, into a canvas of its own, and
                // counted there:
                state.isolations--;
                matrices.pop();
                return;
            }
            ctx = shelf.ctx;
            item._drawnArea = {
                version: state.version,
                ctx,
                origin,
                offset: itemOffset,
                size: itemSize
            };
            ctx.save();
            ctx.beginPath();
            ctx.rect(origin.x, origin.y, itemSize.width, itemSize.height);
            ctx.clip();
            // Offset the content to its area:
            itemOffset = param.offset = itemOffset.subtract(origin.divide(pixelRatio));
        }
        else {
            // Drawing has canvases. In views, large items take one of those that
            // are kept, which the next uses again:
            const size = getPageSize(mainCtx.canvas);
            const isKept = itemSize.width * itemSize.height <= maxKeptArea;
            if (!isKept) {
                state.hasLargeIsolations = true;
            }
            isLarge = (!!param.view &&
                !isKept &&
                itemSize.width <= size.width &&
                itemSize.height <= size.height);
            ctx = isLarge
                ? takeLargeContext(size)
                : getContext(itemSize, { minimum: true });
        }
        if (pixelRatio !== 1) {
            ctx.scale(pixelRatio, pixelRatio);
        }
    }
    const hasDraw = (!isFresh &&
        item.responds('draw') &&
        !(isInPhases && phase !== 'below'));
    // Since globalMatrix does not take the view's matrix into account (we
    // could have multiple views with different zooms), we may have to prepend
    // the view's matrix when drawing non-directly, with non-scaling strokes,
    // or with a draw handler:
    if (!viewMatrix && (!isDirect || hasDraw)) {
        viewMatrix = getViewMatrix(param);
    }
    // If we're drawing into a separate canvas and a clipItem is defined
    // for the current rendering loop, we need to draw the clip item
    // again.
    const clip = !isDirect && !isFresh && param.clipItem;
    const event = hasDraw
        ? new DrawEvent({
            item,
            context: ctx,
            matrix: viewMatrix.clone(),
            pixelRatio,
            view: param.view ?? null
        })
        : null;
    const output = !isFresh ? item._getEffectOutput(effectMatrix) : null;
    // Path, CompoundPath and Shape leaves (the classes implementing
    // _getPathValues) that leave transform, clip, shadows and dashes untouched
    // set every style they use, so they don't need ctx.save() / ctx.restore():
    const savesContext = !(isDirect &&
        isIdentity &&
        isNormalBlend &&
        opacity === 1 &&
        !strokeMatrix &&
        !hasDraw &&
        !output &&
        item._getPathValues &&
        !paint.shadow &&
        !paint.stroke?.dashArray);
    if (savesContext) {
        ctx.save();
    }
    // Effects already produce their output in the item's own coordinates, so
    // only raw non-scaling strokes reset the CTM to apply strokeMatrix:
    const hasStrokeTransform = !!(strokeMatrix && !output);
    // If we're drawing with a strokeMatrix, the CTM is reset either way
    // so we don't need to set it, except when we also have to draw a
    // clipItem, or emit the draw event in the item's coordinates.
    const shouldTransform = !hasStrokeTransform || clip || event;
    // If drawing directly, handle opacity and native blending now,
    // otherwise we will do it later when the temporary canvas is composited.
    if (isDirect) {
        ctx.globalAlpha = opacity;
        if (isNativeBlend) {
            ctx.globalCompositeOperation = blendMode;
        }
    }
    else if (shouldTransform) {
        // Translate the context so the topLeft of the item is at (0, 0)
        // on the temporary canvas.
        ctx.translate(-itemOffset.x, -itemOffset.y);
    }
    if (clip) {
        // The clip item is a sibling of this item, so draw it with the
        // parent's matrices before applying this item's matrix (#1594):
        const clipMatrix = param.viewMatrix
            ? param.viewMatrix.appended(parentMatrix)
            : parentMatrix;
        clipMatrix.applyToContext(ctx);
        clipToGeometry(clip, ctx);
        matrix.applyToContext(ctx);
    }
    else if (shouldTransform && !(isDirect && isIdentity)) {
        // Apply viewMatrix when drawing into temporary canvas.
        ;
        (isDirect ? matrix : viewMatrix).applyToContext(ctx);
    }
    if (event) {
        // Don't let the handler's state leak into the default drawing:
        ctx.save();
        item.emit('draw', event);
        ctx.restore();
    }
    if (hasStrokeTransform) {
        // Reset the transformation but take HiDPI pixel ratio into account.
        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        // Also offset again when drawing non-directly.
        // NOTE: Don't use itemOffset since offset might be from the parent,
        // e.g. CompoundPath
        const { offset } = param;
        if (offset) {
            ctx.translate(-offset.x, -offset.y);
        }
    }
    if (!isFresh && !event?.prevented) {
        const drawParam = hasShadow && !isDirect
            ? Object.assign(Object.create(param), { dontShadow: true })
            : param;
        if (output) {
            // The output of the effects is drawn in the item's place, in
            // its coordinates, see Item#effects:
            drawItem(output, ctx, Object.assign(Object.create(drawParam), { updateMatrix: false }));
        }
        else if (focused && !isDirect) {
            for (const [phaseCtx, phaseParam] of drawPhases(ctx, drawParam)) {
                item._draw(phaseCtx, phaseParam, strokeMatrix);
            }
        }
        else {
            item._draw(ctx, drawParam, strokeMatrix);
        }
    }
    if (savesContext) {
        ctx.restore();
    }
    matrices.pop();
    if (isTarget) {
        // Drawn into its area of the shared canvas, for later:
        ctx.restore();
        param.offset = prevOffset;
    }
    else if (!isDirect) {
        // If a temporary canvas was created, composite it onto the main canvas:
        if (hasShadow) {
            mainCtx.save();
            setShadow(item, mainCtx, param, viewMatrix);
        }
        // The clip of an update, in the pixels of the canvas that we composite
        // onto:
        const { clip } = param;
        const origin = prevOffset ?? zeroPoint;
        // Use blend() even for processing normal blendMode with opacity.
        blend(blendMode, ctx, mainCtx, opacity, 
        // Calculate the pixel offset of the temporary canvas to the
        // main canvas. We also need to factor in the pixel-ratio.
        itemOffset.subtract(origin).multiply(pixelRatio), itemSize, clip &&
            new Rectangle(clip.point.subtract(origin).multiply(pixelRatio), clip.size.multiply(pixelRatio)), area?.origin);
        if (hasShadow) {
            mainCtx.restore();
        }
        // Return the temporary context, so it can be reused, unless the
        // group keeps it as its buffer:
        if (isLarge) {
            keepLargeContext(ctx);
        }
        else if (!buffer && !area) {
            releaseCanvas(ctx);
        }
        // Restore previous offset.
        param.offset = prevOffset;
    }
}
// Selections show for inserted items that are visible with all their
// ancestors, unless the last draw skipped them outside of the areas that it
// drew, see drawItem(). Items of symbol definitions are drawn too, but aren't
// inserted:
export function isItemShown(item) {
    const version = item._project._updateVersion;
    for (let owner = item; owner; owner = owner._parent) {
        if (!owner._visible || owner._skippedVersion === version) {
            return false;
        }
    }
    return item.isInserted();
}
// Calls the draw handlers of the project's items for renderers and hosts that
// draw the items themselves, where drawItem() would, and returns the items
// that the handlers replaced:
export function callDrawHandlers(project, ctx, matrix, pixelRatio, view) {
    const prevented = new Set();
    const hasClassHandlers = Item._drawCount > 0;
    // Without handlers of classes, only the items that hosts loaded already can
    // have any, so don't load the others:
    const isLoaded = (item, field) => (hasClassHandlers || Object.hasOwn(item, field));
    const callHandlers = (item, parentMatrix, parentOpacity) => {
        const hasHandler = item.responds('draw');
        const children = item._hasChildren && isLoaded(item, '_children') ? item._children : null;
        const definition = item instanceof SymbolItem && isLoaded(item, '_definition')
            ? item._definition
            : null;
        if (item._visible &&
            // Clip items only clip:
            !item._clipMask &&
            (hasHandler || children || definition)) {
            const globalMatrix = parentMatrix.appended(item._matrix);
            const opacity = parentOpacity * clamp(item._opacity, 0, 1);
            if (opacity > 0 && globalMatrix.isInvertible()) {
                const viewMatrix = matrix.appended(globalMatrix);
                if (hasHandler) {
                    const event = new DrawEvent({
                        item,
                        context: ctx,
                        matrix: viewMatrix.clone(),
                        pixelRatio,
                        view
                    });
                    ctx.save();
                    viewMatrix.applyToContext(ctx);
                    ctx.globalAlpha = opacity;
                    item.emit('draw', event);
                    ctx.restore();
                    if (event.prevented) {
                        prevented.add(item);
                        return;
                    }
                }
                const output = item._getEffectOutput(viewMatrix);
                if (output) {
                    callHandlers(output, globalMatrix, opacity);
                }
                else if (definition) {
                    withInheritedStyle(item._style, () => callHandlers(definition._item, globalMatrix, opacity));
                }
                else {
                    for (const child of children ?? []) {
                        callHandlers(child, globalMatrix, opacity);
                    }
                }
            }
        }
    };
    if (hasClassHandlers || project._drawCount > 0) {
        for (const layer of project._children) {
            callHandlers(layer, new Matrix(), 1);
        }
    }
    return prevented;
}
// Fewer points than this are fast to draw without finding the covered ones:
const minCoveredPoints = 1000;
// Draws selections on a canvas. When the size of the view is passed, it leaves
// out paths outside of it, and with many points also the squares and outlines
// that the squares after them cover, for which it collects the paths first:
class CanvasSelectionTarget {
    #ctx;
    #handleSize;
    #segmentSize;
    #pixelRatio;
    #viewSize;
    #color;
    #parts = [];
    // The number of points of all these paths:
    #count = 0;
    // Half the widths and heights of their outlines added up:
    #extent = 0;
    constructor(ctx, { handleSize, segmentSize }, pixelRatio, viewSize) {
        this.#ctx = ctx;
        this.#handleSize = handleSize;
        // The segment size is null by default, which falls back on handleSize:
        this.#segmentSize = segmentSize ?? handleSize;
        this.#pixelRatio = pixelRatio;
        this.#viewSize = viewSize;
    }
    startItem(item, matrix, color) {
        if (item.responds('drawselection')) {
            // The handler draws over the items before it:
            this.finish();
        }
        return emitDrawSelection(item, this.#ctx, matrix, this.#handleSize, this.#pixelRatio, color);
    }
    addPath(path, matrix, color) {
        const { x: left, y: top, width, height } = path.internalBounds;
        const [a, b, c, d, tx, ty] = matrix._values;
        const centerX = left + width / 2;
        const centerY = top + height / 2;
        const x = centerX * a + centerY * c + tx;
        const y = centerX * b + centerY * d + ty;
        // Half the size of the outline, with its line:
        const extentX = (abs(a) * width + abs(c) * height) / 2 + 0.5;
        const extentY = (abs(b) * width + abs(d) * height) / 2 + 0.5;
        const size = this.#segmentSize;
        const viewSize = this.#viewSize;
        if (!viewSize ||
            // The handles of selected segments can reach into the view from outside:
            path._segmentSelection ||
            abs(x - viewSize.width / 2) <= viewSize.width / 2 + extentX + size &&
                abs(y - viewSize.height / 2) <= viewSize.height / 2 + extentY + size) {
            this.#parts.push({
                path,
                matrix,
                color,
                start: this.#count,
                edges: [x - extentX, y - extentY, x + extentX, y + extentY],
                isHidden: false
            });
            this.#count += path._segments.length;
            this.#extent += extentX + extentY;
        }
    }
    addBounds(bounds, matrix, color) {
        const ctx = this.#ctx;
        const size = this.#handleSize;
        const half = size / 2;
        this.finish();
        this.#setColor(color);
        ctx.beginPath();
        drawRectangle(ctx, bounds, matrix);
        ctx.stroke();
        const coords = matrix._transformCorners(bounds);
        for (let i = 0; i < 8; i += 2) {
            ctx.fillRect(coords[i] - half, coords[i + 1] - half, size, size);
        }
    }
    addPosition({ x, y }, color) {
        const ctx = this.#ctx;
        const half = this.#handleSize / 2;
        const end = this.#handleSize + 1;
        this.finish();
        this.#setColor(color);
        ctx.beginPath();
        ctx.arc(x, y, half, 0, PI * 2, true);
        for (const [dx, dy] of positionDeltas) {
            ctx.moveTo(x + dx * half, y + dy * half);
            ctx.lineTo(x + dx * end, y + dy * end);
        }
        ctx.stroke();
    }
    // Draws the paths that were added since the last time:
    finish() {
        const parts = this.#parts;
        if (parts.length) {
            const hidden = this.#findHidden();
            for (const { path, matrix, color, start, isHidden } of parts) {
                this.#setColor(color);
                drawPathSelection(path, this.#ctx, matrix, this.#handleSize, this.#segmentSize, hidden, start, isHidden);
            }
            this.#parts = [];
            this.#count = 0;
            this.#extent = 0;
        }
    }
    // Goes from the last point to the first to mark those that later ones cover,
    // and the outlines:
    #findHidden() {
        const parts = this.#parts;
        const size = this.#segmentSize;
        const half = size / 2;
        const hidden = new Uint8Array(this.#count);
        if (this.#viewSize &&
            size > 0 &&
            this.#count >= minCoveredPoints &&
            // Zoomed in, when points are more than two squares apart on average,
            // hardly any are covered:
            this.#extent <= this.#count * size) {
            const cover = new PixelCover(this.#viewSize);
            for (let i = parts.length - 1; i >= 0; i--) {
                const part = parts[i];
                const { path, matrix, color, start, edges } = part;
                const [a, b, c, d, tx, ty] = matrix._values;
                const isOpaque = !color || color._isSolid() && color.alpha === 1;
                for (let j = path._segments.length - 1; j >= 0; j--) {
                    const { _x: x, _y: y } = path._segments[j]._point;
                    const left = x * a + y * c + tx - half;
                    const top = x * b + y * d + ty - half;
                    if (cover.includes(left, top, left + size, top + size)) {
                        hidden[start + j] = 1;
                    }
                    else if (isOpaque) {
                        cover.add(left, top, left + size, top + size);
                    }
                }
                part.isHidden = cover.includes(...edges);
            }
        }
        return hidden;
    }
    #setColor(color) {
        if (color !== this.#color) {
            this.#color = color;
            setSelectionColor(this.#ctx, color);
        }
    }
}
// Draws the selection of all selected items in the project, see
// CanvasSelectionTarget for the size of the view:
export function drawSelections(project, ctx, matrix, pixelRatio, viewSize) {
    const target = new CanvasSelectionTarget(ctx, project._scope.settings, pixelRatio, viewSize);
    ctx.save();
    ctx.lineWidth = 1;
    for (const item of Object.values(project._selectionItems)) {
        drawSelection(item, target, matrix);
    }
    target.finish();
    ctx.restore();
}
function setSelectionColor(ctx, color) {
    ctx.strokeStyle = ctx.fillStyle = (color?._toCanvasStyle(ctx) ??
        defaultSelectedColor);
}
// Emits drawselection on the item, with the matrix from its coordinates to the
// view's, returning whether the default drawing should follow. Hosts that draw
// the selection themselves only call this, see Project#hasDrawHandlers():
export function emitDrawSelection(item, ctx, matrix, size, pixelRatio, color = getSelectionColor(item)) {
    if (!item.responds('drawselection')) {
        return true;
    }
    const event = new DrawEvent({
        item,
        context: ctx,
        matrix,
        pixelRatio,
        view: item.view,
        size,
        color: color ?? new Color(defaultSelectedColor)
    });
    // Don't let the handler's state leak into the default drawing:
    ctx.save();
    setSelectionColor(ctx, color);
    item.emit('drawselection', event);
    ctx.restore();
    return !event.prevented;
}
// Draws all parts of the item's selection on the target, with the matrix from
// the project's coordinates to those of the target:
export function drawSelection(item, target, matrix) {
    if (!isItemShown(item)) {
        return;
    }
    const mx = matrix.appended(item._getGlobalMatrix());
    const color = getSelectionColor(item);
    if (target.startItem(item, mx, color)) {
        const selection = item._selection;
        const { selected } = item;
        if (selected) {
            item._drawSelected?.(target, mx, color);
        }
        if (selection & ItemSelection.POSITION) {
            // Convert the position from the parent's coordinate system:
            const { position } = item;
            const point = item._parent?.localToGlobal(position) ?? position;
            target.addPosition(matrix._transformPoint(point), color);
        }
        if (selection & ItemSelection.BOUNDS || selected && item._selectBounds) {
            target.addBounds(item.internalBounds, mx, color);
        }
        if (selection & ItemSelection.STROKE_BOUNDS) {
            target.addBounds(item.getBounds({ internal: true, stroke: true }), mx, color);
        }
    }
}
// Draws the selection of an item inside of a selected group, in the group's
// color if it has none of its own:
export function drawItemSelected(item, target, matrix, groupColor) {
    const color = getSelectedColor(item.style) ?? groupColor;
    if (item._drawSelected) {
        item._drawSelected(target, matrix, color);
    }
    else if (item._selectBounds &&
        !(item._selection & ItemSelection.BOUNDS)) {
        target.addBounds(item.internalBounds, matrix, color);
    }
}
function hasSelectedAncestor(item) {
    for (let parent = item._parent; parent; parent = parent._parent) {
        if (parent._selection & ItemSelection.ITEM) {
            return true;
        }
    }
    return false;
}
// Clipped groups clip their painted bounds to their clip item, while selected
// groups draw all visible children's selection outlines unclipped:
function getUnclippedHandleBounds(item) {
    if (item instanceof Group) {
        let bounds = null;
        const matrix = item._matrix;
        for (const child of item._children) {
            if (child._visible && !child.isEmpty(true)) {
                const childBounds = getUnclippedHandleBounds(child);
                const rect = matrix.isIdentity()
                    ? childBounds
                    : matrix._transformBounds(childBounds);
                bounds = bounds ? bounds.unite(rect) : rect;
            }
        }
        return bounds ?? new Rectangle();
    }
    return item.getBounds({ handle: true });
}
// Returns the selected color of the item or of its layer, null for the default:
function getSelectionColor(item) {
    const { layer } = item;
    return (getSelectedColor(item.style) ??
        (layer ? getSelectedColor(layer._style) : null));
}
function getSelectedColor(style) {
    return style._values.selectedColor !== undefined || isInheritingStyle()
        ? style._getOwn('selectedColor')
        : null;
}
function intersectsAny(bounds, areas) {
    for (const area of areas) {
        if (bounds.intersects(area)) {
            return true;
        }
    }
    return false;
}
