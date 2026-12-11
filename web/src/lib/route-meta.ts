import type { AnyRouter } from '@tanstack/react-router';
import type { PermCode } from '@/generated/perm-code';
import type { AvailableFeatures } from './availability';
import { has, type Profile } from './perm';

/**
 * Route metadata lives in staticData: the permission code and the title are each written once, and menu visibility,
 * the tab bar, the page header title and the 403 guard all read from here. The menu carries no permission codes of its
 * own: that would be a second copy, and two copies always drift.
 */
declare module '@tanstack/react-router' {
  interface StaticDataRouteOption {
    /** i18n key (with the namespace prefix, e.g. 'app:workbench.title'), the title and menu text */
    titleKey?: string;
    /** Permission code, from the same source as the backend perm registry */
    perm?: PermCode;
    /** root-only route (RootOnly in the backend Bindings, no permission code applies) */
    root?: boolean;
    /** Feature this layer needs among the available features (lib/availability.ts); omitted = always available */
    requires?: string;
  }
}

export type RouteMeta = {
  titleKey?: string;
  perm?: PermCode;
  root?: boolean;
  requires?: string;
};

/**
 * Metadata of every route layer a URL matches, outermost first. On a page with sub-views, the page and the sub-view
 * each take a layer, and the default sub-view shares the page's URL, so a URL yields a list, not a single entry.
 */
export type RouteLayers = readonly RouteMeta[];

/**
 * Whether it can be entered: every layer must pass. root bypasses all permission codes (matching the backend's
 * perm.Principal: root's perms is an empty array meaning "do not look at this array", not "has nothing").
 * A layer with neither perm nor root is public.
 */
export const canEnter = (
  profile: Profile | undefined,
  layers: RouteLayers,
): boolean =>
  !!profile?.isRoot ||
  layers.every((meta) => !meta.root && has(profile, meta.perm));

/**
 * Whether every layer's `requires` is among the available features; `null` features = no restriction. Independent of
 * permission and of root: a feature the current brand lacks is lacking for root too.
 */
export const isAvailable = (
  features: AvailableFeatures,
  layers: RouteLayers,
): boolean =>
  features === null ||
  layers.every(
    (meta) => meta.requires === undefined || features.includes(meta.requires),
  );

/** Whether to show an entry to it (menu, favorites, sub-view tabs, shortcuts): permitted and available. */
export const canOpen = (
  profile: Profile | undefined,
  features: AvailableFeatures,
  layers: RouteLayers,
): boolean => canEnter(profile, layers) && isAvailable(features, layers);

/**
 * Where the shell sends a page that may not stay: `/403` when unpermitted, the home page when permitted but unavailable
 * (different answers: "your account may not" vs "not offered here"), `undefined` to stay. The home page is never sent
 * home, since it is where unavailable pages land. The entry gate and the render-time gate both use it.
 */
export const gateTarget = (
  profile: Profile | undefined,
  features: AvailableFeatures,
  pathname: string,
  layers: RouteLayers,
): '/403' | '/' | undefined => {
  if (!canEnter(profile, layers)) return '/403';
  return pathname !== '/' && !isAvailable(features, layers) ? '/' : undefined;
};

/** Page name: the outermost layer with a title. The top bar, sidebar menu and favorites show it. */
export const pageTitleKey = (layers: RouteLayers): string | undefined =>
  layers.find((meta) => meta.titleKey)?.titleKey;

/**
 * Sub-view name: the innermost layer with a title. The tab bar shows it; for a page without layers it equals the page
 * name.
 */
export const viewTitleKey = (layers: RouteLayers): string | undefined =>
  layers.findLast((meta) => meta.titleKey)?.titleKey;

/**
 * Current page: the outermost matched layer with a title, its URL and title key. On a sub-view it gives the page the
 * sub-view belongs to (the top bar's page name and the favorites star follow it); a page without a title gives
 * undefined.
 *
 * The URL drops the trailing slash: when a directory's `index.tsx` is itself the page, its layer's URL has one
 * (`/xxx/`), while the menu and favorites write `/xxx`.
 */
export const currentPageOf = (
  matches: readonly { pathname: string; staticData: RouteMeta }[],
): { path: string; titleKey: string } | undefined => {
  const page = matches.find((match) => match.staticData.titleKey);
  return page?.staticData.titleKey
    ? {
        path: page.pathname.replace(/(.)\/$/, '$1'),
        titleKey: page.staticData.titleKey,
      }
    : undefined;
};

/**
 * Computes the browser tab title from matched route layers: inner-to-outer `titleKey`s joined by ` · `, followed by
 * the brand name. Pages without a title (such as `/login`) resolve to the brand name alone.
 */
export const documentTitleOf = (
  matches: readonly { pathname: string; staticData: RouteMeta }[],
  brand: string,
  translate: (key: string | undefined, fallback: string) => string,
): string => {
  const page = matches
    .filter((m) => m.staticData.titleKey)
    .map((m) => translate(m.staticData.titleKey, m.pathname))
    .reverse()
    .join(' · ');
  return page ? `${page} · ${brand}` : brand;
};

/**
 * The metadata layers a URL matches. `undefined` means exactly **no such route**: favorites filtering relies on it to
 * tell "route deleted" from "route exists but has no staticData (= public)".
 *
 * Uses `matchRoutes` rather than `routesByPath`: the latter's keys drop the trailing slash, so the default sub-view
 * (the index route) takes the page layer's key and a URL yields only one layer. When a URL has no matching route,
 * `matchRoutes` still returns the outer layers that match, so the innermost path does not match, and that is how
 * "none" is detected. The comparison uses the match's interpolated `pathname` (`/orders/42/detail`), not the route
 * template `fullPath` (`/orders/$id/detail`), so a URL with parameters finds its route.
 */
export const routeLayersOf = (
  router: AnyRouter,
  path: string,
): RouteLayers | undefined => {
  const matches = router.matchRoutes(path);
  // Either side may carry a trailing slash (`/xxx/` for a directory's index); compare without it.
  const bare = (p: string | undefined) => p?.replace(/(.)\/$/, '$1');
  if (bare(matches.at(-1)?.pathname) !== bare(path)) return undefined;
  return matches.map((match) => match.staticData);
};
