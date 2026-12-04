/**
 * @private
 */
export declare class Formatter {
    precision: number;
    multiplier: number;
    /**
     * @param precision the amount of fractional digits
     */
    constructor(precision?: number);
    /**
     * Utility function for rendering numbers as strings at a precision of
     * up to the amount of fractional digits.
     *
     * @param value the number to be converted to a string
     */
    number(value: number): number;
    pair(value1: number, value2: number, separator?: string): string;
    point(point: {
        x: number;
        y: number;
    }, separator?: string): string;
    size(size: {
        width: number;
        height: number;
    }, separator?: string): string;
    rectangle(rectangle: {
        x: number;
        y: number;
        width: number;
        height: number;
    }, separator?: string): string;
    static instance: Formatter;
}
