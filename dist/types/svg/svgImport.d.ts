import { Item, Layer, Project } from '../internal.ts';
export type SvgImportOptions = {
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
export declare function importSvg(source: SVGElement | string, options: SvgImportOptions | undefined, owner: Item | Project): Item | Layer[] | null;
export declare function loadSvg(source: string | File, options: SvgImportOptions | undefined, owner: Item | Project): Promise<Item | Layer[] | null>;
