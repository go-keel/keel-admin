# Upgrading guide

This file holds entries only, one per change that actually happened; how to write entries and how to follow
upstream: `docs/upgrading-protocol.md`.

## 2026-12-25 · 2

**What changed.** Below `640px` the paginator (`web/src/components/pager.tsx`) shows three page numbers instead of five
and no ellipses. Wider screens look as before.

**Why.** On a phone, a list of five or more pages pushed the next-page button and part of the page size selector out of
the table card, where they were cut off.

**How to apply.**

1. Take the frontend kernel and `docs/admin/tables.md` with `make sync-upstream`.

## 2026-12-25 · 1

**What changed.** The paginator inside `DataTable` is now a kernel component of its own, `Pager`
(`web/src/components/pager.tsx`), and `DataTable` renders it; the table footer looks and behaves as before. `Pager` also
takes `more` in place of `total` and `pageSize`, for endpoints that return no total. New copy key `table.pageN` in
`web/src/locales/sys/`; the rule is in `docs/admin/tables.md` "Pagination".

**Why.** A card list in a sheet, or a table whose endpoint returns no total, could not reach the table's paginator, so
pages wrote their own and drifted from it.

**How to apply.**

1. Take the frontend kernel, `web/src/locales/sys/` and `docs/admin/tables.md` with `make sync-upstream`.
2. Replace paginators your pages wrote themselves with `Pager`:
   `grep -rln "components/ui/pagination" web/src/routes` finds those built on the shadcn parts.

## 2026-12-24 · 2

> Follows keel-layout e2dd937

**What changed.** The template follows Keel v0.3.4. `go.mod` names Keel `v0.3.4`, and the optional modules
(`core/kdb/mysql`, `core/kdb/postgres`, `core/khttpclient`) the pseudo-version of that tag's commit,
`v0.0.0-20261223195913-007b06ffe583`. Keel's `UPGRADING.md` has no section for this release.

**Why.** Keel v0.3.4 is Apache-2.0 again; its code is identical to v0.3.3.

**How to apply.**

1. Set the Keel versions in `go.mod` to the ones above and run `go mod tidy`; `make check-mod` passes.

## 2026-12-24 · 1

**What changed.** `LICENSE` is Apache-2.0 again, the same text as before 2026-12-22, replacing MITNC-1.0.

**Why.** The switch to MITNC-1.0 is reverted.

**How to apply.**

1. If your `LICENSE` is the MITNC-1.0 text inherited from this template, replace it with this repository's `LICENSE`.

## 2026-12-22 · 2

**What changed.** `DataTable` no longer caps its height or scrolls vertically internally from `768px` up, and
`TableHeader` is no longer vertically sticky (`web/src/components/data-table.tsx`, `docs/admin/tables.md`). Tables grow
vertically with their rows under a single page-level vertical scrollbar, while keeping horizontal `overflow-x-auto`
with the higher-contrast scrollbar on `[data-slot="table-container"]`. When the page, page size or result set changes
and the table card's top edge has scrolled above its nearest vertical scroll ancestor, the card scrolls back into view
at the top.

**Why.** The fixed `calc(100dvh - 12rem)` height subtraction assumed a single toolbar row with nothing else on the
page; whenever a filter bar wrapped, active filter chips or the bulk action bar appeared, or a page placed cards above
the table, the page also overflowed and produced nested vertical scrollbars.

**How to apply.**

1. Take the frontend kernel and `docs/admin/tables.md` with `make sync-upstream`.

## 2026-12-22 · 1

> Follows keel-layout a3325eb

**What changed.** The template follows Keel v0.3.3. `go.mod` names Keel `v0.3.3`, and the optional modules
(`core/kdb/mysql`, `core/kdb/postgres`, `core/khttpclient`) the pseudo-version of that tag's commit,
`v0.0.0-20261222100207-f4cc8306d3cc`. `make proto` syncs the updated `third_party/protovalidate/buf/validate/validate.proto` from Keel.
Keel's `UPGRADING.md` has no section for this release.

**Why.** Switches the license to MITNC-1.0, removes Claude references, and updates Keel's direct dependencies
(OpenTelemetry v1.48.0, otelhttp v0.73.0, gRPC v1.86.0, x/text v0.45.0, protovalidate and genproto).

**How to apply.**

1. Set the Keel versions in `go.mod` to the ones above, run `go mod tidy` and `make proto`; `make check-mod` passes.

## 2026-12-21 · 1

**What changed.** Added kernel stylesheet `web/src/components/containers/portal.css` (imported by
`web/src/routes/__root.tsx`) to set `z-index: 50` on Base UI's modal `InternalBackdrop`, and added `NESTED_SHEET`
dimming (`data-nested-dialog-open`) to `ResourceSheet` (`web/src/components/containers/resource-sheet.tsx`,
`shared.tsx`). `web/src/components/ui/` is unchanged.

**Why.** Base UI omits the visible `Backdrop` on nested dialogs and sheets by design and relies on `InternalBackdrop`
to detect outside clicks and trap pointer events. Because shadcn/ui sets `z-50` on overlays and popups while
`InternalBackdrop` had `z-index: auto`, a nested `Sheet` or `Dialog` (including kernel nested dialogs such as
`ProfileDialog` -> `PasswordForm` and `FormDialog` -> `OtpPrompt`) could not be dismissed by clicking outside.

**How to apply.**

1. Take the frontend kernel with `make sync-upstream` (no edit to `web/src/styles/index.css` or
   `web/src/components/ui/` is needed).
2. If you added a local workaround such as `forceRender` in `web/src/components/ui/sheet.tsx` or `dialog.tsx`, revert
   those files to their unmodified shadcn/ui output.

## 2026-12-17 · 5

**What changed.** `web/src/features.ts` gains context data: `loadContextData` (and its type `ContextData`), fetched by
the shell once per sign-in beside the profile, before any page is judged, and kept until logout (`contextDataQuery` in
`web/src/lib/context.ts`). `availableFeatures(context, data)` and `businessTimeZone(context, data)` receive it, and
`useCurrentContext()` returns it as `.data`. The kernel's cache of what a context maps to is per context data, so data
that arrives or changes, or the next user's sign-in, is mapped afresh. Failing to load it fails the whole screen with a
retry, as the profile does. `GLOSSARY.md` defines **Context data**; `docs/admin/pages.md` "Page availability" and
`errors.md` describe it.

**Why.** A mapping that needs the backend (the sites a user may see) ran before its data arrived, and the kernel kept
that first answer for the tab: menus did not narrow, or a bookmark to a site's page went home. Signing in as another
user in the same tab reused the previous user's answers.

**How to apply.**

1. Take the frontend kernel, `GLOSSARY.md` and `docs/admin/` with `make sync-upstream`.
2. In `web/src/features.ts`, keep the upstream shape: add `ContextData` (`never` and `loadContextData = null` when your
   mapping needs no backend) and give `availableFeatures` and `businessTimeZone` the `data` parameter.
3. If your mapping fetched its own list after sign-in (a query your switcher waited for, a module-level store), move
   that fetch into `loadContextData` and read the list from `data` or `useCurrentContext().data`; delete the code that
   waited for it or recomputed the available features when it arrived.

## 2026-12-17 · 4

**What changed.** The business time zone is per request: `sys.business_time_zone` is the default, and a browser tab
whose context maps to its own zone (`businessTimeZone(context)` in `web/src/features.ts`) sends it with every request
in the `X-Business-Time-Zone` header. The kernel puts the request's zone into the context (`internal/core/middleware`,
link `business-zone`; also inside `kernel.RequirePrincipal` for raw routes), and handlers read it with
`timefmt.BusinessZone(ctx)` (`internal/core/timefmt`). ADR admin-0003 rule 4, `GLOSSARY.md` "Business time zone",
`docs/admin/shell.md`, `api-endpoint.md`, `assembly.md` and `raw-http.md` describe it. The notice example converts
with the request's zone, so `NewNoticeService` no longer takes a zone.

**Why.** A switch already changed the business time zone in the frontend, but the server still converted business
days in the configured zone, so a filter labelled with a site's zone was cut at another zone's midnight.

**How to apply.**

1. Take the kernel, `GLOSSARY.md`, `docs/admin/` and `docs/adr/` with `make sync-upstream`, then run `make all`.
2. In your handlers, convert business days with `timefmt.ParseDateRange(from, to, timefmt.BusinessZone(ctx))` (raw
   routes behind `kernel.RequirePrincipal`: `timefmt.BusinessZone(r.Context())`), and drop the `kernel.BusinessZone`
   you passed into services for it. Keep `kernel.BusinessZone` only for work outside a request (tasks, cron jobs).
3. If you deleted the notice example, nothing else changes; otherwise update its `NewNoticeService` call in
   `cmd/<app>/di.go`.

## 2026-12-17 · 3

**What changed.** The context a header switcher selects (a site, a tenant) now lives in the URL, and the available
features are computed from it:

- `web/src/features.ts` (assembly seam) declares `contextParams`, the search parameters that carry the context, and
  `availableFeatures(context)` in place of `initialAvailableFeatures()`. The shell keeps the parameters on every
  navigation inside the admin and through `/403` (`web/src/routes/_app.tsx`, `web/src/routes/403.tsx`).
- `businessTimeZone(context)` in the same file maps the context to its business time zone; `setBusinessTimeZone` is
  removed (`web/src/lib/timezone.ts`).
- `setAvailableFeatures`, `getAvailableFeatures` and `subscribeAvailableFeatures` are removed. A switcher calls
  `useSwitchContext()` and components read the context with `useCurrentContext()`
  (`web/src/hooks/use-current-context.ts`); `web/src/lib/availability.ts` becomes `web/src/lib/context.ts`. `GLOSSARY.md`
  defines **Context**.

**Why.** Each browser tab needs its own context that survives a reload and goes along to a tab opened from a link.
Storage cannot do both reliably, the URL does. A switch is now one navigation, so the shell judges the page under the
new context before rendering it, and the business time zone changes in that same render, with no ordering between
your state, the available features and the zone.

**How to apply.**

1. Take the frontend kernel, `GLOSSARY.md` and `docs/admin/` with `make sync-upstream`.
2. In `web/src/features.ts`, keep the upstream shape: list your parameters in `contextParams` (`['site'] as const`)
   and replace `initialAvailableFeatures()` with `availableFeatures(context)`, mapping a missing or invalid value to
   your default. Add `businessTimeZone(context)` if your context has its own zone (else return `undefined`). An admin
   without a switcher keeps `[]`, `null` and `undefined`. Import `AvailableFeatures` from `@/lib/context`.
3. In your switcher, replace your own state, `setAvailableFeatures` and `setBusinessTimeZone` with
   `useSwitchContext()({ site })`; read the current value with `useCurrentContext().context`. Delete the code that
   stored the selection (sessionStorage, localStorage) and that applied a `?site=` link once.
4. Follow `docs/admin/pages.md` "Page availability".

## 2026-12-17 · 2

**What changed.** Three fixes in the frontend kernel:

