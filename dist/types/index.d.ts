/**
 * The entry of the core library: the classes, and the first scope, which the
 * classes are installed on, as `paper`.
 *
 * @module paper
 */
import * as core from './core.ts';
import { CanvasView as CanvasViewClass } from './renderers/canvas.ts';
type Members = Omit<typeof core, 'Base' | 'registerClasses' | 'use' | 'effects' | 'raster' | 'tween'> & {
    CanvasView: typeof CanvasViewClass;
    readonly document: Document | null;
    readonly window: Window | null;
};
declare module './scope/PaperScope.ts' {
    interface ScopeMembers extends Members {
    }
}
/**
 * The first scope, which is also the active one until another is created or
 * activated, see {@link PaperScope#activate()}.
 */
declare const paper: core.PaperScope;
declare namespace paper {
    type Point = core.Point;
    type Size = core.Size;
    type Rectangle = core.Rectangle;
    type Matrix = core.Matrix;
    type Line = core.Line;
    type Project = core.Project;
    type ProjectDefinitions = core.ProjectDefinitions;
    type Item = core.Item;
    type Group = core.Group;
    type Layer = core.Layer;
    type Shape = core.Shape;
    type Raster = core.Raster;
    type SymbolItem = core.SymbolItem;
    type SymbolDefinition = core.SymbolDefinition;
    type HitResult = core.HitResult;
    type Effect = core.Effect;
    type EffectInstance = core.EffectInstance;
    type Segment = core.Segment;
    type Curve = core.Curve;
    type CurveLocation = core.CurveLocation;
    type PathItem = core.PathItem;
    type Path = core.Path;
    type CompoundPath = core.CompoundPath;
    type StrokeProfileStop = core.StrokeProfileStop;
    type PathFlattener = core.PathFlattener;
    type TextItem = core.TextItem;
    type PointText = core.PointText;
    type PathText = core.PathText;
    type AreaText = core.AreaText;
    type TextStory = core.TextStory;
    type TextRange = core.TextRange;
    type Color = core.Color;
    type Gradient = core.Gradient;
    type GradientStop = core.GradientStop;
    type PatternDefinition = core.PatternDefinition;
    type SwatchDefinition = core.SwatchDefinition;
    type Style = core.Style;
    type View = core.View;
    type CanvasView = CanvasViewClass;
    type Event = core.Event;
    type DrawEvent = core.DrawEvent;
    type KeyEvent = core.KeyEvent;
    type MouseEvent = core.MouseEvent;
    type Tool = core.Tool;
    type ToolEvent = core.ToolEvent;
    type Tween = core.Tween;
    type Base = core.Base;
    type PaperScope = core.PaperScope;
}
export default paper;
export { CanvasViewClass as CanvasView };
export * from './core.ts';
