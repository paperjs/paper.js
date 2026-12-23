import { Item, Path, PathItem, Point } from '../internal.ts';
import type { ItemProps } from '../item/props.ts';
import type { HitResult } from '../item/HitResult.ts';
import type { Project } from '../item/Project.ts';
import type { PointLike } from '../basic/Point.ts';
import type { CubicCoordinates, QuadraticCoordinates } from './PathItem.ts';
import type { SizeLike } from '../basic/Size.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { Segment, SegmentLike } from './Segment.ts';
import type { Curve } from './Curve.ts';
import type { DrawParam, SelectionTarget } from '../item/draw.ts';
import type { Color } from '../style/Color.ts';
import type { HitTestOptions } from '../item/HitResult.ts';
import type { InternalTransformOptions } from '../item/Item.ts';
import type { PathSimplifyOptions, PathSmoothOptions } from './smooth.ts';
/**
 * A compound path is a complex path that is made up of one or more
 * simple sub-paths. It can have the `nonzero` fill rule, or the `evenodd` rule
 * applied. Both rules use mathematical equations to determine if any region is
 * outside or inside the final shape. The `evenodd` rule is more predictable:
 * Every other region within a such a compound path is a hole, regardless of
 * path direction.
 *
 * All the paths in a compound path take on the style of the compound path and
 * can be accessed through its {@link Item#children} list. Styles set on one of
 * them are set on the compound path. Those that a path had before are its own
 * again once it is removed.
 */
