import { Point, Rectangle } from '../internal.ts';
import type { TextItem } from './TextItem.ts';
import type { Typeface } from '../fontkit/index.ts';
import type { Direction, Justification, Style } from '../style/Style.ts';
export type TextSetting = {
    style: Style;
    font: string;
    shaping: TextShaping | null;
    tracking: string;
    size: number;
    ascent: number;
    descent: number;
    lineHeight: number;
    y: number;
    scale: Point;
    rotation: number;
    isUppercase: boolean;
};
export type TextShaping = {
    typeface: Typeface;
    size: number;
    spacing: number;
};
export type TextPiece = TextSetting & {
    content: string;
    start: number;
    end: number;
    x: number;
    dx: number;
    width: number;
};
export type TextLine = {
    pieces: TextPiece[];
    start: number;
    end: number;
    x: number;
    y: number;
    width: number;
    lineHeight: number;
    ascent: number;
    descent: number;
    region?: number;
};
export declare function measureLine(item: TextItem, start: number, end: number, direction: Direction, { byLetter }?: {
    byLetter?: boolean;
}): TextLine;
export declare function getTextSetting(item: TextItem, style: Style): TextSetting;
export declare function getTextBox(entry: TextLine | TextPiece, x: number, y: number): Rectangle;
export declare function getIndentRoom(paragraph: Style, left: number, right: number, { isFirst }: {
    isFirst: boolean;
}): [number, number];
export declare function placeLine(item: TextItem, line: TextLine, paragraph: Style, room: [number, number], { isLast }: {
    isLast: boolean;
}): void;
export declare function mirrorPieces(pieces: TextPiece[], width: number): void;
export declare function getJustificationSide(justification: Justification, direction: Direction): Exclude<Justification, 'start' | 'end'>;
export declare function getJustifiedOffset(side: Exclude<Justification, 'start' | 'end'>, left: number, right: number, width: number): number;
export declare function bisect(low: number, high: number, precision: number, isAbove: (value: number) => boolean): [number, number];
