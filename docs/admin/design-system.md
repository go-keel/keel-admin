<!-- Shared file: carried verbatim; never localized outside its source repository.
     Checked by scripts/check-cross-repo-sync.sh; see docs/upgrading-protocol.md. -->

# Admin design system and page specification

Read this before designing or styling any admin page, card, dashboard, settings view, or custom layout. This document
establishes the visual grammar, token system, and standard page archetypes shared by the template and every derived
business repository. Component-level APIs and behavioral contracts live in `docs/admin/shell.md`,
`docs/admin/pages.md`, `docs/admin/tables.md`, and `docs/admin/forms.md`.

## Binding levels: hard requirements vs. recommended defaults

Every rule below falls into one of two categories:

- **Hard requirements** (marked **[Required]**): semantic CSS tokens (no hardcoded palette colors in pages), shadcn/ui
  and kernel controls (`components/ui/`, `components/data-table.tsx`, `components/containers/`, `components/fields.tsx`),
  single `titleKey` page naming, permission and availability gates (`usePageAccess`, `usePerm`), `DateTimeText` for
  timestamps, and container roles (`FormDialog` for forms, `ActionDialog` for confirmations, `ResourceSheet` for
  inspection). Never deviate from these.
- **Recommended visual defaults** (marked **[Default]**): surface pairing, spacing rhythm, typography scale, and page
  archetype layouts. Follow them on every page so the admin reads as one coherent product. When a specific business
  workflow genuinely benefits from another arrangement, deviate locally and add a one-line comment beside it explaining
  why.

---

## 1. Surface hierarchy and elevation

The admin uses a **quiet, flat-layered surface hierarchy** driven by hairline borders and subtle tonal steps rather than
heavy drop shadows:

| Layer | Semantic token / classes | Purpose |
|---|---|---|
| Outer frame canvas | `bg-sidebar` | Desktop sidebar backdrop (`#F9F9F9` light / `#141414` dark in the default `neutral` preset) |
| Inset workspace | `bg-background md:rounded-tl-[1.5rem] md:border-t md:border-l md:border-border` | Flush-top right column (`24px` top-left corner) framing the top header and scrollable page body (`#FFFFFF` light / `#171717` dark) |
| Top header chrome | `bg-muted/45 border-b border-border` | `48px` (`h-12`) utility and page-context bar (`px-4` left/right rail) |
| Content card | `Card` (`bg-card rounded-xl ring-1 ring-foreground/10`) | KPI tiles (`16px` default card spacing), chart panels, settings sections, and `DataTable` grid card |
| List toolbar strip | Full-bleed `-mx-4 border-b bg-background px-4 py-1.5` (`min-h-11`) | Sleek `44px` sub-header toolbar directly above the `16px`-inset `DataTable` `Card` |
| Subtle table/footer strip | `bg-muted/25` / `bg-muted/50` | Table headers (`40px`), sheet meta strips, dialog/card footers |
| Floating overlay | `bg-popover` + `ring-1 ring-foreground/10` | Popovers, dropdown menus, dialogs, and `ResourceSheet` drawers |

- **[Required] Semantic tokens only.** Never write raw hex colors, Tailwind palette colors (`bg-slate-50`, `text-blue-600`),
  or ad-hoc dark-mode color overrides inside page files. Always reference semantic tokens (`bg-card`, `text-foreground`,
  `text-muted-foreground`, `border-border`, `bg-muted`, `ring-foreground/10`).
- **[Default] One hairline boundary, zero heavy shadows on in-page cards.** Cards use shadcn's `ring-1 ring-foreground/10`
  instead of `shadow-md` or nested `border` + `ring`. Reserve shadows for floating popovers, sheets, and dialogs.
- **[Default] Avoid `gap-px bg-border` hairline grids for dashboard KPIs.** Render each metric in its own `Card`
  (default `16px` padding) inside a CSS Grid (`gap-4`) so cards maintain clear breathing room while staying aligned to
  the `16px` page rail.

---

## 2. Color semantics

The default `neutral` preset keeps the entire chrome achromatic (`#18181B` / `#FAFAFA` primary against `#FFFFFF` /
`#171717` surfaces) so user data, status badges, and charts carry all visual emphasis without color clash.

- **[Required] Semantic status colors are independent of brand presets.** Use `StatusBadge` (`ok`, `warn`, `danger`,
  `muted`) backed by `--success`, `--warning`, `--destructive`, and `--muted`. Never color an active/normal badge with
  `bg-primary` or a brand accent.
- **[Required] Destructive confirmation actions use solid high-contrast tokens.** `ActionDialog` and `DiscardConfirm`
  automatically apply `bg-destructive-solid text-destructive-solid-foreground` on destructive confirm buttons; inline
  destructive triggers use `variant="destructive"` (subtle tint) or `tone: 'destructive'` in `RowActions`.
