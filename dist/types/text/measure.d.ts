import type { View } from '../view/View.ts';
export declare function getPixelSize(view: View, size: string): number;
export declare function getTextWidth(view: View, font: string, text: string, letterSpacing: string, direction?: string): number;
export declare function getFontMetrics(view: View, font: string): {
    ascent: number;
    descent: number;
} | null;
