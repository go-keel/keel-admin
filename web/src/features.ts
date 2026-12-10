import type { AvailableFeaturesQuery } from '@/lib/availability';

/**
 * Available features (assembly seam): the query giving the features usable right now, checked against each route's
 * `staticData.requires` (docs/admin/pages.md, "Page availability"). `null` = no restriction, as in the baseline.
 *
 * Where the data comes from is entirely the derived repo's: typically a `queryFn` that reads the brand selected in its
 * own header switcher and asks its own backend what that brand offers. Write a plain object, not `queryOptions(...)`:
 *
 *   export const availableFeaturesQuery: AvailableFeaturesQuery | null = {
 *     queryKey: ['app', 'available-features'],
 *     queryFn: () => fetchBrandFeatures(selectedBrand()),
 *   };
 *
 * The shell awaits it after the permission check, before deciding a page; after a switch, refetch it with
 * `queryClient.invalidateQueries({ queryKey })`.
 */
export const availableFeaturesQuery: AvailableFeaturesQuery | null = null;
