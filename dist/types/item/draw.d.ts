import { Color, Item, Matrix, Point, Rectangle, Size } from '../internal.ts';
import type { Style } from '../style/Style.ts';
import type { DashPattern, PathValues } from '../values/path.ts';
import type { Path } from '../path/Path.ts';
import type { Project } from './Project.ts';
import type { View } from '../view/View.ts';
export declare const defaultSelectedColor = "#009dec";
export type DrawParam = {
    matrices: Matrix[];
    state: DrawState;
    offset?: Point;
    pixelRatio?: number;
    view?: View;
    viewMatrix?: Matrix | null;
    updateMatrix?: boolean;
    clipItem?: Item | null;
    dontShadow?: boolean;
    skipOutlined?: boolean;
    areas?: Rectangle[];
    clip?: Rectangle;
    isMoved?: boolean;
    padding?: number;
    bufferVersion?: number;
    isolation?: Isolation;
    isCollecting?: boolean;
    range?: {
        from: number;
        to: number;
    };
    target?: {
        item: Item;
        shelf: Shelf;
    };
    dimming?: Dimming | null;
};
export type FocusPath = Map<Item | Project, Item | null>;
type DimmingPhase = 'below' | 'inside' | 'above';
export type Dimming = {
    path: FocusPath;
    opacity: number;
    phases: DimmingPhase[];
    phase?: DimmingPhase;
};
export declare function getDimming(project: Project): Dimming | null;
export declare function getDrawnRange(owner: Item | Project, dimming?: Dimming | null): {
    from: number;
    to: number;
};
export declare function drawPhases(ctx: CanvasRenderingContext2D, param: DrawParam): Generator<[CanvasRenderingContext2D, DrawParam]>;
export type DrawState = {
    version: number;
    isolations: number;
    hasLargeIsolations: boolean;
    needsPieces: boolean;
};
export declare function createDrawState(version: number): DrawState;
type Isolation = {
    tasks: DrawTask[][];
    depth: number;
};
type DrawTask = {
    item: Item;
    ctx: CanvasRenderingContext2D;
    param: DrawParam;
    matrix: Matrix;
    strokeMatrix?: Matrix | null;
};
type Shelf = {
    pages: CanvasRenderingContext2D[];
    size: Size;
    ctx: CanvasRenderingContext2D | null;
    x: number;
    y: number;
    height: number;
};
export declare const maxPageSize = 2048;
export declare function releaseLargeCanvases(): void;
export declare function drawIsolatedItems(items: Item[], ctx: CanvasRenderingContext2D, param: DrawParam, shelves?: Shelf[]): Generator<void>;
export declare function releaseShelves(shelves: Shelf[]): void;
export declare function canDrawInSteps(item: Item): boolean;
export type ViewUpdate = Pick<DrawParam, 'areas' | 'isMoved' | 'padding'> & {
    clips?: Rectangle[];
};
export declare function getDrawnBounds(item: Item, parentMatrix: Matrix, padding?: number): Rectangle;
export declare function getViewMatrix(param: DrawParam): Matrix;
export declare function setStyles(item: Item, ctx: CanvasRenderingContext2D, param: DrawParam, strokeMatrix?: Matrix | null, style?: Style): void;
export declare function drawOutlined(item: Item, ctx: CanvasRenderingContext2D, param: DrawParam, strokeMatrix?: Matrix | null): void;
export type AlignedDash = {
    path: PathValues;
    pattern: DashPattern;
};
export declare function drawPathValues(ctx: CanvasRenderingContext2D | Path2D, path: PathValues, matrix?: Matrix | null): void;
export declare function setShadow(item: Item, ctx: CanvasRenderingContext2D, param: DrawParam, viewMatrix?: Matrix): void;
export declare function drawGeometry(item: Item, ctx: CanvasRenderingContext2D | Path2D, parentMatrix?: Matrix | null): void;
export declare function clipToGeometry(item: Item, ctx: CanvasRenderingContext2D): void;
export declare function drawRectangle(ctx: CanvasRenderingContext2D | Path2D, rect: Rectangle, matrix?: Matrix | null): void;
export declare function drawItem(item: Item, ctx: CanvasRenderingContext2D, param: DrawParam, parentStrokeMatrix?: Matrix | null): void;
export declare function isItemShown(item: Item): boolean;
export declare function callDrawHandlers(project: Project, ctx: CanvasRenderingContext2D, matrix: Matrix, pixelRatio: number, view: View | null): Set<Item>;
export interface SelectionTarget {
    startItem(item: Item, matrix: Matrix, color: Color | null): boolean;
    addPath(path: Path, matrix: Matrix, color: Color | null): void;
    addBounds(bounds: Rectangle, matrix: Matrix, color: Color | null): void;
    addPosition(point: Point, color: Color | null): void;
}
export declare function drawSelections(project: Project, ctx: CanvasRenderingContext2D, matrix: Matrix, pixelRatio: number, viewSize?: Size): void;
export declare function emitDrawSelection(item: Item, ctx: CanvasRenderingContext2D, matrix: Matrix, size: number, pixelRatio: number, color?: Color | null): boolean;
export declare function drawSelection(item: Item, target: SelectionTarget, matrix: Matrix): void;
export declare function drawItemSelected(item: Item, target: SelectionTarget, matrix: Matrix, groupColor: Color | null): void;
export {};
