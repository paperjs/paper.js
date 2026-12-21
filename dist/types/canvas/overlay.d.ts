import type { View } from '../view/View.ts';
export declare function positionOverlay(element: HTMLCanvasElement, layer: HTMLElement | SVGElement, width: number, height: number, anchor?: Element): void;
export declare function drawOverlay(view: View, element: HTMLCanvasElement, overlay: HTMLCanvasElement | null, isViewDrawn: boolean, draw?: ((ctx: CanvasRenderingContext2D) => void) | null, anchor?: Element): HTMLCanvasElement | null;