- From `768px` up, a long `DataTable` scrolls inside the viewport with a sticky header; below `768px` the whole page
  still scrolls. At every width its scrollbar is more visible, and a new page or result set starts at the first row
  (`web/src/components/data-table.tsx`, `docs/admin/tables.md`).
- When every column of a `DataTable` is pinned or fit-content, the extra viewport width goes to the pinned columns
  instead of stretching the fit-content ones; the selection column never takes any (`web/src/lib/table.ts`).
- `PageHeader` wraps its description and actions on narrow screens.

**Why.** The horizontal scrollbar of a long table sat below the screen in a color close to the background, so mouse
users could not tell that the table scrolls sideways. Without an unpinned column the browser spread the extra width
over all columns, so an `actions` column came out wider than its content. On a phone, `PageHeader` squeezed a long
description into a thin column and pushed the actions off the page.

**How to apply.**

1. Take the frontend kernel and `docs/admin/tables.md` with `make sync-upstream`.
2. Remove local workarounds: CSS that limits the table's height or restyles its scrollbar, columns left unpinned only
   to absorb the extra width, and hand-written wrapping page headers.

## 2026-12-17 · 1

**What changed.** Split the server-supplied business time zone default from runtime overrides in
`web/src/lib/timezone.ts` (`setDefaultBusinessTimeZone` vs `setBusinessTimeZone(zone | undefined)`), updated
`web/src/routes/_app.tsx` to seed only the server default in `beforeLoad`, and documented dynamic runtime updates in
`docs/admin/shell.md`.

**Why.** `routes/_app.tsx` previously called `setBusinessTimeZone(systemInfo.businessTimeZone)` on every route
navigation and link hover preload, silently clobbering any business time zone set at runtime by a multi-country or
multi-site derived repo.

**How to apply.**

1. Take the frontend kernel and `docs/admin/shell.md` with `make sync-upstream`.

## 2026-12-14 · 2

**What changed.** Removed the top-left `1.5rem` (`24px`) rounded corner and top hairline border from the desktop
`SidebarInset` workspace frame (`web/src/routes/_app.tsx`, `web/src/components/app-header.tsx`); the workspace now sits
flush with the viewport with a vertical `border-l border-border` divider beside the sidebar. Updated `docs/admin/`
(`design-system.md`, `pages.md`, `shell.md`) to match.

**Why.** The single rounded top-left corner left a small awkward gap against the flush top edge.

**How to apply.**

1. Take the frontend kernel and `docs/admin/` with `make sync-upstream`.

## 2026-12-14 · 1

**What changed.** Sidebar chrome now uses `--sidebar*` tokens consistently across `AppSidebar` (`<BrandLogo>` ring),
`UserMenu` trigger (`AvatarFallback`, subtitle, chevron), `GroupedNavTree` (group labels and flyout header), and
`SortableFavorites` (drag handle); `UserMenu`'s `DropdownMenuContent` stays on `bg-popover`. In collapsed icon mode,
`CollapsedRailFlyout` replaces the bottom-right chevron with a 4px dot indicator so it does not crowd the rounded
corner or overlap the main icon.

**Why.** Presets with a dark sidebar on a light workspace exposed main-surface tokens (`ring-border`, `bg-muted`,
`text-muted-foreground`) on the sidebar, and the 10px chevron at `right-0.5 bottom-0.5` inside the 32px icon button
appeared clipped against the rounded edge.

**How to apply.**

1. Take the frontend kernel with `make sync-upstream`.
2. Remove any local CSS workarounds targeting sidebar logo ring or footer trigger colours.

## 2026-12-13 · 1

**What changed.** Unified the admin design system (`docs/admin/design-system.md`) and migrated the shell,
navigation, empty states, keyboard shortcut hints, and offline banner to official shadcn/ui primitives
(`SidebarProvider` / inset `Sidebar` / `SidebarInset` / `SidebarTrigger`, `Breadcrumb`, `Empty`, `Kbd`, `Alert`).
Removed the dual-rail navigation mode (`shell.navMode`, `use-nav-mode.ts`,
`sidebar/{single-sidebar,mobile-drawer,dual-rail}.tsx`), moved `UserMenu` to the sidebar footer, split header
appearance controls into `ThemePresetMenu` (solid dot `swatch?: string`) and one-click `ColorModeToggle`, and
replaced the `admiralty` preset with `neutral` (`web/src/styles/presets/neutral.css`, default). Updated
`DataTable` to a full-bleed `min-h-11` toolbar strip over a `16px`-inset `rounded-xl` `Card` with uniform `h-11`
(`45px`) rows and continuous column dividers, removed `DataTable`'s `emptyAction` prop, and added a direct page-jump
input (`PageJump`) shown automatically when `pages > 5`.

**Why.** Aligns layout proportions, spacing, and visual hierarchy across the shell and tables, eliminates custom
hand-rolled UI primitives where shadcn/ui provides official components, and gives derived repositories a single
documented design-system specification.

**How to apply.**

1. Take the frontend kernel, `web/src/components/ui/`, `web/src/styles/`, and `docs/admin/` with `make sync-upstream`.
2. In `web/src/shell.ts`, remove `navMode` (and its `NavMode` import), replace the `admiralty` preset entry with
   `neutral` (or your own preset), and change any preset `swatch` tuple to a single color string (or omit it).
3. Remove `emptyAction` props from any `<DataTable>` call sites in business pages (the primary create CTA belongs in
   the top-right `actions` slot).
4. Run `cd web && pnpm lint && pnpm test && pnpm build`.

## 2026-12-12 · 1

**What changed.** `defineList` takes an optional `keyedBy: { get, subscribe }` (`ListKey` in `web/src/lib/list.ts`):
a value outside the URL that selects the list's data, such as the brand chosen in your header switcher. Its value goes
into the query key after the prefix and reaches `fetch` as a second argument; the route's prefetch and `useList` both
read it from that one object. A new value is handled like reopening the page (page 1, checked rows cleared) and the
previous value's rows are never shown meanwhile; `''` means not known yet and the list waits. `fetch` now receives
the key as its second argument (`''` without `keyedBy`). `docs/admin/forms.md`, "List page URL and pagination", has
the rules.

**Why.** "Page availability" asks you to put your context in your queries' keys, but a list definition fixed its query
key when the module loaded and `fetch` could not see the context, so a list that depends on it needed one definition
per value and a hand-written loader that had to agree with the page.

**How to apply.**

1. Take the frontend kernel and `docs/admin/` with `make sync-upstream`.
2. Lists that do not depend on such a value need nothing.
3. If you generated one list definition per context value and wrapped the route's loader to pick the current one,
   define each list once with `keyedBy` instead, read the value from `fetch`'s second argument, and drop the wrapper.
   Define the `{ get, subscribe }` object once beside the value it reads; `subscribe` must fire for every source the
   value derives from (your own state and any query it is computed from).

## 2026-12-11 · 4

**What changed.** `make routes` starts its throwaway vite with its own cache directory, `node_modules/.vite-routes`,
and without dependency pre-bundling (`optimizeDeps: { noDiscovery: true, include: [] }`).

**Why.** It shared `node_modules/.vite` with a running `pnpm dev`: it could start re-bundling the dependencies and stop
halfway, deleting the dev server's `deps/`, after which every lazily loaded page failed with 504 "Outdated Optimize
Dep" until the cache was deleted and the server restarted. `make check` runs `make routes`, so each check could break
the dev server. Pre-bundling into a cache of its own instead would leave a half-built `deps_temp_*` behind on every run.

**How to apply.**

1. In your `Makefile`, take the `routes` target and its comment from upstream.
2. Optional: delete leftover `web/node_modules/.vite/deps_temp_*` directories while `pnpm dev` is stopped.

## 2026-12-11 · 3

> Follows keel-layout 5655e21

**What changed.** The template follows Keel v0.3.2. `go.mod` names Keel `v0.3.2`, and the optional modules
(`core/kdb/mysql`, `core/kdb/postgres`, `core/khttpclient`) the pseudo-version of that tag's commit,
`v0.0.0-20261211112828-a8009d914b31`. Keel's `UPGRADING.md` has no section for this release.

**Why.** Keel's sentinel fallback now attaches the original error as the cause of the generic 500, so the request log
line shows it; callers still see only "internal error".

**How to apply.**

1. Set the Keel versions in `go.mod` to the ones above and run `go mod tidy`; `make check-mod` passes.

## 2026-12-11 · 2

**What changed.** Available features are now stated, not fetched. `web/src/features.ts` exports
`initialAvailableFeatures()`, a synchronous function giving the set at startup (`null` in the baseline), in place of
`availableFeaturesQuery`; on a switch the derived repo calls `setAvailableFeatures(set)` (`web/src/lib/availability.ts`)
in the same handler that changes its own state. The shell decides the current page on every render by the same rule as
on entry (`gateTarget` in `lib/route-meta.ts`, replacing `sendsHome`): a page whose permission was revoked, or that
became unavailable, is not rendered again and leaves for `/403` or the home page. The shell no longer re-runs the
router's guard for this, nor shows the retry screen for the available features. The sidebar collapse toggle keeps the
sidebar's colours while expanded, so it stays visible on a dark rail or sidebar. `docs/admin/pages.md`, "Page
availability", has the rules.

**Why.** A switch changed the brand before the shell knew the new set, so the page about to be sent away first fetched
again for the new brand and the backend refused it; re-running the router's guard did the same through the page's
loaders.

**How to apply.**

1. Take the frontend kernel and `docs/admin/` with `make sync-upstream`.
2. In `web/src/features.ts`, replace `availableFeaturesQuery` with `initialAvailableFeatures`: a function returning the
   set for the context the admin starts in, computed synchronously from what you already have (`null` if you never set
   one). Take the upstream file as it is when you did not use it.
3. Where you switch context, replace `queryClient.invalidateQueries({ queryKey })` of the old query with
   `setAvailableFeatures(set)`, in the same handler that changes your own state; if the set needs your backend, fetch it
   first and then change both together. Drop the fetch of the set at startup and any guard of your own that kept pages
   from fetching for a context they do not support.
4. Put the context in your own queries' keys instead of resetting them on a switch (`docs/admin/pages.md`, "Page
   availability").

## 2026-12-11 · 1

**What changed.** The frontend kernel adds page availability. A route's `staticData` takes an optional `requires`
(the feature it needs); the derived repo supplies the available features as a query in the new assembly seam
`web/src/features.ts` (`availableFeaturesQuery`, `null` in the baseline), which the shell awaits like the profile. A
permitted page whose feature is missing is left out of the menu, "My Favorites", sub-view tabs and the workbench
shortcuts (favorites are hidden, never removed), and entering it goes to the home page with a notice instead of `/403`;
the new kernel copy is `error.unavailable`. Every list of entries to pages now asks one module, `usePageAccess()`
(`lib/page-access.ts`: `canOpen(path)` and `layersOf(path)`); `subViewTabs` takes it in place of the profile and the
layer lookup: `subViewTabs(paths, usePageAccess())`.
`docs/admin/pages.md`, "Page availability", has the rules.

