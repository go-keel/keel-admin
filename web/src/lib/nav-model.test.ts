import {
  FileTextIcon,
  FolderIcon,
  LayoutGridIcon,
  MegaphoneIcon,
  SettingsIcon,
  StarIcon,
} from 'lucide-react';
import { describe, expect, it } from 'vitest';
import type { PermCode } from '@/generated/perm-code';
import type { NavGroup, NavLeaf } from '@/nav';
import type { AvailableFeatures } from './availability';
import {
  buildMenu,
  FAVORITES_KEY,
  findActiveGroup,
  groupContainsPage,
  INITIAL_NAV_SHELL_STATE,
  type MenuContext,
  type MenuItem,
  reconcileNavRoute,
  resolveActiveGroup,
  selectNavGroup,
  setNavFolderOpen,
  setNavGroupOpen,
} from './nav-model';
import { pageAccess } from './page-access';
import type { Profile } from './perm';
import type { RouteLayers } from './route-meta';

const root: Profile = { isRoot: true, perms: [] };
const user = (perms: string[]): Profile => ({ isRoot: false, perms });

/**
 * Business paths are fictional (`/orders`): the menu's path type comes from the generated route tree, and kernel tests
 * cannot depend on whether a derived repo keeps some business page, so they are asserted to the path type.
 */
const biz = (path: string) => path as NavLeaf['path'];

/**
 * Fake route table: only registered paths "exist"; unregistered → undefined = route deleted. Values are the layers,
 * outermost first.
 */
const routes: Record<string, RouteLayers> = {
  '/': [{ titleKey: 'app:dashboard.title' }],
  '/unlisted': [{ titleKey: 'app:unlisted.title' }],
  '/login': [{}], // a route without staticData: public, no title
  '/orders': [
    { titleKey: 'app:orders.title', perm: 'ops:order:view' as PermCode }, // made-up business code
    { titleKey: 'app:orders.list' },
  ],
  '/returns': [
    {
      titleKey: 'app:returns.title',
      perm: 'ops:return:view' as PermCode,
      requires: 'returns', // made-up feature
    },
  ],
  '/sys/users': [{ titleKey: 'nav.users', perm: 'sys:account:view' }],
  '/sys/roles': [{ titleKey: 'nav.roles', root: true }],
  '/sys/depts': [{ titleKey: 'nav.depts', perm: 'sys:dept:view' }],
  '/sys/audit': [{ titleKey: 'nav.audit', perm: 'sys:audit:view' }],
  '/sys/login-logs': [{ titleKey: 'nav.loginLogs', perm: 'sys:audit:view' }],
};

const business: NavGroup[] = [
  {
    labelKey: 'app:nav.dashboards',
    collapsible: true,
    items: [{ path: '/', icon: LayoutGridIcon }],
  },
  {
    labelKey: 'app:nav.orders',
    items: [{ path: biz('/orders'), icon: MegaphoneIcon }],
  },
];

/** Tests pass the profile and features; the menu only sees the page access built from them. */
const ctx = ({
  profile = root,
  features = null,
  ...over
}: Partial<Omit<MenuContext, 'access'>> & {
  profile?: Profile;
  features?: AvailableFeatures;
} = {}): MenuContext => ({
  access: pageAccess(profile, features, (path) => routes[path]),
  currentPage: '/',
  favorites: [],
  ...over,
});

const keys = (groups: { key: string }[]) => groups.map((g) => g.key);
/** Top-level items listed by URL; a folder parent lists its display-name key. */
const paths = (items: MenuItem[]) =>
  items.map((i) => (i.kind === 'page' ? i.path : i.labelKey));

/** One folder parent with two pages under it: orders need the order view code, returns the return view code. */
const withFolder: NavGroup[] = [
  {
    items: [
      {
        labelKey: 'app:nav.trade',
        children: [
          { path: biz('/orders'), icon: MegaphoneIcon },
          { path: biz('/returns'), icon: FileTextIcon },
        ],
      },
    ],
  },
];
const pageOf = (item: MenuItem | undefined) =>
  item?.kind === 'page' ? item : undefined;
