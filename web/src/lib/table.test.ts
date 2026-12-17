import { describe, expect, it } from 'vitest';
import {
  ACTIONS_COLUMN_ID,
  columnIdOf,
  FALLBACK_COLUMN_WIDTH,
  initialTableWidthState,
  isFitContentColumn,
  nextBatchOffset,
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
  toOffsetParams,
  toTotal,
  updateTableWidthMemory,
  widthFor,
} from './table';

describe('resolveRenderedColumnWidths', () => {
  const leafCols = [
    { id: '__select', size: 40, pinned: 'start' as const, fitContent: true },
    { id: 'id', size: 80, pinned: 'start' as const, fitContent: false },
    { id: 'name', size: 100, pinned: false as const, fitContent: false },
    { id: 'time', size: 300, pinned: false as const, fitContent: false },
    { id: 'actions', size: 120, pinned: 'end' as const, fitContent: true },
  ];

  it('gives extra viewport width proportionally to flexible columns only while keeping fixed columns intact', () => {
    const { widths } = resolveRenderedColumnWidths(leafCols, 1040, {
      start: false,
      end: false,
    });
    expect(widths).toEqual({
      __select: 40,
      id: 80,
      name: 200,
      time: 600,
      actions: 120,
    });
  });

  it('gives extra width to pinned columns, not fit-content ones, when no other column can take it', () => {
    const { widths } = resolveRenderedColumnWidths(
      leafCols.filter((c) => c.pinned !== false),
      400,
      { start: false, end: false },
    );
    expect(widths).toEqual({ __select: 40, id: 240, actions: 120 });
  });

  it('keeps declared widths when container is narrower and selects innermost pinned scroll-edge columns', () => {
    const res = resolveRenderedColumnWidths(leafCols, 400, {
      start: true,
      end: true,
    });
    expect(res.widths).toEqual({
      __select: 40,
      id: 80,
      name: 100,
      time: 300,
      actions: 120,
    });
    expect(res.startEdgeId).toBe('id');
    expect(res.endEdgeId).toBe('actions');

    const noEdges = resolveRenderedColumnWidths(leafCols, 400, {
      start: false,
      end: false,
    });
    expect(noEdges.startEdgeId).toBeUndefined();
    expect(noEdges.endEdgeId).toBeUndefined();
  });
});

describe('toOffsetParams', () => {
  it('page numbers start at 1, offsets at 0', () => {
    expect(toOffsetParams(1, 20)).toEqual({ offset: 0, limit: 20 });
    expect(toOffsetParams(2, 20)).toEqual({ offset: 20, limit: 20 });
    expect(toOffsetParams(3, 50)).toEqual({ offset: 100, limit: 50 });
  });

  it('a page number below 1 counts as the first page, never sending a negative offset', () => {
    expect(toOffsetParams(0, 20)).toEqual({ offset: 0, limit: 20 });
    expect(toOffsetParams(-5, 20)).toEqual({ offset: 0, limit: 20 });
  });
});

describe('toTotal', () => {
  it('int64 is a string over JSON', () => {
    expect(toTotal('42')).toBe(42);
    expect(toTotal(42)).toBe(42);
  });

  it('absent and invalid values become 0, so NaN never reaches the pager', () => {
    expect(toTotal(undefined)).toBe(0);
    expect(toTotal(null)).toBe(0);
    expect(toTotal('')).toBe(0);
    expect(toTotal('abc')).toBe(0);
    expect(toTotal('-1')).toBe(0);
  });
});

describe('pageCount', () => {
  it('rounds up', () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(1, 20)).toBe(1);
    expect(pageCount(20, 20)).toBe(1);
    expect(pageCount(21, 20)).toBe(2);
  });
});

describe('pageWindow', () => {
  it('gives all pages when there are fewer than the window', () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(2, 1)).toEqual([1]);
  });

  it('centres the current page', () => {
    expect(pageWindow(7, 10)).toEqual([5, 6, 7, 8, 9]);
  });

  it('clamps at both ends, never out of range', () => {
    expect(pageWindow(1, 10)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(10, 10)).toEqual([6, 7, 8, 9, 10]);
  });

  it('gives a valid window even when the current page is out of range', () => {
    expect(pageWindow(99, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageWindow(0, 5)).toEqual([1, 2, 3, 4, 5]);
  });

  it('an empty list counts as one page, not an empty array', () => {
    // pageCount guarantees pages >= 1, but the window itself must not break on 0 either.
    expect(pageWindow(1, 0)).toEqual([1]);
  });

  it('uses PAGE_WINDOW_SIZE by default', () => {
    expect(pageWindow(5, 12)).toHaveLength(PAGE_WINDOW_SIZE);
  });
});

