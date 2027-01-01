import { Curve, CurveLocation, HitResult, Matrix, PathItem, Point, Rectangle, Segment, Shape, PenProfile, PenStop } from '../internal.ts';
import type { InsertOptions, ItemProps } from '../item/props.ts';
import type { PointLike } from '../basic/Point.ts';
import type { CubicCoordinates, QuadraticCoordinates } from './PathItem.ts';
import type { Project } from '../item/Project.ts';
import type { SizeLike } from '../basic/Size.ts';
import type { RectangleLike } from '../basic/Rectangle.ts';
import type { Style } from '../style/Style.ts';
import type { Color } from '../style/Color.ts';
import type { SegmentLike } from './Segment.ts';
import type { PathProps, RectangleProps } from './shapes.ts';
import type { PathSimplifyOptions, PathSmoothOptions } from './smooth.ts';
import type { PenStopLike } from './PenStop.ts';
import type { DrawParam, SelectionTarget } from '../item/draw.ts';
import type { HitTestOptions } from '../item/HitResult.ts';
import type { InternalBoundsOptions, TransformOptions } from '../item/Item.ts';
/**
 * The path item represents a path in a Paper.js project. Paths are created
 * with `new Path()` or {@link PathItem.create(segments)}, and shapes with
 * factories such as {@link Path.circle(center, radius)}. Unless their
 * {@link Item#applyMatrix} is turned off, paths apply transformations to
 * their segments right away, so their {@link Item#matrix} stays the identity.
 */
