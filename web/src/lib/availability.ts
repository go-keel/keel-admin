import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { availableFeaturesQuery } from '@/features';

/**
 * Available features (GLOSSARY.md, "Availability"): the features usable right now, such as those of the brand selected
 * in the derived repo's own header switcher. A page whose `staticData.requires` is not among them is unavailable:
 * hidden from the menu, favorites and sub-view tabs, and sent to the home page on entry. `null` means no restriction.
 *
 * The data is the derived repo's query in `web/src/features.ts` (assembly seam), handled like the profile: the shell
 * awaits it before deciding a page, it changes when the derived repo refetches it (`invalidateQueries` after a switch),
 * and signing out clears it with the rest of the session cache. The kernel only reads it and knows nothing of brands.
 *
 * Display only, not a security boundary: the backend still rejects calls by permission code, data scope and the
 * business's own checks.
 */
export type AvailableFeatures = readonly string[] | null;

/**
 * What `web/src/features.ts` exports: a plain object with only these fields, which the kernel turns into the query
 * itself. Only these: in particular no `select`, since the shell's gate and the menu must read the same data.
 */
export type AvailableFeaturesQuery = {
  queryKey: readonly unknown[];
  queryFn: () => Promise<AvailableFeatures>;
};

/**
 * The query the kernel runs: built from the two allowed fields only, the same for the gate and the menu; everything else
 * keeps the query client's defaults (lib/query.ts).
 */
export const availableFeaturesOptions = (query: AvailableFeaturesQuery) =>
  queryOptions({ queryKey: query.queryKey, queryFn: query.queryFn });

/**
 * For the shell's beforeLoad: the cached set, or the fresh one when there is none yet or the derived repo invalidated
 * it (a switch in progress): a page opened mid-switch is judged against the new set, not the old one. Otherwise no
 * request, whatever the query's own staleTime. `null` when no query is configured.
 */
export const ensureAvailableFeatures = (
  queryClient: QueryClient,
  query: AvailableFeaturesQuery | null = availableFeaturesQuery,
): Promise<AvailableFeatures> =>
  query
    ? queryClient.fetchQuery({
        ...availableFeaturesOptions(query),
        staleTime: Number.POSITIVE_INFINITY,
      })
    : Promise.resolve(null);
