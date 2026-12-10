import { describe, expect, it } from 'vitest';
import {
  inlineCount,
  needsRowActionSeparator,
  pruneRowActionNodes,
  type RowActionCellShape,
  type RowActionMeta,
  resolveRowActions,
  resolveSplitCell,
} from './row-actions';

const act = (key: string, extra?: Partial<RowActionMeta>): RowActionMeta => ({
  key,
  ...extra,
});

describe('pruneRowActionNodes & resolveRowActions', () => {
  it('recursively drops empty groups and empty menu/split cells before inline/folded slicing', () => {
    const cells: RowActionCellShape<RowActionMeta>[] = [
      { kind: 'button', key: 'view' },
      {
        kind: 'menu',
        key: 'empty-nested',
        label: 'Empty',
        items: [{ key: 'sub', label: 'Sub', items: [] }],
      },
      { kind: 'button', key: 'edit' },
      {
        kind: 'split',
        key: 'ops',
        label: 'Ops',
        items: [
          { key: 'g-empty', label: 'G', items: [] },
          act('run', { primary: true }),
          act('archive'),
        ],
      },
    ];
    expect(
      pruneRowActionNodes(cells[1]?.kind === 'menu' ? cells[1].items : []),
    ).toEqual([]);

    const resolved = resolveRowActions(cells, 2);
    expect(resolved.inline.map((c) => c.key)).toEqual(['view']);
    expect(resolved.folded.map((c) => c.key)).toEqual(['edit', 'ops']);
  });

  it('computes inlineCount matching maxInline ceiling including trailing ellipsis', () => {
    expect(inlineCount(3)).toBe(3);
    expect(inlineCount(3, 3)).toBe(3);
    expect(inlineCount(4, 3)).toBe(2);
  });
});

describe('resolveSplitCell', () => {
  it('promotes the first top-level non-destructive primary action', () => {
    const resolved = resolveSplitCell({
      kind: 'split',
      key: 'funds',
      label: 'Funds',
      items: [
        {
          key: 'nested',
          label: 'Nested',
          items: [act('n', { primary: true })],
        },
        act('approve', { primary: true, tone: 'positive' }),
        act('reject'),
      ],
    });
    expect(resolved.primary?.key).toBe('approve');
    expect(resolved.rest.map((n) => n.key)).toEqual(['nested', 'reject']);
  });

  it('never promotes a destructive primary action and falls back to menu', () => {
    const resolved = resolveSplitCell({
      kind: 'split',
      key: 'danger',
      label: 'Manage',
      items: [
        act('delete', { primary: true, tone: 'destructive' }),
        act('edit'),
      ],
    });
    expect(resolved.primary).toBeUndefined();
    expect(resolved.rest.map((n) => n.key)).toEqual(['delete', 'edit']);
  });

  it('leaves rest empty when primary is the only remaining action so caller renders a single button', () => {
    const resolved = resolveSplitCell({
      kind: 'split',
      key: 'single',
      label: 'Manage',
      items: [act('edit', { primary: true })],
    });
    expect(resolved.primary?.key).toBe('edit');
    expect(resolved.rest).toEqual([]);
  });
});

describe('needsRowActionSeparator', () => {
  it('separates groups from adjacent items while keeping consecutive single actions together', () => {
    expect(needsRowActionSeparator(undefined, false)).toBe(false);
    expect(needsRowActionSeparator(false, false)).toBe(false);
    expect(needsRowActionSeparator(false, true)).toBe(true);
    expect(needsRowActionSeparator(true, false)).toBe(true);
    expect(needsRowActionSeparator(true, true)).toBe(true);
  });
});
