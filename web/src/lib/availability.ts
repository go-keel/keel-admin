import { initialAvailableFeatures } from '@/features';

/**
 * Available features (GLOSSARY.md, "Availability"): the features usable right now, such as those of the brand selected
 * in the derived repo's own header switcher. A page whose `staticData.requires` is not among them is unavailable:
 * hidden from the menu, favorites and sub-view tabs, and sent to the home page. `null` means no restriction.
 *
 * The derived repo states the set and the kernel only reads it, knowing nothing of brands: `initialAvailableFeatures`
 * in `web/src/features.ts` (assembly seam) gives it at startup, synchronously, and `setAvailableFeatures` changes it
 * when the derived repo switches. The shell decides the current page against it while rendering (routes/_app.tsx).
 *
 * Display only, not a security boundary: the backend still rejects calls by permission code, data scope and the
 * business's own checks.
 */
export type AvailableFeatures = readonly string[] | null;

const listeners = new Set<() => void>();
let current: AvailableFeatures = initialAvailableFeatures();

export const getAvailableFeatures = (): AvailableFeatures => current;

/**
 * Called by the derived repo where it switches context, in the same handler that changes its own state, so the two land
 * in one render: a page unavailable under the new set is never rendered with the new context.
 */
export const setAvailableFeatures = (features: AvailableFeatures) => {
  if (features === current) return;
  current = features;
  for (const listener of listeners) listener();
};

export const subscribeAvailableFeatures = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