export declare class CompoundPath extends PathItem {
    _children: Path[];
    /**
     * Creates a new compound path item and places it in the active layer.
     *
     * @param paths the paths to place within the compound path
     *
     * @example {@paperscript}
     * // Create a circle shaped path with a hole in it:
     * var circle = Path.circle({
     *     center: new Point(50, 50),
     *     radius: 30
     * });
     *
     * var innerCircle = Path.circle({
     *     center: new Point(50, 50),
     *     radius: 10
     * });
     *
     * var compoundPath = new CompoundPath([circle, innerCircle]);
     * compoundPath.fillColor = 'red';
     *
     * // Move the inner circle 5pt to the right:
     * compoundPath.children[1].position.x += 5;
     */
    constructor(paths?: Path[]);
    /**
     * Creates a new compound path item from SVG path-data and places it at the
     * top of the active layer.
     *
     * @param pathData the SVG path-data that describes the geometry
     * of this path
     * @return the newly created path
     *
     * @example {@paperscript}
     * var pathData = 'M20,50c0,-16.56854 13.43146,-30 30,-30c16.56854,0 30,13.43146 30,30c0,16.56854 -13.43146,30 -30,30c-16.56854,0 -30,-13.43146 -30,-30z M50,60c5.52285,0 10,-4.47715 10,-10c0,-5.52285 -4.47715,-10 -10,-10c-5.52285,0 -10,4.47715 -10,10c0,5.52285 4.47715,10 10,10z';
     * var path = new CompoundPath(pathData);
     * path.fillColor = 'black';
     */
    constructor(pathData: string);
    constructor(...paths: Path[]);
    /**
     * Creates a new compound path item from an object description and places it
     * at the top of the active layer.
     *
     * @param object an object containing properties to be set on the
     *     path
     * @return the newly created path
     *
     * @example {@paperscript}
     * var path = new CompoundPath({
     *     children: [
     *         Path.circle({
     *             center: new Point(50, 50),
     *             radius: 30
     *         }),
     *         Path.circle({
     *             center: new Point(50, 50),
     *             radius: 10
     *         })
     *     ],
     *     fillColor: 'black',
     *     selected: true
     * });
     */
    constructor(object: ItemProps<CompoundPath>);
    _initializeContent(project: Project): void;
    _transformContent(matrix: Matrix, options?: InternalTransformOptions): boolean;
    _getPaths(): Path[];
    _acceptItems(items: any[]): Path[];
    /**
     * Reduces the compound path: reduces its paths, see
     * {@link Path#reduce(options)}, and removes the empty ones. A compound path
     * left with one path is replaced by that path, and one left with none by an
     * empty path, both with the compound path's attributes.
     *
     * @param [options] the options passed on to {@link Path#reduce(options)}
     * @return the reduced item
     */
    reduce(options?: {
        simplify?: boolean;
    }): PathItem;
    /**
     * Specifies whether the compound-path is fully closed, meaning all its
     * contained sub-paths are closed.
     *
     * @see Path#closed
     */
    get closed(): boolean;
    set closed(closed: boolean);
    /**
     * The first Segment contained within the compound-path, a short-cut to
     * calling {@link Path#firstSegment} on {@link Item#firstChild}.
     */
    get firstSegment(): Segment | null;
    /**
     * The last Segment contained within the compound-path, a short-cut to
     * calling {@link Path#lastSegment} on {@link Item#lastChild}.
     */
    get lastSegment(): Segment | null;
    /**
     * All the curves contained within the compound-path, from all its child
     * {@link Path} items.
     */
    get curves(): Curve[];
    /**
     * The first Curve contained within the compound-path, a short-cut to
     * calling {@link Path#firstCurve} on {@link Item#firstChild}.
     */
    get firstCurve(): Curve | null;
    /**
     * The last Curve contained within the compound-path, a short-cut to
     * calling {@link Path#lastCurve} on {@link Item#lastChild}.
     */
    get lastCurve(): Curve | null;
    /**
     * The area that the compound-path's geometry is covering, calculated by
     * getting the {@link Path#area} of each sub-path and adding them up.
     * Note that self-intersecting paths and sub-paths of different orientation
     * can result in areas that cancel each other out.
     */
    get area(): number;
    /**
     * The total length of all sub-paths in this compound-path, calculated by
     * getting the {@link Path#length} of each sub-path and adding them up.
     */
    get length(): number;
    _changed(flags: number): void;
    _hasStrokeProfile(): boolean;
    _hitTestChildren(point: Point, options: HitTestOptions, viewMatrix?: Matrix | null): HitResult | null;
    _draw(ctx: CanvasRenderingContext2D, param: DrawParam, strokeMatrix?: Matrix | null): void;
    _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null): void;
    _drawSelected(target: SelectionTarget, matrix: Matrix, color: Color | null): void;
    moveTo(point: PointLike | number, y?: number): this;
    moveBy(point: PointLike | number, y?: number): this;
    closePath(tolerance?: number): this;
    lineTo(point: PointLike | number, y?: number): this;
    cubicCurveTo(handle1: PointLike, handle2: PointLike, to: PointLike): this;
    cubicCurveTo(...coordinates: CubicCoordinates): this;
    quadraticCurveTo(handle: PointLike, to: PointLike): this;
    quadraticCurveTo(...coordinates: QuadraticCoordinates): this;
    curveTo(through: PointLike, to: PointLike, time?: number): this;
    arcTo(through: PointLike, to: PointLike): this;
    arcTo(to: PointLike, clockwise?: boolean): this;
    arcTo(to: PointLike, radius: SizeLike | number, rotation: number, clockwise: boolean, large: boolean): this;
    arcAround(center: PointLike, angle: number): this;
    arcTowards(point: PointLike | number, y?: number): this;
    lineBy(point: PointLike | number, y?: number): this;
    curveBy(through: PointLike, to: PointLike, time?: number): this;
    cubicCurveBy(handle1: PointLike, handle2: PointLike, to: PointLike): this;
    cubicCurveBy(...coordinates: CubicCoordinates): this;
    quadraticCurveBy(handle: PointLike, to: PointLike): this;
    quadraticCurveBy(...coordinates: QuadraticCoordinates): this;
    arcBy(through: PointLike, to: PointLike): this;
    arcBy(to: PointLike, clockwise?: boolean): this;
    interpolate(from: CompoundPath, to: CompoundPath, factor: number): void;
    reverse(): this;
    flatten(flatness?: number): this;
    smooth(options?: PathSmoothOptions): this;
    simplify(options?: PathSimplifyOptions | number): boolean;
}
export interface CompoundPath {
    insertChildren(index: number | undefined, items: (Item | SegmentLike[] | null)[] | SegmentLike[]): Item[] | null;
}
