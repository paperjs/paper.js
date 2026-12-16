import { Base } from './Base.ts';
type Handler = (this: any, ...args: any[]) => any;
export type EventType<T> = {
    [K in keyof T]: K extends `on${infer N}` ? N extends Uncapitalize<N> ? never : Lowercase<N> : never;
}[keyof T];
export type EventHandler<T, E> = {
    [K in keyof T]: K extends `on${infer N}` ? Lowercase<N> extends E ? NonNullable<T[K]> : never : never;
}[keyof T];
export type EventHandlers<T, H> = {
    [K in EventType<T>]?: EventHandler<T, K>;
} & Record<string, H>;
type EmitterClass = {
    prototype: Emitter;
};
type ClassHandlers<T> = {
    [K in EventType<T>]?: EventHandler<T, K>;
};
export interface EventDeclaration {
    install?(this: any, type: string): void;
    uninstall?(this: any, type: string): void;
    classLevel?: boolean;
}
/**
 * The base class of all objects that emit events: items, views, tools and
 * tweens.
 *
 * @private
 */
export declare class Emitter extends Base {
    _callbacks: Record<string, Handler[]>;
    _handlers: Record<string, Handler>;
    on(type: string | Record<string, Handler>, func?: Handler): this;
    off(type: string | Record<string, Handler>, func?: Handler): this;
    once(type: string, func: Handler): this;
    emit(type: string, event?: unknown, ...args: unknown[]): boolean;
    responds(type: string): boolean;
    _getHandlers(type: string): Handler[];
    _installEvents(install: boolean): void;
    static on<T extends EmitterClass, K extends EventType<T>>(this: T, type: K, func: EventHandler<T, K>): T;
    static on<T extends EmitterClass>(this: T, handlers: ClassHandlers<T>): T;
    static off<T extends EmitterClass, K extends EventType<T>>(this: T, type: K, func?: EventHandler<T, K>): T;
    static off<T extends EmitterClass>(this: T, handlers: ClassHandlers<T>): T;
}
/**
 * Declares the events of an emitter class by their handler names, e.g.
 * `onMouseDown`, and adds the class's `events` table keyed by type
 * (`mousedown`), and the accessors for the handler properties, on the class
 * too for the `classLevel` events.
 *
 * @private
 */
export declare function defineEvents(ctor: {
    prototype: Emitter;
    events?: Record<string, EventDeclaration>;
}, declarations: Record<string, EventDeclaration>): void;
export {};