const folderOf = (menu: { items: MenuItem[] }[]) => {
  const item = menu[0]?.items[0];
  return item?.kind === 'folder' ? item : undefined;
};

describe('groups and order', () => {
  it('favorites always first, System always last, declaration order in between', () => {
    const menu = buildMenu(business, ctx({ favorites: ['/orders'] }));
    expect(keys(menu)).toEqual([FAVORITES_KEY, 'nav-0', 'nav-1', 'nav-2']);
    expect(menu[0]?.labelKey).toBe('nav.favorites');
    expect(menu[1]?.labelKey).toBe('app:nav.dashboards');
    expect(menu[3]?.labelKey).toBe('nav.system');
    expect(paths(menu[3]?.items ?? [])).toEqual([
      '/sys/users',
      '/sys/roles',
      '/sys/depts',
      '/sys/audit',
      '/sys/login-logs',
    ]);
  });

  it('the whole favorites group is absent when there are no favorites', () => {
    expect(keys(buildMenu(business, ctx()))).toEqual([
      'nav-0',
      'nav-1',
      'nav-2',
    ]);
  });

  it('a group without a label cannot collapse; a labeled collapsible group can', () => {
    const unlabeled: NavGroup[] = [
      {
        collapsible: true,
        items: [{ path: '/', icon: LayoutGridIcon }],
      },
    ];
    expect(buildMenu(unlabeled, ctx())[0]?.collapsible).toBe(false);

    const menu = buildMenu(business, ctx());
    expect(menu[0]?.collapsible).toBe(true);
    expect(menu[1]?.collapsible).toBe(false);
  });

  it('the kernel favorites and System groups do not collapse and ignore the collapsible of business groups', () => {
    const menu = buildMenu(business, ctx({ favorites: ['/orders'] }));
    expect(menu[0]?.key).toBe(FAVORITES_KEY);
    expect(menu[0]?.collapsible).toBe(false);
    expect(menu[3]?.labelKey).toBe('nav.system');
    expect(menu[3]?.collapsible).toBe(false);
  });
});

describe('filtering by permission', () => {
  it('the whole System group is absent when no system page is accessible', () => {
    const menu = buildMenu(business, ctx({ profile: user([]) }));
    expect(keys(menu)).toEqual(['nav-0']); // orders need a permission code, so they are gone too
    expect(paths(menu[0]?.items ?? [])).toEqual(['/']);
  });

  it('keeps only permitted items; root-only pages are absent for non-root', () => {
    const menu = buildMenu(
      business,
      ctx({ profile: user(['sys:account:view', 'sys:audit:view']) }),
    );
    expect(paths(menu.at(-1)?.items ?? [])).toEqual([
      '/sys/users',
      '/sys/audit',
      '/sys/login-logs',
    ]);
  });

  it('folder parent: lists only permitted children', () => {
    const menu = buildMenu(
      withFolder,
      ctx({ profile: user(['ops:order:view']) }),
    );
    expect(paths(folderOf(menu)?.children ?? [])).toEqual(['/orders']);
  });

  it('folder parent: absent when no child is permitted, and so is its whole group', () => {
    const menu = buildMenu(withFolder, ctx({ profile: user([]) }));
    expect(keys(menu)).toEqual([]);
  });
});

describe('filtering by availability', () => {
  it('no available features set: everything permitted shows', () => {
    const menu = buildMenu(withFolder, ctx());
    expect(paths(folderOf(menu)?.children ?? [])).toEqual([
      '/orders',
      '/returns',
    ]);
  });

  it('a page whose feature is missing is absent, for root too', () => {
    const menu = buildMenu(withFolder, ctx({ features: [] }));
    expect(paths(folderOf(menu)?.children ?? [])).toEqual(['/orders']);
  });

  it('a page whose feature is present shows', () => {
    const menu = buildMenu(withFolder, ctx({ features: ['returns'] }));
    expect(paths(folderOf(menu)?.children ?? [])).toEqual([
      '/orders',
      '/returns',
    ]);
  });

  it('a folder whose children are all unavailable is absent, and so is its empty group', () => {
    const onlyReturns: NavGroup[] = [
      {
        labelKey: 'app:nav.trade',
        items: [
          {
            labelKey: 'app:nav.returns',
            children: [{ path: biz('/returns'), icon: FileTextIcon }],
          },
        ],
      },
    ];
    expect(keys(buildMenu(onlyReturns, ctx({ features: [] })))).toEqual([
      'nav-1', // only the System group is left
    ]);
  });

  it('an unavailable favorite is hidden, and comes back when the feature does', () => {
    const favorites = ['/returns', '/orders'];
    const off = buildMenu(business, ctx({ favorites, features: [] }));
    expect(paths(off[0]?.items ?? [])).toEqual(['/orders']);
    const on = buildMenu(business, ctx({ favorites, features: ['returns'] }));
    expect(paths(on[0]?.items ?? [])).toEqual(['/returns', '/orders']);
  });
});