export declare class Path extends PathItem {
    _segments: Segment[];
    _closed: boolean;
    _version: number;
    _curves: Curve[] | undefined;
    _segmentSelection: number;
    _namedSegments: Record<string, Segment[]> | null;
    _length: number | undefined;
    _area: number | undefined;
    _penProfile: PenProfile | null;
    /**
     * Creates a new path item and places it at the top of the active layer.
     *
     * @param segments An array of segments (or points to be converted to
     *     segments) that will be added to the path
     *
     * @example
     * // Create an empty path and add segments to it:
     * var path = new Path();
     * path.strokeColor = 'black';
     * path.add(new Point(30, 30));
     * path.add(new Point(100, 100));
     *
     * @example
     * // Create a path with two segments:
     * var segments = [new Point(30, 30), new Point(100, 100)];
     * var path = new Path(segments);
     * path.strokeColor = 'black';
     */
    constructor(segments?: SegmentLike[]);
    /**
     * Creates a new path item from SVG path-data and places it at the top of
     * the active layer. A path holds a single sub-path: further `M` commands
     * are ignored, and the commands that follow them continue the same path.
     * Use {@link CompoundPath} or {@link PathItem.create(pathData)} to create
     * items with multiple sub-paths.
     *
     * @param pathData the SVG path-data that describes the geometry
     * of this path
     *
     * @example {@paperscript}
     * var pathData = 'M100,50c0,27.614-22.386,50-50,50S0,77.614,0,50S22.386,0,50,0S100,22.386,100,50';
     * var path = new Path(pathData);
     * path.fillColor = 'red';
     */
    constructor(pathData: string);
    constructor(...segments: SegmentLike[]);
    /**
     * Creates a new path item from an object description and places it at the
     * top of the active layer.
     *
     * @param object an object containing properties to be set on the
     *     path
     *
     * @example {@paperscript}
     * var path = new Path({
     *     segments: [[20, 20], [80, 80], [140, 20]],
     *     fillColor: 'black',
     *     closed: true
     * });
     *
     * @example {@paperscript}
     * var path = new Path({
     *     segments: [[20, 20], [80, 80], [140, 20]],
     *     strokeColor: 'red',
     *     strokeWidth: 20,
     *     strokeCap: 'round',
     *     selected: true
     * });
     */
    constructor(object: ItemProps<Path>);
    /**
     * {@grouptitle Shaped Paths}
     *
     * Creates a linear path item from two points describing a line.
     *
     * @param from the line's starting point
     * @param to the line's ending point
     * @return the newly created path
     *
     * @example {@paperscript}
     * var from = new Point(20, 20);
     * var to = new Point(80, 80);
     * var path = Path.line(from, to);
     * path.strokeColor = 'black';
     */
    static line(from: PointLike, to: PointLike): Path;
    /**
     * Creates a linear path item from the properties described by an object
     * literal.
     *
     * @param object an object containing properties describing the path's
     *     attributes
     * @return the newly created path
     *
     * @example {@paperscript}
     * var path = Path.line({
     *     from: [20, 20],
     *     to: [80, 80],
     *     strokeColor: 'black'
     * });
     */
    static line(object: {
        from: PointLike;
        to: PointLike;
    } & PathProps): Path;
    /**
     * Creates a circular path item.
     *
     * @param center the center point of the circle
     * @param radius the radius of the circle
     * @return the newly created path
     *
     * @example {@paperscript}
     * var path = Path.circle(new Point(80, 50), 30);
     * path.strokeColor = 'black';
     */
    static circle(center: PointLike, radius: number): Path;
    /**
     * Creates a circular path item from the properties described by an object
     * literal.
     *
     * @param object an object containing properties describing the path's
     *     attributes
     * @return the newly created path
     *
     * @example {@paperscript}
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 30,
     *     strokeColor: 'black'
     * });
     */
    static circle(object: {
        center: PointLike;
        radius: number;
    } & PathProps): Path;
    /**
     * Creates a rectangular path item, with optionally rounded corners.
     *
     * @param rectangle the rectangle object describing the geometry of the
     *     rectangular path to be created
     * @param [radius=null] the size of the rounded corners
     * @return the newly created path
     *
     * @example {@paperscript}
     * var rectangle = new Rectangle(new Point(20, 20), new Size(60, 60));
     * var path = Path.rectangle(rectangle);
     * path.strokeColor = 'black';
     *
     * @example {@paperscript} // The same, with rounder corners
     * var rectangle = new Rectangle(new Point(20, 20), new Size(60, 60));
     * var cornerSize = new Size(10, 10);
     * var path = Path.rectangle(rectangle, cornerSize);
     * path.strokeColor = 'black';
     */
    static rectangle(rectangle: RectangleLike, radius?: SizeLike | number): Path;
    /**
     * Creates a rectangular path item from a point and a size object.
     *
     * @param point the rectangle's top-left corner.
     * @param size the rectangle's size.
     * @return the newly created path
     *
     * @example {@paperscript}
     * var point = new Point(20, 20);
     * var size = new Size(60, 60);
     * var path = Path.rectangle(point, size);
     * path.strokeColor = 'black';
     */
    static rectangle(point: PointLike, size: SizeLike): Path;
    /**
     * Creates a rectangular path item from the passed points. These do not
     * necessarily need to be the top left and bottom right corners, the
     * factory figures out how to fit a rectangle between them.
     *
     * @param from the first point defining the rectangle
     * @param to the second point defining the rectangle
     * @return the newly created path
     *
     * @example {@paperscript}
     * var from = new Point(20, 20);
     * var to = new Point(80, 80);
     * var path = Path.rectangle(from, to);
     * path.strokeColor = 'black';
     */
    static rectangle(from: PointLike, to: PointLike): Path;
    /**
     * Creates a rectangular path item from the properties described by an
     * object literal.
     *
     * @param object an object containing properties describing the path's
     *     attributes
     * @return the newly created path
     *
     * @example {@paperscript}
     * var path = Path.rectangle({
     *     point: [20, 20],
     *     size: [60, 60],
     *     strokeColor: 'black'
     * });
     *
     * @example {@paperscript}
     * var path = Path.rectangle({
     *     from: [20, 20],
     *     to: [80, 80],
     *     strokeColor: 'black'
     * });
     *
     * @example {@paperscript}
     * var path = Path.rectangle({
     *     rectangle: {
     *         topLeft: [20, 20],
     *         bottomRight: [80, 80]
     *     },
     *     strokeColor: 'black'
     * });
     *
     * @example {@paperscript}
     * var path = Path.rectangle({
     *     topLeft: [20, 20],
     *     bottomRight: [80, 80],
     *     radius: 10,
     *     strokeColor: 'black'
     * });
     */
    static rectangle(object: RectangleProps & PathProps): Path;
    /**
     * Creates an elliptical path item.
     *
     * @param rectangle the rectangle circumscribing the ellipse
     * @return the newly created path
     *
     * @example {@paperscript}
     * var rectangle = new Rectangle(new Point(20, 20), new Size(180, 60));
     * var path = Path.ellipse(rectangle);
     * path.fillColor = 'black';
     */
    static ellipse(rectangle: RectangleLike): Path;
    /**
     * Creates an elliptical path item from the properties described by an
     * object literal.
     *
     * @param object an object containing properties describing the path's
     *     attributes
     * @return the newly created path
     *
     * @example {@paperscript}
     * var path = Path.ellipse({
     *     point: [20, 20],
     *     size: [180, 60],
     *     fillColor: 'black'
     * });
     *
     * @example {@paperscript} // Placing by center and radius
     * var shape = Path.ellipse({
     *     center: [110, 50],
     *     radius: [90, 30],
     *     fillColor: 'black'
     * });
     */
    static ellipse(object: RectangleProps & PathProps): Path;
    /**
     * Creates a circular arc path item.
     *
     * @param from the starting point of the circular arc
     * @param through the point the arc passes through
     * @param to the end point of the arc
     * @return the newly created path
     *
     * @example {@paperscript}
     * var from = new Point(20, 20);
     * var through = new Point(60, 20);
     * var to = new Point(80, 80);
     * var path = Path.arc(from, through, to);
     * path.strokeColor = 'black';
     */
    static arc(from: PointLike, through: PointLike, to: PointLike): Path;
    /**
     * Creates a circular arc path item from the properties described by an
     * object literal.
     *
     * @param object an object containing properties describing the path's
     *     attributes
     * @return the newly created path
     *
     * @example {@paperscript}
     * var path = Path.arc({
     *     from: [20, 20],
     *     through: [60, 20],
     *     to: [80, 80],
     *     strokeColor: 'black'
     * });
     */
    static arc(object: {
        from: PointLike;
        through: PointLike;
        to: PointLike;
    } & PathProps): Path;
    /**
     * Creates a regular polygon shaped path item. As in Illustrator, it stands
     * on a flat bottom edge, and its segments run counterclockwise from its top
     * vertex, or with an even number of sides, from the right end of its top
     * edge.
     *
     * @param center the center point of the polygon
     * @param sides the number of sides of the polygon
     * @param radius the radius of the polygon
     * @return the newly created path
     *
     * @example {@paperscript}
     * var center = new Point(50, 50);
     * var sides = 3;
     * var radius = 40;
     * var triangle = Path.regularPolygon(center, sides, radius);
     * triangle.fillColor = 'black';
     */
    static regularPolygon(center: PointLike, sides: number, radius: number): Path;
    /**
     * Creates a regular polygon shaped path item from the properties described
     * by an object literal.
     *
     * @param object an object containing properties describing the path's
     *     attributes
     * @return the newly created path
     *
     * @example {@paperscript}
     * var triangle = Path.regularPolygon({
     *     center: [50, 50],
     *     sides: 10,
     *     radius: 40,
     *     fillColor: 'black'
     * });
     */
    static regularPolygon(object: {
        center: PointLike;
        sides: number;
        radius: number;
    } & PathProps): Path;
    /**
     * Creates a star shaped path item.
     *
     * The largest of `radius1` and `radius2` will be the outer radius of the
     * star. The smallest of radius1 and radius2 will be the inner radius.
     *
     * @param center the center point of the star
     * @param points the number of points of the star
     * @param radius1
     * @param radius2
     * @return the newly created path
     *
     * @example {@paperscript}
     * var center = new Point(50, 50);
     * var points = 12;
     * var radius1 = 25;
     * var radius2 = 40;
     * var path = Path.star(center, points, radius1, radius2);
     * path.fillColor = 'black';
     */
    static star(center: PointLike, points: number, radius1: number, radius2: number): Path;
    /**
     * Creates a star shaped path item from the properties described by an
     * object literal.
     *
     * @param object an object containing properties describing the path's
     *     attributes
     * @return the newly created path
     *
     * @example {@paperscript}
     * var path = Path.star({
     *     center: [50, 50],
     *     points: 12,
     *     radius1: 25,
     *     radius2: 40,
     *     fillColor: 'black'
     * });
     */
    static star(object: {
        center: PointLike;
        points: number;
        radius1: number;
        radius2: number;
    } & PathProps): Path;
    _initializeContent(project: Project): void;
    _equals(item: this): boolean;
    copyContent(source: this): void;
    _changed(flags: number): void;
    _getPaths(): Path[];
    _hasPenProfile(): boolean;
    get style(): Style;
    set style(style: Style | object);
    /**
     * The segments contained within the path. Segments that define a
     * {@link Segment#name} can also be accessed by name.
     *
     * @example {@paperscript}
     * // Accessing segments by name:
     * var path = new Path([20, 80], [50, 20], [80, 80]);
     * path.strokeColor = 'black';
     *
     * // Set the name of the top segment:
     * path.segments[1].name = 'top';
     *
     * // The segment can be accessed by name:
     * path.segments['top'].point.y += 20;
     */
    get segments(): Segment[];
    set segments(segments: SegmentLike[] | null);
    /**
     * The first Segment contained within the path.
     */
    get firstSegment(): Segment | null;
    /**
     * The last Segment contained within the path.
     */
    get lastSegment(): Segment | null;
    /**
     * The curves contained within the path.
     */
    get curves(): Curve[];
    /**
     * The first Curve contained within the path.
     */
    get firstCurve(): Curve | null;
    /**
     * The last Curve contained within the path.
     */
    get lastCurve(): Curve | null;
    /**
     * Specifies whether the path is closed. If it is closed, Paper.js connects
     * the first and last segments.
     *
     * @example {@paperscript}
     * var myPath = new Path();
     * myPath.strokeColor = 'black';
     * myPath.add(new Point(50, 75));
     * myPath.add(new Point(100, 25));
     * myPath.add(new Point(150, 75));
     *
     * // Close the path:
     * myPath.closed = true;
     */
    get closed(): boolean;
    set closed(closed: boolean);
    isEmpty(): boolean;
    _transformContent(matrix: Matrix, options?: TransformOptions): boolean;
    _add(added: Segment[], index?: number, moved?: Curve[]): Segment[];
    _adjustCurves(start: number, end: number): void;
    _countCurves(): number;
    /**
     * Adds a segment to the end of the {@link #segments} array of this path.
     *
     * @param segment the segment or point to be added
     * @return the added segment. This is not necessarily the same object, e.g.
     *     if the segment to be added already belongs to another path.
     */
    add(segment: SegmentLike): Segment;
    /**
     * Adds one or more segments to the end of the {@link #segments} array of
     * this path.
     *
     * @param segments the segments or points to be added, each as a separate
     *     argument
     * @return the added segments. These are not necessarily the same
     *     objects, e.g. if a segment to be added already belongs to another
     *     path.
     *
     * @example {@paperscript}
     * // Adding segments to a path using point objects:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     *
     * // Add a segment at {x: 30, y: 75}
     * path.add(new Point(30, 75));
     *
     * // Add two segments in one go at {x: 100, y: 20}
     * // and {x: 170, y: 75}:
     * path.add(new Point(100, 20), new Point(170, 75));
     *
     * @example {@paperscript}
     * // Adding segments to a path using arrays containing number pairs:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     *
     * // Add a segment at {x: 30, y: 75}
     * path.add([30, 75]);
     *
     * // Add two segments in one go at {x: 100, y: 20}
     * // and {x: 170, y: 75}:
     * path.add([100, 20], [170, 75]);
     *
     * @example {@paperscript}
     * // Adding segments to a path using objects:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     *
     * // Add a segment at {x: 30, y: 75}
     * path.add({x: 30, y: 75});
     *
     * // Add two segments in one go at {x: 100, y: 20}
     * // and {x: 170, y: 75}:
     * path.add({x: 100, y: 20}, {x: 170, y: 75});
     *
     * @example {@paperscript}
     * // Adding a segment with handles to a path:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     *
     * path.add(new Point(30, 75));
     *
     * // Add a segment with handles:
     * var point = new Point(100, 20);
     * var handleIn = new Point(-50, 0);
     * var handleOut = new Point(50, 0);
     * var added = path.add(new Segment(point, handleIn, handleOut));
     *
     * // Select the added segment, so we can see its handles:
     * added.selected = true;
     *
     * path.add(new Point(170, 75));
     */
    add(...segments: SegmentLike[]): Segment[];
    /**
     * Inserts one or more segments at a given index in the list of this path's
     * segments.
     *
     * @param index the index at which to insert the segment
     * @param segment the segment or point to be inserted.
     * @return the added segment. This is not necessarily the same
     * object, e.g. if the segment to be added already belongs to another path
     *
     * @example {@paperscript}
     * // Inserting a segment:
     * var myPath = new Path();
     * myPath.strokeColor = 'black';
     * myPath.add(new Point(50, 75));
     * myPath.add(new Point(150, 75));
     *
     * // Insert a new segment into myPath at index 1:
     * myPath.insert(1, new Point(100, 25));
     *
     * // Select the segment which we just inserted:
     * myPath.segments[1].selected = true;
     *
     * @example {@paperscript}
     * // Inserting multiple segments:
     * var myPath = new Path();
     * myPath.strokeColor = 'black';
     * myPath.add(new Point(50, 75));
     * myPath.add(new Point(150, 75));
     *
     * // Insert two segments into myPath at index 1:
     * myPath.insert(1, [80, 25], [120, 25]);
     *
     * // Select the segments which we just inserted:
     * myPath.segments[1].selected = true;
     * myPath.segments[2].selected = true;
     */
    insert(index: number, segment: SegmentLike): Segment;
    insert(index: number, ...segments: SegmentLike[]): Segment[];
    /**
     * Adds a segment (or a type that can be converted to a segment) to the end
     * of the {@link #segments} array.
     *
     * @param segment the segment to be added
     * @return the added segment, which is a copy if it belonged to another path
     */
    addSegment(segment: SegmentLike): Segment;
    /**
     * Inserts a segment (or a type that can be converted to a segment) at the
     * given index in the {@link #segments} array.
     *
     * @param index the index at which to insert the segment
     * @param segment the segment to be inserted
     * @return the inserted segment, which is a copy if it belonged to another
     *     path
     */
    insertSegment(index: number, segment: SegmentLike): Segment;
    /**
     * Adds an array of segments (or types that can be converted to segments)
     * to the end of the {@link #segments} array.
     *
     * @param segments the segments to be added
     * @return an array of the added segments. These segments are
     * not necessarily the same objects, e.g. if the segment to be added already
     * belongs to another path
     *
     * @example {@paperscript}
     * // Adding an array of Point objects:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     * var points = [new Point(30, 50), new Point(170, 50)];
     * path.addSegments(points);
     *
     * @example {@paperscript}
     * // Adding an array of [x, y] arrays:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     * var array = [[30, 75], [100, 20], [170, 75]];
     * path.addSegments(array);
     *
     * @example {@paperscript}
     * // Adding segments from one path to another:
     *
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     * path.addSegments([[30, 75], [100, 20], [170, 75]]);
     *
     * var path2 = new Path();
     * path2.strokeColor = 'red';
     *
     * // Add the second and third segments of path to path2:
     * path2.add(path.segments[1], path.segments[2]);
     *
     * // Move path2 30pt to the right:
     * path2.position.x += 30;
     */
    addSegments(segments: SegmentLike[]): Segment[];
    /**
     * Inserts an array of segments at a given index in the path's
     * {@link #segments} array.
     *
     * @param index the index at which to insert the segments
     * @param segments the segments to be inserted
     * @return an array of the added segments. These segments are
     * not necessarily the same objects, e.g. if the segment to be added already
     * belongs to another path
     */
    insertSegments(index: number, segments: SegmentLike[]): Segment[];
    /**
     * Removes the segment at the specified index of the path's
     * {@link #segments} array.
     *
     * @param index the index of the segment to be removed
     * @return the removed segment
     *
     * @example {@paperscript}
     * // Removing a segment from a path:
     *
     * // Create a circle shaped path at { x: 80, y: 50 }
     * // with a radius of 35:
     * var path = Path.circle({
     *     center: new Point(80, 50),
     *     radius: 35,
     *     strokeColor: 'black'
     * });
     *
     * // Remove its second segment:
     * path.removeSegment(1);
     *
     * // Select the path, so we can see its segments:
     * path.selected = true;
     */
    removeSegment(index: number): Segment | null;
    /**
     * Removes all segments from the path's {@link #segments} array.
     *
     * @return an array containing the removed segments
     */
    removeSegments(): Segment[];
    /**
     * Removes the segments from the specified `from` index to the `to` index
     * from the path's {@link #segments} array. On closed paths, `from` can be
     * bigger than `to`, to remove the segments from `from` to the end and then
     * from the beginning up to `to`, wrapping around the closing curve.
     *
     * @param from the beginning index, inclusive
     * @param [to=segments.length] the ending index, exclusive
     * @return an array containing the removed segments, in the
     *     order in which they appeared along the path
     *
     * @example {@paperscript}
     * // Removing segments from a path:
     *
     * // Create a circle shaped path at { x: 80, y: 50 }
     * // with a radius of 35:
     * var path = Path.circle({
     *     center: new Point(80, 50),
     *     radius: 35,
     *     strokeColor: 'black'
     * });
     *
     * // Remove the segments from index 1 till index 2:
     * path.removeSegments(1, 2);
     *
     * // Select the path, so we can see its segments:
     * path.selected = true;
     */
    removeSegments(from: number, to?: number): Segment[];
    /**
     * Removes all segments of the path, as {@link #removeSegments()} does.
     *
     * @return the removed segments
     */
    clear(): Segment[];
    /**
     * Checks if any of the curves in the path have curve handles set. Handles
     * of which both coordinates are 0 within a tolerance of 1e-12 count as not
     * set, see {@link Point#isZero()}.
     *
     * @return {@true if the path has curve handles set}
     * @see Segment#hasHandles()
     * @see Curve#hasHandles()
     */
    hasHandles(): boolean;
    /**
     * Clears the path's handles by setting their coordinates to zero,
     * turning the path into a polygon (or a polyline if it isn't closed).
     */
    clearHandles(): void;
    /**
     * The approximate length of the path.
     */
    get length(): number;
    /**
     * The area that the path's geometry is covering. Self-intersecting paths
     * can contain sub-areas that cancel each other out.
     */
    get area(): number;
    /**
     * Specifies whether all segments of the path are selected. Cannot be `true`
     * on an empty path. Setting it to `true` selects all segments, to `false`
     * deselects the path and all segments.
     *
     * @example {@paperscript}
     * // A path is fully selected, if all of its segments are selected:
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     * path.fullySelected = true;
     *
     * var path2 = Path.circle({
     *     center: [180, 50],
     *     radius: 35
     * });
     *
     * // Deselect the second segment of the second path:
     * path2.segments[1].selected = false;
     *
     * // If the path is fully selected (which it is),
     * // set its fill color to red:
     * if (path.fullySelected) {
     *     path.fillColor = 'red';
     * }
     *
     * // If the second path is fully selected (which it isn't, since we just
     * // deselected its second segment),
     * // set its fill color to red:
     * if (path2.fullySelected) {
     *     path2.fillColor = 'red';
     * }
     */
    get fullySelected(): boolean;
    set fullySelected(selected: boolean);
    /**
     * Specifies whether the path is selected, by its own state or while any of
     * its segments is selected. Setting it to `false` also deselects all
     * segments.
     *
     * Paper.js draws the visual outlines of selected items on top of your
     * project. This can be useful for debugging, as it allows you to see the
     * construction of paths, position of path curves, individual segment points
     * and bounding boxes of symbol and raster items.
     *
     * @see Project#selectedItems
     * @see Segment#selected
     * @see SelectablePoint#selected
     *
     * @example {@paperscript}
     * // Selecting an item:
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     * path.selected = true; // Select the path
     *
     * @example {@paperscript}
     * // A path is selected, if one or more of its segments is selected:
     * var path = Path.circle({
     *     center: [80, 50],
     *     radius: 35
     * });
     *
     * // Select the second segment of the path:
     * path.segments[1].selected = true;
     *
     * // If the path is selected (which it is), set its fill color to red:
     * if (path.selected) {
     *     path.fillColor = 'red';
     * }
     *
     */
    get selected(): boolean;
    set selected(selected: boolean);
    _selectSegments(selected: boolean): void;
    _updateSelection(segment: Segment, oldSelection: number, newSelection: number): void;
    /**
     * Divides the path on the curve at the given offset or location into two
     * curves, by inserting a new segment at the given location.
     *
     * @param location the offset or location on the
     *     path at which to divide the existing curve by inserting a new segment
     * @return the newly inserted segment if the location is valid,
     *     `null` otherwise
     * @see Curve#divideAt(location)
     */
    divideAt(location: number | CurveLocation): Segment | null;
    /**
     * Splits the path at the given offset or location. After splitting, the
     * path will be open. If the path was open already, splitting will result in
     * two paths.
     *
     * @param location the offset or location at which to
     *     split the path
     * @return the path after the split point: a new path for open paths, the
     *     path itself for closed ones, or `null` at the end of the path or off
     *     it
     *
     * @example {@paperscript}
     * var path = Path.circle({
     *     center: view.center,
     *     radius: 40,
     *     strokeColor: 'black'
     * });
     *
     * var pointOnCircle = view.center + {
     *     length: 40,
     *     angle: 30
     * };
     *
     * var location = path.getNearestLocation(pointOnCircle);
     *
     * path.splitAt(location);
     * path.lastSegment.selected = true;
     *
     * @example {@paperscript} // Splitting an open path
     * // Draw a V shaped path:
     * var path = new Path([20, 20], [50, 80], [80, 20]);
     * path.strokeColor = 'black';
     *
     * // Split the path half-way:
     * var path2 = path.splitAt(path.length / 2);
     *
     * // Give the resulting path a red stroke-color
     * // and move it 20px to the right:
     * path2.strokeColor = 'red';
     * path2.position.x += 20;
     *
     * @example {@paperscript} // Splitting a closed path
     * var path = Path.rectangle({
     *     from: [20, 20],
     *     to: [80, 80],
     *     strokeColor: 'black'
     * });
     *
     * // Split the path half-way:
     * path.splitAt(path.length / 2);
     *
     * // Move the first segment, to show where the path
     * // was split:
     * path.firstSegment.point.x += 20;
     *
     * // Select the first segment:
     * path.firstSegment.selected = true;
     */
    splitAt(location: number | CurveLocation): Path | null;
    /**
     * Joins the path with the other specified path, which will be removed in
     * the process. They can be joined if the first or last segments of either
     * path lie in the same location. Locations are optionally compared with a
     * provided `tolerance` value.
     *
     * If `null` or `this` is passed as the other path, the path will be joined
     * with itself if the first and last segment are in the same location.
     *
     * @param path the path to join this path with; `null` or `this` to
     *     join the path with itself
     * @param [tolerance=0] the tolerance with which to decide if two
     *     segments are to be considered the same location when joining
     *
     * @example {@paperscript}
     * // Joining two paths:
     * var path = new Path({
     *     segments: [[30, 25], [30, 75]],
     *     strokeColor: 'black'
     * });
     *
     * var path2 = new Path({
     *     segments: [[200, 25], [200, 75]],
     *     strokeColor: 'black'
     * });
     *
     * // Join the paths:
     * path.join(path2);
     *
     * @example {@paperscript}
     * // Joining two paths that share a point at the start or end of their
     * // segments array:
     * var path = new Path({
     *     segments: [[30, 25], [30, 75]],
     *     strokeColor: 'black'
     * });
     *
     * var path2 = new Path({
     *     segments: [[30, 25], [80, 25]],
     *     strokeColor: 'black'
     * });
     *
     * // Join the paths:
     * path.join(path2);
     *
     * // After joining, path with have 3 segments, since it
     * // shared its first segment point with the first
     * // segment point of path2.
     *
     * // Select the path to show that they have joined:
     * path.selected = true;
     *
     * @example {@paperscript}
     * // Joining two paths that connect at two points:
     * var path = new Path({
     *     segments: [[30, 25], [80, 25], [80, 75]],
     *     strokeColor: 'black'
     * });
     *
     * var path2 = new Path({
     *     segments: [[30, 25], [30, 75], [80, 75]],
     *     strokeColor: 'black'
     * });
     *
     * // Join the paths:
     * path.join(path2);
     *
     * // Because the paths were joined at two points, the path is closed
     * // and has 4 segments.
     *
     * // Select the path to show that they have joined:
     * path.selected = true;
     */
    join(path: Path | null, tolerance?: number): this;
    /**
     * Reduces the path by removing straight curves that have a length of 0.
     * With `options.simplify`, it also removes straight curves that are almost
     * 0 in length, and unnecessary segments between two collinear straight
     * curves.
     *
     * @option [options.simplify=false] {Boolean} also remove almost zero-length
     *     curves and segments between collinear straight curves
     *
     * @param options the reduce options
     * @return the reduced path
     */
    reduce(options?: {
        simplify?: boolean;
    }): this;
    reverse(): this;
    interpolate(from: Path, to: Path, factor: number): void;
    flatten(flatness?: number): this;
    simplify(options?: PathSimplifyOptions | number): boolean;
    smooth(options?: PathSmoothOptions): this;
    /**
     * Attempts to create a new shape item with same geometry as this path item,
     * and inherits all settings from it, similar to {@link Item#clone()}.
     *
     * @option [options.insert=settings.insertItems] {Boolean} specifies
     *     whether the new shape should be inserted into the scene graph. When set
     *     to `true`, it is inserted above the path item
     *
     * @param [options] the options, or a boolean for `options.insert`
     * @return the newly created shape item with the same geometry as
     * this path item if it can be matched, `null` otherwise
     * @see Shape#toPath(options)
     */
    toShape(options?: InsertOptions): Shape | null;
    /**
     * Creates a copy of the path, the way {@link Shape#toPath(options)} converts
     * a shape, so that both can be converted to paths alike.
     *
     * @option [options.insert=settings.insertItems] {Boolean} specifies
     *     whether the new path should be inserted into the scene graph. When set
     *     to `true`, it is inserted above the path item
     *
     * @param [options] the options, or a boolean for `options.insert`
     * @return the copy of the path
     * @see Shape#toPath(options)
     */
    toPath(options?: InsertOptions): Path;
    compare(path: PathItem): boolean;
    _hitTestSelf(point: Point, options: HitTestOptions, _viewMatrix: Matrix | null | undefined, strokeMatrix: Matrix | null | undefined): HitResult | HitResult[] | null;
    /**
     * {@grouptitle Positions on Paths and Curves}
     *
     * Returns the curve location of the specified point if it lies on the
     * path, `null` otherwise.
     *
     * @param point the point on the path
     * @return the curve location of the specified point
     */
    getLocationOf(point: PointLike | number, y?: number): CurveLocation | null;
    /**
     * Returns the length of the path from its beginning up to the
     * specified point if it lies on the path, `null` otherwise.
     *
     * @param point the point on the path
     * @return the length of the path up to the specified point
     */
    getOffsetOf(point: PointLike | number, y?: number): number | null;
    /**
     * Returns the curve location of the specified offset on the path, or
     * `null` if the offset exceeds the length of the path.
     *
     * @param offset the offset on the path, where `0` is at
     * the beginning of the path and {@link Path#length} at the end
     * @return the curve location at the specified offset
     */
    getLocationAt(offset: number | CurveLocation): CurveLocation | null;
    /**
     * Calculates path offsets where the path is tangential to the provided
     * tangent. Note that tangents at the start or end are included. Tangents at
     * segment points are returned even if only one of their handles is
     * collinear with the provided tangent.
     *
     * @param tangent the tangent to which the path must be tangential
     * @return path offsets where the path is tangential to the
     * provided tangent
     */
    getOffsetsWithTangent(tangent: PointLike | number, y?: number): number[];
    _draw(ctx: CanvasRenderingContext2D, param: DrawParam, strokeMatrix?: Matrix | null): void;
    _drawGeometry(ctx: CanvasRenderingContext2D | Path2D, matrix: Matrix | null): void;
    _drawSelected(target: SelectionTarget, matrix: Matrix, color: Color | null): void;
    moveTo(point: PointLike | number, y?: number): this;
    moveBy(): never;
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
    closePath(tolerance?: number): this;
    _getBounds(matrix: Matrix | null, options: InternalBoundsOptions): Rectangle;
    /**
     * {@grouptitle Pen Profile}
     *
     * The pen profile of the path: the stops along it that set the pen
     * that draws its stroke, an ellipse with a scale, as a factor of its
     * {@link Style#strokeWidth}, a ratio and an angle, see
     * {@link PenStop}. The stops are sorted by their offsets.
     * Between the stops that set a value, it changes along the path,
     * easing into and out of smooth stops and in straight lines from the
     * others, see {@link PenStop#smooth}, and beyond the ends
     * of open paths, it stays as at the first and last of them. Two stops
     * at the same offset make a step. The stops stay between the same
     * segments when they move. Without a pen profile, the stroke is
     * drawn with a round pen of the stroke width all along.
     *
     * It is a property of the path, not of its style, as it is tied to
     * its segments. It can be set to stops or plain objects describing
     * them, `{ offset, scale, ratio, angle, smooth }`, and JSON stores
     * them with the indices that tie them to the segments instead of
     * their offsets, `{ index, scale, ratio, angle, smooth }`. Changing
     * the returned array directly isn't tracked, as with
     * {@link #segments}.
     *
     * One pen for the whole path is easier to set as {@link #pen}, and the
     * pens at segments can also be accessed there, as {@link Segment#pen}.
     *
     * The path draws its stroke as the area that the pens sweep, filled
     * with the stroke color, as {@link PathItem#outline()} returns it,
     * and {@link Item#strokeBounds} and hit-testing measure that area.
     * The children of compound paths are drawn with the stroke of their
     * parent, each with its own profile. With {@link Style#strokeScaling}
     * off, the profile keeps its width in the view, as plain strokes do.
     * The boolean operations and {@link PathItem#resolveCrossings()}
     * return paths with the profile of each path that they run along, with
     * a step where two of them meet, and {@link PathItem#offset()} carries
     * each stop over along its normal. {@link PathItem#interpolate()}
     * blends the profiles of both paths at the stops of each. SVG export
     * returns paths without the profile.
     *
     * @example
     * var path = Path.line([20, 50], [180, 50]);
     * path.strokeColor = 'black';
     * path.strokeWidth = 10;
     * // Taper the stroke from half its width to twice its width:
     * path.penProfile = [
     *     { offset: 0, scale: 0.5 },
     *     { offset: path.length, scale: 2 }
     * ];
     * console.log(path.getPenAt(80).scale); // 1.25
     */
    get penProfile(): PenStop[] | null;
    set penProfile(stops: PenStopLike[] | null);
    /**
     * The pen that draws the whole path, if it stays the same along it: the only
     * stop of the {@link #penProfile}. It is `null` if there is no pen, or if the
     * profile has several stops. Setting it replaces the profile, and `null`
     * removes it.
     *
     * @example
     * var path = Path.circle([80, 50], 30);
     * path.strokeColor = 'black';
     * path.strokeWidth = 10;
     * // Draw the path with a broad nib:
     * path.pen = { ratio: 0.3, angle: -35 };
     * // Turn the nib:
     * path.pen.angle = 20;
     */
    get pen(): PenStop | null;
    set pen(pen: PenStopLike | null);
    /**
     * Returns the pen of the {@link #penProfile} at the given offset
     * along the path, as a stop that isn't on the path, with all its
     * values: its scale as a factor of the {@link Style#strokeWidth}, its
     * ratio and its angle, `1`, `1` and `0` where no stop sets them.
     * Where the profile has a step, it returns the values after it. Adding
     * the stop to the profile keeps the values at the offset, and where
     * they change in straight lines, also around it if the stop isn't
     * smooth. As a smooth stop, the values ease into it and out of it.
     *
     * @param offset the offset on the path, where `0` is at the
     *     beginning of the path and {@link Path#length} at the end
     * @return the pen at the offset
     *
     * @example
     * var path = Path.line([20, 50], [180, 50]);
     * path.penProfile = [
     *     { offset: 0, scale: 0.5 },
     *     { offset: path.length, scale: 2, angle: 90 }
     * ];
     * // Add a stop halfway, with the values there:
     * var stop = path.getPenAt(path.length / 2);
     * console.log(stop.scale, stop.ratio, stop.angle); // 1.25 1 90
     * path.penProfile = path.penProfile.concat(stop);
     */
    getPenAt(offset: number | CurveLocation): PenStop;
    /**
     * Calculates the point on the path at the given offset.
     *
     * @param offset the offset on the path, where `0` is at
     * the beginning of the path and {@link Path#length} at the end
     * @return the point at the given offset
     *
     * @example {@paperscript height=150}
     * // Finding the point on a path at a given offset:
     *
     * // Create an arc shaped path:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     *
     * path.add(new Point(40, 100));
     * path.arcTo(new Point(150, 100));
     *
     * // We're going to be working with a third of the length
     * // of the path as the offset:
     * var offset = path.length / 3;
     *
     * // Find the point on the path:
     * var point = path.getPointAt(offset);
     *
     * // Create a small circle shaped path at the point:
     * var circle = Path.circle({
     *     center: point,
     *     radius: 3,
     *     fillColor: 'red'
     * });
     *
     * @example {@paperscript height=150}
     * // Iterating over the length of a path:
     *
     * // Create an arc shaped path:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     *
     * path.add(new Point(40, 100));
     * path.arcTo(new Point(150, 100));
     *
     * var amount = 5;
     * var length = path.length;
     * for (var i = 0; i < amount + 1; i++) {
     *     var offset = i / amount * length;
     *
     *     // Find the point on the path at the given offset:
     *     var point = path.getPointAt(offset);
     *
     *     // Create a small circle shaped path at the point:
     *     var circle = Path.circle({
     *         center: point,
     *         radius: 3,
     *         fillColor: 'red'
     *     });
     * }
     */
    getPointAt(offset: number | CurveLocation): Point | null;
    /**
     * Calculates the normalized tangent vector of the path at the given offset.
     *
     * @param offset the offset on the path, where `0` is at
     * the beginning of the path and {@link Path#length} at the end
     * @return the normalized tangent vector at the given offset
     *
     * @example {@paperscript height=150}
     * // Working with the tangent vector at a given offset:
     *
     * // Create an arc shaped path:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     *
     * path.add(new Point(40, 100));
     * path.arcTo(new Point(150, 100));
     *
     * // We're going to be working with a third of the length
     * // of the path as the offset:
     * var offset = path.length / 3;
     *
     * // Find the point on the path:
     * var point = path.getPointAt(offset);
     *
     * // Find the tangent vector at the given offset
     * // and give it a length of 60:
     * var tangent = path.getTangentAt(offset) * 60;
     *
     * var line = new Path({
     *     segments: [point, point + tangent],
     *     strokeColor: 'red'
     * })
     *
     * @example {@paperscript height=200}
     * // Iterating over the length of a path:
     *
     * // Create an arc shaped path:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     *
     * path.add(new Point(40, 100));
     * path.arcTo(new Point(150, 100));
     *
     * var amount = 6;
     * var length = path.length;
     * for (var i = 0; i < amount + 1; i++) {
     *     var offset = i / amount * length;
     *
     *     // Find the point on the path at the given offset:
     *     var point = path.getPointAt(offset);
     *
     *     // Find the tangent vector on the path at the given offset
     *     // and give it a length of 60:
     *     var tangent = path.getTangentAt(offset) * 60;
     *
     *     var line = new Path({
     *         segments: [point, point + tangent],
     *         strokeColor: 'red'
     *     })
     * }
     */
    getTangentAt(offset: number | CurveLocation): Point | null;
    /**
     * Calculates the normal vector of the path at the given offset.
     *
     * @param offset the offset on the path, where `0` is at
     * the beginning of the path and {@link Path#length} at the end
     * @return the normal vector at the given offset
     *
     * @example {@paperscript height=150}
     * // Working with the normal vector at a given offset:
     *
     * // Create an arc shaped path:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     *
     * path.add(new Point(40, 100));
     * path.arcTo(new Point(150, 100));
     *
     * // We're going to be working with a third of the length
     * // of the path as the offset:
     * var offset = path.length / 3;
     *
     * // Find the point on the path:
     * var point = path.getPointAt(offset);
     *
     * // Find the normal vector on the path at the given offset
     * // and give it a length of 30:
     * var normal = path.getNormalAt(offset) * 30;
     *
     * var line = new Path({
     *     segments: [point, point + normal],
     *     strokeColor: 'red'
     * });
     *
     * @example {@paperscript height=200}
     * // Iterating over the length of a path:
     *
     * // Create an arc shaped path:
     * var path = new Path({
     *     strokeColor: 'black'
     * });
     *
     * path.add(new Point(40, 100));
     * path.arcTo(new Point(150, 100));
     *
     * var amount = 10;
     * var length = path.length;
     * for (var i = 0; i < amount + 1; i++) {
     *     var offset = i / amount * length;
     *
     *     // Find the point on the path at the given offset:
     *     var point = path.getPointAt(offset);
     *
     *     // Find the normal vector on the path at the given offset
     *     // and give it a length of 30:
     *     var normal = path.getNormalAt(offset) * 30;
     *
     *     var line = new Path({
     *         segments: [point, point + normal],
     *         strokeColor: 'red'
     *     });
     * }
     */
    getNormalAt(offset: number | CurveLocation): Point | null;
    /**
     * Calculates the weighted tangent vector of the path at the given offset.
     *
     * @param offset the offset on the path, where `0` is at
     * the beginning of the path and {@link Path#length} at the end
     * @return the weighted tangent vector at the given offset, or `null` if the
     *     offset is beyond the path
     */
    getWeightedTangentAt(offset: number | CurveLocation): Point | null;
    /**
     * Calculates the weighted normal vector of the path at the given offset.
     *
     * @param offset the offset on the path, where `0` is at
     * the beginning of the path and {@link Path#length} at the end
     * @return the weighted normal vector at the given offset, or `null` if the
     *     offset is beyond the path
     */
    getWeightedNormalAt(offset: number | CurveLocation): Point | null;
    /**
     * Calculates the curvature of the path at the given offset. Curvatures
     * indicate how sharply a path changes direction. A straight line has zero
     * curvature, where as a circle has a constant curvature. The path's radius
     * at the given offset is the reciprocal value of its curvature.
     *
     * @param offset the offset on the path, where `0` is at
     * the beginning of the path and {@link Path#length} at the end
     * @return the curvature at the given offset, or `null` if the offset is
     *     beyond the path
     */
    getCurvatureAt(offset: number | CurveLocation): number | null;
}
