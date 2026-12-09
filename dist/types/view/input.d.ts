import { Point, View } from '../internal.ts';
import type { DispatchOptions, PointerOptions } from './View.ts';
import type { KeyEventType } from '../event/KeyEvent.ts';
import type { ToolEventType } from '../tool/ToolEvent.ts';
export declare class ViewInput {
    #private;
    itemEvents: {
        native: Record<string, number>;
        virtual: Record<string, number>;
    };
    isDragging: boolean;
    isPressPrevented: boolean;
    lastPoint: Point | null;
    constructor(view: View);
    handleMouseEvent(type: ToolEventType, event: PointerEvent, point?: Point | null): void;
    handleKeyEvent(type: KeyEventType, event: globalThis.Event, key: string, character: string): void;
    countItemEvent(type: string, sign: number): void;
}
export declare function getOffsetPoint(view: View, offset: Point): Point;
export declare function addView(view: View): void;
export declare function removeView(view: View): void;
export declare function updateFocus(): View | null;
export declare function createEvent(type: string, options: DispatchOptions & PointerOptions, view: View): PointerEvent;
export declare function resetFocus(): void;