- **[Default] At most one solid primary button per view or toolbar.** A page toolbar (`DataTable` `actions`, `PageHeader`
  `actions`, or a card header) may place one solid `variant="default"` primary CTA (such as **Create** or **Save**)
  on the far right; companion actions (such as **Export**, **Cancel**, **Reset**) use `variant="outline"` or
  `variant="ghost"`.

---

## 3. Typography, numbers, and density

The font stack is bound once via `--app-font-sans` in `web/src/styles/index.css` (bundling `@fontsource-variable/geist`
offline with system CJK fallbacks). Pages never specify custom `font-family` classes except `font-mono` for technical
identifiers.

| Role | Classes | Size / weight | Usage |
|---|---|---|---|
| Top bar page title | `font-medium text-sm text-foreground` | `14px / 500` | Single `<h1>` inside `AppHeader` (when no standalone `<h1>` exists) |
| Standalone view title | `font-semibold text-xl tracking-tight text-foreground` | `20px / 600` | Top heading of dedicated multi-section pages (such as Settings) |
| Card title | `CardTitle` (`font-heading font-medium text-base`, `text-sm` in `size="sm"`) | `16px` / `14px / 500` | Chart cards, settings cards, summary panels |
| Section label | `font-medium text-xs text-muted-foreground` | `12px / 500` | Workbench sub-headings, sidebar group headings (`text-[11px]`) |
| Primary KPI figure | `font-semibold text-base` or `text-2xl tracking-tight tabular-nums` | `16px–24px / 600` | Summary cards and dashboard KPIs |
| Body & table cell | `text-sm text-foreground` | `14px / 400` | Table rows, descriptions, form controls |
| Table header & metadata | `font-medium text-xs text-muted-foreground` | `12px / 500` | `TableHead`, `DetailList` grid labels, pagination summary |

- **[Required] Tabular figures everywhere numbers align or update.** `body` sets `font-variant-numeric: tabular-nums`
  globally; explicitly include `tabular-nums` on counters, KPI metrics, pagination totals, and badges that hold digits.
- **[Default] Technical strings use `font-mono`.** Usernames (`@alice`), IPs, CIDR tags, UTC offsets, and raw payloads
  render in `font-mono text-xs`.
- **[Default] Density scales through `--spacing` and `--radius`, not custom per-page paddings.** Derived repos tune
  overall compactness in `web/src/styles/presets/*.css` (`0.25rem` / `0.45rem` default).

---

## 4. Borders, radius, and spacing rhythm

- **Unified border tokens**: `--border` and `--input` share the same neutral hairline (`#E5E5E7` light / `rgb(255 255 255 / 10%)`
  dark in `neutral.css`) so inputs, selects, cards, and table dividers sit at one visual weight.
- **Corner radius scale** (derived from `--radius: 0.45rem`):
  - Inset workspace frame: `md:rounded-tl-[1.5rem]` (`24px`)
  - Cards, `DialogContent`, `DataTable` card shell: `rounded-xl`
  - Inputs, buttons, active nav items, icon tiles: `rounded-lg` / `rounded-md`
  - `StatusBadge` and filter chips: `rounded-md`
  - Small inline role/count tags (`UserMenu` root tag, `IpTags`): `rounded-sm`
- **Consistent spacing steps**:
  - Unified `16px` alignment rail (`p-4` on `<main>`, `px-4` on `AppHeader` and `DataTable` toolbar/card outer edges, and default `16px` `Card` padding) so top bar controls, toolbar strip, dashboard cards, and pagination footers line up along one vertical edge; table cells use `12px × 8px` (`px-3 py-2`) proportions with continuous `border-r` dividers and uniform `45px` rows
  - Vertical stack between top-level sections: `gap-5` / `gap-6` (dashboards/settings) or `gap-4` (sub-view tabs / multi-section list pages)
  - Card grid gap: `gap-4` (KPIs/widgets) or `gap-3` (compact shortcut tiles)
  - Dialog & Drawer internal chrome (`FormDialog`, `SectionDialog`, `ResourceSheet`): `px-5 py-4` header/body, `px-5 py-3.5`
    footer (`bg-muted/50 border-t`).

---

## 5. Shell, navigation, and top header