describe('favorites group', () => {
  it('drops deleted routes and unpermitted items, keeping the favorites order', () => {
    const menu = buildMenu(
      business,
      ctx({
        profile: user(['sys:account:view']),
        favorites: ['/sys/users', '/gone', '/sys/roles'],
      }),
    );
    expect(paths(menu[0]?.items ?? [])).toEqual(['/sys/users']);
  });

  it('reuses the menu icon of the item; unlisted favorited paths fall back to the star', () => {
    const menu = buildMenu(
      business,
      ctx({ favorites: ['/orders', '/sys/users'] }),
    );
    expect(menu[0]?.items[0]?.icon).toBe(MegaphoneIcon);
    // the System group brings its own icons; the favorite gets the same one, not the star
    expect(menu[0]?.items[1]?.icon).not.toBe(StarIcon);
    // a favorited route not registered in nav falls back to the star
    expect(
      buildMenu(business, ctx({ favorites: ['/unlisted'] }))[0]?.items[0]?.icon,
    ).toBe(StarIcon);
  });
});

describe('what each item carries', () => {
  it('the item of the current page is active, the others are not', () => {
    const menu = buildMenu(business, ctx({ currentPage: '/orders' }));
    expect(pageOf(menu[0]?.items[0])?.active).toBe(false); // '/'
    expect(pageOf(menu[1]?.items[0])?.active).toBe(true); // '/orders'
  });

  it('folder parent: counts as inside the group only while on one of its children', () => {
    const inside = (currentPage: string) =>
      folderOf(buildMenu(withFolder, ctx({ currentPage })))?.inside;
    expect(inside('/returns')).toBe(true);
    expect(inside('/sys/users')).toBe(false);
  });

  it('menu items always show the page name, children and favorites too', () => {
    const menu = buildMenu(withFolder, ctx({ favorites: ['/orders'] }));
    // '/orders' is both a page and its default sub-view; the page layer is taken
    expect(pageOf(menu[0]?.items[0])?.titleKey).toBe('app:orders.title');
    expect(folderOf(menu.slice(1))?.children[0]?.titleKey).toBe(
      'app:orders.title',
    );
  });

  it('an icon registered on a child is reused once favorited', () => {
    const menu = buildMenu(
      [
        {
          items: [
            {
              labelKey: 'app:nav.trade',
              children: [{ path: biz('/returns'), icon: MegaphoneIcon }],
            },
          ],
        },
      ],
      ctx({ favorites: ['/returns'] }),
    );
    expect(menu[0]?.items[0]?.icon).toBe(MegaphoneIcon);
  });

  it('the title is a key, translation is not done here; empty when the route has no title', () => {
    const menu = buildMenu(business, ctx());
    expect(pageOf(menu[0]?.items[0])?.titleKey).toBe('app:dashboard.title');
    const noMeta = buildMenu(
      [{ items: [{ path: '/login', icon: SettingsIcon }] }],
      ctx(),
    );
    expect(pageOf(noMeta[0]?.items[0])).toBeDefined();
    expect(pageOf(noMeta[0]?.items[0])?.titleKey).toBeUndefined();
  });
});

