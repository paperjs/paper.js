import * as PaperScript from './PaperScript.ts';
declare module '../scope/PaperScope.ts' {
    interface PaperScope {
        PaperScript: typeof PaperScript;
    }
}
export { PaperScript };