**Why.** An admin serving several brands with different features, or one code base deployed for many brands and for
one, showed entries the person could not use in what they were working on.

**How to apply.**

1. Take the frontend kernel and `docs/admin/` with `make sync-upstream`. A UI language of your own adds
   `error.unavailable` to its `locales/sys/<language>.ts`.
2. Change every `subViewTabs(paths, profile, layersOf)` call to `subViewTabs(paths, access)`, with
   `const access = usePageAccess();` at the component's top level.
3. Add `web/src/features.ts` from upstream as it is (`availableFeaturesQuery = null`).
4. Before giving `availableFeaturesQuery` a query, switch every entry list of your own that still filters with
   `canEnter` (the workbench shortcuts in `web/src/routes/_app/index.tsx`, which `make sync-upstream` keeps as yours,
   and any other page drawing links to pages) to `access.canOpen(path)`, with `const access = usePageAccess();` at the
   component's top level (a hook must not be called inside the `flatMap` callback). Otherwise those entries still show
   and lead back to the home page.
5. Nothing else: while it is `null` every page stays available. To use it, follow "Page availability".

## 2026-12-09 · 1

**What changed.**
- Appearance presets converged to two WCAG 2.1 AA production presets (`admiralty` on bare `:root` as default, and
  `compact-slate`; `light-green`, `neutral`, `portfolio-theme`, and `sage-green` removed), adding `--rail*`,
  `--keel-accent*`, and `--destructive-solid` / `--destructive-solid-foreground` tokens, `::selection` / `caret-color` /
  thin scrollbars / `:focus-visible` / `tabular-nums`, and `@media (pointer: coarse)` pseudo-element hit-target
  expansion (`web/src/styles/`).
- Replaced the single shadcn sidebar shell with a unified dual-rail / single-sidebar navigation shell controlled by
  the new fifth `navMode` tri-state axis in `web/src/shell.ts` (`'single'` default: collapsible `232px`/`280px`
  three-level tree sidebar; `'dual'`: `68px`/`76px` labeled primary rail + collapsible `224px`/`256px` secondary
  sub-nav) merged with color mode (`system` default / `light` / `dark`) and theme presets into the header's
  `AppearanceMenu` (`web/src/components/shell-nav-context.tsx`, `app-sidebar.tsx`, `app-header.tsx`, `shell-controls.tsx`,
  `routes/_app.tsx`): enforces the fixed `Left sidebar + Right (Top header bar + Bottom content area)` frame
  architecture, keeps both dual-rail columns visible whenever expanded (with a formal `Overview` Level 1 domain for `/`),
  renders dual-rail Column 2 / Flyout folders fixed-expanded (`NavGroup + Menu` anchored with folder icons and vertical
  guide track) while keeping the full three-level collapsible tree (`NavGroup + MenuGroup + SubGroup`, with folders
  defaulting collapsed unless active) in single-column and mobile views, collapses single-column mode to a `56px` icon
  rail (`--keel-sidebar-collapsed-width: 56px`, with direct page tooltips and click-triggered Flyout Popovers for
  Favorites and L2 folders), keeps the collapse/expand toggle permanently at the bottom footer of the sidebar across
  both desktop modes (with zero desktop sidebar toggles in `AppHeader`), places the favorite star before the page name
  in `AppHeader`, keeps `AppearanceMenu` open on selection like `RegionMenu`, separates active-domain vs viewed-domain indicators, uses
  sidebar-styled click-triggered Flyout Popovers with an icon-only "Pin panel" button (moving focus into the opened
  panel) when collapsed in dual mode, and renders a unified `<768px` vertical tree drawer closing automatically on
  navigation or desktop resize.
- `NavLeaf.icon` (`LucideIcon`) in `web/src/nav.ts` (and `MenuPage.icon` in `lib/nav-model.ts`) is now required so
  every page item renders an icon across all levels and modes, and `NavGroup.items` forbids mixing direct pages
  (`NavLeaf[]`) and folders (`NavFolder[]`) inside the same group at compile time (`NavGroup` stays pure 2-level or
  pure 3-level); `NavGroup` also gained optional `icon?: LucideIcon` and `railLabelKey?: string` (with `labelKey` and
  first-item fallbacks). Removed unused `shell.layout.sidebarVariant` and `shell.layout.sidebarCollapsible` from
  `web/src/shell.ts`, added `shell.navMode: { state: 'auto', default: 'single' }`, and added `--keel-rail-width`,
  `--keel-subnav-width`, `--keel-sidebar-width`, and `--keel-sidebar-collapsed-width` in `web/src/styles/index.css`.
- Added `BrandLogo` with single `/logo.svg` fallback, moved `<Toaster>` in `routes/__root.tsx` to `bottom-right`, and
  excluded non-translatable bootstrap queries (`login-meta`, `system-info`) from `changeLocale` cache invalidation in
  `lib/i18n.ts`.
- Upgraded `/login`, `OtpBindPanel`, `CaptchaField`, `PasswordInput` (keyboard focusable + `aria-pressed`), workbench `/`
  (4-cell real-data summary strip + empty-shortcut state), `/403` (color mode + locale controls and account switch),
  instant-apply `FilterBar` (immediate selects/pickers, `350ms` debounced text/number inputs with inline prefix labels
  and clear buttons, no Search button, `replace: true` URL syncing in `useList`, `More filters` active-count badge,
  and removable active filter chips), integrated `DataTable` card (merged `actions` slot, `emptyAction`, contextual bulk
  bar shown only while rows are selected, 2px `keel-progress-slide` refetch progress bar with dimmed body, `bg-muted/40`
  header, `<768px` auto-unpinning, `Total N`-only left summary in the footer with page-size selector and multi-page
  pager on the right), `logout()` moved from `lib/query.ts` to `lib/session.ts`, `ThemePresetMenu` replaced by
  `AppearanceMenu`, `SheetActionFooter` exported from `components/containers`, `<TooltipProvider delay={250}>` in
  `main.tsx`, borderless `ghost` `RowActions`, unified `ActionDialog` confirmations with `confirmLabel` (removed
  `ConfirmPopover`), standardized `ResourceSheet` (single Identity Header via `title` / `description` / `badges`, optional
  `meta` strip, three desktop-first width tiers `default` / `wide` up to `896px` / `xl` up to `1152px` with mobile
  `w-full`, right-aligned `bg-muted/50` `footer`), `DetailList` (`columns={1 | 2 | 3}`), `TitledGroup.extra`,
  `CopyButton`, hardened `DetailRow` (`span="full"`), backdrop-click dismissal on clean `FormDialog`/`SectionDialog`
  (blocked once edited, submitting, or holding step-up/discard state), and `Cmd/Ctrl + Enter` primary shortcuts in
  `FormDialog`, `SectionForm`, and `ActionDialog`.

**Why.** Establishes the Admiralty Classification Register visual identity, eliminates dual-column crowding and mobile
overflow/pinning traps, fixes offline/accessibility issues surfaced by the baseline UI audit, and maximizes usable
width for dense operational tables.

**How to apply.**

1. Take the frontend kernel (`web/src/components`, `web/src/hooks`, `web/src/lib`, `web/src/routes/__root.tsx`,
   `web/src/routes/_app.tsx`, `web/src/routes/403.tsx`, `web/src/routes/_app/sys`, `web/src/locales/sys/`),
   `docs/admin/`, and the updated `docs/adr/` decisions (`admin-0001`, `admin-0005`, `admin-0010`) with
   `make sync-upstream`. Also update the `keel-admin` shared segments in `GLOSSARY.md` by hand (`make sync-upstream`
   checks `seg` entries without writing them), and delete the removed `web/src/components/ui/sidebar.tsx` file
   manually (`components/ui` is excluded from `make sync-upstream`).
2. Merge assembly seams manually (`docs/admin/shell.md`, `docs/admin/pages.md`):
   - In `web/src/main.tsx`: replace `setSessionKilledHandler(...)`, its `clearPreview` import, and `queryClient.clear()`
     with `setLoginNavigator((redirect) => router.navigate({ to: '/login', search: redirect ? { redirect } : undefined, replace: true }))`
     from `@/lib/session`, and set `<TooltipProvider delay={250}>` around the app.
   - In `web/src/login-layout.tsx`: switch to `<BrandLogo />`, `<ColorModeToggle />`, and semantic `<header>` /
     `<main>` landmarks.
   - In `web/src/styles/index.css` & `web/src/styles/presets/` + `web/src/shell.ts`: copy the new `@theme inline` token
     mappings (`--color-rail*`, `--color-keel-accent*`, `--color-destructive-solid*`), `--keel-rail-width`,
     `--keel-subnav-width`, `--keel-sidebar-width`, `--keel-sidebar-collapsed-width: 56px`, and `:root:lang(en)` width
     overrides, `@layer base` polish, `@media (pointer: coarse)`, `@media (prefers-reduced-motion: reduce)`, and the
     4 `@keyframes` (`keel-panel-in`, `keel-fade-in`, `keel-star-pop`, `keel-progress-slide`) into `index.css`; keep
     your chosen presets (or adopt `admiralty.css`), ensure **every** preset defines `--rail*`, `--keel-accent*`, and
     `--destructive-solid*` in both `:root` and `:root.dark`; in `web/src/shell.ts`, add `navMode` and remove
     `sidebarVariant` / `sidebarCollapsible`.
   - In `web/src/nav.ts`: update the TypeScript types (`NavLeaf.icon` required, remove `NavItem`, add optional `icon` and
     `railLabelKey` on `NavGroup`, type `NavGroup.items` as `(NavLeaf & { children?: never })[] | NavFolder[]` so
     pages and folders cannot mix in one group), ensure every page entry specifies `icon`, split any mixed group, and
     add any `railLabelKey` entries in `locales/app/`.
   - In `web/src/routes/_app/` business code: update any `@/lib/query` `logout` imports to `@/lib/session`, replace any
     `ThemePresetMenu` references with `AppearanceMenu`, pass page `actions` and `emptyAction` directly into
     `<DataTable>` instead of rendering `<PageHeader>` above the table, return only the action buttons (without a clear
     button) from `bulkActions` (now rendered only when rows are selected), remove `FilterBar`'s `actions` usage,
     replace any `ConfirmPopover` usage with `ActionDialog` (passing a specific verb `confirmLabel`), and optionally
     adopt `SheetActionFooter` from `@/components/containers` on `ResourceSheet`. If you maintain additional UI
     languages in `web/src/locales/sys/<lang>.ts`, remove `nav.toggleSidebar` / `table.selected` and translate the new
     keys added to `locales/sys/en-US.ts` (`appearance.*`, `navMode.*`, `mode.*`, `table.selectedCount`,
     `table.emptyFiltered`, `table.resetFilters`, `action.close/copy/copied/copyFailed/errorInSection`,
     `error.switchAccount`, etc.).
3. `make check test`, then `make build-web`.

## 2026-12-08 · 1

