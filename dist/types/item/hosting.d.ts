import type { Item } from './Item.ts';
import type { Project, ProjectChange } from './Project.ts';
import type { Matrix } from '../basic/Matrix.ts';
import type { TextItem } from '../text/TextItem.ts';
import type { TextLine } from '../text/layout.ts';
import type { SymbolDefinition } from './SymbolDefinition.ts';
import type { PatternDefinition } from '../style/PatternDefinition.ts';
import type { SwatchDefinition } from '../style/SwatchDefinition.ts';
import type { Raster } from './Raster.ts';
export type HostDefinition = SymbolDefinition | PatternDefinition | SwatchDefinition;
export interface Hosting {
    shouldDrawItems: boolean;
    leave(item: Item, project: Project): boolean;
    arrive(item: Item, project: Project): void;
    copied(copy: Item, project: Project): void;
    changed(item: Item, flags: number): void;
    watchData(item: Item): void;
    reordered(item: Item): void;
    layOut(item: TextItem): TextLine[] | null;
    embed(raster: Raster): void;
    hasChanges(): boolean;
    takeChanges(take: () => ProjectChange[] | null): ProjectChange[] | null;
    getDefinitions<T extends HostDefinition>(ctor: new (...args: any[]) => T): T[];
    hasDefinitions: boolean;
    getDefinition(key: string): HostDefinition;
    draw(ctx: CanvasRenderingContext2D, matrix: Matrix, pixelRatio: number, shouldDrawTool: boolean): void;
}
