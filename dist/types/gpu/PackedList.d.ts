export declare class PackedList {
    #private;
    length: number;
    floats: Float32Array<ArrayBuffer>;
    uints: Uint32Array<ArrayBuffer>;
    constructor(stride: number, count?: number);
    grow(extra?: number): number;
}