**What changed.**
- `DataTable` now supports content-fitting columns via `meta: { fitContent: true }` (`DataTableColumnMeta`), enabled
  by default on `id: 'actions'` when `size` is omitted (pass `size` or `fitContent: false` to opt out) and opt-in for
  other bounded columns (IDs, status/flag badges, counts, IPs and `DateTimeText` timestamps across kernel/example
  pages). It measures rendered headers and visible row cells in real time (across permissions, UI language, pagination
  and appearance density), disables resizing on that column (while keeping a non-interactive header divider on non-last
  columns), excludes it from remembered widths, and feeds its measured width into pinning and `spreadWidths`.
- `RowActions` uses `inline-flex` so its buttons keep their intrinsic width, while `maxInline` folding and permission
  filtering work as before.
- End-pinned fit-content columns use symmetric `--card-spacing` horizontal padding alongside aligning the last column's
  outer edge with `--card-spacing`, other fit-content columns keep standard `p-2` padding, and all kernel/example
  `actions` and bounded columns omit hardcoded `widthFor(...)` and fixed pixel sizes (`docs/admin/tables.md`,
  `docs/admin/shell.md`).
- Pinned columns render an inner-edge `1px` border and soft shadow (`scrollEdges` in `lib/table.ts`) whenever
  horizontally scrollable content sits beneath them.
- `FilterBar` supports dynamic `options: (draft) => FilterOption[]` on `select` and `treeSelect` fields (clearing
  dependent values when an upstream filter invalidates them), and `/sys/audit` places `targetType` before `action`
  so `action` narrows by the selected target type.

**Why.** Hardcoding per-language `widthFor` pixel widths on actions and bounded badge columns required manual
re-measurement whenever copy, permissions, languages or appearance density changed, and forced normal users to inherit
widths sized for rare fallback states; the scroll-edge seam clarifies the boundary between scrolled content and sticky
columns, and cascading `targetType` → `action` filtering avoids invalid audit filter combinations.

**How to apply.**

1. Take the frontend kernel (`web/src/components`, `web/src/lib`, `web/src/routes/_app/sys`) and `docs/admin/` with
   `make sync-upstream` (no `scripts/cross-repo-sync.list` edit or `make all` regeneration is needed; existing business
   pages with explicit `size` and static `FilterBar` options remain backwards compatible).
2. Optional (recommended for your business list pages under `web/src/routes/_app/`): remove hardcoded
   `size: widthFor(...)` on `actions` columns (now fit-content by default; clean up any unused `widthFor` import and
   `i18n.language` memo dependency), add `meta: { fitContent: true }` to short bounded columns (IDs, status/flag badges,
   counts, IPs, `DateTimeText` timestamps; never unbounded text columns), and pass `options: (draft) => FilterOption[]`
   where dropdown filters cascade (`docs/admin/tables.md`).
3. `make check test`, then `make build-web`.

## 2026-12-03 · 2

**What changed.**
- Synced `scripts/check-doc-links.sh` from keel-layout (`git ls-files` instead of hardcoding a tool-specific directory) and added `make check-fast` to `Makefile`.
- Backend kernel fixes: audit `target_id` and `reason` now truncate by UTF-8 rune count instead of bytes (avoiding invalid UTF-8 inserts on PostgreSQL); SPA fallback checks `/v1` on a segment boundary and falls back on directories instead of serving directory listings; removed the package-level `passwordVerify` test hook in `internal/core/sys/biz/auth.go`.
- Frontend kernel fixes and split: post-login `redirect` validates a same-origin relative path and navigates via `href` (preserving query strings); session invalidation clears `queryClient` and root preview state and deduplicates concurrent logout calls; `reloadIfUpdatePending` runs in `useEffect`; `OtpBindPanel` supports retry on initial bind failure and catches clipboard rejections; `web/src/components/containers.tsx` is split into `web/src/components/containers/` (`KeepLastOpen` no longer calls `setState` during render; `@/components/containers` imports are unchanged).

**Why.** Fixes confirmed correctness, security, and rendering bugs and keeps the container module maintainable without changing any caller import path.

**How to apply.**

1. Take the backend/frontend kernel, `docs/admin/` and `scripts/check-doc-links.sh` with `make sync-upstream`.
2. In `web/src/main.tsx` (assembly seam), call `clearPreview()` and `queryClient.clear()` inside `setSessionKilledHandler` before `router.navigate`.
3. Optional: copy the `check-fast` target from `Makefile`.
4. `make check test`, then `make build-web`.

## 2026-12-03 · 1

**What changed.** A `FormDialog` with `needOtp` and no `sections` collects the one-time code in the dialog itself, above
its buttons, instead of asking for it in a second dialog on Save. Forms inside section navigation (`FormDialog` with
`sections`, `SectionForm`) still ask in the small dialog. `docs/admin/permission.md`, "step-up", and
`docs/admin/forms.md` have the rule.

**Why.** The second dialog was there because a code shown under the sections read as if each section asked for one. A
form on one page has no such problem, and the second dialog was only an extra step.

**How to apply.**

1. Take the frontend kernel and `docs/admin/` with `make sync-upstream`. Pages need no change: they still pass only
   `needOtp`.
2. In browser tests and manuals of your own, fill the code in the form before Save for a form without sections.
3. `make check test`, then `make build-web`.

## 2026-12-01 · 4

**What changed.** Three additions to the frontend kernel. `SearchSelect` (`web/src/components/search-select.tsx`) is the
searchable select the filter bar used privately, now exported for forms too; `SearchSelectSource` moved there and is
imported from `@/components/search-select` only. `FormDialog` takes an optional `submitLabel` for a form whose submit starts an action;
while submitting it shows the new entry `action.submitting`. `lib/load-state.ts` exports `readyQuery(rows)` for rows
already in hand. `docs/admin/forms.md` and `docs/admin/tables.md` say when to use each.

**Why.** Derived repositories copied the searchable select into their business area, wrote "Save" on forms that start an
action, or hand-built a query result to pass rows that come from no single query.

**How to apply.**

1. Take the frontend kernel and `docs/admin/` with `make sync-upstream`. A UI language of your own adds
   `action.submitting` to its `locales/sys/<language>.ts`.
2. Replace a copy of the searchable select with `SearchSelect`, a hand-built query object with `readyQuery`, and an
   `ActionDialog` that manages form state itself with a `FormDialog` and `submitLabel`.

## 2026-12-01 · 3

**What changed.** The admin's contracts moved from `api/` to `admin_api/`: the kernel's to `admin_api/keel_admin/v1/`,
the business package's to `admin_api/<pkg>/v1/`, the buf template to `admin_api/buf.gen.yaml`. `buf.yaml`'s module,
the `proto` and `check-generated` targets, `scripts/gen-error-reason.mjs` and `scripts/rename.sh` follow. Proto package
names (`api.keel_admin.v1`, `api.<pkg>.v1`), HTTP routes and gRPC service names are unchanged. `api/` is free for a
program with another purpose (`docs/admin/assembly.md`, "Another program in this repository";
`docs/adr/admin-0018-admin-contracts-in-admin-api.md`). `scripts/gen-error-reason.mjs` no longer fails when a proto
declares a reason with the same name as one of the middleware's sentinels.

**Why.** `openapi.yaml` and the frontend's reason types were generated from all of `api/`, so another program's
contracts reached the admin frontend, and a reason it shared with the middleware broke `make proto`.

**How to apply.**

1. `git mv api admin_api`. If `admin_api/` now holds contracts of a program other than the admin, move them back to
   `api/<domain>/<version>/` per `docs/admin/assembly.md`.
2. In Go code, change the imports `<module>/api/keel_admin/` and `<module>/api/<pkg>/` to `<module>/admin_api/…`; in
   your own `.proto` files, change `go_package` the same way. In docs and comments of your own, change the paths.
3. In `scripts/cross-repo-sync.list`, change the eight `api/keel_admin/v1/*.proto` lines to
   `admin_api/keel_admin/v1/*.proto` and add `docs/adr/admin-0018-admin-contracts-in-admin-api.md` (with your direct
   upstream in the first field), so the sync finds the moved kernel contracts and the new ADR. Then take the kernel,
   the scripts and the admin docs with `make sync-upstream`; in `buf.yaml` change `- path: api` to
   `- path: admin_api`; in your `Makefile`, change `api` to `admin_api` in the `proto` target and in the `find` of
   `check-generated`.
4. `make all`, then `make check test`.

## 2026-12-01 · 2

> Follows keel-layout bc29ed9

**What changed.** As in keel-layout's entry of the same commit: `internal/testdb` imports no driver; the shared packages
`internal/testdb/mysql` and `internal/testdb/postgres` hold each dialect's connection, and the repository lists the
dialects its tests use in its own `internal/testdb/dialects.go`.

**Why.** A repository on MySQL only could not drop the PostgreSQL driver from `go.mod`, since the tests imported it.

**How to apply.**

1. In `scripts/cross-repo-sync.list`, next to the `internal/testdb/testdb.go` line and with the same first field (your
   direct upstream), add `internal/testdb/mysql/mysql.go` and `internal/testdb/postgres/postgres.go`, only for the
   dialects your repository runs on: the sync reads your list, so an unregistered package is never written. Then
   take the shared files with `make sync-upstream`.
2. Copy `internal/testdb/dialects.go` from the template, keeping the lines of those dialects only. On one database,
   run `go mod tidy` and check with `go mod why gorm.io/driver/postgres` (or `.../mysql`) that nothing of your own
   still imports the other driver.
3. `make integration` passes.

## 2026-12-01 · 1

> Follows keel-layout 8edbd5e

**What changed.** The template follows Keel v0.3.0 (its `UPGRADING.md`, section "v0.3.0"): the kernel builds its
HTTP server with `api.NewHTTPServer(config, "default", ...)` and uses the renamed raw-route types `api.RawRegister`,
`api.RawContext` and `api.RawRoute`. Raw routes now run the chain's locale link, so `docs/admin/raw-http.md` says
their kernel answers follow the request's language, and its example uses the new type names. The shared guides teach
`kasynq.HandlerResult` task handlers and the new server constructors. Unrelated to Keel, the kernel's profile dialog
goes to the login page right after a password change instead of requesting the profile again, so the user sees only
"password changed" and no "session expired" after it. `go.mod` names Keel `v0.3.0`, and the optional modules
(`core/kdb/mysql`, `core/kdb/postgres`, `core/khttpclient`) the pseudo-version of that tag's commit,
`v0.0.0-20261130161312-824e0e6ad72a`.

**Why.** Keel builds servers from the config and a section name, renamed the raw-route types after the glossary and
runs raw routes inside the chain's tracing, metadata and locale links.

**How to apply.**

1. Set the Keel versions in `go.mod` to the ones above, run `go mod tidy`, and apply Keel's own `UPGRADING.md`
   section "v0.3.0" to your own code; `go vet ./...` and `go vet -tags e2e ./...` list the call sites.
2. Take the kernel and the shared guides with `make sync-upstream`.
3. Drop any workaround of your own for raw routes answering in English or without the `x-keel-*` metadata.

## 2026-11-30 · 5

