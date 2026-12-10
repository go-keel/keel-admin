<!-- Shared file: carried verbatim; never localized outside its source repository.
     Checked by scripts/check-cross-repo-sync.sh; see docs/upgrading-protocol.md. -->

# Page structure: title, layout, sub-views, sidebar menu and controls

Read this before creating or reshaping a page: where its title comes from, what goes in the page header, how sub-views
get routes, where it hangs in the menu and which controls it uses. This is a keel-admin frontend rule page; the guides
in `docs/guides/` have no counterpart. Tables and list pages are in `docs/admin/tables.md`; forms, containers and URL
state in `docs/admin/forms.md`; the shell's assembly seams (header, brand, time zones, languages) in
`docs/admin/shell.md`.

**How the interface looks and behaves is a recommendation, not a requirement.** The rules below on what the page header
holds, how hover hints look and when to write a hint under a field fit most pages; when a page is better served
otherwise, do that and say why in a one-line comment beside it. Rules that other parts depend on stay requirements: the
title's single source, routes for sub-views and the sidebar model (the menu, the 403 gate and favorites read them),
building from shadcn and the kernel's own controls, and displaying time through `DateTimeText`.

## Title

**The route's `titleKey` is the page name's only source**: the header, the sidebar menu, the tab bar and the browser
tab title all read it, so there is no second copy to drift. The page name shows once, in the header (the content
area's page header carries no title). On a page with sub-views, the header and the sidebar take the page level, the
tab bar takes the sub-view level, and the browser tab title joins them from the inside out
(`sub-view name · page name · brand name`; a page without `titleKey` shows only the brand name). Do not write a second
title in the page, and do not declare one again through the router's `head`/`HeadContent`: that is a second copy that
drifts.

## Page layout

The content area is full width with `p-4 md:p-6`. Standard list and tree pages render a single `DataTable` card and
pass page-level `actions` (such as an outline Export button and at most one solid primary Create button) and
`emptyAction` directly into `DataTable`'s integrated top toolbar instead of rendering a separate `PageHeader` bar above
the card. `PageHeader` (which carries no bottom margin of its own; wrap with `flex flex-col gap-4`) is reserved for
non-list pages or standalone views that display an explicit description block above content, and pages with a sub-view
tab bar place their primary action on the right of the tab bar's row. **Data is drawn inside the data block, the frame
outside it**: a failed fetch makes only that data block show the failure, while the filter bar and actions render as
usual (`docs/admin/errors.md` "A failed fetch affects only its block").

**URL parameters carry only filters**, declared by the list's list definition (`defineList` in `lib/list.ts`, written
in the domain's API file, spread into the route as `...xxxList.route`), so a refresh restores the filters and a link can
be shared. **The query follows instant filter state; the URL mirrors it via `replace: true`**: dropdowns and pickers
apply immediately, text and number inputs debounce (`350ms`) and apply immediately on `Enter` or clear (`×`), and
committed updates replace the current history entry so intermediate queries do not pollute browser Back; a URL change
the query did not cause (first open, Back/Forward, the sidebar link to the current page) is restored as a first open
(`docs/adr/admin-0005-list-definitions.md` item 7). URL reading and writing keep the router's defaults with no extra
configuration, so ID-like values carry quotes (the trade-off is in `docs/adr/admin-0005-list-definitions.md`).

The page number, page size and whether a dialog / popover / drawer is open stay out of the URL: the filter bar's
values and reset, pagination (back to page 1 whenever the result set changes) and the `loader` prefetching only page 1
are all derived from the definition by `useList(xxxList, Route)`, and container open state is the page's local state.
Edit forms fetch their initial values with `useDetailForm`, which rules out pre-filling a form from a cache by
construction (`docs/admin/forms.md`).

## Sub-views

**Each sub-view that must be directly navigable (such as a tab) gets its own route, not a URL parameter**: the sidebar
finds the current item by URL path, so a sub-item cannot point at `?tab=`; a sub-view's own permission code would have
nowhere to attach; and the list cache keys on the whole query string, so every switch would send a wasted request.
Each navigable sub-view therefore adds a route file, and switching does not carry the other sub-view's filters. The page
level (the directory's `route.tsx`) draws the tab bar and the primary action; each sub-view is a route that declares its
own list definition; the default sub-view is the directory's `index.tsx`, at the same URL as the page. A sub-view's own
permission codes go in its `staticData`, stacked on the page level, and the menu and the 403 gate check level by level.
The tab list is written in the page, filtered to the reachable ones with `subViewTabs(paths, usePageAccess())` from `lib/sub-views.ts` (see "Page
availability"), and the
tabs render as real links the shadcn way (`render={<Link />}` + `nativeButton={false}`). A sub-view that needs no
navigation is the page's local state.

## Sidebar menu

**The navigation menu is organised only in `web/src/nav.ts`** with a maximum depth of **three levels**, allowing both
**2-level** (`NavGroup -> NavLeaf[]`) and **3-level** (`NavGroup -> NavFolder[] -> NavLeaf[]`) groups to coexist
across domains while prohibiting mixing direct pages and folders inside the same `NavGroup` at compile time:

1. **Every page requires an icon**: `NavLeaf.icon` (`LucideIcon`) is required at compile time so every navigation page
   renders a `16px` icon across all sidebar levels and modes (a favorited route outside `nav.ts` falls back to
   `StarIcon`).
2. **Choosing between 2-level and 3-level groups**:
   - **2-level (`NavGroup -> NavLeaf[]`)**: use when a domain holds a flat set of peer pages (such as `Overview` and
     `System`).
   - **3-level (`NavGroup -> NavFolder[] -> NavLeaf[]`)**: use when a domain contains sub-modules of related pages (such
     as `Operations -> Community announcements -> Categories / Manage announcements`).
   - Direct pages (`NavLeaf`) and folders (`NavFolder`) cannot be mixed inside one `NavGroup`, and a 4th level is
     rejected at compile time.

| Group shape in `nav.ts` | Dual-rail (`dual`: Column 2 & Flyout) | Single-column (`single`) & Mobile drawer |
|---|---|---|
| **2-level** (`NavGroup -> NavLeaf[]`) | `NavGroup` titles Column 2; pages render flat with icons | `NavGroup` heading; pages render with icons |
| **3-level** (`NavGroup -> NavFolder[] -> NavLeaf[]`) | `NavGroup` titles Column 2; each `NavFolder` renders as a **fixed-expanded, non-collapsible** sub-heading (with its folder icon) and indented child pages along an aligned vertical guide track with icons | `NavGroup` heading -> **default-collapsed** `NavFolder` (`icon` + arrow, auto-expanded when inside a child route) -> indented child pages along a vertical guide line with `16px` icons |

3. **Dual-rail mode (`dual`) — `NavGroup` + fixed-expanded `Menu`**:
   - **Column 1 (Primary rail, `68px` / `76px` on `en`)**: Level 1 `NavGroup` tiles.
   - **Column 2 (Secondary panel, `224px` / `256px` on `en`) & collapsed Flyout Popovers**: Always visible when expanded
     (never auto-hidden on single-page domains such as `Overview` / `/`). Direct pages render with their icons, and
     `NavFolder` groups render as **fixed-expanded, non-collapsible** sub-headings anchored by their folder icon with
     child pages indented cleanly along a vertical guide track (zero nested accordions or hidden children).
4. **Single-column mode (`single`) & `<768px` mobile drawer — `NavGroup` + `MenuGroup` + `SubGroup`**:
   - **Level 1 (`NavGroup`)**: Section heading (omitted `labelKey` renders flat with no heading; business groups support
     `collapsible: true`).
   - **Level 2 (`MenuGroup`: `NavLeaf` or `NavFolder`)**: Direct icon pages and collapsible folder rows (`icon` + arrow).
   - **Level 3 (`SubGroup`: `NavFolder.children`)**: Indented child pages aligned along a vertical guide line under the
     parent folder's icon, with each child page rendering its own `16px` icon.

- **Fixed frame architecture**: Left sidebar (`AppSidebar`) + Right column (`AppHeader` top bar over `main` content
  area). The desktop collapse/expand toggle sits permanently at the bottom footer of the sidebar (`AppSidebar`) across
  both modes (with a `[` keyboard shortcut persisted in `localStorage` and ignored while focus is inside form inputs;
  `AppHeader` carries no desktop sidebar toggle): in `dual` mode, it sits at the bottom footer of the primary rail
  (`0px` viewport shift, hiding Column 2 when collapsed); in `single` mode, it sits at the bottom footer of the
  `232px` (`280px` on `en`) sidebar and collapses it smoothly to a `56px` icon rail (`--keel-sidebar-collapsed-width:
  56px`, where direct pages render icon links with tooltips, and `My Favorites` plus `NavFolder` entries open
  click-triggered Flyout Popovers styled after `--sidebar`).
- **Dual-rail click & active rules**: The active route's domain keeps a permanent left keel-orange bar and
  `aria-current`, while Column 2 highlights whichever domain is being previewed. Clicking a domain declared with a
  single direct page (`Overview` -> `/`) navigates straight to that page while keeping Column 2 open; clicking a
  multi-page domain switches Column 2 when expanded (never collapsing on re-click) or opens a click-triggered Flyout
  Popover styled after the secondary panel with an icon-only "Pin panel" button + tooltip (moving focus into the newly
  opened panel) when collapsed.
- **Unified `<768px` mobile drawer**: Regardless of desktop `navMode`, mobile renders the three-level vertical grouped
  tree inside a slide-over drawer with `>= 44px` touch targets, closing automatically on route navigation or when the
  viewport widens to desktop (`>= 768px`).
- **A parent only groups; every child must be a standalone page**: the parent itself is not a page; a child does not
  point at a sub-view, since sub-views are reached from the page's tab bar. Menu items always show the page name and its
  required icon. Not "a parent may also be a page": every new parent would first need a choice of kind, and a row whose
  name enters a page while its arrow expands does two jobs. Not "children may point at sub-views": the menu and the tab
  bar would become two copies of the same entries. So a page with a tab bar takes one menu item; to list its parts in the
  menu separately, split them into pages.
- A parent has no permission of its own and appears when at least one child is reachable. Folder open/closed states
  in single-column/mobile views **default collapsed** when inactive (auto-expanding when entering a child page) and
  preserve manual toggles across domain switches within a session. Primary rail tiles in dual-rail mode expose their
  full name via tooltips or titles.
- **The list holds no permission codes**: menu visibility and the 403 gate both read `perm` / `root` level by level
  from the route's `staticData`, and `path` takes its type from the generated route tree, so a wrong path does not
  compile.
- **The kernel owns only two groups**, overwritten as a whole with the sidebar on kernel upgrades: "My Favorites" is
  always first (driven by user settings; the whole group is not rendered when there are no favorites) and "System" is
  always last; the nav.ts list sits between them, in declaration order.
- **The landing page is in nav.ts too**: `/` is a business page, so its menu entry has no reason to
  belong to the kernel.
- **Favorites are per page; the star sits before the page name in the header, and the header is the only place to add
  or remove one**: the sidebar has no star and "My Favorites" has no remove button. Favoriting while on a sub-view
  favorites its page, and pages not in the menu can be favorited too. The landing page `/` gets no star: the logo and
  the error pages' "Back to home" all point to it, so the logo is its permanent entry.
- **System sits on the same level as the business groups**: it has a label like them; only its position is fixed. The
  kernel's two groups do not collapse, and a business group's `collapsible` does not extend to them.

**The sidebar's rules are computed in the kernel's `web/src/lib/nav-model.ts`** (group order, permission filtering,
skipping a group that ends up empty, the current item, which group starts expanded, each item's icon and title key);
the sidebar component only draws the result. A business need for another sidebar rule is a kernel change: report it
upstream (`AGENTS.md`, "Ask before acting", point 6).

## Page availability

Use it when one admin serves several things whose features differ, such as brands on different business systems, or
one code base deployed both for many brands and for one: a page the user is permitted to open may still not apply to
what they are working on now. Availability (`GLOSSARY.md`) answers that, beside permission and independent of it.

- **A page declares the feature it needs in its `staticData.requires`** (one string per layer, beside `perm`; a sub-view
  layer may declare its own, and every layer must hold). The condition sits on the page, never on a menu item, folder
  or group: a folder or group whose pages are all hidden disappears as it does for permission.
- **The derived repo supplies the available features as one query**, `availableFeaturesQuery` in `web/src/features.ts`
  (assembly seam): a plain object with only `queryKey` and a `queryFn` resolving to the feature names (not
  `queryOptions(...)`; the rest follows the query client's defaults), or `null`, the baseline, for no restriction (an
  admin without this need changes nothing). Where the data comes from is entirely yours, typically the brand
  selected in your own switcher in the header's `HeaderStart` slot and your own backend's answer for it. The names are
  yours; the kernel compares strings only. Combine conditions ("A or B") into one name before returning it. Other
  fields such as `select` are rejected at compile time: the kernel builds the query itself, so the gate and the menu
  read the same data.
- **The kernel handles the query like the profile**: the shell awaits it after sign-in, before deciding any page, so a
  bookmark is judged against the real set (after the permission check, so an unpermitted page still goes to `/403`; a
  failure shows the retry screen); signing out clears it with the rest of the session cache. **To change it, refetch
  it**: after a switch, `queryClient.invalidateQueries({ queryKey })` with your query's key; a page opened before the
  new set arrives waits for it, the menu follows when it arrives, and the current page is checked again. Keep the set in the
  query only, not in the browser: a stale copy would send a valid bookmark home and lose its address.
- **Unavailable means hidden and not entered**: the menu, "My Favorites", sub-view tabs (`subViewTabs`) and the
  workbench shortcuts leave the page out; favorites are only hidden, never removed, and come back as they were. Entering
  an unavailable page (a bookmark, a typed URL, or the features changing while on it) goes to the home page `/` with a
  short notice, not to `/403`: being unpermitted and being unavailable are different answers. Root is no exception: a
  feature the current brand lacks is lacking for root too.
- **The home page must not declare `requires`**: it is where unavailable pages land, so the gate never sends it away;
  a `requires` there would only hide its menu entry.
- **Display only, never a security boundary**: the backend still rejects calls by permission code, data scope and its
  own checks. Different grants per brand (read-only on one, maintain on another) are data scope
  (`docs/admin/permission-model/scenarios.md`, S11); fold the result into the available features for display.
- **Every list of entries to pages asks one question**: `const access = usePageAccess();` at the component's top level
  (it is a hook: never inside the `map` / `flatMap` callback), then `access.canOpen(path)` per entry (permitted and
  available) and `access.layersOf(path)` for its title (`web/src/lib/page-access.ts`). The menu, favorites, sub-view
  tabs and the workbench shortcuts all use it; never combine the permission and availability checks yourself.

## Controls and sizes

**Build the UI from shadcn/ui's own components or compositions of them; do not write raw `<input>` `<textarea>`
`<select>` `<button>`.** Composition means placing components together and passing only the props their docs list. A
custom implementation means writing a control the library lacks (handling interaction, focus or keyboard yourself), or
using `className` to draw a look the components lack (a hand-drawn selection ring, a dashed frame, a separate status
palette). **When composition is not enough and a new custom implementation is needed, stop and ask first** (item 7 of
"Ask before acting" in `AGENTS.md`): explain why composition is not enough, wait for explicit consent, then write it
with a comment next to it saying why. Text inputs, multi-line text, radios, checkboxes, switches, selects, buttons
inside inputs (`InputGroup`) and link-styled buttons all come from `components/ui/`; add a missing one with the CLI
first (`pnpm dlx shadcn@latest add <component>`), after reading the official shadcn skill (installation in
`docs/admin/shell.md` "shadcn style and skill"); a component that brings a new third-party dependency still goes
through "Ask before acting". shadcn components come with theme tokens, focus rings, `aria-invalid` styling and keyboard
interaction; a raw control needs each of these added by hand, and anything missed makes it unlike the rest of the site
(the browser's native date input looks and behaves differently in each browser). The only approved raw exceptions are
two: the hidden file input (choosing an avatar image) and the table's column-width handle.

- **Dropdown and select popovers take no width**: global CSS already sizes them to their content, at least as wide as
  the trigger and capped by the available space (`styles/index.css`); writing `className="w-auto …"` at the call site
  is redundant.
- **Pick dates and times only with the kernel's controls in `components/date-picker.tsx`**: `DatePicker` (one date),
  `DateRangePicker` (a date range), `DateTimePicker` (one instant, to the second), `DateTimeRangePicker` (a time range,
  to the second), plus the date-less `TimePicker` (a time of day, such as the daily send time) and `TimeRangePicker`
  (a span within a day). shadcn only gives a Popover + Calendar composition example, no ready component; composing it
  yourself from the example misses which time zone "today" is computed in, labelling the time zone, and month and
  weekday names following the UI language. The value they hand the form is the value the API wants (see
  `docs/admin/api-endpoint.md` "Passing time: meaning first"): a date is `YYYY-MM-DD`, an instant is a UTC RFC3339
  string, a time of day is `HH:mm` (`HH:mm:ss` with seconds), and a range is `{ from, to }`; a time range's end is
  already pushed one second later to make it half-open, so the page does no conversion. **`zone="business"` reads,
  writes and labels in the business time zone from system settings and does not follow the header switch**; without
  it, instant controls use the header's display time zone, date controls are calendar dates (no time zone label) and
  time-of-day controls show no label. Put a fixed width directly in `className`.
- **One-time code inputs always use the kernel's `OtpInput`** (`OtpField` already contains it): browsers and
  1Password recognise a code field by its `autocomplete="one-time-code"`, and it accepts only 6 digits; a hand-written
  Input easily misses that.
- **Password fields always use the kernel's `PasswordInput`**: it ends with a keyboard-focusable eye button (`aria-pressed`)
  that toggles plain text, written as shadcn's `InputGroup`; give `autoComplete` for the context (`current-password` /
  `new-password`). A hand-written `type="password"` Input lacks the button and differs from other pages.
- **A new password is typed twice**: a second `PasswordInput` labelled with `field.confirmPassword`, checked by
  `samePassword` from `lib/form.ts` (the mismatch shows on the second field). The eye button lets someone check what
  they typed, but nothing makes them look; a typo in a new password locks the account until someone resets it.
- **Hover hints use shadcn's `Tooltip` only on focusable interactive triggers, not on non-focusable `<span>` or `<Badge>`
  elements inside `<FieldLabel>` or table cells**: keyboard and touch users cannot reach non-focusable tooltips; put
  essential hints inline via `FieldDescription` (or render a shadcn `<Button type="button" ... />` via
  `TooltipTrigger`'s `render` prop next to a label, never nested inside `<label>`). `TooltipProvider` is already
  mounted at the root in `main.tsx`. Icon buttons still get an `aria-label`, with the hover hint added through `Tooltip`.
- **Where something aligns with a component, write no extra size number**: for a same-width placeholder render the
  same shadcn component with `aria-hidden="true" tabIndex={-1} className="invisible pointer-events-none"`; for nested
  indentation step using `--spacing` (`calc(var(--spacing) * 4 * depth)` or Tailwind spacing classes like `pl-8` with a
  border track); other spacing uses the `--spacing` steps. A hard-coded number that tracks a component's step falls one
  step out of line as soon as the component changes size; one that truly cannot be avoided goes into a single constant
  with a note saying which step it aligns with.

## Where frontend code lands

**In the frontend, the home of a concept is a hook or a component** (the frontend shape of "One concept, one home" in
`AGENTS.md`): reading a value, its intermediate states and its fallback go into one hook and pages take only the
result, so the fallback is written once and no page can skip it. When the same interaction (such as search + check +
create) appears a second time, extract it into a component, so the two copies cannot drift apart. Hooks and components
shared by several business pages go in `routes/_app/-shared/` (under `web/src/`).

## User-facing text

**`docs/practices/user-text.md` also covers all frontend text in an admin**: hints, help text, confirmation bodies
and empty states, because users read them just like error messages. A success message states the consequence on the
user's side, neither "Operation succeeded" nor the implementation, since that is the only part the user can act on.

**A hint under a field, a group or a dialog title is written only when it says what the name cannot**: a consequence
the user would not expect (changing the password signs out every device) or a rule the control does not show (picking
a department includes its subtree). A hint that restates the name, lists what follows, or explains how to type into a
control is noise; a page full of them reads as filler, and the hints that matter get skipped with the rest. A dialog
whose title says it all keeps its description for screen readers only (`className="sr-only"`).

## Displaying time

**The frontend always displays time with `DateTimeText`; never call `formatDateTime` yourself**, so the UTC → display
time zone conversion happens in exactly one place. It **suffixes the time zone** (`2026-07-25 22:01:59 (UTC)`): the
same digits are different instants in different time zones, and the header dropdown can switch zones at any moment.
Repeating the suffix on every row of a column is redundant, but without it, a screenshot sent to a colleague, or your
own view the next day, cannot tell whose midnight it is. By default it follows the header's display time zone; an
instant that only makes sense in the business time zone (a send time scheduled in the business time zone, a business
day's cutoff) gets `zone="business"`, which pins it to the business time zone from system settings regardless of the
header switch. **Switching the display time zone does not refetch data**: the server always returns UTC, so the change
is only a re-render. How time is passed (instant / business day / calendar date) is in `docs/admin/api-endpoint.md`
"Passing time: meaning first".
