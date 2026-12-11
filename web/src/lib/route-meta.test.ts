import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { describe, expect, it } from 'vitest';
import type { PermCode } from '@/generated/perm-code';
import {
  canOpen,
  currentPageOf,
  documentTitleOf,
  gateTarget,
  isAvailable,
  pageTitleKey,
  routeLayersOf,
  viewTitleKey,
} from './route-meta';

/**
 * Uses a real router rather than a fake table: what must be locked is the routing library's behaviour, namely that
 * when the default sub-view shares the page's URL, the URL yields both layers instead of one taking the other's place.
 */
const rootRoute = createRootRoute();
const shell = createRoute({ getParentRoute: () => rootRoute, id: '_app' });
const landing = createRoute({
  getParentRoute: () => shell,
  path: '/',
  staticData: { titleKey: 'dashboard' },
});
const page = createRoute({
  getParentRoute: () => shell,
  path: 'orders',
  staticData: { titleKey: 'orders', perm: 'ops:order:view' as PermCode }, // made-up business code
});
const defaultView = createRoute({
  getParentRoute: () => page,
  path: '/',
  staticData: { titleKey: 'orders.list' },
});
const returnsView = createRoute({
  getParentRoute: () => page,
  path: 'returns',
  staticData: {
    titleKey: 'orders.returns',
    perm: 'ops:order:return' as PermCode,
  },
});
const detail = createRoute({
  getParentRoute: () => page,
  path: '$id/detail',
  staticData: { titleKey: 'orders.detail' },
});
const router = createRouter({
  routeTree: rootRoute.addChildren([
    shell.addChildren([
      landing,
      page.addChildren([defaultView, returnsView, detail]),
    ]),
  ]),
  history: createMemoryHistory(),
});

describe('routeLayersOf', () => {
  it('default sub-view sharing the page URL: both layers present, outermost first', () => {
    const layers = routeLayersOf(router, '/orders') ?? [];
    expect(layers.map((m) => m.titleKey)).toEqual([
      undefined,
      undefined,
      'orders',
      'orders.list',
    ]);
    expect(pageTitleKey(layers)).toBe('orders');
    expect(viewTitleKey(layers)).toBe('orders.list');
  });

  it('a sub-view carries the permission code of the page layer', () => {
    const layers = routeLayersOf(router, '/orders/returns') ?? [];
    expect(layers.map((m) => m.perm).filter(Boolean)).toEqual([
      'ops:order:view',
      'ops:order:return',
    ]);
    expect(viewTitleKey(layers)).toBe('orders.returns');
  });

  it('a page without layers: page name equals sub-view name', () => {
    const layers = routeLayersOf(router, '/') ?? [];
    expect(pageTitleKey(layers)).toBe('dashboard');
    expect(viewTitleKey(layers)).toBe('dashboard');
  });

  it('a URL with parameters finds its route (compared with the filled-in path, not the template)', () => {
    expect(viewTitleKey(routeLayersOf(router, '/orders/42/detail') ?? [])).toBe(
      'orders.detail',
    );
  });

  it('a trailing slash on either side does not matter', () => {
    expect(
      viewTitleKey(routeLayersOf(router, '/orders/42/detail/') ?? []),
    ).toBe('orders.detail');
    expect(viewTitleKey(routeLayersOf(router, '/orders/') ?? [])).toBe(
      'orders.list',
    );
  });

  it('undefined when there is no such route; matching only outer layers also counts as none', () => {
    expect(routeLayersOf(router, '/gone')).toBeUndefined();
    expect(routeLayersOf(router, '/orders/gone')).toBeUndefined();
  });
});

describe('currentPageOf', () => {
  it('on a sub-view gives the page it belongs to', () => {
    expect(currentPageOf(router.matchRoutes('/orders/returns'))).toEqual({
      path: '/orders',
      titleKey: 'orders',
    });
    expect(currentPageOf(router.matchRoutes('/orders'))?.path).toBe('/orders');
  });

  it('drops the trailing slash when a directory index is itself the page; the landing page stays /', () => {
    expect(
      currentPageOf([{ pathname: '/reports/', staticData: { titleKey: 'r' } }]),
    ).toEqual({ path: '/reports', titleKey: 'r' });
    expect(currentPageOf(router.matchRoutes('/'))?.path).toBe('/');
  });

  it('a page without a title gives undefined', () => {
    expect(
      currentPageOf([{ pathname: '/login', staticData: {} }]),
    ).toBeUndefined();
  });
});

describe('documentTitleOf', () => {
  it('joins inner-to-outer titles before the brand and returns brand alone when untitled', () => {
    const tr = (key: string | undefined, fallback: string) => key ?? fallback;
    expect(
      documentTitleOf(router.matchRoutes('/orders/returns'), 'Keel', tr),
    ).toBe('orders.returns · orders · Keel');
    expect(
      documentTitleOf([{ pathname: '/login', staticData: {} }], 'Keel', tr),
    ).toBe('Keel');
  });
});

describe('isAvailable / canOpen', () => {
  const layers = [{ requires: 'sms' }, { requires: 'sms-batch' }]; // made-up features

  it('no available features set: available', () => {
    expect(isAvailable(null, layers)).toBe(true);
  });

  it('every layer must find its feature', () => {
    expect(isAvailable(['sms'], layers)).toBe(false);
    expect(isAvailable(['sms', 'sms-batch'], layers)).toBe(true);
  });

  it('layers without requires are always available', () => {
    expect(isAvailable([], [{}, { titleKey: 'x' }])).toBe(true);
  });

  it('canOpen needs both permission and availability; root does not bypass availability', () => {
    const root = { isRoot: true };
    expect(canOpen(root, [], layers)).toBe(false);
    expect(canOpen(root, null, layers)).toBe(true);
    expect(canOpen({ isRoot: false, perms: [] }, null, [{ root: true }])).toBe(
      false,
    );
  });
});

describe('gateTarget', () => {
  const sms = [{ requires: 'sms' }]; // made-up feature
  const root = { isRoot: true };

  it('an unavailable page goes home; an available one stays', () => {
    expect(gateTarget(root, [], '/sms', sms)).toBe('/');
    expect(gateTarget(root, ['sms'], '/sms', sms)).toBeUndefined();
    expect(gateTarget(root, null, '/sms', sms)).toBeUndefined();
  });

  it('permission comes first: an unpermitted page goes to /403 even when also unavailable', () => {
    const page = [{ perm: 'ops:sms:view' as PermCode, requires: 'sms' }];
    expect(gateTarget({ isRoot: false, perms: [] }, [], '/sms', page)).toBe(
      '/403',
    );
  });

  it('the home page is never sent away, even if it wrongly requires a feature', () => {
    expect(gateTarget(root, [], '/', sms)).toBeUndefined();
  });
});
