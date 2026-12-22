import {
  type ColumnDef,
  type ColumnPinningState,
  type ColumnSizingState,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  createExpandedRowModel,
  type ExpandedState,
  metaHelper,
  type Row,
  type RowData,
  type RowSelectionState,
  rowExpandingFeature,
  rowSelectionFeature,
  type TableOptions,
  tableFeatures,
  type Updater,
  useTable,
} from '@tanstack/react-table';
import type { TFunction } from 'i18next';
import {
  ChevronsLeftIcon,
  ChevronsRightIcon,
  InboxIcon,
  SearchXIcon,
} from 'lucide-react';
import {
  type Dispatch,
  type FormEvent,
  type ReactNode,
  type SetStateAction,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '@/components/data-region';
import { INDETERMINATE_CHECKBOX } from '@/components/fields';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from '@/components/ui/empty';
import { Input } from '@/components/ui/input';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useIsMobile } from '@/hooks/use-mobile';
import { loadState, type QueryLike, retryFailed } from '@/lib/load-state';
import { readPreference, writePreference } from '@/lib/preference';
import {
  columnIdOf,
  FALLBACK_COLUMN_WIDTH,
  initialTableWidthState,
  intersectSelection,
  isFitContentColumn,
  PAGE_SIZES,
  PAGE_WINDOW_SIZE,
  pageCount,
  pageWindow,
  parsePageJump,
  resolveRenderedColumnWidths,
  resolveTableColumnLayout,
  sameColumnWidths,
  scrollEdges,
  syncTableWidthKey,
  updateTableWidthMemory,
} from '@/lib/table';
import { cn } from '@/lib/utils';
import { shell } from '@/shell';

/**
 * The features the table enables are exactly this list: v9 features must be registered explicitly, and an unregistered
 * feature has neither state nor methods. It is also the statement of what the kernel table does and does not do: no
 * sorting, no column visibility, no pagination feature here (pagination is server-side, no client-side slicing).
 * A derived repo that needs more passes options through or builds its own features, without changing this file.
 *
 * Row selection is registered but **off by default**: without `bulkActions` there is no selection column and no
 * selection state, exactly as before. It is in the kernel because the selected count, clearing the selection and
 * clearing it on page change all touch the same rowSelection state; spread over every derived repo, they would end up
 * with three different behaviours.
 */
export type DataTableColumnMeta = {
  /**
   * Size this column from its rendered header and visible row cells instead of declaring a fixed `size`.
   * Enabled by default for `id: 'actions'` when `size` is omitted (pass `size` or `fitContent: false` to opt out);
   * any other column with short, bounded content can opt in with `meta: { fitContent: true }`.
   * Fit-content columns are not resizable and are excluded from remembered column widths.
   */
  fitContent?: boolean;
};

export const dataTableFeatures = tableFeatures({
  columnPinningFeature,
  columnSizingFeature,
  columnResizingFeature,
  rowExpandingFeature,
  rowSelectionFeature,
  expandedRowModel: createExpandedRowModel(),
  columnMeta: metaHelper<DataTableColumnMeta>(),
});

export type DataTableFeatures = typeof dataTableFeatures;
export type DataTableColumn<T extends RowData> = ColumnDef<
  DataTableFeatures,
  T,
  unknown
>;

/** A stable reference for an empty array: a new one on every render would invalidate every data-dependent model. */
const EMPTY: never[] = [];

/**
 * A pinned column's cell. While stuck, the other columns scroll behind it, so its background must be opaque (`var(--card)`);
 * on row hover and while a row's menu is open, TableRow overlays the whole row with translucent `bg-muted/50`, which opaque
 * pinned columns cover unless matched here. This computes the equivalent opaque mix in sRGB. The 50% matches TableRow
 * in ui/table.tsx; update here if that changes.
 */
const PINNED_HEAD =
  'sticky z-10 bg-[color-mix(in_srgb,var(--muted)_25%,var(--card))]';
const PINNED_CELL =
  'sticky z-10 bg-card in-[tr:hover]:bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))] in-[tr:has([aria-expanded=true])]:bg-[color-mix(in_srgb,var(--muted)_50%,var(--card))]';

/** Inner-edge 1px border + soft shadow shown on the edge pinned column while scrolled content sits beneath it. */
const PINNED_START_EDGE =
  'shadow-[inset_-1px_0_0_var(--border),8px_0_12px_-6px_rgb(0_0_0/0.14)] dark:shadow-[inset_-1px_0_0_var(--border),8px_0_14px_-6px_rgb(0_0_0/0.45)]';
const PINNED_END_EDGE =
  'shadow-[inset_1px_0_0_var(--border),-8px_0_12px_-6px_rgb(0_0_0/0.14)] dark:shadow-[inset_1px_0_0_var(--border),-8px_0_14px_-6px_rgb(0_0_0/0.45)]';

/**
 * The kernel table of admin lists, and also the **standard shell** of a list page: under `contentFullWidth`, a sleek
 * edge-to-edge top toolbar strip sits above an inset `Card` table (`rounded-xl`, `px-3 py-2` cells with continuous
 * `border-r` gridlines, `45px` row rhythm, and `Total N` pagination footer); under narrow layout, the toolbar integrates
 * inside the card top bar.
 *
 * **No refresh button**: react-query's refetch on window focus plus invalidation after create, update and delete
 * already cover the ways data goes stale; a button taking space on every page buys nothing.
 *
 * The shell belongs to the shared component rather than being assembled by each page because the sections are really
 * coupled: the contextual bulk bar, clearing the selection on page change, and table body selection all share the same
 * rowSelection state. Having pages assemble it would expose the table instance upward,
 * far more roundabout than two more slots. The filter **logic** stays with the page: `toolbar` is only a slot, and
 * the shared component does not know what filtering is.
 *
 * **Deliberately not done**: column visibility, density, fullscreen, column reordering by drag, inline editing.
 * Density is decided globally by the appearance preset's `--spacing`, with no second entry point; for the rest see
 * docs/admin/tables.md, "What the shared table parts do and do not do". A derived repo that needs sorting or
 * expanding passes `options` through to useReactTable rather than forking the component.
 */
