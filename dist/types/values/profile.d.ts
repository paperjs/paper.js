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
export type StepSide = 'before' | 'after';
export type StrokePens = {
    offsets: number[];
    getValues: (offset: number, side: StepSide) => PenValues;
};
export declare function getProfilePens({ entries, length, closed }: ProfilePart): StrokePens;
export declare function getPenAt({ entries, length, closed }: ProfilePart, offset: number, side: StepSide): ProfileEntry;
export declare function getProfileEntries(part: ProfilePart, from: number, to: number, { hasStart, hasEnd, fallbacks }?: {
    hasStart?: boolean;
    hasEnd?: boolean;
    fallbacks?: PenFallbacks;
}): ProfileEntry[];
export declare function getPenFallbacks(runs: ProfileRun[]): PenFallbacks;
export declare function setPenFallbacks(entry: ProfileEntry, fallbacks: PenFallbacks): ProfileEntry;
