type Environment = {
    window: (Window & typeof globalThis) | null;
    document: Document | null;
    display: boolean;
};
/**
 * Sets the window, and with it the document, that Paper.js works with, and
 * whether it shows what Paper.js draws.
 *
 * @private
 */
export declare function setEnvironment(window: (Window & typeof globalThis) | null, hasDisplay?: boolean): Environment;
/**
 * Returns the window that Paper.js draws in, or null in workers.
 *
 * @private
 */
export declare function getWindow(): (Window & typeof globalThis) | null;
/**
 * Returns the document that Paper.js creates elements in, if there is one.
 *
 * @private
 */
export declare function getDocument(): Document | null;
/**
 * Returns whether the window shows what Paper.js draws, so that views update
 * by themselves and run animations. The window of `paper/node` doesn't.
 *
 * @private
 */
export declare function hasDisplay(): boolean;
export {};
