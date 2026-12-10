import type { DataScopeItem, ResourceDef } from './roles';
import type { FlatNode } from './tree';

/** All scope types; which apply to a resource depends on the resource's anchor flags. */
export const SCOPE_TYPES = [
  'ALL',
  'DEPT',
  'ALL_SUB',
  'SELF',
  'RESOURCE_GRANT',
] as const;

export const scopeAllowed = (res: ResourceDef, type: string): boolean => {
  if (type === 'ALL') return true;
  if (type === 'SELF') return Boolean(res.anchorSelf);
  if (type === 'DEPT' || type === 'ALL_SUB') return Boolean(res.anchorDept);
  if (type === 'RESOURCE_GRANT') return Boolean(res.grantable);
  return false;
};

/** Validates that every explicit-assignment (`RESOURCE_GRANT`) scope selects at least one resource ID. */
export const hasValidResourceGrants = (
  scopes: readonly DataScopeItem[],
): boolean =>
  scopes.every(
    (s) => s.scopeType !== 'RESOURCE_GRANT' || (s.resourceIds?.length ?? 0) > 0,
  );

/** Data scope entries are one per resource: sort key for canonical sets. */
export const byResource = (s: DataScopeItem): string => s.resourceType ?? '';

const sortStrings = (items: readonly string[]): string[] =>
  [...new Set(items)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

const sortScopes = (items: readonly DataScopeItem[]): DataScopeItem[] =>
  [...items].sort((a, b) => {
    const [x, y] = [byResource(a), byResource(b)];
    return x < y ? -1 : x > y ? 1 : 0;
  });

/**
 * Applies a scope update for one resource, preserving any picked `RESOURCE_GRANT` IDs in `grantCache` across temporary
 * switches to another scope type and removing the entry entirely when cleared (`scopeType === ''`).
 */
export function applyScopePatch(
  scopes: readonly DataScopeItem[],
  grantCache: Readonly<Record<string, string[]>>,
  resourceType: string,
  patch: Partial<DataScopeItem>,
): { scopes: DataScopeItem[]; grantCache: Record<string, string[]> } {
  const rest = scopes.filter((s) => s.resourceType !== resourceType);
  const cur = scopes.find((s) => s.resourceType === resourceType) ?? {
    resourceType,
  };
  let nextCache = grantCache;
  if (
    cur.scopeType === 'RESOURCE_GRANT' &&
    patch.scopeType !== undefined &&
    patch.scopeType !== 'RESOURCE_GRANT'
  ) {
    nextCache = { ...grantCache, [resourceType]: cur.resourceIds ?? [] };
  }
  const nextPatch =
    patch.scopeType === 'RESOURCE_GRANT' &&
    cur.scopeType !== 'RESOURCE_GRANT' &&
    nextCache[resourceType]?.length
      ? { ...patch, resourceIds: nextCache[resourceType] }
      : patch;
  const normalizedIds = nextPatch.resourceIds
    ? sortStrings(nextPatch.resourceIds)
    : undefined;
  const next: DataScopeItem = {
    ...cur,
    ...nextPatch,
    ...(normalizedIds !== undefined ? { resourceIds: normalizedIds } : {}),
  };
  return {
    scopes: sortScopes(next.scopeType ? [...rest, next] : rest),
    grantCache: nextCache,
  };
}

/**
 * Canonicalizes manageable department IDs under subtree inheritance: when an ancestor department is selected, redundant
 * descendant IDs are pruned so ticking child-then-parent produces the same set and badge count as parent-then-child.
 */
export function canonicalizeManageDepts(
  selected: readonly string[],
  depts: readonly FlatNode[],
): string[] {
  const unique = sortStrings(selected.filter(Boolean));
  if (unique.length <= 1 || depts.length === 0) return unique;
  const parentById = new Map(depts.map((d) => [d.id ?? '', d.parentId ?? '0']));
  const selectedSet = new Set(unique);
  const hasSelectedAncestor = (id: string): boolean => {
    const seen = new Set<string>([id]);
    let cur = parentById.get(id);
    while (cur && cur !== '0' && !seen.has(cur)) {
      if (selectedSet.has(cur)) return true;
      seen.add(cur);
      cur = parentById.get(cur);
    }
    return false;
  };
  return unique.filter((id) => !hasSelectedAncestor(id));
}

/** Toggles one department in the manageable-department set and canonicalizes redundant descendants. */
export function toggleManageDept(
  selected: readonly string[],
  deptId: string,
  checked: boolean,
  depts: readonly FlatNode[],
): string[] {
  const next = checked
    ? [...selected, deptId]
    : selected.filter((id) => id !== deptId);
  return canonicalizeManageDepts(next, depts);
}
