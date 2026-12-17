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
 * Context data (assembly seam): what the signed-in user's contexts map from, typically the sites they may see with
 * each one's features and zone. `loadContextData` fetches it once per sign-in; the shell awaits it beside the profile
 * before judging any page, keeps it until logout, and hands it to the two functions below. `null`, as in the baseline,
 * for an admin whose mapping needs no backend. Replace `ContextData` with your type.
 *
 *   export type ContextData = { sites: Site[] };
 *   export const loadContextData = async (): Promise<ContextData> => unwrap(await api.GET('/v1/app/sites'));
 */
export type ContextData = never;
export const loadContextData: (() => Promise<ContextData>) | null = null;

/**
 * Available features (assembly seam): the features usable in a context, checked against each route's
 * `staticData.requires`. `null` = no restriction, as in the baseline. Called on every navigation and render, so keep it
 * synchronous and pure: map the context with the context data (`undefined` outside the signed-in shell); a missing or
 * invalid value, or one the user may not see, maps to your default.
 *
 *   export const availableFeatures = (context: Context, data?: ContextData): AvailableFeatures =>
 *     siteOf(context.site, data)?.features ?? [];
 */
export const availableFeatures = (
  _context: Context,
  _data?: ContextData,
): AvailableFeatures => null;

/**
 * Business time zone (assembly seam): the IANA zone a business day is counted in for a context, such as the country's.
 * `undefined` = the server's `sys.business_time_zone`, as in the baseline. Same rules as `availableFeatures`.
 *
 *   export const businessTimeZone = (context: Context, data?: ContextData): TimeZoneId | undefined =>
 *     siteOf(context.site, data)?.timeZone;
 */
export const businessTimeZone = (
  _context: Context,
  _data?: ContextData,
): TimeZoneId | undefined => undefined;
