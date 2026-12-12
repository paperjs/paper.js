/**
 * The flags that describe what has changed in an item, as reported by
 * {@link Project#takeChanges()}. They are bit flags that can be combined.
 */
export declare const ChangeFlag: {
    /**
     * Anything affecting the appearance of an item, including GEOMETRY,
     * STROKE, STYLE and ATTRIBUTE (except for the invisible ones: locked, name)
     *
     * @property
     */
    APPEARANCE: number;
    /**
     * A change in the item's children
     *
     * @property
     */
    CHILDREN: number;
    /**
     * A change of the item's place in the scene graph (removed, inserted,
     * moved)
     *
     * @property
     */
    INSERTION: number;
    /**
     * Item geometry (path, bounds)
     *
     * @property
     */
    GEOMETRY: number;
    /**
     * The item's matrix has changed
     *
     * @property
     */
    MATRIX: number;
    /**
     * Only segment(s) have changed, and affected curves have already been
     * notified. This is to implement an optimization in _changed() calls
     *
     * @property
     */
    SEGMENTS: number;
    /**
     * Stroke geometry (excluding color)
     *
     * @property
     */
    STROKE: number;
    /**
     * Fill style or stroke color / dash
     *
     * @property
     */
    STYLE: number;
    /**
     * Item attributes: visible, blendMode, locked, name, opacity, clipMask ...
     *
     * @property
     */
    ATTRIBUTE: number;
    /**
     * Text content
     *
     * @property
     */
    CONTENT: number;
    /**
     * Raster pixels
     *
     * @property
     */
    PIXELS: number;
    /**
     * Clipping in one of the child items
     *
     * @property
     */
    CLIPPING: number;
    /**
     * The view has been transformed
     *
     * @property
     */
    VIEW: number;
    /**
     * The selection of the item or of its segments has changed. Selection
     * changes also carry `ATTRIBUTE`.
     *
     * @property
     */
    SELECTION: number;
};
export declare const Change: {
    CHILDREN: number;
    INSERTION: number;
    GEOMETRY: number;
    MATRIX: number;
    SEGMENTS: number;
    STROKE: number;
    STYLE: number;
    ATTRIBUTE: number;
    CONTENT: number;
    PIXELS: number;
    VIEW: number;
    SELECTION: number;
};
export declare const ItemSelection: {
    ITEM: number;
    BOUNDS: number;
    POSITION: number;
    STROKE_BOUNDS: number;
};
export type Selectable = {
    _selection: number;
    _changeSelection(flag: number, selected: boolean): void;
};
export declare const SegmentSelection: {
    POINT: number;
    HANDLE_IN: number;
    HANDLE_OUT: number;
    ALL: number;
};
