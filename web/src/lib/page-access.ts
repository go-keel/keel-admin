import type { AvailableFeatures } from './availability';
import type { Profile } from './perm';
import { canOpen, type RouteLayers } from './route-meta';

/**
 * Whether to show an entry to a page, decided in one place: every list of entries (menu, favorites, sub-view tabs,
 * workbench shortcuts, a derived repo's own) asks `canOpen(path)` and never assembles the profile, the available
 * features and the route metadata itself. A path with no route cannot be opened.
 *
 * `layersOf` is here too because entries also need the page's title from the same metadata.
 */
export type PageAccess = {
  canOpen: (path: string) => boolean;
  layersOf: (path: string) => RouteLayers | undefined;
};

/** The pure core; components get it through `usePageAccess()`, tests build it directly. */
export const pageAccess = (
  profile: Profile | undefined,
  features: AvailableFeatures,
  layersOf: (path: string) => RouteLayers | undefined,
): PageAccess => ({
  layersOf,
  canOpen: (path) => {
    const layers = layersOf(path);
    return layers !== undefined && canOpen(profile, features, layers);
  },
});
