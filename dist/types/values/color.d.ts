export type ColorSpace = 'rgb' | 'gray' | 'hsb' | 'hsl';
export type ColorType = ColorSpace | 'gradient' | 'pattern';
export declare const colorTypes: Record<ColorType, string[]>;
export declare function convertColor(type: ColorType, components: number[], toType: ColorType): number[];
export declare function parseCSSColor(string: string): [ColorSpace, number[]] | null;
