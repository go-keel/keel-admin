import type { PageAccess } from './page-access';
import { viewTitleKey } from './route-meta';

/**
 * The tab bar of directly navigable sub-views: in list order, the sub-views that can be opened (`usePageAccess()`, the
 * same decision as the sidebar and the shell's gate, level by level) and their names, taken from the sub-view level. It
 * only computes, never draws: the tabs are drawn by the page itself the shadcn way (the kernel wraps no controls), and
 * the current one is found by comparing URLs.
 */
export type SubViewTab<P extends string> = { path: P; titleKey?: string };

export function subViewTabs<P extends string>(
  paths: readonly P[],
  access: PageAccess,
): SubViewTab<P>[] {
  return paths.flatMap((path) =>
    access.canOpen(path)
      ? [{ path, titleKey: viewTitleKey(access.layersOf(path) ?? []) }]
      : [],
  );
}
