import type { SupportedLocale } from './locale';

/**
 * Pure conversions and column-layout engine for list pages. The UI half is in components/data-table.tsx; they are
 * separate because frontend unit tests run pure logic only, and mixing them would pull the whole UI dependency chain
 * into the test process.
 */

/**
 * Page size options and default: a **kernel default**; changing it here changes every list page without its own.
 * For a single page that differs, pass `pageSizes` to DataTable instead of changing this.
 *
 * **The maximum pairs with the server's limit cap**: every list request in `admin_api/keel_admin/v1/*.proto` declares
 * `limit` with `lte: 200`, and the two must be equal. A mismatch fails silently: the UI offers the option, the
 * request is rejected by protovalidate with 400, and the user sees only a toast and a pager that does not move.
 * A derived repo that passes a larger `pageSizes` to a page must change that endpoint's `lte` too.
 */
export const PAGE_SIZES = [20, 50, 100, 200] as const;
export const DEFAULT_PAGE_SIZE = 20;

/**
 * Columns without a size render at this width. The fallback is not a licence, see docs/admin/tables.md
 * "Pinned columns and column widths".
 */
export const FALLBACK_COLUMN_WIDTH = 160;

/**
 * A column width as "default + per-language values": language keys come from `SupportedLocale`, derived from the
 * registry, so a typo does not compile; a language without a value falls back to `default` (reasons:
 * docs/admin/tables.md, "Why these rules"). `locale` takes the runtime string (`i18next`'s `i18n.language`) instead of
 * a narrowed type; an unknown language falls back to default along the same path as a missing value, with no separate
 * check.
 */
export const widthFor = (
  widths: { default: number } & Partial<Record<SupportedLocale, number>>,
  locale: string,
): number => widths[locale as SupportedLocale] ?? widths.default;

/**
 * Dragged column widths: language → column id → pixels. **Separate per language**: a dragged width applies only to
 * the language it was dragged in; other languages keep the `widthFor` default (docs/admin/tables.md). Only columns
 * that were dragged and differ from the default are stored; undragged columns follow the default width the page
 * declares.
 */
export type ColumnWidthMemory = Record<string, Record<string, number>>;

export type TableWidthState = {
  storageKey: string | undefined;
  memory: ColumnWidthMemory;
  touched: boolean;
};

export const ACTIONS_COLUMN_ID = 'actions';

export type TableColumnShape = {
  id?: string;
  accessorKey?: unknown;
  size?: number;
  minSize?: number;
  meta?: { fitContent?: boolean };
};

export const columnIdOf = (c: TableColumnShape): string =>
  c.id ?? String(c.accessorKey);

/**
 * Reports whether a column sizes itself from its rendered content rather than using a fixed/draggable width.
 * Enabled automatically for `id: 'actions'` when `size` is omitted (unless `meta.fitContent === false`).
 */
export const isFitContentColumn = (c: TableColumnShape): boolean => {
  if (c.meta?.fitContent !== undefined) return c.meta.fitContent;
  return columnIdOf(c) === ACTIONS_COLUMN_ID && c.size === undefined;
};

type ColumnWidthDef = { id: string; size: number; minSize: number };

const columnWidthStorageKey = (tableKey: string): string =>
  `keel_column_widths:${tableKey}`;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Parses stored JSON width preferences defensively: corrupted or legacy browser storage falls back to empty memory
 * without breaking table rendering.
 */
const parseColumnWidths = (raw: string | null): ColumnWidthMemory => {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!isRecord(data)) return {};
  const memory: ColumnWidthMemory = {};
  for (const [locale, widths] of Object.entries(data)) {
    if (!isRecord(widths)) continue;
    const valid = Object.entries(widths).filter(
      (e): e is [string, number] =>
        typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] > 0,
    );
    if (valid.length > 0) memory[locale] = Object.fromEntries(valid);
  }
  return memory;
};

const columnWidthDefsOf = (
  columns: readonly TableColumnShape[],
): ColumnWidthDef[] =>
  columns
    .filter((c) => !isFitContentColumn(c))
    .map((c) => ({
      id: columnIdOf(c),
      size: c.size ?? FALLBACK_COLUMN_WIDTH,
      minSize: c.minSize ?? 60,
    }));

const restoreColumnWidths = (
  memory: ColumnWidthMemory,
  locale: string,
  columns: readonly ColumnWidthDef[],
): Record<string, number> => {
  const saved = memory[locale] ?? {};
  return Object.fromEntries(
    columns.flatMap((c) => {
      const w = saved[c.id];
      return w === undefined ? [] : [[c.id, Math.max(c.minSize, w)]];
    }),
  );
};