describe('parsePageJump', () => {
  it('accepts valid in-range integer input', () => {
    expect(parsePageJump('4', 10)).toBe(4);
    expect(parsePageJump(' 4 ', 10)).toBe(4);
  });

  it('clamps out-of-range integers to 1..pages', () => {
    expect(parsePageJump('0', 10)).toBe(1);
    expect(parsePageJump('99', 10)).toBe(10);
    expect(parsePageJump('999999999999999999999', 10)).toBe(10);
  });

  it('returns undefined for blank, non-digit, negative, or decimal input', () => {
    expect(parsePageJump('', 10)).toBeUndefined();
    expect(parsePageJump('   ', 10)).toBeUndefined();
    expect(parsePageJump('abc', 10)).toBeUndefined();
    expect(parsePageJump('-2', 10)).toBeUndefined();
    expect(parsePageJump('2.5', 10)).toBeUndefined();
  });
});

describe('PAGE_SIZES', () => {
  // The contract with the server: every list request in proto declares limit with lte: 200. An option above it
  // can be picked in the UI but the request is rejected with 400, a silent failure; change both sides together.
  it('the largest option equals the server limit cap of 200', () => {
    expect(Math.max(...PAGE_SIZES)).toBe(200);
  });
});

describe('widthFor (column width per language)', () => {
  const widths = { default: 258, 'zh-CN': 168 };

  it('uses the value of the current language when it is declared', () => {
    expect(widthFor(widths, 'zh-CN')).toBe(168);
  });

  it('falls back to the default when the language is not declared', () => {
    expect(widthFor(widths, 'ja-JP')).toBe(258);
    expect(widthFor({ default: 90 }, 'zh-CN')).toBe(90);
  });
});

describe('nextBatchOffset (next batch of an option set)', () => {
  const page = (n: number) => ({ items: Array.from({ length: n }) });

  it('continues from the fetched count until total is reached', () => {
    expect(nextBatchOffset([page(50)], 120)).toBe(50);
    expect(nextBatchOffset([page(50), page(50)], 120)).toBe(100);
  });

  it('stops when total is reached or the previous batch was empty', () => {
    expect(
      nextBatchOffset([page(50), page(50), page(20)], 120),
    ).toBeUndefined();
    expect(nextBatchOffset([page(50), page(0)], 120)).toBeUndefined();
  });
});

