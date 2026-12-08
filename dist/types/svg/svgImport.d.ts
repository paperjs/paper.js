import { Item, Layer, Project } from '../internal.ts';
export type SVGImportOptions = {
    expandShapes?: boolean;
    crossOrigin?: string;
    fetchImages?: boolean;
    insert?: boolean;
    applyMatrix?: boolean;
    processItem?: (arg: {
        item: Item;
        node: Element;
    }) => Item | void;
};
export declare function importSVG(source: SVGElement | string, options: SVGImportOptions | undefined, owner: Item | Project): Item | Layer[] | null;
export declare function loadSVG(source: string | File, options: SVGImportOptions | undefined, owner: Item | Project): Promise<Item | Layer[] | null>;
