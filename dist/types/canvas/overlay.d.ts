import { Item, Matrix } from '../internal.ts';
import type { Project } from '../item/Project.ts';
import type { View } from '../view/View.ts';
export interface DrawHandlerEntry {
    item: Item;
    worldMatrix: Matrix;
}
export declare function positionOverlay(element: HTMLCanvasElement, layer: HTMLElement | SVGElement, width: number, height: number, anchor?: Element): void;
export declare function drawOverlay(view: View, element: HTMLCanvasElement, overlay: HTMLCanvasElement | null, isViewDrawn: boolean, draw?: ((ctx: CanvasRenderingContext2D) => void) | null, anchor?: Element): HTMLCanvasElement | null;
export declare function drawSceneOverlay(view: View, element: HTMLCanvasElement, overlay: HTMLCanvasElement | null, project: Project | null, isViewDrawn: boolean, { handlers, isSelectionDrawn, anchor }?: {
    handlers?: DrawHandlerEntry[];
    isSelectionDrawn?: boolean;
    anchor?: Element;
}): {
    overlay: HTMLCanvasElement | null;
    prevented: Set<Item>;
};
