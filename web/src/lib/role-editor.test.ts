import { describe, expect, it } from 'vitest';
import {
  applyScopePatch,
  canonicalizeManageDepts,
  hasValidResourceGrants,
  SCOPE_TYPES,
  scopeAllowed,
  toggleManageDept,
} from './role-editor';

describe('scopeAllowed', () => {
  it('enables scope types according to resource anchor capabilities', () => {
    expect(SCOPE_TYPES).toContain('RESOURCE_GRANT');
    expect(scopeAllowed({}, 'ALL')).toBe(true);
    expect(scopeAllowed({ anchorSelf: false }, 'SELF')).toBe(false);
    expect(scopeAllowed({ anchorSelf: true }, 'SELF')).toBe(true);
    expect(scopeAllowed({ anchorDept: true }, 'DEPT')).toBe(true);
    expect(scopeAllowed({ anchorDept: true }, 'ALL_SUB')).toBe(true);
    expect(scopeAllowed({ grantable: true }, 'RESOURCE_GRANT')).toBe(true);
    expect(scopeAllowed({}, 'UNKNOWN')).toBe(false);
  });
});

describe('hasValidResourceGrants', () => {
  it('requires at least one resource ID whenever scopeType is RESOURCE_GRANT', () => {
    expect(
      hasValidResourceGrants([{ resourceType: 'cat', scopeType: 'ALL' }]),
    ).toBe(true);
    expect(
      hasValidResourceGrants([
        { resourceType: 'cat', scopeType: 'RESOURCE_GRANT', resourceIds: [] },
      ]),
    ).toBe(false);
    expect(
      hasValidResourceGrants([
        {
          resourceType: 'cat',
          scopeType: 'RESOURCE_GRANT',
          resourceIds: ['1'],
        },
      ]),
    ).toBe(true);
  });
});

describe('applyScopePatch', () => {
  it('caches picked grant IDs across temporary scope switches and removes cleared entries', () => {
    let state = applyScopePatch([], {}, 'cat', {
      scopeType: 'RESOURCE_GRANT',
      resourceIds: ['b', 'a', 'a'],
    });
    expect(state.scopes).toEqual([
      {
        resourceType: 'cat',
        scopeType: 'RESOURCE_GRANT',
        resourceIds: ['a', 'b'],
      },
    ]);

    // Switching away saves grant IDs into grantCache
    state = applyScopePatch(state.scopes, state.grantCache, 'cat', {
      scopeType: 'ALL',
      resourceIds: [],
    });
    expect(state.scopes).toEqual([
      { resourceType: 'cat', scopeType: 'ALL', resourceIds: [] },
    ]);
    expect(state.grantCache.cat).toEqual(['a', 'b']);

    // Switching back restores cached grant IDs
    state = applyScopePatch(state.scopes, state.grantCache, 'cat', {
      scopeType: 'RESOURCE_GRANT',
      resourceIds: [],
    });
    expect(state.scopes).toEqual([
      {
        resourceType: 'cat',
        scopeType: 'RESOURCE_GRANT',
        resourceIds: ['a', 'b'],
      },
    ]);

    // Clearing scopeType drops the entry completely
    state = applyScopePatch(state.scopes, state.grantCache, 'cat', {
      scopeType: '',
    });
    expect(state.scopes).toEqual([]);
  });
});

describe('manageDepts subtree inheritance canonicalization', () => {
  const depts = [
    { id: '1', parentId: '0' },
    { id: '2', parentId: '1' },
    { id: '3', parentId: '2' },
    { id: '4', parentId: '0' },
  ];

  it('produces identical sets whether child or parent is checked first', () => {
    let childFirst = toggleManageDept([], '3', true, depts);
    childFirst = toggleManageDept(childFirst, '1', true, depts);

    const parentFirst = toggleManageDept([], '1', true, depts);

    expect(childFirst).toEqual(['1']);
    expect(childFirst).toEqual(parentFirst);
  });

  it('keeps independent sibling branches intact and handles cycles safely', () => {
    expect(canonicalizeManageDepts(['4', '2', '3'], depts)).toEqual(['2', '4']);
    const cyclic = [
      { id: 'a', parentId: 'b' },
      { id: 'b', parentId: 'a' },
    ];
    expect(canonicalizeManageDepts(['a'], cyclic)).toEqual(['a']);
  });
});
