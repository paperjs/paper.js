import type { View } from '../view/View.ts';
import type { Direction, Style } from '../style/Style.ts';
export declare function getCanvasFont(style: Style, size: number): string;
export declare function getPixelSize(view: View, size: string): number;
export declare function getTextWidth(view: View, font: string, text: string, letterSpacing: string, direction?: Direction): number;
export declare function getFontMetrics(view: View, font: string): {
    ascent: number;
    descent: number;
} | null;
