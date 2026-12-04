export declare const penDefaults: {
    width: number;
    aspect: number;
    angle: number;
};
export type PenKey = keyof typeof penDefaults;
export declare const penKeys: PenKey[];
export type ProfileEntry = {
    offset: number;
    smooth?: boolean;
} & {
    [key in PenKey]?: number | null;
};
export type PenFallbacks = {
    [key in PenKey]?: number;
};
export type ProfilePart = {
    entries: ProfileEntry[];
    length: number;
    closed: boolean;
};
export type ProfileRun = {
    part: ProfilePart | null;
    start: number;
    length: number;
    reversed?: boolean;
};
export type PenValues = {
    width: number[];
    aspect: number[];
    angle: number[];
};
export type StrokePens = {
    offsets: number[];
    getValues: (offset: number, after: boolean) => PenValues;
};
export declare function getProfilePens(entries: ProfileEntry[], length: number, closed: boolean): StrokePens;
export declare function getPenAt(entries: ProfileEntry[], offset: number, length: number, closed: boolean, after: boolean): ProfileEntry;
export declare function getProfileEntries(entries: ProfileEntry[], from: number, to: number, length: number, closed: boolean, hasStart: boolean, hasEnd: boolean, fallbacks?: PenFallbacks): ProfileEntry[];
export declare function getPenFallbacks(runs: ProfileRun[]): PenFallbacks;
export declare function setPenFallbacks(entry: ProfileEntry, fallbacks: PenFallbacks): ProfileEntry;