export type DataTableProps<T extends RowData> = {
  columns: DataTableColumn<T>[];
  /**
   * The table's data: one query's result whose data is the row array (if the endpoint returns `{ items }` or something
   * to turn into a tree, convert it with `select` in `useQuery`). Skeleton, "Failed to load" or data is decided by
   * `lib/load-state.ts`, the same as for data regions and form dialogs: a skeleton when nothing has arrived the first
   * time; data whenever data is at hand (an empty list counts), with no flash back to the skeleton on background
   * refetch; "Failed to load" with a retry when it failed, while the card header (filter bar), bulk bar and footer bar
   * stay (docs/admin/errors.md, "A failed fetch affects only its block"). List pages get it wired by `useList`.
   */
  query: QueryLike & { data?: T[] };
  /**
   * Other data this block waits for: drawn only when all of it has arrived, failed if any part failed (as in
   * `DataRegion`).
   */
  requires?: readonly QueryLike[];
  /**
   * Which columns are pinned is **declared explicitly by the page**; the shared component does not infer it (see the
   * table rules). The selection column is the only exception: with `bulkActions` it pins itself leftmost, no need to
   * list it here.
   */
  pinning: ColumnPinningState;
  /**
   * The card header section. List pages put a `<FilterBar>` here; without `toolbar` or `actions` the section is not
   * rendered, so pages without either start directly with the table, leaving no blank strip.
   */
  toolbar?: ReactNode;
  /** Primary page actions placed on the right of the integrated card top bar (e.g. Export, Create). */
  actions?: ReactNode;
  /**
   * The multi-select bulk action bar. Only with it is there a selection column; rendered contextually between the top
   * bar and the table body only when one or more rows are selected so idle tables stay uncluttered.
   *
   * The arguments are the currently selected row ids (produced by `getRowId`) and a callback that clears the
   * selection.
   */
  bulkActions?: (ids: string[], clearSelection: () => void) => ReactNode;
  /**
   * The result set key (see GLOSSARY.md, "result set"). With it, the selection is cleared whenever the result set
   * changes; without it, only on page change and page size change, as before (tree tables and the like are
   * unaffected). Selected ids are also always intersected with the row ids in the current `data`, so deleted ids left
   * over after a bulk delete disappear from the count and the bulk bar's arguments without waiting for the result set
   * key to change.
   */
  resultSetKey?: string;
  /** Server-side pagination: without total no paginator is rendered (tree tables are not paged). */
  total?: number;
  page?: number;
  pageSize?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  /**
   * Page size options. Defaults to `PAGE_SIZES` (20/50/100/200).
   *
   * **When passing a larger value, change the `lte` of limit in that endpoint's proto too**: the server's maximum must
   * equal the maximum here, or the UI offers a size the request is rejected for with 400 (see lib/table.ts).
   */
  pageSizes?: readonly number[];
  /** Tree rows: with it, rows expand into sub-rows, all expanded by default. */
  getSubRows?: (row: T) => T[] | undefined;
  getRowId?: (row: T) => string;
  /**
   * With it, dragged column widths are stored in the browser and still there next time (a preference, see GLOSSARY.md,
   * "The two kinds of choices a person makes"); without it they last for the session and reset on refresh. **Unique across the
   * whole system**, written "domain.page", such as `sys.users`: two tables with the same value share one set of widths.
   */
  tableKey?: string;
  /** Other options passed through to useReactTable (row selection, sorting, expanding...). */
  options?: Partial<TableOptions<DataTableFeatures, T>>;
  empty?: ReactNode;
  /** Distinguishes filtered-empty state from truly-empty state so a reset CTA can be shown inline. */
  hasActiveFilters?: boolean;
  onResetFilters?: () => void;
};

