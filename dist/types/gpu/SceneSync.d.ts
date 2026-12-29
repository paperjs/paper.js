import { Matrix, Rectangle } from '../internal.ts';
import type { Item } from '../item/Item.ts';
import type { Project } from '../item/Project.ts';
export declare const INVALID_U32 = 4294967295;
export declare const PAINT_STRIDE = 20;
export declare const PAINT_BYTES: number;
export declare const DOT_MAX_PX = 2;
export declare const DOT_MAX_AREA = 1.5;
export declare const PAINT_EVEN_ODD: number;
export declare const PAINT_HAS_FILL: number;
export declare const PAINT_HAS_STROKE: number;
export declare const PAINT_STROKE_SCALING: number;
export declare const PAINT_STROKE_FIRST: number;
export declare const PAINT_CAP_SHIFT = 5;
export declare const PAINT_JOIN_SHIFT = 7;
export declare const PAINT_FILL_GRAD: number;
export declare const PAINT_STROKE_GRAD: number;
export declare const PAINT_BLEND_SHIFT = 11;
export declare const PAINT_IS_CLIP: number;
export declare const PAINT_FILL_TEX: number;
export declare const PAINT_STROKE_TEX: number;
export declare const PAINT_STROKE_CLIP_INVERT: number;
export declare const PAINT_PUSH_LAYER: number;
export declare const PAINT_POP_LAYER: number;
export declare const PAINT_IS_STROKE_CLIP: number;
export declare const PAINT_FULL_RECT: number;
export declare const PAINT_AS_DOT: number;
export declare const PAINT_DASHED: number;
export declare const PAINT_DASH_CORNERS: number;
export declare const PAINT_FILL_TINT: number;
export declare const CUBIC_START_CAP: number;
export declare const CUBIC_END_CAP: number;
export declare const CUBIC_FILL_ONLY: number;
export declare const CUBIC_ITEM_MASK = 268435455;
export declare const INSTANCE_STRIDE = 9;
export declare const INSTANCE_BYTES: number;
export declare const BLEND_MODE_INDEX: Record<string, number>;
export declare function isClearingBlend(mode: number): boolean;
export interface PackedScene {
    segs: Float32Array;
    cubics: Uint32Array;
    instances: ArrayBuffer;
    transforms: Float32Array;
    paints: ArrayBuffer;
    gradients: ArrayBuffer;
    gradStops: Float32Array;
    texInfos: Float32Array;
    hasNewAtlas: boolean;
    atlasCanvas: HTMLCanvasElement | OffscreenCanvas | null;
    atlasWidth: number;
    atlasHeight: number;
    atlasUsedWidth: number;
    atlasUsedHeight: number;
    itemCount: number;
    cubicCount: number;
    instanceCount: number;
    gradientCount: number;
    stopCount: number;
    texCount: number;
}
export interface BufferPatch {
    buf: 'segs' | 'transforms' | 'paints' | 'gradients' | 'gradStops' | 'texInfos';
    offsetBytes: number;
    data: Float32Array | Uint32Array;
}
export type SceneDelta = {
    kind: 'none';
} | {
    kind: 'view';
} | {
    kind: 'full';
    scene: PackedScene;
} | {
    kind: 'patch';
    patches: BufferPatch[];
} | {
    kind: 'rows';
    rows: AtlasRows;
};
export interface AtlasRows {
    canvas: HTMLCanvasElement | OffscreenCanvas;
    y: number;
    height: number;
    scene: PackedScene;
    isLast: boolean;
}
/**
 * Tracks Paper.js scene graph invalidations and packs the project into flat
 * GPU-ready typed arrays, emitting surgical buffer patches when only
 * transforms, solid paints, or same-length path segments change.
 */
export declare class SceneSync {
    #private;
    setMaxTextureDimension(maxTexDim: number): void;
    invalidate(item?: Item, flags?: number): boolean;
    reset(): void;
    get isTextOutdated(): boolean;
    sync(project: Project, renderScale?: number, viewportWorld?: Rectangle | null, viewMatrix?: Matrix | null, preventedItems?: Set<Item> | null, sendRows?: boolean): SceneDelta;
}