const rememberColumnWidths = (
  memory: ColumnWidthMemory,
  locale: string,
  sizing: Record<string, number>,
  columns: readonly ColumnWidthDef[],
): ColumnWidthMemory => {
  const widths = Object.fromEntries(
    columns.flatMap((c) => {
      const w = sizing[c.id];
      return w === undefined || w === c.size ? [] : [[c.id, w]];
    }),
  );
  const { [locale]: _, ...rest } = memory;
  return Object.keys(widths).length > 0 ? { ...rest, [locale]: widths } : rest;
};

/** Loads initial per-table column width preference state for `tableKey`. */
export function initialTableWidthState(
  tableKey: string | undefined,
  read: (key: string) => string | null,
): TableWidthState {
  const storageKey =
    tableKey === undefined ? undefined : columnWidthStorageKey(tableKey);
  return {
    storageKey,
    memory: storageKey === undefined ? {} : parseColumnWidths(read(storageKey)),
    touched: false,
  };
}

/**
 * Synchronizes width preference state when `tableKey` changes on a mounted table, reloading stored preferences for the
 * new key and clearing `touched` so the previous table's widths never overwrite the new key's storage entry.
 */
export function syncTableWidthKey(
  state: TableWidthState,
  tableKey: string | undefined,
  read: (key: string) => string | null,
): TableWidthState {
  const nextKey =
    tableKey === undefined ? undefined : columnWidthStorageKey(tableKey);
  if (nextKey === state.storageKey) return state;
  return initialTableWidthState(tableKey, read);
}

/** Applies a drag/reset column sizing update for the current `locale`, pruning defaults and deleted columns. */
export function updateTableWidthMemory(
  state: TableWidthState,
  locale: string,
  columns: readonly TableColumnShape[],
  updater: (current: Record<string, number>) => Record<string, number>,
): TableWidthState {
  const defs = columnWidthDefsOf(columns);
  const current = restoreColumnWidths(state.memory, locale, defs);
  const next = updater(current);
  return {
    ...state,
    memory: rememberColumnWidths(state.memory, locale, next, defs),
    touched: true,
  };
}

/**
 * Resolves effective column sizing (remembered per-locale widths overlaid with live fit-content measurements) and
 * responsive column pinning (selection prepended on desktop, released below `768px`) in one pass.
 */
export function resolveTableColumnLayout(input: {
  columns: readonly TableColumnShape[];
  widthMemory: ColumnWidthMemory;
  locale: string;
  measuredWidths: Readonly<Record<string, number>>;
  pinning: { start?: string[]; end?: string[] };
  selectable: boolean;
  selectColumnId: string;
  isMobile: boolean;
}): {
  fitColumnIds: string[];
  effectiveSizing: Record<string, number>;
  effectivePinning: { start: string[]; end: string[] };
} {
  const defs = columnWidthDefsOf(input.columns);
  const effectiveSizing = restoreColumnWidths(
    input.widthMemory,
    input.locale,
    defs,
  );
  const fitColumnIds = input.columns.filter(isFitContentColumn).map(columnIdOf);
  for (const id of fitColumnIds) {
    const w = input.measuredWidths[id];
    if (w !== undefined) effectiveSizing[id] = w;
  }
  const effectivePinning = input.isMobile
    ? { start: [], end: [] }
    : {
        start: input.selectable
          ? [input.selectColumnId, ...(input.pinning.start ?? [])]
          : [...(input.pinning.start ?? [])],
        end: [...(input.pinning.end ?? [])],
      };
  return { fitColumnIds, effectiveSizing, effectivePinning };
}

/**
 * Resolves rendered column widths and innermost pinned start/end columns that should show scroll-edge borders/shadows.
 * Extra viewport space goes to the unpinned columns, or to the pinned ones when there are none; never to fit-content
 * columns, which the browser would stretch if the space were left undistributed.
 */
export function resolveRenderedColumnWidths(
  leafColumns: readonly {
    id: string;
    size: number;
    pinned: false | 'start' | 'end';
    fitContent: boolean;
  }[],
  viewport: number,
  scrollEdge: { start: boolean; end: boolean },
): {
  widths: Record<string, number>;
  startEdgeId: string | undefined;
  endEdgeId: string | undefined;
} {
  const hasUnpinned = leafColumns.some((c) => !c.pinned && !c.fitContent);
  const isFixed = (c: {
    pinned: false | 'start' | 'end';
    fitContent: boolean;
  }) => c.fitContent || (hasUnpinned && c.pinned !== false);
  const total = leafColumns.reduce((sum, c) => sum + c.size, 0);
  const flexible = leafColumns.reduce(
    (sum, c) => (isFixed(c) ? sum : sum + c.size),
    0,
  );
  const extra = flexible > 0 ? Math.max(0, viewport - total) : 0;
  const widths = Object.fromEntries(
    leafColumns.map((c) => [
      c.id,
      isFixed(c) || extra === 0 ? c.size : c.size + (extra * c.size) / flexible,
    ]),
  );
  return {
    widths,
    startEdgeId: scrollEdge.start
      ? leafColumns.findLast((c) => c.pinned === 'start')?.id
      : undefined,
    endEdgeId: scrollEdge.end
      ? leafColumns.find((c) => c.pinned === 'end')?.id
      : undefined,
  };
}

