export type ColorSpace = 'rgb' | 'gray' | 'hsb' | 'hsl';
export type ColorType = ColorSpace | 'gradient' | 'freeform' | 'pattern';
export declare const colorTypes: Record<ColorType, string[]>;
export declare function convertColor(type: ColorType, components: number[], toType: ColorType): number[];
export declare function parseCssColor(string: string): [ColorSpace, number[]] | null;
