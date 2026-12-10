import { describe, expect, it } from 'vitest';
import {
  buildResetFilterValues,
  computeNextFilterDraft,
  deriveFilterChips,
  type FilterFieldDescriptor,
  formatFilterChipDisplay,
} from './filter-bar';

type Key = 'targetType' | 'action' | 'dept' | 'user' | 'created' | 'mode';

const cascadingFields: FilterFieldDescriptor<Key>[] = [
  {
    key: 'targetType',
    label: 'Target',
    type: 'select',
    options: [
      { value: 'Role', label: 'Role' },
      { value: 'User', label: 'User' },
    ],
  },
  {
    key: 'action',
    label: 'Action',
    type: 'select',
    options: (draft) =>
      draft.targetType === 'Role'
        ? [{ value: 'Role.Save', label: 'Save role' }]
        : draft.targetType === 'User'
          ? [{ value: 'User.Lock', label: 'Lock user' }]
          : [],
  },
  {
    key: 'dept',
    label: 'Dept',
    type: 'treeSelect',
    options: [{ value: '1', label: '  Engineering' }],
    secondary: true,
  },
  {
    key: 'user',
    label: 'Operator',
    type: 'searchSelect',
    secondary: true,
  },
  {
    key: 'created',
    label: 'Time',
    type: 'dateRange',
  },
  {
    key: 'mode',
    label: 'Mode',
    type: 'select',
    hideAllOption: true,
    options: [
      { value: 'live', label: 'Live' },
      { value: 'archived', label: 'Archived' },
    ],
  },
];

describe('computeNextFilterDraft', () => {
  it('clears dependent select values invalidated by an upstream change', () => {
    const prev = {
      targetType: 'Role',
      action: 'Role.Save',
      dept: '',
      user: '',
      created: '',
      mode: 'live',
    };
    const next = computeNextFilterDraft(
      cascadingFields,
      prev,
      'targetType',
      'User',
    );
    expect(next.targetType).toBe('User');
    expect(next.action).toBe('');
  });

  it('skips pruning dependent fields whose options query is not ready yet', () => {
    const withLoading: FilterFieldDescriptor<'targetType' | 'action'>[] = [
      {
        key: 'targetType',
        label: 'Target',
        type: 'select',
        options: [{ value: 'Role', label: 'Role' }],
      },
      {
        key: 'action',
        label: 'Action',
        type: 'select',
        load: {
          isPending: true,
          isError: false,
          fetchStatus: 'fetching',
          refetch: async () => {},
        },
        options: () => [],
      },
    ];
    const next = computeNextFilterDraft(
      withLoading,
      { targetType: '', action: 'Role.Save' },
      'targetType',
      'Role',
    );
    expect(next.action).toBe('Role.Save');
  });
});

describe('formatFilterChipDisplay & deriveFilterChips', () => {
  it('formats treeSelect indentation, search labels, and date ranges while marking hideAllOption non-removable', () => {
    const values: Record<Key, string> = {
      targetType: 'Role',
      action: '',
      dept: '1',
      user: 'u-9',
      created: '2026-12-01~2026-12-10',
      mode: 'live',
    };
    const { chips, hasRemovable, activeSecondaryCount } = deriveFilterChips(
      cascadingFields,
      values,
      { user: 'Alice' },
    );
    expect(activeSecondaryCount).toBe(2);
    expect(hasRemovable).toBe(true);
    expect(chips.find((c) => c.key === 'dept')?.display).toBe('Engineering');
    expect(chips.find((c) => c.key === 'user')?.display).toBe('Alice');
    expect(chips.find((c) => c.key === 'created')?.display).toBe(
      '2026-12-01 ~ 2026-12-10',
    );
    expect(chips.find((c) => c.key === 'mode')?.removable).toBe(false);
  });

  it('reports hasRemovable=false when only hideAllOption fields are active', () => {
    const { chips, hasRemovable } = deriveFilterChips(
      cascadingFields,
      {
        targetType: '',
        action: '',
        dept: '',
        user: '',
        created: '',
        mode: 'live',
      },
      {},
    );
    expect(chips).toHaveLength(1);
    expect(hasRemovable).toBe(false);
  });

  it('uses custom formatValue when provided', () => {
    const field: FilterFieldDescriptor<'tag'> = {
      key: 'tag',
      label: 'Tag',
      type: 'custom',
      formatValue: (v) => `#${v}`,
    };
    expect(formatFilterChipDisplay(field, '42', { tag: '42' }, {})).toBe('#42');
  });
});

describe('buildResetFilterValues', () => {
  it('preserves active hideAllOption fields while clearing all removable filters', () => {
    const res = buildResetFilterValues(cascadingFields, {
      targetType: 'Role',
      action: 'Role.Save',
      dept: '1',
      user: '',
      created: '',
      mode: 'archived',
    });
    expect(res).toEqual({
      resetAll: false,
      nextValues: { mode: 'archived' },
    });
  });

  it('returns resetAll=true when no hideAllOption field is active', () => {
    const res = buildResetFilterValues(cascadingFields, {
      targetType: 'Role',
      action: '',
      dept: '',
      user: '',
      created: '',
      mode: '',
    });
    expect(res).toEqual({ resetAll: true, nextValues: {} });
  });
});
