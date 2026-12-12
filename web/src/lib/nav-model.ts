import {
  Building2Icon,
  LogInIcon,
  type LucideIcon,
  ScrollTextIcon,
  ShieldIcon,
  StarIcon,
  UsersIcon,
} from 'lucide-react';
import type { NavGroup, NavLeaf } from '@/nav';
import { visibleFavorites } from './favorites';
import type { PageAccess } from './page-access';
import { pageTitleKey } from './route-meta';

/**
 * Every rule for what the sidebar shows, computed and then handed to the component to draw; the component has no
 * filter/map. It computes and does not draw, so it can be unit-tested directly (this repo has no component rendering
 * tests, and a rule living in JSX is a rule without coverage).
 *
 * The kernel owns only two groups: **My Favorites** always first (driven by user settings, not a build-time list) and
 * **System** always last (overwritten as a whole on kernel upgrades). Everything in between is the `nav.ts` list, in
 * declaration order; the workbench is among them too, since it is a business page (the derived repo decides what its
 * landing page shows) and its menu entry has no reason to belong to the kernel.
 */

/** Key of the favorites group: the component uses it to recognise that this group needs the drag-to-sort container. */
export const FAVORITES_KEY = 'fav';

/**
 * The System group ranks with business groups: it has a label just like them, only its position is always last. It
 * deliberately gets no divider and is not pinned to the bottom: that would read it as a different kind of thing, and it
 * is not. It does not collapse (nor does the favorites group); its label is only a heading. A derived repo enabling
 * `collapsible` on its own groups does not extend that to these two kernel groups.
 */
const SYS_GROUP: NavGroup = {
  labelKey: 'nav.system',
  items: [
    { path: '/sys/users', icon: UsersIcon },
    { path: '/sys/roles', icon: ShieldIcon },
    { path: '/sys/depts', icon: Building2Icon },
    { path: '/sys/audit', icon: ScrollTextIcon },
    { path: '/sys/login-logs', icon: LogInIcon },
  ],
};

/**
 * A page's menu item, ready to draw. When `titleKey` is missing, `path` is the fallback; translation happens in the
 * component.
 */
export type MenuPage = {
  kind: 'page';
  /**
   * Route path. Its type shares the list's source, so the component's `<Link to>` needs no further cast; favorites are
   * arbitrary strings from the server, and the only cast is below, where they are taken in.
   */
  path: NavLeaf['path'];
  titleKey?: string;
  icon: LucideIcon;
  /** Whether this is the current page (being on one of its sub-views counts too) */
  active: boolean;
};

/** Folder parent: not a page itself, only expands and collapses. */
export type MenuFolder = {
  kind: 'folder';
  key: string;
  labelKey: string;
  icon?: LucideIcon;
  /**
   * Whether the user is currently on one of its children. The navigation state reconciler uses it to expand the folder
   * on entry without overriding manual toggles while staying on the same page.
   */
  inside: boolean;
  /** Permitted children, at least one; a parent with none is absent */
  children: MenuPage[];
};

export type MenuItem = MenuPage | MenuFolder;

export type MenuGroup = {
  key: string;
  /** Omitted = this group shows no group name (flat) */
  labelKey?: string;
  /** True when any page inside this group matches the active route */
  active: boolean;
  /** True for non-favorites groups declared with a single direct page (omits redundant group breadcrumb prefix). */
  singlePage: boolean;
  /** Collapsing needs a clickable handle, and the handle is the label: a group without a label cannot collapse */
  collapsible: boolean;
  items: MenuItem[];
};

export type MenuContext = {
  /** Which pages may get an entry, and their metadata for titles (lib/page-access.ts) */
  access: PageAccess;
  /**
   * URL of the current page, from currentPageOf in lib/route-meta.ts: on a sub-view it is the URL of the page it belongs
   * to, so the menu still marks that page.
   */
  currentPage: string | undefined;
  /** Raw favorites list (unfiltered, in favorites order) */
  favorites: readonly string[];
};

/**
 * Computes the groups the sidebar shows. `groups` is passed in by the caller (the component passes the `nav.ts` list,
 * tests pass their own), and this function appends the kernel's System group last.
 *
 * Filtering does only three things: pages that cannot be opened (lib/page-access.ts) are absent, parents whose
 * children are all gone are absent, and groups left empty are absent (an empty heading taking up space is only noise).
 */
