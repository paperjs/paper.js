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
import { GEOMETRIC_EPSILON, Group, Path, PathItem, Rectangle, getTextWidth, indentRoom, lineBreak, measureLine, placeLine } from "../internal.js";
// The precisions that lines are balanced and vertically aligned to:
const balancePrecision = 0.5;
const alignPrecision = 0.01;
// The layout of the story's part that fits the area, see measureLine(): its
// lines, broken between words to fit the area's width where each sits,
// filling the regions of its rows and columns one after the other, each
// line moving down by its own line height and the space between
// paragraphs, aligned by its paragraph's justification and indents, and
// evened out by its lineWrap:
export function layOutArea(areaText) {
    const story = areaText._story;
    const content = story._content;
    const regions = getRegions(areaText);
    const wraps = getTextWraps(areaText);
    // How far each region's first line moves down, to align its lines
    // vertically:
    const offsets = regions.map(() => 0);
    let state;
    // Lays out the paragraph from `state`, each line's room narrowed by
    // `getCut(index)` to break it, see #_breakLine():
    const lay = (getCut) => {
        let { pos, region, y } = state;
        const paragraph = story._getParagraph(pos);
        const { style } = paragraph;
        // The space between paragraphs, once, unless at the top:
        let space = pos === paragraph.start && y !== null
            ? Math.max(state.spaceAfter, style.spaceBefore)
            : 0;
        const result = [];
        let isComplete = false;
        while (regions[region]) {
            const bounds = regions[region];
            // The extent of what comes next, to find room:
            const next = measureLine(areaText, pos, Math.min(pos + 1, paragraph.end), style.direction);
            const baseline = y === null
                ? bounds.top + offsets[region] + next.ascent
                : y + next.lineHeight + space;
            // Nothing without a height fits anywhere:
            if (!next.lineHeight || next.lineHeight < 0)
                break;
            if (baseline + next.descent > bounds.bottom) {
                // The region is full: on to the next one.
                region++;
                y = null;
                continue;
            }
            // Fill the spans at areaText height in reading order, each as far as it
            // goes, then go on further down:
            const spans = getSpans(areaText, bounds, baseline, next, wraps);
            if (style.direction === 'rtl') {
                spans.reverse();
            }
            for (let i = 0, l = spans.length; i < l && !isComplete; i++) {
                const span = spans[i];
                const line = breakLine(areaText, pos, paragraph, pos === paragraph.start, span, getCut?.(result.length) ?? 0, 
                // A word too wide for any line takes one of its own where
                // nothing narrows the region:
                span[1] - span[0] >= bounds.width - GEOMETRIC_EPSILON);
                if (line) {
                    line.y = baseline;
                    line.region = region;
                    result.push(line);
                    pos = line.end;
                    isComplete = pos === paragraph.end;
                }
            }
            y = baseline;
            space = 0;
            if (isComplete)
                break;
        }
        return {
            lines: result,
            paragraph: style,
            isComplete,
            state: {
                pos,
                region,
                y,
                spaceAfter: style.spaceAfter
            }
        };
    };
    // Finds where `isAbove(value)` turns true for values from 0 to `high`,
    // as the values on either side of it, to `precision`:
    const search = (high, precision, isAbove) => {
        let low = 0;
        while (high - low > precision) {
            const value = (low + high) / 2;
            if (isAbove(value)) {
                high = value;
            }
            else {
                low = value;
            }
        }
        return [low, high];
    };
    // Narrower lines change nothing as long as they keep the paragraph
    // whole, and its number of lines:
    const keeps = (attempt, count) => attempt.isComplete && attempt.lines.length === count;
    // Narrows the lines from index `from` on as far as they keep the
    // paragraph, which evens them out:
    const balance = (count, from) => {
        const cutFrom = (cut) => (index) => index >= from ? cut : 0;
        const widest = regions.reduce((width, bounds) => Math.max(width, bounds.width), 0);
        const [cut] = search(widest, balancePrecision, cut => !keeps(lay(cutFrom(cut)), count));
        return cut > 0 && lay(cutFrom(cut));
    };
    // Lays out all the paragraphs, one after the other, from where the text
    // starts:
    const layAll = () => {
        const layout = [];
        let match;
        state = {
            pos: areaText._getStart(),
            region: 0,
            y: null,
            spaceAfter: 0
        };
        do {
            let result = lay();
            const { lines } = result;
            const count = lines.length;
            const wrap = result.paragraph.lineWrap;
            if (result.isComplete && count > 1) {
                if (wrap === 'balance') {
                    result = balance(count, 0) || result;
                }
                else if (wrap === 'paragraph' &&
                    lines[count - 1].width < lines[count - 2].width / 3) {
                    // Balance the last four lines, if the last one is short:
                    result = balance(count, Math.max(0, count - 4)) || result;
                }
            }
            layout.push(...result.lines);
            state = result.state;
            // On to the next paragraph, after the line break that a complete one
            // ends at:
            match = result.isComplete && lineBreak.exec(content.slice(state.pos));
            if (match) {
                state.pos += match[0].length;
            }
        } while (match);
        return layout;
    };
    // The region's last line, and the room below it:
    const getLast = (layout, region) => {
        for (let i = layout.length - 1; i >= 0; i--) {
            const line = layout[i];
            if (line.region === region) {
                return {
                    line,
                    free: regions[region].bottom - line.y - line.descent
                };
            }
        }
        return null;
    };
    let layout = layAll();
    const align = areaText._verticalAlign;
    if (align !== 'top') {
        // Align each region's lines by laying them out again from lower down,
        // as far as they keep what the region shows, and, to center them, as
        // much room above them as below:
        for (let r = 0, l = regions.length; r < l; r++) {
            const last = getLast(layout, r);
            if (last && last.free > 0) {
                const { end } = last.line;
                // The room below the lines laid out from `offset` down, beyond
                // what's wanted, or null if the region then shows less:
                const getExcess = (offset) => {
                    offsets[r] = offset;
                    const moved = getLast(layAll(), r);
                    return moved?.line.end === end
                        ? moved.free - (align === 'center' ? offset : 0)
                        : null;
                };
                // A rectangle aligns in one step, other shapes by searching:
                const excess = getExcess(align === 'center' ? last.free / 2 : last.free);
                if (excess === null || Math.abs(excess) > alignPrecision) {
                    offsets[r] = search(last.free, alignPrecision, offset => {
                        const excess = getExcess(offset);
                        return excess === null || excess < 0;
                    })[0];
                }
                layout = layAll();
            }
        }
    }
    areaText._visibleEnd = state.pos;
    return layout;
}
// The regions that the area is divided into by its inset, rows and
// columns, in the order the text fills them:
function getRegions(areaText) {
    const path = areaText.textPath;
    const regions = [];
    if (path) {
        const bounds = path.bounds.expand(-2 * areaText._inset);
        const gutter = areaText._gutter;
        const rows = Math.max(1, areaText._rows);
        const columns = Math.max(1, areaText._columns);
        const width = (bounds.width - gutter * (columns - 1)) / columns;
        const height = (bounds.height - gutter * (rows - 1)) / rows;
        for (let row = 0; row < rows; row++) {
            for (let column = 0; column < columns; column++) {
                regions.push(new Rectangle(bounds.x + column * (width + gutter), bounds.y + row * (height + gutter), width, height));
            }
        }
    }
    return regions;
}
// The spans of the line at `baseline` in the region, from left to right:
// where the area holds all of the line's band, from its ascent to its
// descent, without the text wraps, or only within them when inverted:
function getSpans(areaText, region, baseline, line, wraps) {
    const top = baseline - line.ascent;
    const bottom = baseline + line.descent;
    const middle = (top + bottom) / 2;
    const unite = (stretches1, stretches2) => {
        const all = stretches1.concat(stretches2).sort((a, b) => a[0] - b[0]);
        const result = [];
        for (let i = 0, l = all.length; i < l; i++) {
            const last = result.at(-1);
            const stretch = all[i];
            if (last && stretch[0] <= last[1]) {
                last[1] = Math.max(last[1], stretch[1]);
            }
            else {
                result.push(stretch.slice());
            }
        }
        return result;
    };
    const intersect = (stretches1, stretches2) => {
        const result = [];
        for (let i = 0, l = stretches1.length; i < l; i++) {
            for (let j = 0, m = stretches2.length; j < m; j++) {
                const left = Math.max(stretches1[i][0], stretches2[j][0]);
                const right = Math.min(stretches1[i][1], stretches2[j][1]);
                if (right > left) {
                    result.push([left, right]);
                }
            }
        }
        return result;
    };
    const subtract = (stretches1, stretches2) => intersect(stretches1, stretches2.reduce(
    // What's outside the stretches, from left to right:
    (outside, stretch) => {
        const last = outside.pop();
        return outside.concat([
            [last[0], stretch[0]],
            [stretch[1], last[1]]
        ]);
    }, [[-Infinity, Infinity]]));
    // The stretches inside the paths along the horizontal at `y`, pairing the
    // crossings of each:
    const inside = (paths, y) => {
        const stretches = [];
        for (let i = 0, l = paths.length; i < l; i++) {
            const path = paths[i];
            const { bounds } = path;
            const xs = path
                .getIntersections(Path.line({
                from: [bounds.left - 1, y],
                to: [bounds.right + 1, y],
                insert: false
            }))
                .map(location => location.point.x)
                .sort((a, b) => a - b);
            for (let j = 0; j + 1 < xs.length; j += 2) {
                stretches.push([xs[j], xs[j + 1]]);
            }
        }
        return unite(stretches, []);
    };
    // The area must hold all of the band:
    let spans = [top, middle, bottom].reduce(
    // Only area texts with paths lay out:
    (spans, y) => intersect(spans, inside([areaText.textPath], y)), [[region.left, region.right]]);
    for (let i = 0, l = wraps.length; i < l; i++) {
        // A text wrap keeps its offset all around, so look at it from as far
        // above and below the band, and widen or narrow it as much:
        const { offset, invert, paths } = wraps[i];
        const ys = [top - offset, top, middle, bottom, bottom + offset];
        const covered = ys
            .reduce((covered, y) => {
            const stretches = inside(paths, y);
            return covered
                ? invert
                    ? intersect(covered, stretches)
                    : unite(covered, stretches)
                : stretches;
        }, null)
            .map((stretch) => invert
            ? [stretch[0] + offset, stretch[1] - offset]
            : [stretch[0] - offset, stretch[1] + offset]);
        spans = invert
            ? intersect(spans, covered)
            : subtract(spans, unite(covered, []));
    }
    return spans;
}
// The items above the text in its layer that push it aside, see
// Item#textWrap, each with its options and its outline as paths in the
// text's coordinates: a path's own, a group's children's, or a clip
// group's clip path, and the bounds of anything else:
function getTextWraps(areaText) {
    const { layer } = areaText;
    const items = layer?._textWrapItems;
    // Texts scaled to nothing show nothing to wrap:
    const toText = areaText._getGlobalMatrix(true).inverted();
    const wraps = [];
    const isShown = (item) => {
        for (; item && item !== layer; item = item._parent) {
            if (!item._visible)
                return false;
        }
        return true;
    };
    const getOutline = (item, paths) => {
        // The wraps are in the text's layer, below it:
        const matrix = toText.appended(item._parent._getGlobalMatrix(true));
        if (item instanceof PathItem) {
            const path = item.clone({ insert: false, deep: true });
            path.transform(matrix);
            paths.push(path);
        }
        else if (item instanceof Group) {
            const clipItem = item._getClipItem();
            const children = clipItem ? [clipItem] : item._children;
            for (let i = 0, l = children.length; i < l; i++) {
                if (children[i]._visible) {
                    getOutline(children[i], paths);
                }
            }
        }
        else {
            paths.push(Path.rectangle({
                rectangle: item.getBounds(matrix),
                insert: false
            }));
        }
        return paths;
    };
    for (const id in items) {
        const item = items[id];
        if (item !== areaText && item.isAbove(areaText) && isShown(item)) {
            wraps.push({ paths: getOutline(item, []), ...item._textWrap });
        }
    }
    return wraps;
}
// Breaks the line from `start` at the last word, or soft hyphen, that fits
// the room, and places it by the paragraph's justification and indents.
// Spaces at its end hang outside the room. If not even the first word
// fits, it takes the line alone if `canForce`, else there's no line:
function breakLine(areaText, start, paragraph, isFirst, room, cut, canForce) {
    const content = areaText._story._content;
    const { style } = paragraph;
    const { direction } = style;
    const indented = indentRoom(style, isFirst, room[0], room[1]);
    // Soft hyphens are breaks, unless hyphenation is 'none':
    const words = style.hyphenation === 'none'
        ? /\S+\s*|\s+/g
        : /[^\s\u00ad]*\u00ad|\S+\s*|\s+/g;
    const text = content.slice(start, paragraph.end);
    const ends = [];
    let match;
    // The line up to `end` without its trailing spaces, with a hyphen where
    // it ends at a soft hyphen, in the font of the letter before:
    const measure = (end) => {
        const line = measureLine(areaText, start, start + content.slice(start, end).replace(/\s+$/, '').length, direction);
        if (content[end - 1] === '\u00ad') {
            // The line holds the letter before the soft hyphen:
            const last = line.pieces.at(-1);
            const width = (getTextWidth(areaText.view, last.font, '-', last.tracking, direction) *
                last.scale.x);
            line.pieces.push({
                ...last,
                content: '-',
                start: end,
                end,
                x: last.x + last.width,
                width
            });
            line.width += width;
        }
        return line;
    };
    while ((match = words.exec(text))) {
        ends.push(start + match.index + match[0].length);
    }
    // Search for the last end that fits, as the lines only get wider: first
    // by doubling steps, so nothing much longer than the line is measured,
    // then by halving them between the last two:
    const width = indented[1] - indented[0] - cut;
    const fits = (index) => measure(ends[index]).width <= width;
    let low = -1;
    let high = 0;
    while (high < ends.length && fits(high)) {
        low = high;
        high = 2 * high + 1;
    }
    high = Math.min(high, ends.length);
    while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (fits(middle)) {
            low = middle;
        }
        else {
            high = middle;
        }
    }
    let end = low >= 0 ? ends[low] : start;
    if (end === start && ends.length) {
        if (!canForce)
            return null;
        end = ends[0];
    }
    const line = measure(end);
    placeLine(areaText, line, style, end === paragraph.end, indented);
    line.end = end;
    return line;
}