**What changed.** A business module now hands the kernel one `server.Module` (groups, permission codes, bindings,
resources, HTTP services, error mappings), and di.go hands the kernel one `server.Business{Domains, Modules}` built in
`newBusiness`: `kernel.Middleware(chain, business)` takes the error mappings from it, `kernel.NewHTTPServer(chain,
business, raw...)` registers every declaration (`server.Register`) and seals. `registerPermissions`, `httpServices`,
`nsvc.RegisterErrors`, `server.RegisterKernelPermissions` and `internal/service/http.go` are gone. Business domains are
declared once in `internal/biz/domains.go`, no longer by a module. `Kernel.ScopeUseCase` is replaced by
`Kernel.Scope` (`perm.ScopeResolver`) and `Kernel.GrantRevoker` (`perm.GrantRevoker`). `perm.ResourceDef.NameKey` is
now a method deriving `resource.<slug>`, not a field. `perm.Principal.Has(code)` is the permission check (root holds
every code; `p.Perms.Has` refuses root). The example's category endpoints moved to `NoticeCategoryService` (same
paths), so their audit entries are `NoticeCategoryService.*` with target type `NoticeCategory`.

**Why.** A module's declarations were spread over di.go, `registerPermissions`, `httpServices`, `RegisterErrors` and
the registration test; a business domain belonged to whichever module came first, so deleting it broke the others;
code checking a permission itself had to know root's empty set; one service holding two entities logged both under one
target type.

**How to apply.**

1. Take the kernel with `make sync-upstream`, then `make all`.
2. Per business module, add a constructor in `internal/service/module.go` returning `server.Module` (shape in
   `docs/admin/assembly.md`): `Groups` = the module's `{Domain, Module}` groups only, `Perms`, `Bindings`, `Resources`
   (what `perm.MustRegister` took), `HTTP` = its former `XxxHTTP` entries, `Errors` = a function with its former
   `RegisterErrors` lines (`func(g *sentinel.Group)`). Delete `internal/service/http.go` and `RegisterErrors`.
3. Move every `{Domain: ...}` group (empty `Module`) out of the modules into `var Domains` in
   `internal/biz/domains.go`.
4. In `cmd/<app>/di.go`, replace `registerPermissions(...)`, `httpServices(...)` and the sentinel group with
   `business := newBusiness(...)`, `kernel.Middleware(chain, business)` and `kernel.NewHTTPServer(chain, business,
   raw...)`; write `newBusiness` returning `server.Business{Domains: nbiz.Domains, Modules: ...}`; replace
   `kernel.ScopeUseCase, kernel.ScopeUseCase` with `kernel.Scope, kernel.GrantRevoker`.
5. In `cmd/<app>/registration_test.go`, build the value with `newBusiness(nil, ...)` and call
   `server.Register(...)` / `server.ServedOperations(...)`; `registerKernel` becomes
   `server.Register(server.Business{})`.
6. Drop `NameKey:` from every `perm.ResourceDef`; if a key was not `resource.<slug>`, rename the entry in
   `internal/i18n/app.*.toml`.
7. Replace `p.Perms.Has(code)` with `p.Has(code)` wherever your code checks a permission itself.
8. If one of your services holds writes to two audited entities, split it (`docs/admin/permission.md`, step 5);
   if you keep the notices example, rename the two category entries in `app.*.toml` to
   `audit.act.NoticeCategoryService.*` and add `audit.tt.NoticeCategory`.

## 2026-11-30 · 4

**What changed.** `*server.Kernel` has `RequirePrincipal(http.Handler) http.Handler`: wrapped inside
`sc.RequireLogin()`, a raw route's handler reads the principal with `perm.Current(r.Context())`, resolved by the
same rule as the `principal` middleware link. A request with no principal is answered as the chain answers a bound
operation (`401 UNAUTHENTICATED`, `401 SESSION_EXPIRED`, `500`, `403` for a bind-scope token) and never reaches the
handler. `docs/admin/raw-http.md` shows how di.go hands it to the business area's stream register.

**Why.** Raw routes that check permissions had to take the principal themselves, but the kernel offered no way to:
derived repositories rebuilt `biz.AuthUseCase` and copied the middleware's rule, which drifts from the kernel's.

**How to apply.**

1. Take the kernel with `make sync-upstream`, then `make all`.
2. If your code resolves the principal for a raw route itself (its own `biz.NewAuthUseCase`, a copy of the claims
   checks), pass `kernel.RequirePrincipal` from di.go to your stream register, wrap the route in it, read the
   principal with `perm.Current`, and delete the copy.

## 2026-11-30 · 3

**What changed.** Login log reasons are stored as codes (`biz.LoginMsg`: `bad_password`, `otp_used_up`, ...) instead of
English phrases, and `LoginLogListItem` has `msg_name`, the reason translated by the request language
(`loginlog.msg.<code>` in `internal/i18n/sys.*.toml`); the login log page shows it. A user ID or username with no
account is `404 USER_NOT_FOUND` (`biz.ErrUserNotFound`, what the user repo now returns for "not found") instead of `401
INVALID_CREDENTIAL`; `ErrInvalidCredential` means only a wrong password for one's own account and says "The password is
incorrect."; a failing user lookup during sign-in is a server fault, no longer an unknown account. The role and
department forms label the status switch "Enabled" instead of "Active"; `profile.editBase` is removed from the locales;
after a failed sign-in the new captcha is not flagged as missing until the next click. Switching the UI language
refetches cached data, so text the server translates (audit and login log names, permission names) follows at once.

A session ended on purpose (password changed or reset, authenticator reset, kicked out), or of an account since
disabled or deleted, is now answered `401 SESSION_EXPIRED` instead of `401 UNAUTHENTICATED`, and the frontend toasts
that message on the way to the login page. A database fault while resolving the signed-in user is a `500` instead of
`401 UNAUTHENTICATED`, so it no longer sends everyone to the login page. When the profile refetched on returning to
the tab no longer allows the current page, the shell goes to `/403`; that page shows the preview badge and its exit
while previewing.

**Why.** The log showed raw English phrases in every UI language. The other changes fix wording found in the page
acceptance run.

**How to apply.**

1. Take the kernel with `make sync-upstream`, then `make all`.
2. Rows written before this change keep the old phrases and show them untranslated; update them if that matters:
   `UPDATE sys_login_log SET msg = REPLACE(msg, ' ', '_')` maps every old phrase to its code.
3. If your code read `LoginLogListItem.msg` for display, show `msg_name` instead.
4. Tests or clients that expect `UNAUTHENTICATED` after a kick, password reset, authenticator reset or disable:
   expect `SESSION_EXPIRED`.
5. Code that matched `biz.ErrInvalidCredential` (or `INVALID_CREDENTIAL`) for a missing user: match
   `biz.ErrUserNotFound` (`USER_NOT_FOUND`).

## 2026-11-30 · 2

**What changed.** End-to-end tests run on one database. The template's `rounds` in `e2e/main_test.go` has one row,
both databases on MySQL; the PostgreSQL round is gone. `docs/guides/testing.md` and `GLOSSARY.md` say where the dialects
are kept consistent: the narrow integration tests, each of which runs on every dialect the repository keeps schema
scripts for. `make e2e` checks only `TEST_REDIS_ADDR` and `TEST_NATS_URL`; a database variable is checked by
`internal/testdb` when a round uses it.

**Why.** A dialect difference is a data-layer matter. Tested end to end it costs a full second run of every feature,
and a failure there does not point at the query; a narrow integration test on both dialects does. Whole features do not
depend on the dialect, so one database is enough for them.

**How to apply.**

1. Take the shared guides and `internal/testdb` with `make sync-upstream`. In your `Makefile`'s `e2e` target, check
   only `TEST_REDIS_ADDR` and `TEST_NATS_URL`.
2. If your `rounds` has a row per dialect, check that every piece of your data-layer code that behaves differently per
   dialect (case sensitivity, `LIKE`, locking, time types, unique conflicts) has a narrow integration test asserting
   it; add the missing ones, then keep the row for the database you deploy on and delete the others.

## 2026-11-30 · 1

**What changed.** `MyAccountReply` (`GetMyAccount`) has `perms`: the caller's effective permissions as code and display
name, localized like `ListPermissions`, ordered by code, empty for root. The profile dialog shows the names, with the
code in a tooltip, instead of bare codes.

**Why.** Only root may read the permission registry, so everyone else saw codes such as `sys:dept:view` under "My
permissions".

**How to apply.**

1. Take the kernel with `make sync-upstream`, then `make all`.

## 2026-11-27 · 2

**What changed.** The login IP allowlist is entered as tags (`IpTagInput` in `web/src/components/fields.tsx`): Enter,
a comma, a semicolon or a space turns an entry into a tag, a pasted list is split, a bad entry stays in the input with
its error. Where it is shown read-only (profile, user details) it is the same tags (`IpTags`). The stored value is
still the comma-separated text. Hints that only restated a name are gone, and their entries removed from
`web/src/locales/sys/`: `field.ipHint`, `users.accessHint`, `roles.permsHint`, `roles.assignableHint`,
`roles.scopesHint`, `action.otpHint`, `profile.otpHint`, `profile.ipWhitelistHint`, `profile.recentLoginsHint`,
`profile.permsHint`. The rule for when a hint is written is in `docs/admin/pages.md`, "User-facing text".

**Why.** A comma-separated line is hard to read and to edit one entry of. Hints that repeat the name make a page read
as filler, and the ones that matter get skipped with them.

**How to apply.**

1. Take the frontend kernel and the shared docs with `make sync-upstream`.
2. If your own code used one of the removed locale entries, drop that hint or write your own entry.
3. Review your own hints against the rule in `docs/admin/pages.md` and remove those that restate a name.

## 2026-11-27 · 1

**What changed.** Every place that sets a new password asks for it twice: changing your own password, a new user's
initial password and resetting someone's password. `samePassword` in `web/src/lib/form.ts` checks the pair in a zod
schema (`docs/admin/pages.md`, "Controls and sizes").

**Why.** A typo in a new password locks the account until someone resets it; after changing your own password, that
someone is not you.

**How to apply.**

1. Take the frontend kernel and the shared docs with `make sync-upstream`.
2. If your own forms set a password, add a second `PasswordInput` labelled `field.confirmPassword` and
   `.refine(...samePassword('<field>', '<confirm field>'))` on the schema.

## 2026-11-26 · 1

**What changed.** Dialog forms are laid out differently (`docs/admin/forms.md`, "Container roles" and "Forms"):

- Fields in a dialog are rows, name on the left and control on the right: a `Field` takes `orientation="responsive"`.
  Controls that need room (checkbox lists, trees, multi-line text) keep the default stacked layout.
- `FormDialog` loses `size` (`wide`, `xl`) and is a little wider by default. A form with three or more groups of
  fields passes `sections` instead of children and gets section navigation on the left, still one form and one Save.
- New `SectionDialog` and `SectionForm` in `web/src/components/containers.tsx`: a large dialog with section
  navigation whose sections are independent topics, each section's form saved on its own. The criterion for choosing
  between the two, and the narrowed merging rule, are in `docs/admin/forms.md` and
  `docs/adr/admin-0007-operation-split-and-step-up-placement.md`.