export function buildMenu(
  groups: readonly NavGroup[],
  ctx: MenuContext,
): MenuGroup[] {
  const all = [...groups, SYS_GROUP];
  // Every menu page carries its own icon so My Favorites reuses it; a favorited page not listed in the menu falls
  // back to the star.
  const icons = new Map<string, LucideIcon>();
  for (const group of all) {
    for (const item of group.items) {
      for (const leaf of 'labelKey' in item ? item.children : [item]) {
        if (leaf.icon) icons.set(leaf.path, leaf.icon);
      }
    }
  }

  const out: MenuGroup[] = [];
  const favorites = visibleFavorites(ctx.favorites, ctx.access);
  if (favorites.length > 0) {
    const favoriteItems: MenuPage[] = favorites.map((path) =>
      // Items with no icon in the list fall back to the star: the favorites group needs some icon, and when grouped
      // on its own panel it preserves each page's icon or falls back to the star.
      toPage(
        { path: path as NavLeaf['path'], icon: icons.get(path) ?? StarIcon },
        ctx,
      ),
    );
    out.push({
      key: FAVORITES_KEY,
      labelKey: 'nav.favorites',
      active: isGroupActive(favoriteItems),
      singlePage: false,
      collapsible: false,
      items: favoriteItems,
    });
  }
  all.forEach((group, i) => {
    const groupKey = `nav-${i}`;
    const items: MenuItem[] = [];
    for (const item of group.items) {
      if (!('labelKey' in item)) {
        if (ctx.access.canOpen(item.path)) {
          items.push(toPage(item, ctx));
        }
        continue;
      }
      // A parent has no permission of its own: it is present when any child is accessible.
      const children = item.children
        .filter((child) => ctx.access.canOpen(child.path))
        .map((child) => toPage(child, ctx));
      if (children.length === 0) continue;
      items.push({
        kind: 'folder',
        key: `${groupKey}:${item.labelKey}`,
        labelKey: item.labelKey,
        icon: item.icon,
        inside: children.some((child) => child.active),
        children,
      });
    }
    if (items.length === 0) return;
    const declaredSinglePage =
      group.items.length === 1 &&
      group.items[0] !== undefined &&
      !('labelKey' in group.items[0]);
    const singlePage =
      declaredSinglePage && items.length === 1 && items[0]?.kind === 'page';
    out.push({
      key: groupKey,
      labelKey: group.labelKey,
      active: isGroupActive(items),
      singlePage,
      collapsible: Boolean(group.labelKey && group.collapsible),
      items,
    });
  });
  return out;
}

export type PageNavContext = {
  icon: LucideIcon;
  /** Omitted for single-page domains (such as Overview -> /) and unlabeled groups. */
  groupLabelKey?: string;
  /** Present when the page lives inside a 3-level NavFolder. */
  folderLabelKey?: string;
};

/**
 * Resolves the active page's icon and breadcrumb hierarchy from the built menu. Searches non-favorites groups first
 * so favorited pages show their owning domain context, falling back to favorites for unlisted favorited routes.
 */
export function findPageContext(
  groups: readonly MenuGroup[],
  pagePath: string | undefined,
): PageNavContext | undefined {
  if (!pagePath) return undefined;
  const ordered = [
    ...groups.filter((g) => g.key !== FAVORITES_KEY),
    ...groups.filter((g) => g.key === FAVORITES_KEY),
  ];
  for (const group of ordered) {
    const groupLabelKey =
      group.key !== FAVORITES_KEY && !group.singlePage
        ? group.labelKey
        : undefined;
    for (const item of group.items) {
      if (item.kind === 'page') {
        if (item.path === pagePath) {
          return { icon: item.icon, groupLabelKey };
        }
        continue;
      }
      const child = item.children.find((c) => c.path === pagePath);
      if (child) {
        return {
          icon: child.icon,
          groupLabelKey,
          folderLabelKey: item.labelKey,
        };
      }
    }
  }
  return undefined;
}

export type NavShellState = {
  folderOpen: Record<string, boolean>;
  groupOpen: Record<string, boolean>;
};

export const INITIAL_NAV_SHELL_STATE: NavShellState = {
  folderOpen: {},
  groupOpen: {},
};

/**
 * Reconciles navigation shell state on a route change: auto-expands any folder or collapsible group containing the
 * destination page across both desktop sidebar and mobile drawer.
 */
export function reconcileNavRoute(
  state: NavShellState,
  groups: readonly MenuGroup[],
): NavShellState {
  let nextFolderOpen: Record<string, boolean> | undefined;
  let nextGroupOpen: Record<string, boolean> | undefined;

  for (const group of groups) {
    if (
      group.collapsible &&
      group.active &&
      state.groupOpen[group.key] !== true
    ) {
      nextGroupOpen ??= { ...state.groupOpen };
      nextGroupOpen[group.key] = true;
    }
    for (const item of group.items) {
      if (
        item.kind === 'folder' &&
        item.inside &&
        state.folderOpen[item.key] !== true
      ) {
        nextFolderOpen ??= { ...state.folderOpen };
        nextFolderOpen[item.key] = true;
      }
    }
  }

  if (!nextFolderOpen && !nextGroupOpen) {
    return state;
  }
  return {
    folderOpen: nextFolderOpen ?? state.folderOpen,
    groupOpen: nextGroupOpen ?? state.groupOpen,
  };
}

export const setNavFolderOpen = (
  state: NavShellState,
  id: string,
  open: boolean,
): NavShellState =>
  state.folderOpen[id] === open
    ? state
    : { ...state, folderOpen: { ...state.folderOpen, [id]: open } };

export const setNavGroupOpen = (
  state: NavShellState,
  key: string,
  open: boolean,
): NavShellState =>
  state.groupOpen[key] === open
    ? state
    : { ...state, groupOpen: { ...state.groupOpen, [key]: open } };

const isGroupActive = (items: readonly MenuItem[]): boolean =>
  items.some((item) => (item.kind === 'page' ? item.active : item.inside));

/** Menu items always show the page name: the list holds only pages, never sub-views. */
const toPage = (leaf: NavLeaf, ctx: MenuContext): MenuPage => ({
  kind: 'page',
  path: leaf.path,
  titleKey: pageTitleKey(ctx.access.layersOf(leaf.path) ?? []),
  icon: leaf.icon,
  active: ctx.currentPage === leaf.path,
});
