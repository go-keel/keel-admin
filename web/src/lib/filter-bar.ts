import { loadState, type QueryLike } from './load-state';
import { parseRange } from './time-range';

export type FilterOption = { value: string; label: string };

export type FilterOptions<K extends string = string> =
  | FilterOption[]
  | ((draft: Record<K, string>) => FilterOption[]);

export type FilterFieldDescriptor<K extends string = string> =
  | { key: K; label: string; type: 'input' | 'number'; secondary?: boolean }
  | {
      key: K;
      label: string;
      type: 'select' | 'treeSelect';
      options: FilterOptions<K>;
      load?: QueryLike;
      hideAllOption?: boolean;
      secondary?: boolean;
    }
  | {
      key: K;
      label: string;
      type: 'dateRange' | 'timeRange';
      secondary?: boolean;
    }
  | { key: K; label: string; type: 'searchSelect'; secondary?: boolean }
  | {
      key: K;
      label: string;
      type: 'custom';
      formatValue?: (value: string) => string;
      secondary?: boolean;
    };

export type FilterChip<K extends string = string> = {
  key: K;
  label: string;
  display: string;
  removable: boolean;
};

export const resolveFilterOptions = <K extends string>(
  options: FilterOptions<K>,
  draft: Record<K, string>,
): FilterOption[] => (typeof options === 'function' ? options(draft) : options);

const isHideAllSelect = <K extends string>(
  field: FilterFieldDescriptor<K>,
): boolean =>
  (field.type === 'select' || field.type === 'treeSelect') &&
  Boolean(field.hideAllOption);

/**
 * Computes the next filter draft when one field changes, iteratively clearing any cascading `select`/`treeSelect`
 * field whose current selection is no longer valid under the updated draft. Fields whose remote options have not
 * finished loading are skipped so editing another filter never wipes a URL-restored selection prematurely.
 */
export function computeNextFilterDraft<K extends string>(
  fields: readonly FilterFieldDescriptor<K>[],
  prev: Record<K, string>,
  key: K,
  value: string,
): Record<K, string> {
  const next: Record<K, string> = { ...prev, [key]: value };
  let changed = true;
  while (changed) {
    changed = false;
    for (const field of fields) {
      if (
        field.key === key ||
        (field.type !== 'select' && field.type !== 'treeSelect') ||
        typeof field.options !== 'function'
      ) {
        continue;
      }
      if (field.load && loadState([field.load]) !== 'ready') continue;
      const current = next[field.key];
      if (!current) continue;
      const valid = field.options(next);
      if (!valid.some((option) => option.value === current)) {
        const fallback = field.hideAllOption ? (valid[0]?.value ?? '') : '';
        if (next[field.key] !== fallback) {
          next[field.key] = fallback;
          changed = true;
        }
      }
    }
  }
  return next;
}

/** Formats a field's raw URL/draft value for display inside an active filter chip. */
export function formatFilterChipDisplay<K extends string>(
  field: FilterFieldDescriptor<K>,
  raw: string,
  values: Record<K, string>,
  searchLabels: Readonly<Record<string, string>>,
): string {
  if (field.type === 'select' || field.type === 'treeSelect') {
    const options = resolveFilterOptions(field.options, values);
    const hit = options.find((o) => o.value === raw);
    return hit ? hit.label.trimStart() : raw;
  }
  if (field.type === 'searchSelect') {
    return searchLabels[field.key] || raw;
  }
  if (field.type === 'dateRange' || field.type === 'timeRange') {
    const range = parseRange(raw, field.type === 'dateRange' ? 'date' : 'time');
    if (!range) return raw;
    if (range.from && range.to) return `${range.from} ~ ${range.to}`;
    return range.from || range.to || raw;
  }
  if (field.type === 'custom') {
    return field.formatValue ? field.formatValue(raw) : raw;
  }
  return raw;
}

/**
 * Derives active filter chips, whether any removable filter is active (controlling the Reset button), and how many
 * secondary filters are active while collapsed.
 */
export function deriveFilterChips<K extends string>(
  fields: readonly FilterFieldDescriptor<K>[],
  values: Record<K, string>,
  searchLabels: Readonly<Record<string, string>>,
): {
  chips: FilterChip<K>[];
  hasRemovable: boolean;
  activeSecondaryCount: number;
} {
  const chips: FilterChip<K>[] = [];
  let activeSecondaryCount = 0;

  for (const field of fields) {
    const raw = values[field.key] ?? '';
    if (!raw) continue;
    if (field.secondary) activeSecondaryCount += 1;
    chips.push({
      key: field.key,
      label: field.label,
      display: formatFilterChipDisplay(field, raw, values, searchLabels),
      removable: !isHideAllSelect(field),
    });
  }

  return {
    chips,
    hasRemovable: chips.some((c) => c.removable),
    activeSecondaryCount,
  };
}

/**
 * Computes the values after clicking Reset: fields marked `hideAllOption` cannot be cleared to "All", so their current
 * concrete selection is preserved while every other filter is cleared.
 */
export function buildResetFilterValues<K extends string>(
  fields: readonly FilterFieldDescriptor<K>[],
  values: Record<K, string>,
): { resetAll: boolean; nextValues: Record<K, string> } {
  const preserved: [K, string][] = [];
  for (const field of fields) {
    if (isHideAllSelect(field) && values[field.key]) {
      preserved.push([field.key, values[field.key]]);
    }
  }
  if (preserved.length === 0) {
    return { resetAll: true, nextValues: {} as Record<K, string> };
  }
  return {
    resetAll: false,
    nextValues: Object.fromEntries(preserved) as Record<K, string>,
  };
}
