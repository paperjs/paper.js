import { Point, View } from '../internal.ts';
import type { DispatchOptions, PointerOptions } from './View.ts';
import type { KeyEventType } from '../event/KeyEvent.ts';
import type { ToolEventType } from '../tool/ToolEvent.ts';
type Listener = (event: any) => void;
export declare class ViewInput {
    #private;
    itemEvents: {
        native: Record<string, number>;
        virtual: Record<string, number>;
    };
    dragging: boolean;
    isPrevented: boolean;
    lastPoint: Point | null;
    constructor(view: View);
    handleMouseEvent(type: ToolEventType, event: PointerEvent, point?: Point | null, dispatched?: boolean): void;
    handleKeyEvent(type: KeyEventType, event: globalThis.Event, key: string, character: string): void;
    countItemEvent(type: string, sign: number): void;
}
export declare function getOffsetPoint(view: View, offset: Point): Point;
export declare const views: View[];
export declare const viewsByElement: WeakMap<Element, View>;
export declare let viewEvents: Record<string, Listener>;
export declare function installEvents(hasInput: boolean): void;
export declare function updateFocus(): void;
export declare function createEvent(type: string, options: DispatchOptions & PointerOptions, view: View): PointerEvent;
export declare function resetFocus(): void;
export {};