describe('table column-width memory & layout resolution', () => {
  const cols = [
    { id: 'id', size: 80, minSize: 60 },
    { id: 'name', size: 160, minSize: 60 },
    { accessorKey: 'note' },
    { id: ACTIONS_COLUMN_ID },
    { id: 'status', size: 100, meta: { fitContent: true } },
    { id: 'customActions', size: 120, minSize: 100 },
  ];

  it('treats unrecognized or malformed storage as empty memory', () => {
    const samples: (string | null)[] = [
      null,
      'not json',
      '[1,2]',
      '{"en-US":{"name":200,"id":"x","bad":-1},"zh-CN":3,"ja-JP":{}}',
    ];
    for (const raw of samples) {
      const state = initialTableWidthState('sys.users', () => raw);
      expect(state.storageKey).toBe('keel_column_widths:sys.users');
      expect(state.touched).toBe(false);
      if (raw === samples[3]) {
        expect(state.memory).toEqual({ 'en-US': { name: 200 } });
      } else {
        expect(state.memory).toEqual({});
      }
    }
    expect(
      initialTableWidthState(undefined, () => '{"en-US":{"name":200}}'),
    ).toEqual({
      storageKey: undefined,
      memory: {},
      touched: false,
    });
  });

  it('reloads stored preferences and resets touched when tableKey changes, avoiding cross-table overwrites', () => {
    const store = new Map<string, string>([
      ['keel_column_widths:sys.users', '{"en-US":{"name":240}}'],
      ['keel_column_widths:sys.roles', '{"en-US":{"name":190}}'],
    ]);
    const read = (k: string) => store.get(k) ?? null;

    const initial = initialTableWidthState('sys.users', read);
    const dragged = updateTableWidthMemory(initial, 'en-US', cols, (cur) => ({
      ...cur,
      name: 280,
    }));
    expect(dragged.touched).toBe(true);
    expect(syncTableWidthKey(dragged, 'sys.users', read)).toBe(dragged);

    const switched = syncTableWidthKey(dragged, 'sys.roles', read);
    expect(switched.storageKey).toBe('keel_column_widths:sys.roles');
    expect(switched.touched).toBe(false);
    expect(switched.memory).toEqual({ 'en-US': { name: 190 } });
  });

  it('stores dragged widths per locale, drops defaults/deleted columns, and clamps restored widths to minSize', () => {
    const seeded = initialTableWidthState(
      'sys.users',
      () => '{"en-US":{"gone":300,"customActions":70},"zh-CN":{"id":90}}',
    );

    // Restoring clamps customActions to minSize (100), drops deleted 'gone', and ignores other locales.
    const layoutEn = resolveTableColumnLayout({
      columns: cols,
      widthMemory: seeded.memory,
      locale: 'en-US',
      measuredWidths: { actions: 96, name: 999 },
      pinning: { start: ['id'], end: ['actions'] },
      selectable: true,
      selectColumnId: '__select',
      isMobile: false,
    });
    expect(layoutEn.fitColumnIds).toEqual(['actions', 'status']);
    expect(layoutEn.effectiveSizing).toEqual({
      customActions: 100,
      actions: 96,
    });
    expect(layoutEn.effectivePinning).toEqual({
      start: ['__select', 'id'],
      end: ['actions'],
    });

    const layoutZh = resolveTableColumnLayout({
      columns: cols,
      widthMemory: seeded.memory,
      locale: 'zh-CN',
      measuredWidths: {},
      pinning: { start: ['id'], end: ['actions'] },
      selectable: true,
      selectColumnId: '__select',
      isMobile: true,
    });
    expect(layoutZh.effectiveSizing).toEqual({ id: 90 });
    expect(layoutZh.effectivePinning).toEqual({ start: [], end: [] });

    // Writing back skips widths matching the default (id=80, note=FALLBACK_COLUMN_WIDTH) and drops missing columns.
    const updated = updateTableWidthMemory(seeded, 'en-US', cols, () => ({
      id: 80,
      note: FALLBACK_COLUMN_WIDTH,
      name: 240,
      gone: 300,
    }));
    expect(updated.memory).toEqual({
      'zh-CN': { id: 90 },
      'en-US': { name: 240 },
    });

    const cleared = updateTableWidthMemory(updated, 'en-US', cols, () => ({}));
    expect(cleared.memory).toEqual({ 'zh-CN': { id: 90 } });
  });

  it('detects fit-content columns and preserves explicit opt-outs', () => {
    expect(isFitContentColumn({ id: ACTIONS_COLUMN_ID })).toBe(true);
    expect(isFitContentColumn({ id: 'customActions', size: 120 })).toBe(false);
    expect(
      isFitContentColumn({
        id: ACTIONS_COLUMN_ID,
        meta: { fitContent: false },
      }),
    ).toBe(false);
    expect(
      isFitContentColumn({
        id: 'status',
        size: 100,
        meta: { fitContent: true },
      }),
    ).toBe(true);
    expect(columnIdOf({ accessorKey: 'note' })).toBe('note');
  });
});

describe('sameColumnWidths', () => {
  it('matches empty and identical width maps', () => {
    expect(sameColumnWidths({}, {})).toBe(true);
    expect(
      sameColumnWidths({ actions: 120, id: 80 }, { id: 80, actions: 120 }),
    ).toBe(true);
  });

  it('rejects maps with different values or different keys', () => {
    expect(sameColumnWidths({ actions: 120 }, { actions: 121 })).toBe(false);
    expect(sameColumnWidths({ actions: 120 }, { actions: 120, id: 80 })).toBe(
      false,
    );
    expect(sameColumnWidths({ actions: 120 }, { id: 120 })).toBe(false);
  });
});

describe('scrollEdges', () => {
  it('reports both edges false when there is no horizontal overflow', () => {
    expect(scrollEdges(0, 800, 800)).toEqual({ start: false, end: false });
    expect(scrollEdges(0, 800, 801)).toEqual({ start: false, end: false });
  });

  it('tracks start and end edges across scroll positions', () => {
    expect(scrollEdges(0, 800, 1200)).toEqual({ start: false, end: true });
    expect(scrollEdges(150, 800, 1200)).toEqual({ start: true, end: true });
    expect(scrollEdges(399.5, 800, 1200)).toEqual({ start: true, end: false });
  });

  it('handles negative RTL scrollLeft offsets', () => {
    expect(scrollEdges(-150, 800, 1200)).toEqual({ start: true, end: true });
    expect(scrollEdges(-400, 800, 1200)).toEqual({ start: true, end: false });
  });
});
