/**
 * Returns a promise of the text at the URL.
 *
 * @private
 */
export declare function fetchText(url: string): Promise<string>;
/**
 * Returns a promise of the bytes at the URL.
 *
 * @private
 */
export declare function fetchBytes(url: string): Promise<Uint8Array<ArrayBuffer>>;