- `Section` in `web/src/components/fields.tsx` (the titled group inside a form or drawer) is renamed `TitledGroup`:
  "section" now means one entry of a dialog's section navigation.
- The profile is no longer the page `/sys/profile`: the avatar menu opens it as a section dialog
  (`web/src/components/profile-dialog.tsx`). Without an authenticator bound, the one-time code field says where to
  bind one instead of linking to the page.
- A form with `needOtp` (`FormDialog`, `SectionForm`) no longer shows a one-time code field: Save validates the fields
  and then asks for the code in a small dialog. Without an authenticator bound, the form says so on top and Save is
  disabled. `ActionDialog` and `ConfirmPopover` still collect the code in the confirmation.

**Why.** A narrow dialog with labels stacked above controls became a tall strip once a form had more than a few
fields, and the large sizes only made long forms wider.

**How to apply.**

1. Take the frontend kernel and the shared docs with `make sync-upstream`.
2. In your own dialog forms, add `orientation="responsive"` to each `Field` that holds a single-line control.
3. Remove `size="wide"` / `size="xl"` from your `FormDialog`s. If the form has three or more groups, turn each group
   into an entry of `sections` (`{ id, title, content }`); otherwise leave the groups as children.
4. Rename your uses of `Section` from `@/components/fields` to `TitledGroup`.
5. Replace any link of your own to `/sys/profile` with a sentence pointing at the avatar menu.

## 2026-11-25 · 13

> Follows keel-layout 6fa085f

**What changed.** The template follows Keel's one way of doing i18n (Keel's `UPGRADING.md`, "`locale.Bundle` is gone")
and keel-layout's `2026-11-25 · 6`: `internal/i18n/bundle.go` is now taken from keel-layout;
`internal/i18n/localed.go` (`i18n.Localed`) and `MustLocalizeMessage` are gone. The kernel maps
its errors with `OnMessage` and translates elsewhere with `locale.Localize`; the business area's
`internal/service/errors.go` uses `OnMessage` too. `docs/admin/errors.md` says why this repository writes its message
entries by hand, and that a `VALIDATOR` error now carries the validation library's English text naming the field, for
developers: frontend forms check the same constraints first.

**Why.** Keel now translates with fallback itself (`locale.Localize`, `sentinel.OnMessage`), so the template's own
helpers were a second way to do it.

**How to apply.**

1. Take the kernel (`internal/core/`), the shared guides and `internal/i18n/bundle.go` with `make sync-upstream`;
   delete `internal/i18n/localed.go`, and add the `keel-layout internal/i18n/bundle.go` line to
   `scripts/cross-repo-sync.list`, dropping the `internal/i18n/localed.go` line.
2. In your own code, replace `OnLocaled(err, i18n.Localed("ErrX", "English.", v1.ErrorX))` with
   `OnMessage(err, &goi18n.Message{ID: "ErrX", Other: "English."}, v1.ErrorX)`, and
   `i18n.MustLocalizeMessage(l, msg)` with `locale.Localize(ctx, msg)`. Delete
   `TestMustLocalizeMessage_FallsBackToEnglish` from `internal/i18n/bundle_test.go`, and in
   `cmd/<app>/registration_test.go` change `goi18n.NewLocalizer(bundle.Bundle, lang)` to
   `goi18n.NewLocalizer(bundle, lang)`: `i18n.NewBundle()` returns go-i18n's bundle itself.
3. Business forms whose zod schema misses a constraint of the proto now let users see that English text: align the
   schemas with the proto (`docs/admin/forms.md`).

## 2026-11-25 · 12

> Follows keel-layout 9969e8e

**What changed.** The template follows Keel v0.2.0 (its `UPGRADING.md`, section "v0.2.0"):
`cmd/<app>/di.go` no longer builds `keel.NewAppFactory(keel.NewConfig(config))`; it builds the chain with
`mw.Default(config)` and the app with `keel.NewApp(config, httpSrv)`. The kernel test
`internal/core/sys/service/errors_test.go` writes the client IP with `metadata.Set`. The shared guides teach the new
Keel calls (`keel.NewApp`, `keel.NewServiceClient(config, ...)`, `metadata.Get` / `metadata.Set`, `*lock.Locker`
with `time.Duration` TTLs, `worker.NewServer`), say "where the entry point builds its middleware chain" instead of
naming `newApp`, and name list options `List<Resource>Options`, as do the examples in `docs/admin/permission.md`. `go.mod`
names Keel `v0.2.0`, and the optional modules (`core/kdb/mysql`, `core/kdb/postgres`, `core/khttpclient`) the
pseudo-version of that tag's commit, `v0.0.0-20261125211609-9d679e606cb4`.

**Why.** Keel replaced its config wrapper and factories with the loaded `*kconfig.Config`, and changed the metadata,
lock and worker APIs.

**How to apply.**

1. Set the Keel versions in `go.mod` to the ones above, run `go mod tidy`, and apply Keel's own `UPGRADING.md`
   entries between your version and that one; `go build ./...` and `go vet -tags e2e ./...` list the call sites.
2. Take the kernel (`internal/core/`) and the shared guides with `make sync-upstream`.
3. In `cmd/<app>/di.go`: delete `appFactory := keel.NewAppFactory(...)`; the chain and the app are built from
   `config`, as the code in `2026-11-25 · 11`, step 4 shows.
4. Multiply every `TryAcquireLock` TTL in your own code by `time.Second` (a bare integer still compiles and means
   nanoseconds).

## 2026-11-25 · 11

**What changed.** The kernel assembles itself. `server.NewKernel(config, sysConf, adminDB, redis)` builds the whole
kernel (sys data, use cases and services, the OTP cipher, captcha) and returns a `*server.Kernel` with a cleanup; its
exported fields `ScopeUseCase`, `RefRepo`, `BusinessZone` and `Brand` are what the business area takes.
`kernel.Middleware(chain, sentinelGroup)` inserts principal / authz / audit, locale and sentinel into a chain from
`mw.Default`; `kernel.NewHTTPServer(chain, businessServices, rawRoutes...)` seals the permission registry against the
kernel's and the business's services and builds the HTTP server, SPA last; `server.RegisterKernelPermissions()`
registers the kernel batch; `server.ServedOperations(businessServices)` lists what Seal checks. Gone from
`internal/server`: `KernelHTTPServers`, `ServiceNames`, `ProvideBusinessZone`, `ProvideAuthUseCase`,
`ProvideOTPCipher` and `ProvideOTPUseCase`. `newApp`
leaves `cmd/<app>/main.go`; `cmd/<app>/chain_order_test.go` moves to `internal/server/` (kernel).

**Why.** About 100 lines of kernel wiring lived in each derived repository's `di.go` and `main.go`, and every kernel
change had to be copied there by hand.

**How to apply.**

1. Take the kernel (`internal/core/`, `internal/server/`, including the new `kernel.go` and `chain_order_test.go`);
   delete `cmd/<app>/chain_order_test.go`.
2. `cmd/<app>/main.go`: delete `newApp` and the imports only it used. Keep `time.Local = time.UTC` as the first line
   of `main`, the driver blank imports, loading `configs/app.yaml`, `wireApp` and `app.Run()`.
3. `cmd/<app>/di.go`, in `wireApp`: keep everything up to and including `kredis.NewRedis` (config, otel, logger,
   both databases, Redis, and any infrastructure of your own). Replace everything from the kernel data
   (`coredata.NewData(db)`) through the kernel services, `refRepo`, `scopeUseCase`, `brand` and `businessZone` with:

   ```go
   kernel, kernelCleanup, err := server.NewKernel(config, bootstrap.Get().Sys, db, redis)
   cleanups = append(cleanups, kernelCleanup)
   if err != nil {
       return nil, cleanup, err
   }
   ```

   In your business wiring, use `kernel.ScopeUseCase`, `kernel.RefRepo`, `kernel.BusinessZone` and `kernel.Brand`
   where you used `scopeUseCase`, `refRepo`, `businessZone` and `brand`. Keep `registerPermissions(...)` where it was.
4. Replace `services := httpServices(...)`, the sentinel group and the `newApp(...)` call at the end of `wireApp` with:

   ```go
   chain := mw.Default(config)
   kernel.Middleware(chain, nsvc.RegisterErrors(service.NewErrorSentinel()))
   // your own chain.InsertBefore / InsertAfter calls, if newApp had any, go here
   httpSrv, err := kernel.NewHTTPServer(chain, httpServices(
       /* your business services */
   ) /* , the raw routes you passed to newApp */)
   if err != nil {
       return nil, cleanup, err
   }
   app, err := keel.NewApp(config, httpSrv)
   if err != nil {
       return nil, cleanup, err
   }
   return app, cleanup, nil
   ```

5. `httpServices` takes only your business services and returns only theirs: drop the six kernel parameters and the
   `server.KernelHTTPServers(...)` line, start from `var services []server.HTTPService`.
6. In `registerPermissions`, replace `registerKernelPermissions()` with `server.RegisterKernelPermissions()` and
   delete the `registerKernelPermissions` function.
7. `cmd/<app>/registration_test.go`: in `servedOperations`, call
   `server.ServedOperations(httpServices(/* nil per business parameter */))` instead of
   `perm.ServedOperations(server.ServiceNames(httpServices(...))...)`; in `registerKernel`, call
   `server.RegisterKernelPermissions()`.

## 2026-11-25 · 10

**What changed.** The captcha provider is built from config instead of looked up in a global registry:
`captcha.MustRegister`, `captcha.Get`, `captcha.Names` and `captcha.ResetForTest` are gone, and so are
`biz.CaptchaGate`, `biz.NewCaptchaGate`, `biz.AuthConfig.CaptchaEnabled` and the startup errors
`captcha.provider-name-empty` / `captcha.provider-duplicate`. The kernel builds the provider selected by
`sys.captcha` itself, none when `sys.captcha.enabled` is false; `biz.NewAuthUseCase` takes that `captcha.Provider` as
its last argument. With captcha off, the anonymous `POST /v1/sys/auth/captcha` no longer writes a challenge to Redis.

**Why.** Both providers were registered on every start, and the anonymous captcha endpoint kept issuing challenges
with captcha off.

**How to apply.** Apply it together with entry 11, which takes the kernel and replaces the kernel wiring in
`cmd/<app>/di.go` with `server.NewKernel`: in `di.go`, delete the two `captcha.MustRegister` calls, the turnstile
cleanup, the `cap.GetEnabled()` self-check block and `biz.NewCaptchaGate(...)`; the kernel builds the provider.

## 2026-11-25 · 9

**What changed.** The required `sys.*` keys are protovalidate rules in `internal/conf/app.proto`: `sys`, `sys.brand`
and `sys.otp` are required messages, `sys.brand.title`, `sys.business_time_zone` and `sys.otp.aes_key` required
strings. A missing one now fails at config load as `keel/kconfig.invalid` naming the field; the startup errors
`sys.brand-title-missing`, `sys.business-zone-missing` and `sys.otp-key-missing` are gone, and so is
`server.ProvideBrand` (use `sysConf.GetBrand()`). `make config` compiles `app.proto` with
`third_party/protovalidate` as a second module of an inline buf workspace.

