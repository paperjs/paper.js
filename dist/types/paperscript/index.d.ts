import * as PaperScript from './PaperScript.ts';
declare module '../scope/PaperScope.ts' {
    interface ScopeMembers {
        PaperScript: typeof PaperScript;
    }
}
export { PaperScript };
