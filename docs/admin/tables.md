<!-- Shared file: carried verbatim; never localized outside its source repository.
     Checked by scripts/check-cross-repo-sync.sh; see docs/upgrading-protocol.md. -->

# Tables and list pages

Read this before writing or changing an admin list: table columns and widths, the actions column, bulk actions,
pagination, the filter bar. This page is a frontend convention of keel-admin and has no counterpart among the guides in
`docs/guides/`; overall visual tokens and page archetypes are in `docs/admin/design-system.md`, and the backend shape
of list endpoints is in `docs/guides/api-endpoint.md` "List endpoints are paged by default" and `docs/admin/api-endpoint.md`. How list definitions, URLs and pagination are wired is in
`docs/admin/forms.md` "List page URL and pagination"; "identity column", "actions column" and "selection column" are
defined in `GLOSSARY.md`. Live example: the kernel's `web/src/routes/_app/sys/users.tsx`.

**How the interface looks and behaves is a recommendation, not a requirement.** The rules below on pinning, column
copy, grouping and coloring actions and the filter bar's look fit most lists; when a table is better served otherwise,
do that and say why in a one-line comment beside it. Rules whose reason is correctness (pinned columns need widths, the
page size cap matches the endpoint's), permissions or security stay requirements, and so does what the shared table
parts do: for different behaviour, write your own `cell` or pass table options through rather than changing the
kernel.

## Pinned columns and column widths

**The identity column is pinned left and the actions column pinned right (sticky pinning turns off automatically below
`768px` so mobile scrolling keeps horizontal room); data columns have explicit numeric widths and can be dragged
(remembered when `tableKey` is passed), while `actions` columns (by default when `size` is omitted) and any bounded
column opting into `meta: { fitContent: true }` size themselves in real time to fit their rendered content. A tree table
pins only the actions column, not the hierarchy column.** The page declares pinning explicitly on the table; the shared
part does not infer it.

- The horizontal offset of a pinned column is computed from the column widths, so **without widths, the pinning you
  wrote silently fails**: no error, no warning, it just does not stick. Data columns missing a `size` (and not using
  `fitContent`) are named in development mode and rendered with a fallback width, but the fallback is not permission: a
  data column width is a property of its content, given column by column by whoever writes the table.
- **`actions` columns fit their content by default; other short, bounded columns opt in with `meta: { fitContent: true }`**:
  when `id: 'actions'` omits `size` (and does not set `meta: { fitContent: false }`), or any column sets
  `meta: { fitContent: true }` (such as IDs, status/flag badges, counts, IPs and `DateTimeText` timestamps), `DataTable`
  measures the rendered header and visible row cells after layout and feeds the pixel width back into TanStack
  Table—adapting automatically across permissions, UI languages, pagination and appearance density. Fit-content columns
  are not resizable (all columns keep `px-3` horizontal padding and continuous `border-r border-border/60` column
  dividers, with the table's outer start/end edges aligned to `16px` (`px-4`) inside its `rounded-xl` `Card` below the
  full-bleed `min-h-11` toolbar strip) and are excluded from remembered column widths. **Do not enable `fitContent` on unbounded
  or long-text columns** (titles, names, emails, reasons): those stay explicit `size` with truncation and drag-to-resize
  so one long value cannot stretch the whole table.
- **Data column defaults are measured in English, with per-language values via `widthFor` only when a column's header
  or content varies significantly across languages** (`widthFor` in `lib/table.ts`; the language keys are checked
  against the `SupportedLocale` type, so a misspelling fails to compile). A language without its own value falls back
  to the English default, so a language a derived repository adds keeps the English widths on kernel pages, which it
  cannot edit. Widths in styles are overridden per language with CSS `:lang()`, not in JS.
- **To remember dragged column widths, pass `tableKey` to `DataTable`** (unique across the system, written
  `domain.page`, such as `sys.users`); without it, widths last for the session and reset on refresh. What is stored is
  a preference (in the browser, so it follows the device, not the account), kept per UI language: a drag applies only
  to the language active at the time, and after switching language the widths dragged in that language, or the
  defaults, are used. Double-clicking the handle or pressing `Enter` / `0` while focused restores that column's default
  width for the current language.
- **Tables grow vertically with their rows; only the page scrolls vertically, and wide tables scroll horizontally
  inside the table container** (with a higher-contrast scrollbar). When the page, page size or result set changes and
  the table card's top edge has scrolled above the viewport, the shared component brings the table top back into view.
  Pages add no height cap or vertical scroll container of their own.
- **When you place a table inside your own flex layout, give every flex level `min-w-0`**, or a wide table pushes out
  a page-level scrollbar.

Why these rules:

- **Data column widths are explicit because dragging needs a fixed table layout; `fitContent` restores auto-fit where
  dragging is not wanted.** Under an auto layout the browser lays columns out by content and dragging narrower does
  nothing; under a fixed layout a column without a width gets a share of the leftover space or collapses, the scroll
  canvas is the sum of the widths, and the Nth pinned column's offset is the sum of the widths before it. Content
  columns keep explicit widths so they can be dragged wider or truncated with hover, while `actions` columns and bounded
  badge/flag columns (`meta: { fitContent: true }`) supply their exact rendered width into the same fixed-layout
  pipeline instead of drifting across permissions, languages or density presets.
- **The page declares pinning because inference needs two kinds of rule**: "first column left" goes by position,
  "actions column right" by meaning, and a wrong guess needs a veto marker. The declaration is the table library's own
  column-pinning state and shows at a glance what sticks. A tree table leaves its hierarchy column unpinned: it is read
  together with its indentation, and pinning the widest column leaves the rest too little room.
- **Per-language widths are measured, never scaled by a ratio**: the length ratio between languages differs by page and
  by button combination, so a fixed ratio leaves some columns wrapping and others too wide. Style widths use `:lang()`
  because a CSS variable is already overridable in CSS; routing them through `shell.ts` would turn style values into
  props.
- **Remembering widths is opt-in by `tableKey`** because two tables under one route cannot be told apart
  automatically: mount order shifts under conditional rendering, a signature of the column set breaks when a column is
  added, and ids like `id` or `actions` repeat in every table. Dragged widths are kept per language because the
  defaults already differ per language, and one drag must not override the width measured for another. On read,
  stored widths for columns that no longer exist are dropped and widths are clamped to the column's minimum; a changed
  default does not override a value the user dragged. The handle also takes the keyboard (`ArrowLeft`/`ArrowRight`,
  `Shift` for larger steps, and `Enter` / `0` to reset to the default width), since auto-fit is left out in favour of
  dragging.
- **Tables do not cap their height or scroll vertically internally** because the authenticated shell already scrolls
  the page vertically; any fixed viewport-height subtraction overflows as soon as a filter bar wraps, active filter
  chips or the bulk bar appear, or a page adds cards above the table, producing nested vertical scrollbars. Under
  `overflow-x: auto`, CSS also computes `overflow-y` to `auto`, trapping a sticky `thead` inside the table wrapper
  instead of sticking to the page; keeping a single page vertical scrollbar avoids double scrollbars and fragile
  per-route height chains.

## What goes in a column

- **The time column of a log is called "Time"; for other records it is "Created at"** (`audit.time` /
  `table.createdAt`): a log record is the event itself, so `created_at` is when the event happened, while a business
  record's `created_at` is when the record was created. They are not the same thing, so they do not borrow each
  other's copy keys.
- **Enum and yes/no values use `StatusBadge`**, not bare text: `ok` holds / `warn` pending / `danger` something is
  wrong / `muted` neutral fact; the four map to `--success` / `--warning` / `--destructive` and grey. Status colors
  **deliberately do not follow the brand preset**: dye "Active" in the brand color, and a preset with an orange primary
  gives you an orange "Active".
- **The actions column has a header too** (`table.actions`): it is pinned at the far right and is a column, not a
  blank area; without a title, scrolling to the end shows an unnamed floating strip.
- **When a row really has nothing to click (login logs can only be viewed and have no details), there is no actions
  column**, and nothing is pinned on the right.
- **Whether other columns hold buttons, links or switches is up to the page**, written in `cell`; the kernel makes no
  promise about them. What happens on click follows the site-wide container rules: every confirmation opens a centered
  `ActionDialog` with a specific verb `confirmLabel`, and a value change opens a `FormDialog` whose initial values are
  fetched from the details (`docs/admin/forms.md`).

## Actions column

**Every cell in the actions column sets `kind`, and the choice comes down to one question: can these actions be given
a group name the user understands at a glance?**

- If not (only "More" or "Other" fits), they were never a group, and each gets its own `button` cell: a single action,
  one the page always shows, or one bound to a single permission code.
- If so, they are a group: when no item in it is particularly frequent, use `menu`, with the group name as the button
  text ("Funds ⌄"), or "⋯" when no `label` is given; when one item is used most, use `split` and mark that item
  `primary` to lift it into the left half of the button for a direct click, with the other items behind the ⋯ on the
  right. **A dangerous action (`tone: 'destructive'`) is not lifted even when marked `primary`**; the cell is drawn as
  a `menu`, because delete and disable do not belong in the handiest spot. If it really must be exposed on the row,
  give it its own `button` cell.
- **When the user has permission for none of the group, the cell is not rendered; when the `primary` item lacks
  permission, the cell falls back to `menu`**, rather than promoting the second item: promoted names vary unpredictably
  and the primary slot stays reserved for the main action. The kernel does both; the page neither checks for empty
  nor writes branches.
- **The page decides how many cells the column holds at most**: give `maxInline` a number, and **the trailing "⋯"
  counts as a cell**. If everything fits, everything is laid out flat; if not, the last cell goes to "⋯" and the rest
  are tucked inside. Without it, everything is flat; set it only when the number of cells varies with permissions and a
  narrow table cannot fit them.
- **A menu item can be a named group of actions, and groups can nest; the page writes only the grouping, the kernel
  draws it by depth**: a group at a menu's first level is laid flat as "heading + its items", deeper groups become
  submenus, and when `maxInline` folds the cell into "⋯" everything drops one level. Two levels of headings on one
  plane do not show which belongs to which, while flat items save a click: **flatten what can be flattened, nest what
  cannot**. So the same group looks different depending on folding, which the page cannot foresee; the page does not
  pick section or submenu itself, because it does not know whether its cell will be folded. When the exact look
  matters, write the column as JSX in `cell`.
- **Buttons use borderless `ghost` styling and color comes only from `tone`**: inline row buttons and menu triggers
  use compact `ghost` buttons (`h-7 px-2`, `size-7` for icon-only `⋯`, with `split` arranged in a tight `gap-0.5` flex
  row without outer borders) so dense tables carry zero chrome noise. Default tone uses neutral ghost text,
  `positive` uses green text (at most one per row), and `destructive` uses destructive text; every `confirm` action opens
  a centered `ActionDialog` regardless of whether it is inline or inside `⋯`. Pages do not set `variant`.
- **Buttons draw no icon by default**: `button` and `menu` draw one only when given `icon`, and `split` needs
  `showIcon`; none of the kernel's system pages turns it on so button rows stay visually light, with icons appearing
  only in menus.
- **When an action is unavailable for this row right now but people should know it exists**: set `disabled: true` and
  give the reason in `disabledReason`. A button on the row is greyed out and shows the reason on hover; a menu item is
  greyed out with the reason on a line under its name. Availability is decided by the server and passed in; the page
  does not infer it.
- What the three forms cannot express (a switch, a status tag, a progress bar) goes directly in `cell` as your own JSX;
  the kernel makes no promise about that column, but the confirmation container rules are site-wide and still apply to
  it (see `docs/admin/forms.md`).

## What the shared table parts do and do not do

The kernel's shared table parts do only this: the list page's card shell (with integrated filter toolbar + right-aligned
`actions`), pinned columns (released automatically below `768px`), column width dragging, row selection with contextual
bulk bar, server-side pagination, initial loading skeleton plus a non-blocking 2px top progress bar on background
refetch, guided empty states (distinguishing truly empty from filtered-empty with inline
"Reset filters"), coarse-pointer hit-target expansion (`@media (pointer: coarse)`), borderless ghost row actions, and
tree rows.

- **No refresh button**: refetching on window focus and invalidating after create, update and delete already cover the
  ways data goes stale, and a button taking space on every page buys nothing.
- **No column visibility, density, full screen, column reordering or inline editing** (remembered column widths are
  the only remembered column state): density is set globally by the appearance preset's `--spacing`, with no second
  entry point. A derived repo that needs row expansion passes table options through instead of forking the component.
- **No header-click sorting**: the shared table registers no sorting feature; a list sorts through its endpoint's sort
  parameter, chosen in the filter bar.

## Standard list page structure

**A standard list page is one card**, rendered by the shared table parts: the integrated top bar (`toolbar` filter
conditions on the left + page `actions` on the right, e.g. Export and Create) → a contextual bulk action bar (shown
**only while rows are selected**) → the table body (with a subtle `bg-muted/35` header row, `py-2.5` cell rhythm, and a 2px
`keel-progress-slide` top progress bar + `opacity-65` body dimming during background refetch so table rows never flash
to skeletons) → the footer (`Total N` on the left; page size and pager on the right). The top bar and the contextual
bulk bar are **slots**: with neither `toolbar` nor `actions`, no top bar is rendered; with no `bulkActions`, there is
no selection column. The shell belongs to the shared parts because the selection state, clearing on page change, and
contextual bar visibility all share the same row selection state; having the page assemble it would mean exposing the
table instance upwards and rewiring it on every page. Filtering stays separate (`FilterBar`) so `DataTable` knows
nothing about URL filters. The selection column is inserted by the shared parts and pinned leftmost; pages do not list
it.

**A failed fetch replaces only the table body**: the body shows "Failed to load" and a retry, the filter header, bulk
bar and footer stay, and the footer keeps the last total it received. `DataTable` takes the query result (`query`, with
anything else to wait for in `requires`) and draws the skeleton, failure and data by one set of rules; reshaping the
data (taking `items`, building a tree) happens in `useQuery`'s `select`. List pages are wired by `useList`; a page that
needs the current page's rows or whether a fetch is in progress uses `list.rows` / `list.fetching`
(`docs/admin/errors.md` "A failed fetch affects only its block").

Rows that do not come from one query still go through `query`, never around it. Rows made of several queries (one per
source, merged for one table) are combined into one result with `useQueries`' `combine`: data once all have arrived,
loading while any is in flight, failed if any failed, with `refetch` retrying the failed ones (`retryFailed` in
`lib/load-state.ts`). Rows already in hand, such as what a submitted form returned, are passed as
`readyQuery(rows)` from `lib/load-state.ts`.

## Bulk actions

- **Contextual bulk action bar**: shown **only when `selectedIds.length > 0`**, rendering the `"N selected"` badge, the
  page's `bulkActions(selectedIds, clear)` buttons, and a `"Clear selection"` button together inside a subtle
  highlighted bar above the table header without changing pagination height.
- **Keep `"Total N"` in the footer, and `"N selected"` in the contextual bar**: the footer always reads only the total
  record count (`Total N`), page size, and pager, while selection counts and batch buttons stay together when active.
- **Selection crosses neither pages nor result sets**: changing page, page size or result set clears it, and only rows
  you can see count as selected. A selection on another page or in another result set is an invisible selection: the
  confirmation can report how many but not which. Acting on every row that matches a filter is a different feature, a
  bulk operation by filter condition with its own confirmation, not ticking rows while paging.
- **The kernel's system domain pages enable no bulk actions**: those actions (disable, sign out, reset) each need a
  confirmation, and some need a fresh identity check on the spot, so batching them could only work by removing that
  gate. Whether a business page enables them is decided by the same test.

## Pagination

**The page size options are the kernel's `PAGE_SIZES` (`web/src/lib/table.ts`), defaulting to the first**, and each
page can customise them with `pageSizes`; **the largest option must equal the server-side cap of the endpoint's
`limit`** (the proto's `lte`). The two are a pair, and a mismatch breaks silently: the UI offers the option and
parameter validation rejects the request with a 400. Change both sides together. When total pages exceed the 5-page
window (`pages > 5`), `DataTable` also renders a direct page-jump input beside the pager (submitting on `Enter` and
clamping to `1..pages`). Below `640px` the paginator shows three page numbers and no ellipses or page jump, so that the
previous and next buttons fit.

**Paging outside `DataTable` uses the same paginator, `Pager` (`web/src/components/pager.tsx`)**, so it looks and behaves
as it does in a table; do not assemble one from `components/ui/pagination.tsx`. Two cases need it:

- **A list that is not a table**, such as cards in a sheet: `<Pager page={page} pageSize={size} total={total}
  onPageChange={setPage} />`.
- **An endpoint that returns no total**, only whether a next page exists: pass `more` instead of `total` and `pageSize`,
  and "Page N" replaces the page numbers. For a table, leave `total` off `DataTable` and render `Pager` below it.

`Pager` renders nothing while there is only one page. A table whose endpoint returns a total passes `total` to
`DataTable` and does not render `Pager` itself.

## Filter bar

- **Instant filtering with no "Search" button**: dropdowns, trees, searchable selects, date/time ranges, and custom controls
  apply immediately on change; text and number inputs carry an inline prefix label (`InputGroupAddon`) and a clear button
  (`×`), debouncing typing by `350ms` and applying immediately on `Enter` or clear (`×`), updating the URL via
  `replace: true`.
- **Collapsed secondary filters + active filter chips**: low-frequency fields may set `secondary: true` to collapse
  behind `"More filters"` (auto-expanded when prefilled from the URL, and showing an active-count badge when collapsed
  with active filters). Whenever one or more filters are active, `FilterBar` renders removable pill chips
  (`Label: Value ×`) plus a Reset button beneath the control row.
- **Filter controls use the component's default size and set no height** (page `actions` passed to `DataTable` too):
  default inputs, dropdowns and buttons already share the same height. Dropdown filters get `"All"` added first by
  `FilterBar` (unless `hideAllOption` is set).
- **Cascading dropdowns compute options from the draft**: pass `options: (draft) => FilterOption[]` to a `select` or
  `treeSelect` field in `FilterBar`; when an upstream filter changes and the current selection is no longer among the
  returned options, `FilterBar` clears it back to "All" automatically (or falls back to the first returned option when
  `hideAllOption: true` is set).
