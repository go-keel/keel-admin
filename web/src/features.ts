import type { AvailableFeatures } from '@/lib/availability';

/**
 * Available features (assembly seam): the features usable at startup, checked against each route's
 * `staticData.requires` (docs/admin/pages.md, "Page availability"). `null` = no restriction, as in the baseline.
 *
 * Synchronous on purpose: the shell decides a bookmark against it at once. Where the value comes from is entirely the
 * derived repo's, typically its own configuration for the brand last selected in its header switcher:
 *
 *   export const initialAvailableFeatures = (): AvailableFeatures => brandFeatures(selectedBrand());
 *
 * On a switch, call `setAvailableFeatures(set)` (lib/availability.ts) in the same handler that changes the brand.
 */
export const initialAvailableFeatures = (): AvailableFeatures => null;
