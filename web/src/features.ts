import type { AvailableFeatures } from '@/lib/context';
import type { TimeZoneId } from '@/lib/timezone';

/**
 * Context parameters (assembly seam): the URL search parameters that carry what the operator is working on, such as
 * the site chosen in the header switcher (`['site'] as const`). The shell keeps them on every navigation inside the
 * admin, so each browser tab has its own context, a reload keeps it, and a link opened in a new tab carries it
 * (docs/admin/pages.md, "Page availability"). Empty, as in the baseline, when the admin has no such context.
 */
export const contextParams = [] as const;

/** The context as read from the URL: each parameter is absent or a string, and may be anything a user typed. */
export type Context = Partial<Record<(typeof contextParams)[number], string>>;

/**
 * Available features (assembly seam): the features usable in a context, checked against each route's
 * `staticData.requires`. `null` = no restriction, as in the baseline. Called on every navigation and render, so keep it
 * synchronous and pure: map the context to a set with what you already have, typically your own configuration per
 * site; a missing or invalid value maps to your default. If the set needs your backend, fetch it before you change the
 * URL and read the stored result here.
 *
 *   export const availableFeatures = (context: Context): AvailableFeatures => siteFeatures(context.site);
 */
export const availableFeatures = (_context: Context): AvailableFeatures => null;

/**
 * Business time zone (assembly seam): the IANA zone a business day is counted in for a context, such as the country's.
 * `undefined` = the server's `sys.business_time_zone`, as in the baseline. Same rules as `availableFeatures`:
 * synchronous and pure, a missing or invalid value maps to your default.
 *
 *   export const businessTimeZone = (context: Context): TimeZoneId | undefined => countryZone(context.country);
 */
export const businessTimeZone = (_context: Context): TimeZoneId | undefined =>
  undefined;
