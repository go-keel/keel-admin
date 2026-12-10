import { describe, expect, it } from 'vitest';
import { favoritePaths, visibleFavorites } from './favorites';
import { pageAccess } from './page-access';
import type { Profile } from './perm';
import type { RouteLayers } from './route-meta';

const user = (perms: string[]): Profile => ({ perms, isRoot: false });
const root: Profile = { isRoot: true, perms: [] };

/** Route table: only registered paths "exist"; unregistered → undefined = route deleted. */
const routes: Record<string, RouteLayers> = {
  '/': [{}],
  '/sys/users': [{ perm: 'sys:account:view' }],
  '/sys/roles': [{ root: true }],
  '/sms': [{ requires: 'sms' }], // made-up feature
};
const layersOf = (path: string): RouteLayers | undefined => routes[path];

describe('favoritePaths', () => {
  it('gives an empty array when the setting is absent entirely', () => {
    expect(favoritePaths(undefined)).toEqual([]);
    expect(favoritePaths({ isRoot: false })).toEqual([]);
    expect(favoritePaths({ settings: {} })).toEqual([]);
  });

  it('keeps the order as is: the order is the favorites order', () => {
    const profile = { settings: { favoriteMenus: ['/b', '/a'] } };
    expect(favoritePaths(profile)).toEqual(['/b', '/a']);
  });
});

describe('visibleFavorites', () => {
  it('filters out deleted routes', () => {
    const paths = ['/', '/gone'];
    expect(visibleFavorites(paths, pageAccess(root, null, layersOf))).toEqual([
      '/',
    ]);
  });

  it('filters out items without permission and keeps those with it', () => {
    const paths = ['/', '/sys/users', '/sys/roles'];
    expect(
      visibleFavorites(
        paths,
        pageAccess(user(['sys:account:view']), null, layersOf),
      ),
    ).toEqual(['/', '/sys/users']);
  });

  it('root sees everything', () => {
    const paths = ['/', '/sys/users', '/sys/roles'];
    expect(visibleFavorites(paths, pageAccess(root, null, layersOf))).toEqual(
      paths,
    );
  });

  it('hides unavailable items without touching the list it was given', () => {
    const paths = ['/', '/sms'];
    expect(visibleFavorites(paths, pageAccess(root, [], layersOf))).toEqual([
      '/',
    ]);
    expect(
      visibleFavorites(paths, pageAccess(root, ['sms'], layersOf)),
    ).toEqual(paths);
    expect(paths).toEqual(['/', '/sms']);
  });

  it('keeps the favorites order rather than the route table order', () => {
    const paths = ['/sys/users', '/'];
    expect(visibleFavorites(paths, pageAccess(root, null, layersOf))).toEqual([
      '/sys/users',
      '/',
    ]);
  });
});
