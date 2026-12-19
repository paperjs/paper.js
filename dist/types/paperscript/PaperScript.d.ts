/**
 * The PaperScript functions, to compile, execute and load PaperScript code.
 *
 * @module PaperScript
 */
import * as acorn from 'acorn';
import { PaperScope } from '../internal.ts';
import type { ScopeMembers } from '../scope/PaperScope.ts';
export interface CompileOptions {
    url?: string;
    source?: string;
    sourceMaps?: boolean | 'inline' | 'both';
    offset?: number;
    paperFeatures?: {
        operatorOverloading?: boolean;
        moduleExports?: boolean;
    };
}
type EvaluatedFunction = (...args: unknown[]) => unknown;
export interface ExecuteOptions extends CompileOptions {
    handlerNames?: string[];
    globals?: Record<string, unknown>;
    install?: boolean;
    evaluate?(source: string, url: string): EvaluatedFunction | PromiseLike<EvaluatedFunction>;
    importModule?(specifier: string, url: string, attributes?: Record<string, string>): unknown;
}
export interface CompiledImport {
    specifier: string;
    attributes: Record<string, string> | undefined;
}
export interface Compiled {
    url: string;
    source: string;
    code: string;
    map: Record<string, unknown> | undefined;
    async: boolean;
    identifiers: string[];
    declared?: string[];
    createsTool: boolean;
    imports: CompiledImport[];
}
/**
 * The globals of PaperScript code, see execute(): the scope's objects, and
 * what the entries of the library add to every scope. Editors can take the
 * names to complete and their types from here.
 */
export type Globals = Pick<PaperScope, 'paper' | 'project' | 'view' | 'tool' | 'projects' | 'tools' | 'settings' | 'version'> & ScopeMembers;
/**
 * Parses the code with Acorn as an ES module of the latest syntax, and returns
 * its AST.
 *
 * @param code the code to parse
 * @param options the options for Acorn's `parse()`
 * @return the AST of the code
 */
export declare function parse(code: string, options?: Partial<acorn.Options>): acorn.Program;
/**
 * Compiles PaperScript code into JavaScript code.
 *
 * @option options.url {String} the url of the source, for source-map
 *     generation
 * @option options.source {String} the source to be used for the source-
 *     mapping, in case the code that's passed in has already been mingled.
 *
 * @param code the PaperScript code
 * @param options the compilation options
 * @return an object holding the compiled PaperScript translated
 *     into JavaScript code along with source-maps and other information.
 */
export declare function compile(code: string, options?: CompileOptions): Compiled;
/**
 * Compiles the PaperScript code into a compiled function and executes it.
 * The compiled function receives all properties of the passed {@link
 * PaperScope} as arguments, to emulate a global scope with unaffected
 * performance. It also installs global view and tool handlers automatically
 * on the respective objects, and activates the tool that it creates for
 * them, once the code has run.
 *
 * Code with top-level `await` runs as an async function. `execute()` then
 * returns a Promise of the exports, and installs the global handlers once
 * it resolves.
 *
 * @option options.url {String} the url of the source, for source-map
 *     generation and the loaders below. Compiled code keeps the url it was
 *     compiled with
 * @option options.source {String} the source to be used for the source-
 *     mapping, in case the code that's passed in has already been mingled.
 * @option options.handlerNames {String[]} the names of further global
 *     handlers to export next to `onFrame`, `onResize` and the tool's
 *     handlers, for hosts that call them themselves
 * @option options.globals {Object} further values that the code sees as
 *     globals in this run, ahead of those of the scope, for hosts that run
 *     several scripts in one scope. A `tool` among them is the tool that the
 *     code's global tool handlers are for, in place of a new one
 * @option [options.install=true] {Boolean} whether to install the global
 *     view and tool handlers and activate the tool. Hosts that pass `false`
 *     install the exported handlers themselves, e.g. as listeners that they
 *     remove again when the script stops
 * @option options.evaluate {Function} the evaluator for hosts that
 *     evaluate code their own way: called with the source of a function
 *     expression and the url of the code, and returning the function, e.g. by
 *     evaluating the source as a script of that url, or a Promise of it, if
 *     it evaluates asynchronously. The code then runs once that resolves
 * @option options.importModule {Function} the loader for static `import`
 *     statements, called with the specifier as written, the url of the
 *     importing code, and the import attributes as an object,
 *     e.g. `{ type: 'paperscript' }` for `import x from 'm' with { type:
 *     'paperscript' }`, or `undefined` without them, and returning the
 *     module's exports, e.g. the result of executing it. Modules with ES
 *     `export` statements have their default export as `default` and are
 *     marked with `__esModule`, so `import x` receives the default export,
 *     and for CommonJS-style exports the whole exports. `import * as x`
 *     receives all exports, and for CommonJS-style exports, these as
 *     `default` too. Dynamic `import(specifier)` resolves to that
 *     namespace as a Promise, and its loader may return a Promise as well.
 *     `import(specifier, options)` passes on `options.with` as the
 *     attributes. The loader runs each module once and handles cycles.
 *
 * @param code the PaperScript code
 * @param scope the scope for which the code is executed
 * @param options the compilation options
 * @return the exports defined in the executed code, or
 *     with top-level `await` or an asynchronous `options.evaluate`, a
 *     Promise of them
 */
export declare function execute(code: string | Compiled, scope: PaperScope, options?: ExecuteOptions): unknown;
/**
 * Loads, compiles and executes PaperScript code in the HTML document. The
 * script files such as `dist/paper-full.js` call it for all scripts in the
 * document through a window load event, and you can optionally call it
 * earlier (e.g. from a DOM ready event). With the `paper/paperscript` ES
 * module, call it yourself once the page has loaded. You can mark scripts to
 * be ignored by setting the attribute `ignore="true"` or
 * `data-paper-ignore="true"`, and call the `PaperScript.load(script)`
 * method for each script separately when needed.
 *
 * @param script the script to load. If none is
 *     provided, all scripts of the HTML document are iterated over and
 *     loaded
 * @return the scope produced for the passed `script`, or
 *     `undefined` if multiple scripts are loaded
 */
export declare function load(script?: HTMLScriptElement): PaperScope | undefined;
export {};