- **[Required] Fixed inset shell frame.** The shell uses shadcn's official `SidebarProvider`, `Sidebar`
  (`variant="inset"`, `collapsible="icon"`), and `SidebarInset`. `routes/_app.tsx` mounts `<AppSidebar />` (`64px`
  brand header via `SidebarHeader`, scrollable 3-level grouped tree via `SidebarContent` / `SidebarGroup` across
  `240px` / `256px` on `en`, and matching `64px` `SidebarFooter` wrapping `UserMenu`) beside the flush-top `SidebarInset`
  workspace (`bg-background md:rounded-tl-[1.5rem] md:border-t md:border-l md:border-border`). Never replace this with
  a full-width top header above the sidebar or a multi-tab MDI shell.
- **Unified sidebar trigger & breadcrumb header**: Desktop collapse/expand (`[`) and the `<768px` mobile drawer both
  trigger from shadcn's `SidebarTrigger` (`size-7`, tooltip with `Kbd`) in the top-left of `AppHeader`, followed by a
  vertical `Separator`, the current page's `16px` icon, shadcn's `Breadcrumb` (rendering optional `Group / Folder /`
  context hidden below `sm`, plus the page `<h1>` inside `BreadcrumbPage`), and the favorite star (except `/`).
- **Active navigation styling**: Expanded sidebar items, collapsed icon rail items/flyouts, `My Favorites`, and the
  mobile drawer highlight the active page solely with `bg-sidebar-accent font-medium text-sidebar-accent-foreground`
  (no colored vertical strip).
- **Header right controls**: Derived repo slots (`HeaderStart` and `HeaderEnd` in `web/src/header.tsx`) sit cleanly
  between the title context and the tool-only kernel controls (`RegionMenu`, `ThemePresetMenu`, one-click
  `ColorModeToggle`, and `PreviewMenu`), all using `size-8` (`size="icon"`) ghost controls so row height stays aligned
  to `48px`. `UserMenu` sits at the bottom footer of the sidebar (`AppSidebar`) across expanded desktop, collapsed icon
  rail, and mobile drawer views.

---

## 6. Four standard page archetypes

Choose one of these four archetypes for every business route under `web/src/routes/_app/`:

### A. Workbench / Dashboard (`/` or analytics routes)
- **Structure**: `flex flex-col gap-5`
  1. Top **KPI / status summary row**: `grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4` using default `16px`-padded
     `Card`s. Each card places a `text-[13px] font-medium text-muted-foreground` label, prominent value (`text-xl font-semibold tracking-tight`),
     and optional single-line detail on the left, paired with a `size-8 rounded-lg border border-border/60 bg-muted/50 text-muted-foreground`
     icon badge on the right.
  2. **Content widgets / charts**: `grid grid-cols-1 gap-4 lg:grid-cols-12` (or `lg:grid-cols-3`) of `Card` panels, each
     with `CardHeader` (`CardTitle`, optional `CardDescription`, optional right-aligned `CardAction` timeframe selector or
     `"View all"` link) and `CardContent`. Wrap each asynchronous widget in `DataRegion` so one failed chart never breaks
     adjacent widgets.
  3. **Quick shortcuts** (optional, e.g. `/` workbench): `rounded-xl bg-card px-3.5 py-3 ring-1 ring-foreground/10`
     links (`gap-3`) with `size-8 rounded-lg bg-muted/70` icon tiles.

### B. Standard list or tree table page (`docs/admin/tables.md`)
- **Structure**: `flex flex-col gap-4` (optional 4-column `Card` summary strip above the table if the domain tracks live
  aggregate counts, followed by one `DataTable` whose `44px` top toolbar spans edge-to-edge under `contentFullWidth: true`
  and whose data grid + footer sit `16px`-inset inside a `rounded-xl` `Card`).
- **Anatomy**: Sleek `min-h-11` top bar (`FilterBar` on the left + at most one solid primary CTA and secondary outline
  actions on the right) → contextual bulk action bar (rendered only when rows are checked) → `DataTable` (`40px`
  `text-xs font-medium` header on `bg-muted/25`, `45px` (`h-11`) `text-sm` rows with `px-3 py-2` cells and continuous
  `border-r` column dividers, borderless ghost `RowActions` pinned right, identity pinned left) → `52px` (`px-4 py-3`)
  compact `text-xs` footer (`Total N` left, page size + pager right).
- **Sub-views**: When a resource has directly navigable tabs (e.g. Pending / History), give each sub-view its own route
  and render a tab bar row with the primary CTA aligned right (`docs/admin/pages.md`, "Sub-views").

### C. Settings / Grouped configuration page
- **When to use**: Multi-section preferences or domain configuration with independent Save scopes (unlike a single
  resource form).
