import type { Size } from '../basic/Size.ts';
/**
 * Knows which pixels of a view are covered, to leave out what lies under them.
 */
export declare class PixelCover {
    #private;
    constructor({ width, height }: Size);
    add(left: number, top: number, right: number, bottom: number): void;
    includes(left: number, top: number, right: number, bottom: number): boolean;
}
