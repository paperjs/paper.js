import { Base } from '../internal.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { Point } from '../basic/Point.ts';
import type { Color } from '../style/Color.ts';
import type { CurveLocation } from '../path/CurveLocation.ts';
import type { Segment } from '../path/Segment.ts';
import type { FocusPath } from './draw.ts';
import type { Item } from './Item.ts';
import type { Size } from '../basic/Size.ts';
export type HitType = 'segment' | 'handle-in' | 'handle-out' | 'curve' | 'stroke' | 'fill' | 'bounds' | 'center' | 'position' | 'pixel';
/**
 * The options of hit-tests, see {@link Item#hitTest(point[, options])}.
 */
export type HitTestOptions = {
    tolerance?: number;
    class?: abstract new (...args: any[]) => any;
    match?: (hit: HitResult) => boolean;
    fill?: boolean;
    stroke?: boolean;
    segments?: boolean;
    curves?: boolean;
    handles?: boolean;
    ends?: boolean;
    position?: boolean;
    center?: boolean;
    bounds?: boolean;
    guides?: boolean;
    selected?: boolean;
    _isSelected?: boolean;
    all?: HitResult[];
    _tolerancePadding?: Size;
    _viewMatrix?: Matrix | null;
    _focusPath?: FocusPath | null;
    _viewMatrixInverse?: Matrix | null;
};
/**
 * A HitResult object contains information about the results of a hit test. It
 * is returned by {@link Item#hitTest(point)} and
 * {@link Project#hitTest(point)}.
 */
export declare class HitResult extends Base {
    /**
     * Describes the type of the hit result. For example, if you hit a segment
     * point, the type would be `'segment'`.
     *
     * @values 'segment', 'handle-in', 'handle-out', 'curve', 'stroke', 'fill',
     *     'bounds', 'center', 'position', 'pixel'
     */
    type: HitType;
    /**
     * If the HitResult has a {@link HitResult#type} of `'bounds'`, this
     * property describes which corner of the bounding rectangle was hit.
     *
     * The names refer to the item's own bounding rectangle, transformed by its
     * {@link Item#matrix}, which is the rectangle that the item's selection
     * draws. On mirrored or rotated items, a handle can therefore appear
     * elsewhere on screen than its name says, while its opposite handle and
     * the rectangle's axes stay the ones to transform the item by. To choose
     * a cursor, use the direction from the rectangle's center to
     * {@link HitResult#point}, both in project coordinates.
     *
     * @values 'top-left', 'top-right', 'bottom-left', 'bottom-right',
     *     'left-center', 'top-center', 'right-center', 'bottom-center'
     */
    name?: string;
    /**
     * The item that was hit.
     */
    item: Item;
    /**
     * If the HitResult has a type of 'curve' or 'stroke', this property gives
     * more information about the exact position that was hit on the path.
     */
    location?: CurveLocation;
    /**
     * If the HitResult has a type of 'stroke', 'segment', 'handle-in' or
     * 'handle-out', this property refers to the segment that was hit or that
     * is closest to the hitResult.location on the curve.
     */
    segment?: Segment;
    /**
     * Describes the actual coordinates of the segment, handle or bounding box
     * corner that was hit.
     */
    point?: Point;
    offset?: Point;
    constructor(type: HitType, item: Item, values?: Partial<HitResult>);
    /**
     * If the HitResult has a type of 'pixel', this property refers to the color
     * of the pixel on the {@link Raster} that was hit.
     */
    get color(): Color | null;
    /**
     * Merges default options into options hash for #hitTest() calls.
     *
     * @private
     */
    static getOptions(options?: HitTestOptions): HitTestOptions;
}