**Why.** The config's value constraints belong on the proto, checked once at load, not in Go constructors.

**How to apply.**

1. Take the kernel (`internal/server/`).
2. Copy the three `required` rules, the `buf/validate/validate.proto` import and the field comments into your
   `internal/conf/app.proto`; replace the `config` target and its two variables `CONF_BUF_CONFIG` /
   `CONF_GEN_TEMPLATE` in your `Makefile` with upstream's; run `make config`.
3. In `cmd/<app>/di.go`, delete `brand, err := server.ProvideBrand(sysConf)` and its error check; the brand comes
   from the kernel as `kernel.Brand` (`2026-11-25 · 11`, step 3).
4. Anything matching the three removed IDs (tests, alerts) matches `keel/kconfig.invalid` instead.

## 2026-11-25 · 8

**What changed.** The operator has one type, `*perm.Principal`: `biz.Actor` (kernel `internal/core/sys/biz`) is gone
and the kernel use cases take `*perm.Principal`. `perm.Current(ctx)` returns the request's principal, or
`perm.ErrNoPrincipal`, which the kernel's sentinel group maps to 401 `UNAUTHENTICATED` ("sign in first") instead of the
login page's "invalid username or password". The business area's `actorFromContext` and `errNoPrincipal` in
`internal/service/errors.go` are gone.

**Why.** Two types carried the same three fields, and a call without a principal answered with a login error.

**How to apply.**

1. Take the kernel (`internal/core/`).
2. In `internal/service/`: replace `actorFromContext(ctx)` with `perm.Current(ctx)` and delete `actorFromContext`,
   `errNoPrincipal` and `var _ = actorFromContext` from `errors.go`.
3. In your own code: replace `*biz.Actor` / `&biz.Actor{...}` with `*perm.Principal` / `&perm.Principal{...}`.

## 2026-11-25 · 7

**What changed.** Derived data-scope resources are gone: `perm.Derive`, `perm.ResourceDef.Via`, the startup errors
`perm.resource-parent-unknown` and `perm.resource-nested-derivation`, and the `via_parent` / `via_fk` fields of
`ResourceDef` in `api/keel_admin/v1/meta.proto` (now `reserved 4, 5`; the frontend type loses `viaParent` / `viaFk`).

**Why.** `Via` was only checked at `Seal`; the data scope never read it, so it promised a mechanism that did not
exist. A child table without ownership columns registers no resource: its query takes the parent resource's scope and
filters by the foreign key (`docs/admin/permission-model/data-scope.md` §5.1).

**How to apply.** Take the kernel (`internal/core/`, `api/keel_admin/v1/`, then `make all`). Delete each `ResourceDef`
that sets `Via`, together with its i18n name entry; where a query resolved that resource, resolve the parent resource
instead and filter by the foreign key.

## 2026-11-25 · 6

**What changed.** `perm.Permission` loses its `RequireOTP` field, and the startup error `perm.require-otp-manual` is
gone; `perm.RequiresOTP(code)` answers whether a code covers a step-up operation (derived by `Seal` from the bindings).

**Why.** The field was an output of `Seal` sitting in an input struct, kept honest only by a startup rule.

**How to apply.** Take the kernel (`internal/core/`). Replace a read of `perm.All()[code].RequireOTP` in your own
code with `perm.RequiresOTP(code)`; step-up is still declared only by `RequireOTP` on the `Requirement` in your
bindings.

## 2026-11-25 · 5