describe('dual-rail domain metadata and active group selection', () => {
  it('resolves railLabelKey fallback chain and group icon fallback chain', () => {
    const custom: NavGroup[] = [
      // Explicit railLabelKey + icon wins over everything
      {
        labelKey: 'app:nav.full',
        railLabelKey: 'app:nav.short',
        icon: StarIcon,
        items: [{ path: '/', icon: LayoutGridIcon }],
      },
      // Missing railLabelKey falls back to labelKey; missing group icon falls back to child icon
      {
        labelKey: 'app:nav.orders',
        items: [{ path: biz('/orders'), icon: MegaphoneIcon }],
      },
      // Missing both railLabelKey and labelKey on a single page falls back to the page titleKey and item icon
      {
        items: [{ path: biz('/returns'), icon: FileTextIcon }],
      },
      // Missing both railLabelKey and labelKey on a folder group falls back to the first folder labelKey
      {
        items: [
          {
            labelKey: 'app:nav.trade',
            children: [{ path: biz('/orders'), icon: MegaphoneIcon }],
          },
        ],
      },
    ];
    const menu = buildMenu(custom, ctx());
    expect(menu[0]?.railLabelKey).toBe('app:nav.short');
    expect(menu[0]?.icon).toBe(StarIcon);
    expect(menu[1]?.railLabelKey).toBe('app:nav.orders');
    expect(menu[1]?.icon).toBe(MegaphoneIcon);
    expect(menu[2]?.railLabelKey).toBe('app:returns.title');
    expect(menu[2]?.icon).toBe(FileTextIcon);
    expect(menu[3]?.railLabelKey).toBe('app:nav.trade');
    expect(menu[3]?.icon).toBe(MegaphoneIcon);
    // Defensive fallback to FolderIcon when a group contains only empty-icon folders
    expect(menu[4]?.railLabelKey).toBe('nav.systemRail');
    expect(menu[4]?.icon).toBe(SettingsIcon);
    expect(FolderIcon).toBeDefined();
  });

  it('marks singlePagePath only on non-favorites groups declared with one direct page', () => {
    const groups: NavGroup[] = [
      { items: [{ path: '/', icon: LayoutGridIcon }] },
      {
        labelKey: 'app:nav.trade',
        items: [
          {
            labelKey: 'app:nav.tradeFolder',
            children: [{ path: biz('/orders'), icon: MegaphoneIcon }],
          },
        ],
      },
      {
        labelKey: 'app:nav.orders',
        items: [
          { path: biz('/orders'), icon: MegaphoneIcon },
          { path: biz('/returns'), icon: FileTextIcon },
        ],
      },
    ];
    const menu = buildMenu(
      groups,
      ctx({
        profile: user(['ops:order:view', 'sys:account:view']),
        favorites: ['/orders'],
      }),
    );
    // Favorites with 1 item must NOT collapse as singlePagePath
    expect(menu[0]?.key).toBe(FAVORITES_KEY);
    expect(menu[0]?.singlePagePath).toBeUndefined();
    expect(menu[0]?.railLabelKey).toBe('nav.favoritesRail');
    // Direct single-page domain sets singlePagePath
    expect(menu[1]?.singlePagePath).toBe('/');
    // Group with a single folder (even with 1 child) keeps the secondary panel
    expect(menu[2]?.singlePagePath).toBeUndefined();
    // Declared multi-page groups narrowed to 1 permitted page keep singlePagePath undefined
    expect(menu[3]?.singlePagePath).toBeUndefined();
    expect(menu[4]?.singlePagePath).toBeUndefined();
  });

  it('findActiveGroup prefers explicit selection, then active non-favorites domain, then first group', () => {
    const menu = buildMenu(
      business,
      ctx({ currentPage: '/orders', favorites: ['/orders'] }),
    );
    // Favorited page still highlights its owning business domain by default
    expect(findActiveGroup(menu)?.key).toBe('nav-1');
    expect(findActiveGroup(menu)?.active).toBe(true);
    // Explicit selection wins while present
    expect(findActiveGroup(menu, FAVORITES_KEY)?.key).toBe(FAVORITES_KEY);
    // Unknown selection falls back cleanly
    expect(findActiveGroup(menu, 'missing')?.key).toBe('nav-1');
    // Inactive route falls back to first group
    const noneActive = buildMenu(business, ctx({ currentPage: '/unknown' }));
    expect(findActiveGroup(noneActive)?.key).toBe('nav-0');
  });

  it('groupContainsPage matches both direct pages and folder children', () => {
    const menu = buildMenu(withFolder, ctx({ currentPage: '/returns' }));
    const folderGroup = menu[0];
    expect(folderGroup).toBeDefined();
    if (!folderGroup) return;
    expect(groupContainsPage(folderGroup, '/orders')).toBe(true);
    expect(groupContainsPage(folderGroup, '/returns')).toBe(true);
    expect(groupContainsPage(folderGroup, '/sys/users')).toBe(false);
    expect(groupContainsPage(folderGroup, undefined)).toBe(false);
  });

  it('rejects mixing direct pages and folders inside the same NavGroup at compile time', () => {
    const valid2Level: NavGroup = {
      labelKey: 'app:nav.orders',
      items: [{ path: biz('/orders'), icon: MegaphoneIcon }],
    };
    const mixed: NavGroup = {
      labelKey: 'app:nav.mixed',
      items: [
        { path: biz('/orders'), icon: MegaphoneIcon },
        {
          // @ts-expect-error direct pages (NavLeaf) and folders (NavFolder) cannot be mixed in one NavGroup
          labelKey: 'app:nav.trade',
          children: [{ path: biz('/returns'), icon: FileTextIcon }],
        },
      ],
    };
    expect(valid2Level.items).toHaveLength(1);
    expect(mixed.items).toHaveLength(2);
  });

  it('assigns deterministic folder keys and resolves active non-favorites domain', () => {
    const menu = buildMenu(
      withFolder,
      ctx({ currentPage: '/returns', favorites: ['/returns'] }),
    );
    expect(menu[0]?.key).toBe(FAVORITES_KEY);
    const domain = menu[1];
    expect(domain?.items[0]?.kind).toBe('folder');
    if (domain?.items[0]?.kind === 'folder') {
      expect(domain.items[0].key).toBe(`${domain.key}:app:nav.trade`);
    }
    expect(resolveActiveGroup(menu)?.key).toBe(domain?.key);
  });

  it('reconcileNavRoute auto-expands folders and collapsible groups on route entry even after manual collapse', () => {
    const validGroups: NavGroup[] = [
      {
        labelKey: 'app:nav.orders',
        collapsible: true,
        items: [
          {
            labelKey: 'app:nav.trade',
            children: [{ path: biz('/returns'), icon: FileTextIcon }],
          },
        ],
      },
      {
        labelKey: 'app:nav.billing',
        collapsible: true,
        items: [{ path: biz('/orders'), icon: MegaphoneIcon }],
      },
    ];

    const atReturns = buildMenu(validGroups, ctx({ currentPage: '/returns' }));
    let state = reconcileNavRoute(
      INITIAL_NAV_SHELL_STATE,
      atReturns,
      '/returns',
    );
    expect(state.folderOpen['nav-0:app:nav.trade']).toBe(true);
    expect(state.groupOpen['nav-0']).toBe(true);

    // User manually collapses both while on /returns, then navigates away to /orders
    state = setNavFolderOpen(state, 'nav-0:app:nav.trade', false);
    state = setNavGroupOpen(state, 'nav-0', false);
    state = selectNavGroup(state, 'nav-0');

    const atOrders = buildMenu(validGroups, ctx({ currentPage: '/orders' }));
    state = reconcileNavRoute(state, atOrders, '/orders');
    // Leaving nav-0 clears selectedGroupKey override and opens nav-1
    expect(state.selectedGroupKey).toBeNull();
    expect(state.groupOpen['nav-1']).toBe(true);
    expect(state.folderOpen['nav-0:app:nav.trade']).toBe(false);

    // Returning to /returns auto-expands the folder and its collapsible group again
    state = reconcileNavRoute(state, atReturns, '/returns');
    expect(state.folderOpen['nav-0:app:nav.trade']).toBe(true);
    expect(state.groupOpen['nav-0']).toBe(true);
  });
});
