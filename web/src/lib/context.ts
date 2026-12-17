import { queryOptions, skipToken } from '@tanstack/react-query';
import { retainSearchParams } from '@tanstack/react-router';
import {
  availableFeatures,
  businessTimeZone,
  type Context,
  type ContextData,
  contextParams,
  loadContextData,
} from '@/features';
import { acceptBusinessTimeZone, type TimeZoneId } from './timezone';

/**
 * The context (GLOSSARY.md, "Context"): what the operator works on now, carried in the URL's context parameters, and
 * the values the derived repo maps it to (`web/src/features.ts`, assembly seam). The kernel knows nothing of what the
 * context means: it reads the parameters, calls the seam once per context and context data, and hands out the result.
 *
 * - **Available features** (GLOSSARY.md, "Availability"): a page whose `staticData.requires` is not among them is
 *   hidden from the menu, favorites and sub-view tabs, and sent to the home page. `null` means no restriction. Display
 *   only, not a security boundary: the backend still rejects calls by permission code, data scope and its own checks.
 * - **Business time zone**: the context's zone once Intl accepts it, else `undefined` for the server's.
 *
 * Read it in components with `useCurrentContext()`, switch it with `useSwitchContext()` (hooks/use-current-context.ts).
 * A switch is one navigation, so the entry gate judges the page under the new context before it renders.
 */
export type AvailableFeatures = readonly string[] | null;

export type CurrentContext = {
  readonly context: Context;
  /** The context data (`loadContextData`), `undefined` outside the signed-in shell or without a loader. */
  readonly data: ContextData | undefined;
  readonly availableFeatures: AvailableFeatures;
  readonly businessTimeZone: TimeZoneId | undefined;
};

function pick(search: Record<string, unknown>): Context {
  const context: Record<string, string> = {};
  for (const key of contextParams as readonly string[]) {
    const value = search[key];
    if (typeof value === 'string') context[key] = value;
  }
  return context as Context;
}

/**
 * The context data's query: the kernel owns the key and keeps the data until logout (`clearSessionCache` drops it), so
 * the next user's sign-in loads their own. Refresh it with `queryClient.invalidateQueries(contextDataQuery)`.
 */
export const contextDataQuery = queryOptions({
  queryKey: ['sys', 'context-data'],
  queryFn: loadContextData ?? skipToken,
  gcTime: Number.POSITIVE_INFINITY,
});

// Results per context data and context: a switch evaluates the new context (entry gate) while the page still renders
// the old one, and each must keep its own object. New data (sign-in, refresh) starts a new bucket, so nothing computed
// before it arrived or for another user is reused. The contexts an operator visits are few.
const byData = new WeakMap<object, Map<string, CurrentContext>>();
const withoutData = new Map<string, CurrentContext>();

/**
 * The current context of a parsed URL search under the context data. The same context and data return the same
 * object, so the seam runs once for them and the result can be a memo dependency.
 */
export function contextOf(
  search: Record<string, unknown>,
  data: ContextData | undefined,
): CurrentContext {
  let cache = withoutData;
  if (typeof data === 'object' && data !== null) {
    cache = byData.get(data) ?? new Map();
    byData.set(data, cache);
  }
  const context = pick(search);
  const key = JSON.stringify(context);
  let current = cache.get(key);
  if (!current) {
    const zone = businessTimeZone(context, data);
    current = {
      context,
      data,
      availableFeatures: availableFeatures(context, data),
      businessTimeZone: zone ? acceptBusinessTimeZone(zone) : undefined,
    };
    cache.set(key, current);
  }
  return current;
}

/**
 * Route options of the authenticated shell (routes/_app.tsx): declares the context parameters and keeps them on every
 * navigation below, so each tab has its own context, a reload keeps it and a link opened in a new tab carries it.
 */
export const contextSearch = {
  validateSearch: pick,
  search: { middlewares: [retainSearchParams<Context>([...contextParams])] },
};
