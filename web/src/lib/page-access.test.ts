import { describe, expect, it } from 'vitest';
import type { PermCode } from '@/generated/perm-code';
import { pageAccess } from './page-access';
import type { RouteLayers } from './route-meta';

const routes: Record<string, RouteLayers> = {
  '/orders': [{ perm: 'ops:order:view' as PermCode }], // made-up business code
  '/sms': [{ requires: 'sms' }], // made-up feature
};
const layersOf = (path: string) => routes[path];
const user = { isRoot: false, perms: ['ops:order:view'] };

describe('pageAccess', () => {
  it('opens a page only when permitted and available', () => {
    const access = pageAccess(user, [], layersOf);
    expect(access.canOpen('/orders')).toBe(true);
    expect(access.canOpen('/sms')).toBe(false);
    expect(pageAccess(user, ['sms'], layersOf).canOpen('/sms')).toBe(true);
    expect(
      pageAccess({ isRoot: false, perms: [] }, null, layersOf).canOpen(
        '/orders',
      ),
    ).toBe(false);
  });

  it('a path with no route cannot be opened', () => {
    expect(pageAccess({ isRoot: true }, null, layersOf).canOpen('/gone')).toBe(
      false,
    );
  });
});