/** Returns true when two column-width maps have the same keys and identical numeric values. */
export const sameColumnWidths = (
  a: Record<string, number>,
  b: Record<string, number>,
): boolean => {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((k) => a[k] === b[k]);
};

/**
 * Reports whether horizontally scrolled content currently sits beneath the start/end pinned edges. Uses a 1px
 * tolerance for fractional DPR/zoom rounding and `Math.abs` so negative RTL `scrollLeft` values work identically.
 */
export const scrollEdges = (
  scrollLeft: number,
  clientWidth: number,
  scrollWidth: number,
): { start: boolean; end: boolean } => {
  const max = scrollWidth - clientWidth;
  if (max <= 1) return { start: false, end: false };
  const offset = Math.abs(scrollLeft);
  return { start: offset > 1, end: offset < max - 1 };
};

/**
 * Page number → offset/limit. **The only conversion**: page numbers start at 1 and offsets at 0; an off-by-one on any
 * page shows up as "page two still shows page one's data", and separate copies are bound to get it wrong.
 */
export const toOffsetParams = (
  page: number,
  pageSize: number,
): { offset: number; limit: number } => ({
  offset: Math.max(0, (Math.max(1, page) - 1) * pageSize),
  limit: pageSize,
});

/**
 * total to number. **The only place**: it is int64 in proto and becomes a string over JSON; converting it with
 * Number() page by page, one missed place means "total is NaN, the pager is blank".
 */
export const toTotal = (total: string | number | undefined | null): number => {
  const n = typeof total === 'string' ? Number(total) : (total ?? 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * Where the next batch of an option set starts: the number of items fetched so far; there is no next batch once
 * `total` is reached or the previous batch was empty. Stopping on an empty batch prevents spinning forever when the
 * server's total does not match the actual rows.
 */
export const nextBatchOffset = (
  pages: readonly { items: readonly unknown[] }[],
  total: number,
): number | undefined => {
  const loaded = pages.reduce((n, p) => n + p.items.length, 0);
  const last = pages.at(-1);
  return last && last.items.length > 0 && loaded < total ? loaded : undefined;
};

/**
 * Intersects checked IDs with the current row IDs. After a successful bulk delete, IDs of deleted rows still in
 * rowSelection disappear from the count and from the bulk bar's parameters through this step, without waiting for the
 * result set ID to change: same page, same filters, just fewer rows. Skipping it breaks as "wrong count, and the next
 * click sends deleted IDs to an all-or-nothing endpoint".
 */
export const intersectSelection = (
  selection: Record<string, boolean>,
  rowIds: readonly string[],
): string[] => {
  const ids = new Set(rowIds);
  return Object.keys(selection).filter((id) => selection[id] && ids.has(id));
};

/** Total items + page size → page count. An empty list counts as 1 page, so the pager never shows "page 1 of 0". */
export const pageCount = (total: number, pageSize: number): number =>
  Math.max(1, Math.ceil(total / Math.max(1, pageSize)));

export const PAGE_WINDOW_SIZE = 5;

/** Window on screens below `sm`, where five page numbers push the next-page button out of the card. */
export const NARROW_PAGE_WINDOW_SIZE = 3;

/**
 * Which page numbers the pager shows. All of them when there are fewer pages than the window; otherwise the current
 * page is centred as far as possible and clamped at both ends: an edge window like `[8,9,10]` is more intuitive than
 * "always centred but out of range".
 *
 * Ellipses are not decided here: they depend only on whether the window touches 1 and pages, which the component
 * sees at a glance; putting them in the return value would mean inventing a "page or ellipsis" union type.
 */
export const pageWindow = (
  page: number,
  pages: number,
  size = PAGE_WINDOW_SIZE,
): number[] => {
  const n = Math.min(size, Math.max(1, pages));
  const start = Math.min(
    Math.max(1, page - Math.floor(n / 2)),
    Math.max(1, pages - n + 1),
  );
  return Array.from({ length: n }, (_, i) => start + i);
};

/**
 * Parses a raw page-jump input into a valid 1-based page clamped to `1..max(1, pages)`.
 * Non-integer or blank input returns `undefined` so the caller can ignore empty/invalid submits.
 */
export const parsePageJump = (
  raw: string,
  pages: number,
): number | undefined => {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return undefined;
  const max = Math.max(1, pages);
  const parsed = Number(trimmed);
  if (parsed <= 1) return 1;
  if (parsed >= max) return max;
  return parsed;
};
