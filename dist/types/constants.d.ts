/**
 * The flags that describe what has changed in an item, as reported by
 * {@link Project#takeChanges()}. They are bit flags that can be combined.
 * All of them but `METADATA` change what the item draws.
 */
export declare const ChangeFlag: {
    /**
     * The item's place in the scene graph: inserted, removed or moved
     *
     * @property
     */
    STRUCTURE: number;
    /**
     * The item's stored {@link Item#matrix}
     *
     * @property
     */
    TRANSFORM: number;
    /**
     * The item's own content: segments, shape, text layout, raster size, or
     * the definition that a symbol item places
     *
     * @property
     */
    GEOMETRY: number;
    /**
     * The geometry of the stroke, including whether there is one
     *
     * @property
     */
    STROKE: number;
    /**
     * The fill and stroke colors, gradients and patterns
     *
     * @property
     */
    PAINT: number;
    /**
     * How the item is composited: opacity, blend mode, visibility, clip mask,
     * guide, isolation, buffering, effects
     *
     * @property
     */
    COMPOSITE: number;
    /**
     * What doesn't draw: name, locked, data
     *
     * @property
     */
    METADATA: number;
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
     * The selection of the item or of its segments, which draws over the items
     *
     * @property
     */
    SELECTION: number;
    /**
     * The item's children: inserted, removed or reordered. Their own changes
     * tell what they draw
     *
     * @property
     */
    CHILDREN: number;
};
export declare const ItemSelection: {
    ITEM: number;
    BOUNDS: number;
    POSITION: number;
    STROKE_BOUNDS: number;
    SEGMENTS: number;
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
