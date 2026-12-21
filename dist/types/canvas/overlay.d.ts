import type { View } from '../view/View.ts';
export declare function drawOverlay(view: View, element: HTMLCanvasElement, overlay: HTMLCanvasElement | null, isViewDrawn: boolean, draw?: ((ctx: CanvasRenderingContext2D) => void) | null): HTMLCanvasElement | null;
