export type ColorSpace = 'rgb' | 'gray' | 'hsb' | 'hsl';
export type ColorType = ColorSpace | 'gradient' | 'pattern';
export declare const colorTypes: Record<ColorType, string[]>;
export declare function convertColor(type: ColorType, components: any[], toType: ColorType): any[];
export declare function parseCSSColor(string: string): [ColorSpace, number[]] | null;
