export type RowActionMeta = {
  key: string;
  tone?: 'positive' | 'destructive';
  primary?: boolean;
};

export type RowActionGroupShape<A extends RowActionMeta = RowActionMeta> = {
  key: string;
  label: string;
  items: RowActionNodeShape<A>[];
};

export type RowActionNodeShape<A extends RowActionMeta = RowActionMeta> =
  | A
  | RowActionGroupShape<A>;

export type RowActionMenuCellShape<
  A extends RowActionMeta = RowActionMeta,
  Icon = unknown,
> = {
  kind: 'menu';
  key: string;
  label?: string;
  icon?: Icon;
  items: RowActionNodeShape<A>[];
};

export type RowActionSplitCellShape<A extends RowActionMeta = RowActionMeta> = {
  kind: 'split';
  key: string;
  label: string;
  showIcon?: boolean;
  items: RowActionNodeShape<A>[];
};

export type RowActionCellShape<
  A extends RowActionMeta = RowActionMeta,
  Icon = unknown,
> =
  | ({ kind: 'button' } & A)
  | RowActionMenuCellShape<A, Icon>
  | RowActionSplitCellShape<A>;

export function isRowActionGroup<A extends RowActionMeta>(
  node: RowActionNodeShape<A>,
): node is RowActionGroupShape<A> {
  return 'items' in node;
}

/**
 * Recursively removes empty groups left after per-item permission filtering so menus never open to empty headings or
 * empty submenus.
 */
export function pruneRowActionNodes<A extends RowActionMeta>(
  nodes: readonly RowActionNodeShape<A>[],
): RowActionNodeShape<A>[] {
  return nodes.flatMap<RowActionNodeShape<A>>((n) => {
    if (!isRowActionGroup(n)) return [n];
    const items = pruneRowActionNodes(n.items);
    return items.length > 0 ? [{ ...n, items }] : [];
  });
}

/**
 * How many cells the actions column shows inline. `maxInline` is the **maximum** number of cells in the column, and
 * the trailing "⋯" counts as one: if everything fits it is all inline, otherwise the last cell goes to "⋯".
 */
export const inlineCount = (total: number, maxInline?: number): number =>
  maxInline === undefined || total <= maxInline ? total : maxInline - 1;

/**
 * Prunes empty menu/split cells and splits visible cells into inline cells and cells folded into the trailing "⋯"
 * menu.
 */
export function resolveRowActions<A extends RowActionMeta, Icon>(
  actions: readonly RowActionCellShape<A, Icon>[],
  maxInline?: number,
): {
  inline: RowActionCellShape<A, Icon>[];
  folded: RowActionCellShape<A, Icon>[];
} {
  const shown = actions.flatMap<RowActionCellShape<A, Icon>>((a) => {
    if (a.kind === 'button') return [a];
    const items = pruneRowActionNodes(a.items);
    return items.length > 0 ? [{ ...a, items }] : [];
  });
  const count = inlineCount(shown.length, maxInline);
  return {
    inline: shown.slice(0, count),
    folded: shown.slice(count),
  };
}

/**
 * Resolves a `menu` or `split` cell: promotes the first top-level non-destructive `primary` action onto the left button
 * of a `split` cell, degrading to `menu` when no promotable primary action remains (or to a plain button if no items
 * remain for the menu).
 */
export function resolveSplitCell<A extends RowActionMeta, Icon>(
  cell: RowActionMenuCellShape<A, Icon> | RowActionSplitCellShape<A>,
): {
  primary?: A;
  rest: RowActionNodeShape<A>[];
} {
  if (cell.kind !== 'split') {
    return { rest: cell.items };
  }
  const at = cell.items.findIndex(
    (n) => !isRowActionGroup(n) && n.primary && n.tone !== 'destructive',
  );
  if (at < 0) {
    return { rest: cell.items };
  }
  return {
    primary: cell.items[at] as A,
    rest: cell.items.filter((_, i) => i !== at),
  };
}

/** Consecutive standalone items stay together; a separator is drawn whenever either side is a group/menu. */
export const needsRowActionSeparator = (
  prevIsGroup: boolean | undefined,
  curIsGroup: boolean,
): boolean => prevIsGroup !== undefined && (curIsGroup || prevIsGroup);
