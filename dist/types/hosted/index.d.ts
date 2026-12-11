import { HostItem } from './HostItem.ts';
declare module '../scope/PaperScope.ts' {
    interface ScopeMembers {
        HostItem: typeof HostItem;
    }
}
export * from '../index.ts';
export { default } from '../index.ts';
export { HostItem };
export type { Host, HostColumns } from './Hosting.ts';