**What changed.** Five pass-through constructors are gone: `server.ProvideSysConf`, `server.ProvideOTPGate`,
`server.ProvideAuditRecorder`, `data.NewUserRepo` and `data.NewCacheInvalidator` (kernel `internal/core/sys/data`);
`biz.AuthUseCase.Resolve` is gone too (`ResolveWithVersion` stays). The LIKE keyword escaper is now
`coredata.ContainsPattern` in `internal/core/data`, and the sentinel helper `localed` is gone from both the kernel and
the business area (`2026-11-25 · 13` replaces it with Keel's `OnMessage`). On the frontend,
`RowActions` and its types moved from `components/data-table.tsx` to `components/row-actions.tsx`; `PasswordInput`,
`OtpInput`, `OtpField` and `OTP_LENGTH` from `components/containers.tsx` to `components/credential-inputs.tsx`;
`deptOptionsQueryOptions` to `lib/depts.ts` (the duplicate `deptTreeQueryOptions` in `lib/roles.ts` is gone);
`roleOptionsQueryOptions` from `lib/query.ts` to `lib/roles.ts`; `getTimeOfDay` and `urlToFilterValues` are gone.

**Why.** Each removed constructor only returned its argument; passing the value directly says the same in di.go.
The escaper and `localed` were copied between the kernel and the business area.

**How to apply.**

1. Take the kernel (`internal/core/`, `internal/server/`, the frontend kernel).
2. `cmd/<app>/di.go` no longer wires these: the kernel assembles itself (`2026-11-25 · 11`, step 3).
3. In your business code: replace a local LIKE escaper with `coredata.ContainsPattern(keyword)` (import
   `coredata "<module>/internal/core/data"`), and delete your copy of `localed` in `internal/service/errors.go` when
   you apply `2026-11-25 · 13`, step 2. Fix frontend imports of the moved names as `pnpm lint` reports them.

## 2026-11-25 · 4

> Follows keel-layout a749476

**What changed.** The `Makefile` no longer sets `VERSION` or passes `-X main.Version=...` to the linker (no `main.go`
declares that variable; the version a service reports is `app.version` in `configs/app.yaml`), and `make generate`
runs only `go mod tidy` (the repository has no `//go:generate` directives). `internal/testdb` exports
`Root(t testing.TB)`, the repository root; `e2e/harness/harness.go` uses it instead of its own `harness.Root`, which
is gone, and so imports `internal/testdb` under this repository's module path: its line in
`scripts/cross-repo-sync.list` becomes a `norm` entry. `internal/i18n/bundle.go` uses `errors.AsType`.

**Why.** The linker flag and `go generate` did nothing; the root lookup was written twice in two shared files.

**How to apply.**

1. In your `Makefile`, delete the `VERSION?=` line, ` -X main.Version=$(VERSION)` from `GO_BUILD` and
   `go generate ./...` from `generate`, unless you added a `Version` variable or `//go:generate` directives yourself.
2. Take both shared files with `make sync-upstream` (the `e2e/harness/harness.go` line in
   `scripts/cross-repo-sync.list` ends in ` norm`, as `2026-11-25 · 2` registers it); replace any `harness.Root(t)`
   of your own with `testdb.Root(t)`.

## 2026-11-25 · 3

**What changed.** `make e2e` arrives: `e2e/` (build tag `e2e`) builds `cmd/admin`, runs it as a process against the
test servers and tests it over HTTP, once per row of the table `rounds` in `e2e/main_test.go` (template: both
databases on MySQL, both on PostgreSQL). `configs/config.yaml` gains placeholders, each defaulting to its old value:
`${LOGGER_FORMAT}`, `${HTTP_ADDR}`, `${DB_DEFAULT_DRIVER}`, `${DB_DEFAULT_SOURCE}`, `${DB_ADMIN_DRIVER}`,
`${DB_ADMIN_SOURCE}`, `${REDIS_ADDR}`. `docs/admin/testing.md` gains "End-to-end tests".

**Why.** The end-to-end layer runs the binary that ships on every database round, replacing the interface part of the
manual test run.

**How to apply.**

1. Add the placeholders to your `configs/config.yaml`, keeping your values as the defaults; `make e2e` fills them
   through `KEEL_` variables.
2. Take `e2e/` and the `e2e` target of the `Makefile`; edit `rounds` to the drivers you deploy (the admin and business
   databases may differ), and run one round with `make e2e ARGS='-run /<name>'`.
3. The kernel cases use only kernel codes and read the cookie name, brand title and business time zone from your
   config. The cases about notices, data scope (the kernel registers no resource) and the Japanese UI carry example
   markers; if you deleted the examples, leave the marked parts out. Then run `make e2e`.

## 2026-11-25 · 2

> Follows keel-layout b7404bd

**What changed.** The shared end-to-end harness arrives: `e2e/harness/harness.go` (a shared file) builds `cmd/*`, runs
the binaries as processes with only the committed configs and `KEEL_` variables, collects their JSON log and stops
them with SIGTERM; `internal/testdb` gains `Create(t, database, dialect, name)`, which builds one named database and
returns its DSN; `docs/guides/testing.md` describes the end-to-end layer in full. This repository's own `e2e/` cases,
round table and `make e2e` are still to come.

**Why.** The end-to-end layer runs the binary that ships, on every database round, instead of a manual test run.

**How to apply.**

1. Add `keel-admin e2e/harness/harness.go norm` to `scripts/cross-repo-sync.list` (with your direct upstream in the
   first field) and take it and the new `internal/testdb/testdb.go` with `make sync-upstream`.
2. Nothing else until this repository's `make e2e` lands.

## 2026-11-25 · 1

> Follows keel-layout cb06f58

**What changed.** Tests come in three layers, one command each: unit tests (`make test`, Go and the frontend's
vitest), narrow integration tests (`make integration`) and end-to-end tests (`make e2e`, still to come); the terms are
in the shared segment of `GLOSSARY.md` and the rules in `docs/guides/testing.md`. `make check` runs static checks only,
no test (still including the frontend's `pnpm lint` and `pnpm build`), and vets the `integration` and `e2e` build tags
too. `make integration` needs all four of `TEST_MYSQL_DSN`, `TEST_POSTGRES_DSN`, `TEST_REDIS_ADDR` and `TEST_NATS_URL`,
pointing at servers for tests only; `TEST_REDIS_ADDR` is new to the kernel's tests: the login lockout and the
authenticator code replay guard (`internal/core/sys/data/`) are now narrow integration tests on a real Redis, database
0, and the `github.com/alicebob/miniredis/v2` dependency is gone. The test commands build with `CGO_ENABLED=0`, and add
`-race` only on macOS. The kernel's `internal/core/testdb` moved to the shared package `internal/testdb` (build tags
`integration || e2e`), same `testdb.ForEachDB`. The admin database and the business database pick their drivers
independently (`docs/admin/domain-model.md`, "Schema"), and `cmd/admin` blank-imports both `kdb/mysql` and
`kdb/postgres`, so switching either database is a config change.

**Why.** One command per layer: static checks and unit tests need no server and run before every commit, the slower
layers run when a change calls for them. Real servers instead of emulators, because an emulator differs from the real
server in details. Nothing joins across the two databases, so they need not share a dialect.

**How to apply.**

1. From upstream's `Makefile` take the `GO_TEST` variable and the `test` and `integration` targets; in `check`,
   delete the `go test` line, take `pnpm test` out of the frontend line and add
   `GOWORK=off go vet -tags integration ./...` and `GOWORK=off go vet -tags e2e ./...`. Wherever only `make check` ran
   (before commits, in CI), run `make check test`.
2. Set `TEST_REDIS_ADDR` and `TEST_NATS_URL` next to the two DSNs for `make integration`, all on servers for tests only.
3. `make sync-upstream`: it writes the kernel and `internal/testdb/testdb.go` (add
   `keel-layout internal/testdb/testdb.go` to `scripts/cross-repo-sync.list` first, with your direct upstream in the
   first field). Delete `internal/core/testdb/`, and in your own `*_integration_test.go` files (at least
   `internal/data/testdb_integration_test.go`) change the import to `<module>/internal/testdb`.
4. Add `_ "github.com/go-keel/keel/core/kdb/postgres"` next to `kdb/mysql` in `cmd/<app>/main.go`, then
   `go mod tidy`; or keep only the drivers your two databases use.
5. Replace emulators in your own tests (SQLite, miniredis, an embedded NATS server) with the real test servers.

## 2026-11-24 · 1

> Follows keel-layout 03dd4bc

**What changed.** The admin runs on MySQL or PostgreSQL. Schema scripts moved into one directory per dialect:
`migrations/admin/{mysql,postgres}/0_schema.sql` (kernel) and `migrations/business/{mysql,postgres}/0_schema.sql`. Data
tests no longer use in-memory sqlite: every data-layer test is a `*_integration_test.go` on real databases, through the
kernel's new `internal/core/testdb` (`testdb.ForEachDB`), once per dialect every `migrations/<database>/` has; the
`github.com/glebarez/sqlite` dependency is gone. Each package's `openTestDB(t)` became `forEachDB(t, fn)`.

**Why.** Keel's database component supports both databases, but the admin only ever ran on MySQL, and sqlite hid
MySQL behaviour from the data tests (reserved words, locking, case-insensitive usernames). Testing on the dialects a
repository actually runs catches it.

**How to apply.**

1. `make sync-upstream`: it writes the kernel (`internal/core/`), both dialect directories of `migrations/admin/`,
   and the shared docs. The `testdb` helper named above is the shared `internal/testdb` by now; `2026-11-25 · 1`,
   step 3 takes it.
2. Move `migrations/business/*.sql` (and any other business database's scripts) into `migrations/<database>/mysql/`,
   or `postgres/` if you run on PostgreSQL. Tests run on the dialects every database directory has, so keep the other
   dialect only if you mean to support it.
3. Replace `internal/data/testdb_integration_test.go` with upstream's (a `forEachDB` wrapping `testdb.ForEachDB`), and
   in each business `*_integration_test.go` wrap the body as
   `forEachDB(t, func(t *testing.T, db *gorm.DB) { … })` instead of `db := openTestDB(t)`. Business tests that ran on
   sqlite move the same way, renamed to `*_integration_test.go` with `//go:build integration`; seed rows then need
   every `NOT NULL` column without a default.
4. `go mod tidy`, set `TEST_POSTGRES_DSN` if you kept PostgreSQL, and run `make integration`.

## 2026-11-19 · 3

**What changed.** `UserSettings` (`api/keel_admin/v1/auth.proto`) belongs to the kernel alone; field numbers from 100
are no longer given to derived repositories.

**Why.** The message is in a kernel file that following upstream overwrites, and the kernel's settings code reads and
writes only its own fields, so every favorite change dropped a field a derived repository had added.

**How to apply.** If you added fields to `UserSettings`, move them to a business table keyed by user ID with per-item
endpoints of your own (`docs/admin/auth.md`, "User settings"), copying existing values out of `sys_user.settings`
before following this version. Otherwise nothing.

## 2026-11-19 · 2

**What changed.** The kernel's contracts have a package of their own that no rename touches: `api/keel_admin/v1/` holds
`auth`, `user`, `role`, `dept`, `audit`, `meta`, the kernel's `error_reason.proto` and `types.proto`, the same in every
repository and registered in the sync list. Business contracts live in the business package `api/<pkg>/v1/` with an
`error_reason.proto` of their own; reasons no longer share one enum and no longer follow number ranges, but a business
reason's name must not reuse a kernel reason's. The template's business package is `api/admin_app/`, and `make rename`
renames only it. `scripts/gen-error-reason.mjs` reads every package's `error_reason.proto`.

**Why.** The kernel contracts sat in the package the rename gives each repository, so they could not be taken from
upstream like the rest of the kernel, and the kernel's operation names differed per repository.

**How to apply** (in your repository `<pkg>` is the business package, so far shared with the kernel):

1. **If `<pkg>` is `keel_admin`** (the old rename gave it to a module ending in `keel-admin`), move the business
   contracts out first, before anything is synced: pick a new package name, `git mv` every proto in `api/keel_admin/v1/`
   except `auth`, `user`, `role`, `dept`, `audit` and `meta` to `api/<new>/v1/`; change their `package`, `go_package`
   and imports, and the Go and frontend code using them. From here on `<pkg>` is the new name. Skipping this loses the
   business reasons when the next step overwrites the kernel's `error_reason.proto`. HTTP paths come from the proto
   annotations and stay; if other programs call your business services over gRPC, their full names change to
   `api.<new>.v1.…`, so those callers switch to clients generated from the new package in the same release.
2. Enable the new `api/keel_admin/v1/*.proto` lines of upstream's `scripts/cross-repo-sync.list` in yours and run
   `make sync-upstream`: it writes the kernel contracts into `api/keel_admin/v1/` and the kernel code importing them.
3. Delete `auth`, `user`, `role`, `dept`, `audit` and `meta` from `api/<pkg>/v1/` (not in this repository when step 1
   ran). Keep `api/<pkg>/v1/types.proto`: it is now the business package's own, `NamedRef` included, and business
   protos keep importing it; delete it only if no business proto imports it. Business protos never import
   `keel_admin/v1/` (`docs/admin/api-endpoint.md`). In `api/<pkg>/v1/error_reason.proto` keep only your business
   reasons (with a zero value such as `REASON_UNSPECIFIED = 0;`), and rename any whose name a kernel reason uses.
4. Business Go and frontend code keeps using your own package; only code that used a kernel endpoint's types imports
   `<module>/api/keel_admin/v1` or writes `api.keel_admin.v1.<Type>`.
5. If your repository will itself be forked, take upstream's `scripts/rename.sh` and set `TEMPLATE_MODULE`,
   `TEMPLATE_CMD` and `TEMPLATE_DOMAIN` at its top to your own values (`README.md`); the old script finds both
   `api/<pkg>/` and `api/keel_admin/` and stops.
6. `make all`, then `make check`.

Data: the kernel's operation names change from `/api.<pkg>.v1.…` to `/api.keel_admin.v1.…`. Audit logs store the
action without the package (`RoleService.CreateRole`) and permission bindings are code, so nothing stored changes; check
only code of your own that stored full operation names.

Callers: a Go program that links its own kernel (another admin) and imports another admin's
`<module>/api/keel_admin/v1` client panics before `main` (`keel_admin/v1/… is already registered`). It uses its own
`api/keel_admin/v1` client, pointed at the other admin's address, instead; the kernel contracts are the same while both
follow the same upstream.

## 2026-11-19 · 1

> Follows keel-layout 48afc26

**What changed.** Following upstream no longer reruns `make rename`. `make sync-upstream` writes upstream's shared
files and `norm` kernel trees into this repository, already carrying its module path (the same normalization
`make check-sync` compares with), deletes what upstream deleted in a directory entry, and only reports
shared segments. `make rename` runs once, when the repository is created, and refuses to rename a repository that
already has its own module path.

**Why.** Rerunning the rename over the whole repository rewrote the repository's own files by text on every upgrade;
only the files taken from upstream ever need the names changed.

**How to apply.**

1. Take `scripts/check-cross-repo-sync.sh` from upstream by hand this once (it carries no names); step 3 writes the
   other shared files, `docs/upgrading-protocol.md` included.
2. Add the `sync-upstream` target to your `Makefile`, as upstream's: `@WRITE=1 scripts/check-cross-repo-sync.sh`.
3. From now on follow with `make sync-upstream` instead of copying trees and rerunning `make rename`.

## 2026-11-18 · 2

> Follows keel-layout 48afc26

**What changed.** A repository may vendor `.proto` files Keel does not ship into directories of its own under
`third_party/`. `scripts/sync-proto.sh` now replaces only the four directories it owns (`keel`, `protovalidate`,
`googleapis`, `kratos`) and leaves any other directory there alone, and `buf.yaml` is no longer a shared file: each
repository adds a module per directory of its own.

**Why.** A contract importing, say, `google/type/money.proto` had nowhere to put it: `make proto` deleted all of
`third_party/`, and `buf.yaml`, where the new directory must be declared, had to match upstream verbatim.

**How to apply.**

1. Take `scripts/sync-proto.sh` and the shared docs from upstream (`make check-sync` lists them).
2. Delete the `keel-admin buf.yaml` line from `scripts/cross-repo-sync.list`. Keep `buf.yaml` as it is; from now on
   it is yours, and later upstream changes to it arrive as ledger entries.
3. For each extra `.proto` your contract imports, put it at a fixed version under `third_party/<name>/` and add a module
   for that directory to `buf.yaml`, with the same lint and breaking ignores as the others.

## 2026-11-18 · 1

**What changed.** The permission registry is sealed against every operation of the services mounted on the HTTP
server, not against every `api.*` service linked into the binary. The HTTP registration list now names its services:
`server.KernelHTTPServers` and each business entry return `server.HTTPService{Name, Register}`, with `Name` taken from
the generated `<Service>_ServiceDesc.ServiceName`. `perm.ContractOperations()` is replaced by
`perm.ServedOperations(names...)`, and `perm.Seal` moved from `di.go` into `newApp` in `cmd/<app>/main.go`, which now
takes `[]server.HTTPService` instead of an `api.HTTPServerRegister`.

**Why.** A repository that calls another service links that service's proto in, and its operations were demanded a
binding: startup failed with `perm.operation-unowned` for operations this repository does not serve.

**How to apply.**

1. Take the kernel trees (`internal/core/`, `internal/server/`) from upstream, and change `cmd/<app>/main.go` the way
   upstream's does: it is not in the sync list, because its directory carries your entry name.
2. In `internal/service/http.go`, make each business function return `server.HTTPService`: `Name` from
   `v1.<Service>_ServiceDesc.ServiceName`, `Register` the old registration function.
3. In `cmd/<app>/di.go`, delete the `perm.Seal(perm.ContractOperations())` block; keep `registerPermissions(...)`.
   Replace the HTTP registration list with a function `httpServices(...)` that takes the services and returns
   `[]server.HTTPService` (kernel list from `server.KernelHTTPServers`, then one `append` per business module), and
   pass its result to `newApp`, as upstream's `di.go` does.
4. In `cmd/<app>/registration_test.go`, seal with `servedOperations(t)` as upstream does: it passes the names of
   `httpServices` (called with nil services) to `perm.ServedOperations`. Each business module passes `nil` there for
   each parameter it adds to `httpServices` or `registerPermissions`.
5. Delete any local workaround that filtered `perm.ContractOperations()` for called-only packages.