export function DataTable<T extends RowData>({
  columns,
  query,
  requires = [],
  pinning,
  toolbar,
  actions,
  bulkActions,
  resultSetKey,
  total,
  page = 1,
  pageSize = 20,
  onPageChange,
  onPageSizeChange,
  pageSizes = PAGE_SIZES,
  getSubRows,
  getRowId,
  tableKey,
  options,
  empty,
  hasActiveFilters,
  onResetFilters,
}: DataTableProps<T>) {
  const { t, i18n } = useTranslation();
  const isMobile = useIsMobile();
  const loads = [query, ...requires];
  const state = loadState(loads);
  const data = state === 'ready' ? (query.data ?? EMPTY) : EMPTY;
  // Tree tables expand fully by default: the hierarchy should be seen at a glance; a table opened level by level hides
  // the structure.
  const [expanded, setExpanded] = useState<ExpandedState>(true);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  warnMissingSizes(columns);

  const selectable = bulkActions !== undefined;
  const allColumns = useMemo(() => {
    const base = selectable ? [selectColumn<T>(t), ...columns] : columns;
    return base.map((c) =>
      isFitContentColumn(c)
        ? {
            ...c,
            minSize: c.minSize ?? 0,
            enableResizing: false,
            meta: { ...c.meta, fitContent: true },
          }
        : c,
    );
  }, [selectable, columns, t]);
  // The selection column pins itself leftmost, so the page does not write it into pinning: its position is not the
  // page's choice but the fixed shape "the checkbox is always at the start of the row".

  // Sync column-width memory by (tableKey, locale), resetting touched state whenever tableKey switches.
  const locale = i18n.language;
  const [widthState, setWidthState] = useState(() =>
    initialTableWidthState(tableKey, readPreference),
  );
  const syncedWidthState = syncTableWidthKey(
    widthState,
    tableKey,
    readPreference,
  );
  if (syncedWidthState !== widthState) {
    setWidthState(syncedWidthState);
  }
  const [measuredWidths, setMeasuredWidths] = useState<Record<string, number>>(
    {},
  );
  const {
    fitColumnIds: rawFitColumnIds,
    effectiveSizing,
    effectivePinning,
  } = useMemo(
    () =>
      resolveTableColumnLayout({
        columns: allColumns,
        widthMemory: syncedWidthState.memory,
        locale,
        measuredWidths,
        pinning,
        selectable,
        selectColumnId: SELECT_COLUMN_ID,
        isMobile,
      }),
    [
      allColumns,
      syncedWidthState.memory,
      locale,
      measuredWidths,
      pinning,
      selectable,
      isMobile,
    ],
  );
  const fitColumnKey = rawFitColumnIds.join('\0');
  const fitColumnIds = useMemo(
    () => (fitColumnKey ? fitColumnKey.split('\0') : []),
    [fitColumnKey],
  );
  const setSizing = (updater: Updater<ColumnSizingState>) => {
    setWidthState((prev) =>
      updateTableWidthMemory(prev, locale, allColumns, (current) =>
        typeof updater === 'function' ? updater(current) : updater,
      ),
    );
  };

  const table = useTable<DataTableFeatures, T>({
    features: dataTableFeatures,
    data,
    columns: allColumns,
    getSubRows,
    getRowId,
    state: {
      columnPinning: effectivePinning,
      columnSizing: effectiveSizing,
      expanded,
      rowSelection,
    },
    enableRowSelection: selectable,
    onRowSelectionChange: setRowSelection,
    onColumnSizingChange: setSizing,
    onExpandedChange: setExpanded,
    columnResizeMode: 'onChange',
    enableColumnResizing: true,
    // Resetting the expanded state to "all collapsed" whenever data changes is the default behaviour, which would make
    // "all expanded by default" hold only on first load: one create, update, delete or refresh and the whole tree
    // collapses. Turning it off keeps the initial "all expanded", and rows the user collapsed by hand do not spring
    // back on a refresh.
    autoResetExpanded: false,
    defaultColumn: { size: FALLBACK_COLUMN_WIDTH, minSize: 60 },
    ...options,
  });

  // Canvas width = the sum of column widths. Without it, the pinning written down **silently** fails: no error, no
  // warning, just no sticking. This is the only place in the whole approach with a failure mode, so it lives in the
  // shared component.
  const canvasWidth = table.getTotalSize();
  // No column visibility feature is registered, so there is no getVisible*: all columns are present, getAll* will do.
  const columnCount = table.getAllLeafColumns().length;

  // While dragging, the width changes every frame, so storage is written once on release; each arrow-key press is
  // already a complete adjustment and is written as usual.
  const resizing = table.getAllLeafColumns().some((c) => c.getIsResizing());
  useEffect(() => {
    if (
      syncedWidthState.storageKey === undefined ||
      resizing ||
      !syncedWidthState.touched
    ) {
      return;
    }
    writePreference(
      syncedWidthState.storageKey,
      JSON.stringify(syncedWidthState.memory),
    );
  }, [syncedWidthState, resizing]);

  const { scrollRef, viewport, scrollEdge } = useTableDomMeasurements({
    fitColumnIds,
    setMeasuredWidths,
    measureDeps: [fitColumnIds, state, data, allColumns, expanded, locale],
  });
  const leafColumns = table.getAllLeafColumns();
  const { widths, startEdgeId, endEdgeId } = resolveRenderedColumnWidths(
    leafColumns.map((c) => ({
      id: c.id,
      size: c.getSize(),
      pinned: c.getIsPinned(),
      // The selection column never takes extra width either: a checkbox needs no more than its declared size.
      fitContent:
        c.columnDef.meta?.fitContent === true || c.id === SELECT_COLUMN_ID,
    })),
    viewport,
    scrollEdge,
  );

  // Intersect the selection with the row ids actually rendered on the current page: after a successful bulk delete,
  // ids of deleted rows still in rowSelection disappear from the count and the bulk bar's arguments through this step,
  // without waiting for the result set clearing below to take effect (same page, same filters, only fewer rows).
  const currentRowIds = table.getRowModel().rows.map((r) => r.id);
  const selectedIds = intersectSelection(rowSelection, currentRowIds);
  const clearSelection = () => setRowSelection({});

  // Clear the selection when the result set, page or page size changes: **the selection does not cross pages or result
  // sets**. Safer than clearing only in goToPage/changePageSize: a filter change makes useList's internal paging state
  // set page straight back to 1 without going through those two callbacks, and that case must clear too. Without
  // resultSetKey the signature changes only with page/pageSize, the same behaviour as before callers passed it. Uses
  // the "adjusting state during render" pattern from the React docs: when the signature changes, clear in this render
  // directly instead of waiting for a useEffect on the next one.
  const selectionSignature = `${resultSetKey ?? ''}::${page}::${pageSize}`;
  const [prevSelectionSignature, setPrevSelectionSignature] =
    useState(selectionSignature);
  if (selectionSignature !== prevSelectionSignature) {
    setPrevSelectionSignature(selectionSignature);
    setRowSelection({});
  }

  const cardRef = useRef<HTMLDivElement>(null);
  const prevScrollSignatureRef = useRef(selectionSignature);
  // Bring the table card back to the top only when a new page or result set occurs while its top edge is scrolled
  // above the scroll container.
  useEffect(() => {
    if (prevScrollSignatureRef.current === selectionSignature) return;
    prevScrollSignatureRef.current = selectionSignature;
    scrollTableTopIntoViewIfAbove(cardRef.current);
  }, [selectionSignature]);

  const fullBleed = shell.layout.contentFullWidth;
  const toolbarBar =
    toolbar || actions ? (
      <div
        className={cn(
          'flex flex-col gap-2 border-b px-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between',
          fullBleed ? '-mx-4 min-h-11 bg-background py-1.5' : 'py-2',
        )}
      >
        {toolbar ? (
          <div className="w-full sm:w-auto sm:min-w-0 sm:flex-1">{toolbar}</div>
        ) : null}
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:ml-auto">
            {actions}
          </div>
        ) : null}
      </div>
    ) : null;

  return (
    // Under `contentFullWidth` (the default), toolbar + actions render in a compact full-bleed top strip (`-mx-4
    // border-b px-4`) while the table itself sits 16px inset inside a rounded `Card` with `px-3 py-2` cells, continuous
    // column dividers, and uniform `45px` (`h-11`) row height. Narrow mode keeps the toolbar inside the card header.
    // min-w-0: when this layer is a flex item, the default `min-width: auto` stretches it to the content width and the
    // overflow-x-auto inside does nothing: the table still pushes the whole page into a horizontal scrollbar.
    <div
      className={cn(
        'flex min-w-0 flex-col gap-4',
        fullBleed && toolbarBar && 'first:-mt-4',
      )}
    >
      {fullBleed ? toolbarBar : null}

      <Card ref={cardRef} className="min-w-0 scroll-mt-4 gap-0 py-0">
        {!fullBleed ? toolbarBar : null}

        {bulkActions && selectedIds.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-muted/60 px-4 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-foreground text-xs tabular-nums">
                {t('table.selectedCount', { count: selectedIds.length })}
              </span>
              {bulkActions(selectedIds, clearSelection)}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearSelection}
            >
              {t('table.clearSelection')}
            </Button>
          </div>
        ) : null}

        <div className="relative">
          {state === 'ready' && query.fetchStatus === 'fetching' ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-primary/10"
            >
              <div className="h-full w-1/3 animate-[keel-progress-slide_1.1s_ease-in-out_infinite] bg-primary motion-reduce:w-full motion-reduce:animate-pulse" />
            </div>
          ) : null}
          {/* The table grows vertically with its rows so the page has a single vertical scrollbar. Horizontal scrolling
              lives on ui/table.tsx's own [data-slot="table-container"] (overflow-x-auto), which takes no className;
              this wrapper only raises its scrollbar contrast without editing the CLI-generated file. */}
          <div
            ref={scrollRef}
            className="min-w-0 *:data-[slot=table-container]:[scrollbar-color:color-mix(in_oklab,var(--muted-foreground)_45%,transparent)_transparent]"
          >
            {/* When the column widths sum to less than the container, the table fills it; otherwise a white strip
                remains on the right, and the actions column pinned at the end stops left of it, looking "not pinned".
                resolveRenderedColumnWidths decides which columns take the extra width; `minWidth: 100%` covers only the
                moment before the container width is measured. When filled there is no horizontal scroll anyway, so
                pinning not taking effect does no harm. */}
            <Table
              aria-busy={
                (state === 'ready' && query.fetchStatus === 'fetching') ||
                undefined
              }
              style={{
                width: canvasWidth,
                minWidth: '100%',
                tableLayout: 'fixed',
              }}
            >
              <TableHeader>
                {table.getHeaderGroups().map((group) => (
                  <TableRow
                    key={group.id}
                    className="bg-muted/25 hover:bg-muted/25"
                  >
                    {group.headers.map((header, i) => {
                      const isLast = i === group.headers.length - 1;
                      const fit =
                        header.column.columnDef.meta?.fitContent === true;
                      return (
                        <TableHead
                          key={header.id}
                          style={{
                            width: widths[header.column.id] ?? header.getSize(),
                            ...pinnedStyle(header.column.getIsPinned(), {
                              start: header.column.getStart('start'),
                              end: header.column.getAfter('end'),
                            }),
                          }}
                          // Headers use the secondary text color: the hierarchy against the data comes from color, the
                          // weight stays the component's default medium, so headers in narrow columns stay easy to read (as
                          // in the reference shadcn admin).
                          className={cn(
                            'relative border-r border-border/60 px-3 first:ps-4 last:pe-4 font-medium text-muted-foreground text-xs last:border-r-0',
                            header.column.getIsPinned() && PINNED_HEAD,
                            header.column.id === startEdgeId &&
                              PINNED_START_EDGE,
                            header.column.id === endEdgeId && PINNED_END_EDGE,
                          )}
                        >
                          {/* A text header longer than its column (a narrow default, or a column dragged narrow) is cut
                              with an ellipsis instead of running into the next column, the full text in the hover title. A
                              header that is a control (the select-all checkbox) or a fit-content column is left unclipped
                              so focus rings are not cut and intrinsic width can be measured. */}
                          {header.isPlaceholder ? null : fit ? (
                            <span
                              data-fit-content={header.column.id}
                              className="inline-flex w-max items-center"
                            >
                              <table.FlexRender header={header} />
                            </span>
                          ) : typeof header.column.columnDef.header ===
                            'string' ? (
                            <span
                              className="block truncate"
                              title={header.column.columnDef.header}
                            >
                              <table.FlexRender header={header} />
                            </span>
                          ) : (
                            <table.FlexRender header={header} />
                          )}
                          {/* Continuous vertical column dividers come from border-r; only resizable non-last columns add
                              an interactive handle on top. */}
                          {isLast || fit ? null : (
                            <ResizeHandle
                              label={
                                typeof header.column.columnDef.header ===
                                'string'
                                  ? t('table.resizeColumnNamed', {
                                      name: header.column.columnDef.header,
                                    })
                                  : t('table.resizeColumn')
                              }
                              width={header.getSize()}
                              min={header.column.columnDef.minSize ?? 60}
                              onPointerDown={header.getResizeHandler()}
                              onStep={(delta) =>
                                setSizing((prev) => ({
                                  ...prev,
                                  [header.column.id]: Math.max(
                                    header.column.columnDef.minSize ?? 60,
                                    header.getSize() + delta,
                                  ),
                                }))
                              }
                              onReset={() =>
                                setSizing(
                                  ({ [header.column.id]: _, ...rest }) => rest,
                                )
                              }
                            />
                          )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody
                className={cn(
                  state === 'ready' &&
                    query.fetchStatus === 'fetching' &&
                    'opacity-65 transition-opacity duration-150',
                )}
              >
                {state === 'failed' ? (
                  <TableRow>
                    {/* When the table is wider than the container, a cell spanning all columns centres its content in the
                        middle of the whole table, scrolled out of view. Pinned to the left edge with the measured container
                        width, the content lands in the visible part. */}
                    <TableCell colSpan={columnCount} className="p-0">
                      <div
                        className="sticky left-0"
                        style={viewport ? { width: viewport } : undefined}
                      >
                        <LoadFailed onRetry={() => retryFailed(loads)} />
                      </div>
                    </TableCell>
                  </TableRow>
                ) : state === 'loading' ? (
                  <SkeletonRows columns={columnCount} pageSize={pageSize} />
                ) : table.getRowModel().rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columnCount} className="p-0">
                      <div
                        className="sticky left-0 flex min-h-32 items-center justify-center py-8 text-muted-foreground"
                        style={viewport ? { width: viewport } : undefined}
                      >
                        {empty ??
                          (hasActiveFilters ? (
                            <Empty className="min-h-32 gap-2.5 border-0 p-0 py-8">
                              <EmptyHeader className="gap-1.5">
                                <EmptyMedia variant="icon" className="mb-0">
                                  <SearchXIcon />
                                </EmptyMedia>
                                <EmptyDescription>
                                  {t('table.emptyFiltered')}
                                </EmptyDescription>
                              </EmptyHeader>
                              {onResetFilters ? (
                                <EmptyContent>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={onResetFilters}
                                  >
                                    {t('table.resetFilters')}
                                  </Button>
                                </EmptyContent>
                              ) : null}
                            </Empty>
                          ) : (
                            <Empty className="min-h-32 gap-2.5 border-0 p-0 py-8">
                              <EmptyHeader className="gap-1.5">
                                <EmptyMedia variant="icon" className="mb-0">
                                  <InboxIcon />
                                </EmptyMedia>
                                <EmptyDescription>
                                  {t('table.empty')}
                                </EmptyDescription>
                              </EmptyHeader>
                            </Empty>
                          ))}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  table
                    .getRowModel()
                    .rows.map((row) => (
                      <DataRow
                        key={row.id}
                        row={row}
                        table={table}
                        widths={widths}
                        startEdgeId={startEdgeId}
                        endEdgeId={endEdgeId}
                      />
                    ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {total === undefined ? null : (
          <TableFooterBar
            total={total}
            page={page}
            pageSize={pageSize}
            pageSizes={pageSizes}
            onPageChange={(next) => onPageChange?.(next)}
            onPageSizeChange={(next) => onPageSizeChange?.(next)}
          />
        )}
      </Card>
    </div>
  );
}

/** The fixed id of the selection column. Pages need not know it, unless to avoid the name in columns. */
const SELECT_COLUMN_ID = '__select';

/**
 * Selection column: a column of checkboxes with a fixed width and no column width handle (it has no content length).
 *
 * Select-all in the header **covers only the current page**: selection does not cross pages, and "select all" can
 * only select what is in view anyway. Uses getIsAllRowsSelected rather than getIsAllPageRowsSelected: with no
 * pagination feature registered, the table's "all rows" are the one page the server gave.
 */
function selectColumn<T extends RowData>(
  t: TFunction<'sys'>,
): DataTableColumn<T> {
  return {
    id: SELECT_COLUMN_ID,
    size: 44,
    minSize: 44,
    header: ({ table }) => (
      <Checkbox
        checked={table.getIsAllRowsSelected()}
        // Base UI's indeterminate state is a separate prop, not a third value of checked; it becomes
        // aria-checked="mixed", so a screen reader can announce "partially selected".
        // "Partially selected" counts the rows in view, not getIsSomeRowsSelected: that only checks whether
        // rowSelection has keys, and ids of deleted rows stay in it after a bulk delete, so with the list deleted empty
        // the header would still be indeterminate (the footer count uses intersectSelection for the same reason).
        indeterminate={
          table.getRowModel().rows.some((r) => r.getIsSelected()) &&
          !table.getIsAllRowsSelected()
        }
        // The indeterminate **look** must be supplied here: the generated Checkbox renders the same check mark in every
        // state, so "2 of 3 selected" looks exactly like "all selected". Hide the check and draw a dash: aria-checked
        // already states the meaning, this adds the visible half. The style is at the call site rather than in
        // ui/checkbox.tsx: that file is CLI-generated, and the next --overwrite would lose the change.
        className={INDETERMINATE_CHECKBOX}
        onCheckedChange={(v) => table.toggleAllRowsSelected(!!v)}
        aria-label={t('table.selectAll')}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(v) => row.toggleSelected(!!v)}
        aria-label={t('table.selectRow')}
      />
    ),
  };
}

function DataRow<T extends RowData>({
  row,
  table,
  widths,
  startEdgeId,
  endEdgeId,
}: {
  row: Row<DataTableFeatures, T>;
  table: ReturnType<typeof useTable<DataTableFeatures, T>>;
  widths: Record<string, number>;
  startEdgeId?: string;
  endEdgeId?: string;
}) {
  return (
    <TableRow className="h-11">
      {row.getAllCells().map((cell) => {
        const fit = cell.column.columnDef.meta?.fitContent === true;
        return (
          <TableCell
            key={cell.id}
            style={{
              width: widths[cell.column.id],
              ...pinnedStyle(cell.column.getIsPinned(), {
                start: cell.column.getStart('start'),
                end: cell.column.getAfter('end'),
              }),
            }}
            className={cn(
              'border-r border-border/60 px-3 py-2 first:ps-4 last:pe-4 last:border-r-0',
              !fit && 'truncate',
              cell.column.getIsPinned() && PINNED_CELL,
              cell.column.id === startEdgeId && PINNED_START_EDGE,
              cell.column.id === endEdgeId && PINNED_END_EDGE,
            )}
          >
            {fit ? (
              <div
                data-fit-content={cell.column.id}
                className="inline-flex w-max items-center"
              >
                <table.FlexRender cell={cell} />
              </div>
            ) : (
              <table.FlexRender cell={cell} />
            )}
          </TableCell>
        );
      })}
    </TableRow>
  );
}

// v9 pinning positions are **logical** directions (start/end, following the writing direction), so offsets are
// written as inset-inline-* too: no second flip under RTL.
const pinnedStyle = (
  pinned: false | 'start' | 'end',
  offset: { start: number; end: number },
): React.CSSProperties =>
  pinned === 'start'
    ? { insetInlineStart: offset.start }
    : pinned === 'end'
      ? { insetInlineEnd: offset.end }
      : {};

/**
 * Column width handle. **Both pointer and keyboard must work**: these rules have no automatic column widths and leave
 * dragging to the user, so a pointer-only handle takes this ability away from keyboard users. Arrow keys adjust by
 * 8px, Shift speeds it up to 32px. Double-click or keyboard `Enter` / `0` restores the column's default width in the
 * current language (docs/admin/tables.md, "Why these rules").
 *
 * A native `<button>` is an exception to "prefer shadcn controls": shadcn has no column width handle, and its Button's
 * built-in size and background are exactly what an 8px-wide transparent hit area does not want.
 */
function ResizeHandle({
  label,
  width,
  min,
  onPointerDown,
  onStep,
  onReset,
}: {
  label: string;
  width: number;
  min: number;
  onPointerDown: (e: React.PointerEvent | React.MouseEvent) => void;
  onStep: (delta: number) => void;
  onReset: () => void;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: handle takes focus and keys, <hr> cannot (docs/admin/tables.md)
    <button
      type="button"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      // Report the current column width: only then does a screen reader have something to announce while arrow keys
      // adjust it; otherwise it is adjusting blind.
      aria-valuenow={width}
      aria-valuemin={min}
      // The hit area is twice the visual line's width: a 1px line is nearly impossible to hit with a mouse. The hit
      // area lies entirely within this column and does not cross the column boundary: when the right neighbour is a
      // pinned column it is a sticky stacking context and would cover the half reaching into it (no dragging, no
      // double-click); when this column is itself pinned, it cannot escape its own stacking context either.
      className="group/resize absolute right-0 top-0 h-full w-2 cursor-col-resize touch-none select-none border-transparent focus-visible:outline-2 focus-visible:outline-ring"
      onPointerDown={onPointerDown}
      onMouseDown={onPointerDown}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 32 : 8;
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          onStep(-step);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          onStep(step);
        } else if (e.key === 'Enter' || e.key === '0') {
          e.preventDefault();
          onReset();
        }
      }}
    >
      <span className="pointer-events-none absolute inset-y-0 right-0 w-0.5 bg-transparent transition-colors group-hover/resize:bg-primary/40 group-focus-visible/resize:bg-primary" />
    </button>
  );
}

function SkeletonRows({
  columns,
  pageSize,
}: {
  columns: number;
  pageSize: number;
}) {
  const rows = Math.min(pageSize, 8);
  return (
    <>
      {Array.from({ length: rows }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: skeleton rows have no identity, the index is all there is
        <TableRow key={i} className="h-11">
          {Array.from({ length: columns }, (_, j) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: as above
            <TableCell key={j} className="px-3 py-2 first:ps-4 last:pe-4">
              <Skeleton className="h-4 w-full" />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

/**
 * Footer bar: total record count (`Total N`) on the left, page size selector and pagination on the right. Active
 * selection counts and batch buttons belong to the contextual bulk bar above the table body instead of the footer.
 *
 * "N in total" exists only with server-side paging and is not in the reference implementation; it stays, because the
 * first thing someone paging wants to know is the total. Conversely "Page 1/5" was removed: the highlighted item in the
 * paginator is the current page, and the last number is the page count, so writing it again says the same thing twice.
 */
function TableFooterBar({
  total,
  page,
  pageSize,
  pageSizes,
  onPageChange,
  onPageSizeChange,
}: {
  total: number;
  page: number;
  pageSize: number;
  pageSizes: readonly number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const { t } = useTranslation();
  const pages = pageCount(total, pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs">
      <span className="text-muted-foreground tabular-nums">
        {t('table.total', { count: total })}
      </span>
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Select
          value={String(pageSize)}
          onValueChange={(v) => onPageSizeChange(Number(v))}
          items={Object.fromEntries(
            pageSizes.map((n) => [String(n), t('table.perPage', { count: n })]),
          )}
        >
          <SelectTrigger
            size="sm"
            className="w-28"
            aria-label={t('table.pageSize')}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {pageSizes.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {t('table.perPage', { count: n })}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        {pages > 1 ? (
          <Pager page={page} pages={pages} onPageChange={onPageChange} />
        ) : null}
        {pages > PAGE_WINDOW_SIZE ? (
          <PageJump page={page} pages={pages} onPageChange={onPageChange} />
        ) : null}
      </div>
    </div>
  );
}

/**
 * Paginator. Page state lives in `useList` (not the URL search), so the `href="#"` here only gives shadcn's
 * Pagination the `<a>` it wants; every click calls preventDefault and invokes `onPageChange`.
 *
 * The first-page and last-page buttons hide on narrow screens: a row of seven or eight controls does not fit on a small
 * screen, and what they save is "a few more clicks", not "unreachable".
 */
function Pager({
  page,
  pages,
  onPageChange,
}: {
  page: number;
  pages: number;
  onPageChange: (page: number) => void;
}) {
  const { t } = useTranslation();
  const current = Math.min(Math.max(1, page), pages);
  const win = pageWindow(current, pages);
  // pageWindow guarantees non-empty, but noUncheckedIndexedAccess does not accept the guarantee.
  const firstShown = win[0] ?? 1;
  const lastShown = win[win.length - 1] ?? pages;
  const canPrev = current > 1;
  const canNext = current < pages;
  const stop = (e: React.MouseEvent) => e.preventDefault();
  const disabled = 'pointer-events-none opacity-50';

  return (
    <Pagination className="mx-0 w-auto justify-end">
      <PaginationContent className="gap-1">
        <PaginationItem className="hidden lg:block">
          <PaginationLink
            href="#"
            aria-label={t('table.firstPage')}
            aria-disabled={!canPrev}
            tabIndex={canPrev ? undefined : -1}
            className={cn(!canPrev && disabled)}
            onClick={(e) => {
              stop(e);
              if (canPrev) onPageChange(1);
            }}
          >
            <ChevronsLeftIcon />
          </PaginationLink>
        </PaginationItem>
        <PaginationItem>
          <PaginationPrevious
            href="#"
            text={t('table.prev')}
            aria-label={t('table.prevPage')}
            aria-disabled={!canPrev}
            tabIndex={canPrev ? undefined : -1}
            className={cn(!canPrev && disabled)}
            onClick={(e) => {
              stop(e);
              if (canPrev) onPageChange(current - 1);
            }}
          />
        </PaginationItem>
        {firstShown > 1 ? (
          <PaginationItem>
            <PaginationEllipsis />
          </PaginationItem>
        ) : null}
        {win.map((n) => (
          <PaginationItem key={n}>
            <PaginationLink
              href="#"
              isActive={n === current}
              onClick={(e) => {
                stop(e);
                onPageChange(n);
              }}
            >
              {n}
            </PaginationLink>
          </PaginationItem>
        ))}
        {lastShown < pages ? (
          <PaginationItem>
            <PaginationEllipsis />
          </PaginationItem>
        ) : null}
        <PaginationItem>
          <PaginationNext
            href="#"
            text={t('table.next')}
            aria-label={t('table.nextPage')}
            aria-disabled={!canNext}
            tabIndex={canNext ? undefined : -1}
            className={cn(!canNext && disabled)}
            onClick={(e) => {
              stop(e);
              if (canNext) onPageChange(current + 1);
            }}
          />
        </PaginationItem>
        <PaginationItem className="hidden lg:block">
          <PaginationLink
            href="#"
            aria-label={t('table.lastPage')}
            aria-disabled={!canNext}
            tabIndex={canNext ? undefined : -1}
            className={cn(!canNext && disabled)}
            onClick={(e) => {
              stop(e);
              if (canNext) onPageChange(pages);
            }}
          >
            <ChevronsRightIcon />
          </PaginationLink>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

/**
 * Direct page-jump input rendered alongside `Pager` when total pages exceed the 5-page window. Pressing Enter submits
 * the parsed page clamped to `1..pages`; unsubmitted drafts clear on blur, Escape, or page change.
 */
function PageJump({
  page,
  pages,
  onPageChange,
}: {
  page: number;
  pages: number;
  onPageChange: (page: number) => void;
}) {
  const { t } = useTranslation();
  const current = Math.min(Math.max(1, page), pages);
  const [draft, setDraft] = useState('');
  const [seenPage, setSeenPage] = useState(current);
  if (current !== seenPage) {
    setSeenPage(current);
    setDraft('');
  }
  const inputRef = useRef<HTMLInputElement>(null);
  const [prefix = '', suffix = ''] = t('table.jumpTo', { input: '\0' })
    .split('\0')
    .map((s) => s.trim());

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const target = parsePageJump(draft, pages);
    setDraft('');
    inputRef.current?.blur();
    if (target !== undefined && target !== current) onPageChange(target);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="hidden items-center gap-1.5 text-muted-foreground sm:flex"
    >
      {prefix ? <span className="whitespace-nowrap">{prefix}</span> : null}
      <Input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        value={draft}
        placeholder={String(current)}
        aria-label={t('table.jumpToPage')}
        className="h-8 w-14 px-2 text-center tabular-nums"
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setDraft('');
            inputRef.current?.blur();
          }
        }}
        onBlur={() => setDraft('')}
      />
      {suffix ? <span className="whitespace-nowrap">{suffix}</span> : null}
    </form>
  );
}

/**
 * Names columns missing size in development mode. This is exactly the warning the underlying library lacks: without a
 * width, pinning silently fails and columns collapse to 0 under the fixed layout. The fallback width keeps the page
 * from
 * collapsing, **but the fallback is not permission**: a table relying on it has random column widths.
 */
function warnMissingSizes<T extends RowData>(
  columns: DataTableColumn<T>[],
): void {
  if (!import.meta.env.DEV) return;
  const missing = columns
    .filter((c) => !isFitContentColumn(c) && c.size === undefined)
    .map(columnIdOf);
  if (missing.length > 0) {
    console.warn(
      `DataTable: these columns have no size and render with the ${FALLBACK_COLUMN_WIDTH}px fallback: ${missing.join(', ')}`,
    );
  }
}

/**
 * Measures the widest rendered header/cell content plus its cell padding and borders for every fit-content column.
 * Returns `undefined` while the container has zero width (e.g. hidden inside a tab) so measured widths are kept.
 */
function measureFitColumnWidths(
  root: HTMLElement,
  fitIds: readonly string[],
): Record<string, number> | undefined {
  if (root.clientWidth === 0) return undefined;
  const fitSet = new Set(fitIds);
  const headChrome: Record<string, number> = {};
  const bodyChrome: Record<string, number> = {};
  const next: Record<string, number> = {};
  for (const node of root.querySelectorAll<HTMLElement>('[data-fit-content]')) {
    const id = node.getAttribute('data-fit-content');
    if (!id || !fitSet.has(id)) continue;
    const cell = node.parentElement;
    if (!cell) continue;
    const bucket = cell.tagName === 'TH' ? headChrome : bodyChrome;
    let chrome = bucket[id];
    if (chrome === undefined) {
      const cs = getComputedStyle(cell);
      chrome =
        parseFloat(cs.paddingLeft) +
        parseFloat(cs.paddingRight) +
        parseFloat(cs.borderLeftWidth) +
        parseFloat(cs.borderRightWidth);
      bucket[id] = chrome;
    }
    const total = Math.ceil(node.getBoundingClientRect().width + chrome);
    if (total > 0) next[id] = Math.max(next[id] ?? 0, total);
  }
  return next;
}

function applyMeasuredFitWidths(
  root: HTMLElement | null,
  fitIds: readonly string[],
  setMeasuredWidths: Dispatch<SetStateAction<Record<string, number>>>,
): void {
  if (!root) return;
  const next = measureFitColumnWidths(root, fitIds);
  if (!next) return;
  setMeasuredWidths((prev) => (sameColumnWidths(prev, next) ? prev : next));
}

/** Scrolls the table card's top edge into view only when it has scrolled above its nearest vertical scroll ancestor. */
function scrollTableTopIntoViewIfAbove(el: HTMLElement | null): void {
  if (!el) return;
  let ancestor: HTMLElement | null = el.parentElement;
  while (ancestor) {
    const overflowY = getComputedStyle(ancestor).overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll') break;
    ancestor = ancestor.parentElement;
  }
  const topEdge = ancestor ? ancestor.getBoundingClientRect().top : 0;
  if (el.getBoundingClientRect().top < topEdge) {
    el.scrollIntoView({ block: 'start', inline: 'nearest' });
  }
}

/** Observes viewport width, horizontal scroll edges, font load, and content changes affecting fit-content columns. */
function useTableDomMeasurements({
  fitColumnIds,
  setMeasuredWidths,
  measureDeps,
}: {
  fitColumnIds: readonly string[];
  setMeasuredWidths: Dispatch<SetStateAction<Record<string, number>>>;
  measureDeps: readonly unknown[];
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const fitColumnIdsRef = useRef(fitColumnIds);
  fitColumnIdsRef.current = fitColumnIds;
  const [viewport, setViewport] = useState(0);
  const [scrollEdge, setScrollEdge] = useState({ start: false, end: false });

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const scroller =
      el.querySelector<HTMLElement>('[data-slot="table-container"]') ?? el;
    const tableEl = el.querySelector('table');
    const thead = el.querySelector('thead');
    let rafId = 0;
    let wasVisible = el.clientWidth > 0;
    let lastHeaderHeight = thead?.offsetHeight ?? 0;

    const updateScroll = () => {
      const next = scrollEdges(
        scroller.scrollLeft,
        scroller.clientWidth,
        scroller.scrollWidth,
      );
      setScrollEdge((prev) =>
        prev.start === next.start && prev.end === next.end ? prev : next,
      );
    };
    const updateLayout = () => {
      // Measure the inner table scroll container directly.
      setViewport(scroller.clientWidth);
      updateScroll();
      const ids = fitColumnIdsRef.current;
      if (ids.length > 0) {
        const visible = el.clientWidth > 0;
        const headerHeight = thead?.offsetHeight ?? 0;
        const becameVisible = !wasVisible && visible;
        const densityChanged = visible && headerHeight !== lastHeaderHeight;
        wasVisible = visible;
        lastHeaderHeight = headerHeight;
        if (becameVisible || densityChanged) {
          applyMeasuredFitWidths(el, ids, setMeasuredWidths);
        }
      }
    };
    const onScroll = () => {
      if (rafId !== 0) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        updateScroll();
      });
    };
    updateLayout();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    const observer = new ResizeObserver(updateLayout);
    for (const node of new Set([el, scroller, tableEl, thead])) {
      if (node) observer.observe(node);
    }
    let cancelled = false;
    if (document.fonts && document.fonts.status !== 'loaded') {
      document.fonts.ready.then(() => {
        const ids = fitColumnIdsRef.current;
        if (!cancelled && ids.length > 0) {
          applyMeasuredFitWidths(el, ids, setMeasuredWidths);
        }
      });
    }
    return () => {
      cancelled = true;
      if (rafId !== 0) cancelAnimationFrame(rafId);
      scroller.removeEventListener('scroll', onScroll);
      observer.disconnect();
    };
  }, [setMeasuredWidths]);

  // Measure fit-content columns synchronously before paint only when content-affecting inputs change, avoiding DOM
  // reads on checkbox selection, modal opens, window resize, horizontal scroll, or the post-measurement re-render.
  const lastMeasureDeps = useRef<readonly unknown[] | undefined>(undefined);
  useLayoutEffect(() => {
    const prev = lastMeasureDeps.current;
    if (prev && measureDeps.every((d, i) => Object.is(d, prev[i]))) return;
    lastMeasureDeps.current = measureDeps;
    if (fitColumnIds.length === 0) {
      setMeasuredWidths((p) => (Object.keys(p).length === 0 ? p : {}));
      return;
    }
    applyMeasuredFitWidths(scrollRef.current, fitColumnIds, setMeasuredWidths);
  });

  return { scrollRef, viewport, scrollEdge };
}