- **Structure**:
  1. Optional `PageHeader` (`description` + top-level action) or `h1` + muted subtitle (`flex flex-col gap-6`).
  2. Two-column responsive split (`flex flex-col gap-6 lg:flex-row lg:items-start`):
     - Left navigation rail (`w-full lg:w-56 shrink-0`): `Card size="sm"` containing grouped `Button` (`variant="secondary"`
       when active, `variant="ghost"` otherwise) links or section triggers with `16px` icons.
     - Right stacked form/action cards (`flex min-w-0 flex-1 flex-col gap-4`): one `Card` per topic (`CardHeader` with
       `CardTitle` + `CardDescription` + optional right-aligned `CardAction` Save/Cancel buttons, `CardContent` with
       `FieldGroup`). Place destructive/danger-zone actions in a dedicated bottom card with an outline destructive button
       opening `ActionDialog`.
  - Note: For modal multi-topic settings like the user's own account (`ProfileDialog`), use the kernel's `SectionDialog` +
    `SectionForm` (`docs/admin/forms.md`).

### D. Detail view (`ResourceSheet` drawer vs. standalone route)
- **Default (`ResourceSheet`)**: Use for row inspection and short related summaries (`docs/admin/forms.md`, "Detail drawers").
  - Single identity header (`title`, inline `badges`, secondary `description`; optional `meta` strip on `bg-muted/40` for
    logs). Never duplicate header fields inside the body.
  - Above-the-fold `DetailList` (`columns={2 | 3}` on `wide`/`xl` sheets) before variable-length `TitledGroup` sections.
  - Omit `footer` on read-only drawers; use `SheetActionFooter` when transitioning to Edit.
- **Standalone detail page** (e.g. `/orders/$id`): Use only when the record needs a shareable URL or contains paged
  related tables. Use a two-column split on desktop (`lg:grid-cols-[320px_minmax(0,1fr)] gap-6`): left `Card` for
  grouped properties (`DetailList` + `TitledGroup`), right `Card` with `Tabs` for related activity/records.

---

## 7. Component and interaction consistency

- **Button hierarchy**:
  - Primary create/save CTA: `variant="default"` (`size="default"`, `h-8`).
  - Secondary page/card action (Export, Filter toggle, Cancel): `variant="outline"` or `variant="secondary"`.
  - Toolbar/header icon controls and table row actions: `variant="ghost"` (`size="icon"` = `32px` in header, `size="sm"`
    / `h-7` inside `RowActions`).
- **Badge taxonomy**:
  - State / health / boolean enums → `<StatusBadge tone="ok | warn | danger | muted">` (`rounded-md`).
  - Active filter chips → `<Badge variant="secondary" className="rounded-md">` inside `FilterBar`.
  - Counts / compact metadata tags → `<Badge variant="secondary" className="rounded-sm tabular-nums">`.
- **Icon sizing**:
  - `16px` (`size-4`): sidebar items, header controls, buttons (`default`/`icon`), section nav.
  - `14px` (`size-3.5`): inline small buttons, dropdown items, breadcrumb chevrons, sub-headers.
  - `12px` (`size-3`): `xs` buttons, filter chip dismiss `×`, badge leading icons.
- **Feedback & async states**:
  - Initial load → `Skeleton` matching the target shape (`DataRegion` / `DataTable`).
  - Background refetch → keep existing content visible; `DataTable` adds a `2px` top progress bar and `opacity-65`.
  - Query failure → inline `LoadFailed` with Retry inside the affected block only (`docs/admin/errors.md`).
  - Empty state → shadcn `Empty` distinguishing truly-empty (neutral icon and message; toolbar Create remains visible) from
    filtered-empty (`Reset filters` CTA).
  - Offline banner → shadcn `Alert` (`AlertTitle`, `role="status"`).
  - Documented raw HTML control exceptions → only the hidden `<input type="file">` inside `AvatarField` (no shadcn file
    picker) and `<button role="separator">` inside `DataTable` (`ResizeHandle`); every other control uses `components/ui/`.
  - Success messages → toast only when the screen itself does not visibly reflect the change (`docs/admin/forms.md`,
    "Success messages").

---

## 8. Page compliance checklist

Before considering a new or modified business page complete:

1. No hardcoded colors or raw `<input>` / `<select>` / `<textarea>` / `<button>` controls exist in the page.
2. Page name comes solely from `staticData.titleKey` (no duplicate title inside content).
3. Route `staticData` declares `perm` / `root` / `requires` accurately, and navigation links live in `web/src/nav.ts`
   with a `16px` icon.
4. All timestamps render via `DateTimeText` (never raw `formatDateTime` or unformatted ISO strings).
5. Page layout matches one of the four archetypes above, with at most one primary solid CTA per toolbar/view.
6. Forms use `FormDialog` + `useDetailForm` / `useZodForm`, confirmations use `ActionDialog`, and row details use
   `ResourceSheet` (or document why a standalone route/custom pattern was needed).
