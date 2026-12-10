import {
  Building2Icon,
  FolderIcon,
  LogInIcon,
  type LucideIcon,
  ScrollTextIcon,
  SettingsIcon,
  ShieldIcon,
  StarIcon,
  UsersIcon,
} from 'lucide-react';
import type { NavGroup, NavLeaf } from '@/nav';
import { visibleFavorites } from './favorites';
import type { Profile } from './perm';
import { canEnter, pageTitleKey, type RouteLayers } from './route-meta';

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
  railLabelKey: 'nav.systemRail',
  icon: SettingsIcon,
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
  /** Short label key for the 68px primary rail (falls back to labelKey or single-page titleKey) */
  railLabelKey?: string;
  /** Icon displayed on the 68px primary rail */
  icon: LucideIcon;
  /** True when any page inside this group matches the active route */
  active: boolean;
  /** Non-empty only for non-favorites domains containing a single direct page (clicking the rail navigates directly). */
  singlePagePath?: NavLeaf['path'];
  /** Collapsing needs a clickable handle, and the handle is the label: a group without a label cannot collapse */
  collapsible: boolean;
  items: MenuItem[];
};

export type MenuContext = {
  profile: Profile | undefined;
  /** Route metadata layers by URL, from routeLayersOf in lib/route-meta.ts */
  layersOf: (path: string) => RouteLayers | undefined;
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
 * Filtering does only three things: pages without permission are absent, parents whose children are all gone are
 * absent, and groups left empty are absent (an empty heading taking up space is only noise).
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
  const favorites = visibleFavorites(ctx.favorites, ctx.profile, ctx.layersOf);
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
      railLabelKey: 'nav.favoritesRail',
      icon: StarIcon,
      active: isGroupActive(favoriteItems),
      collapsible: false,
      items: favoriteItems,
    });
  }
  all.forEach((group, i) => {
    const groupKey = `nav-${i}`;
    const items: MenuItem[] = [];
    for (const item of group.items) {
      if (!('labelKey' in item)) {
        if (canEnter(ctx.profile, ctx.layersOf(item.path) ?? [])) {
          items.push(toPage(item, ctx));
        }
        continue;
      }
      // A parent has no permission of its own: it is present when any child is accessible.
      const children = item.children
        .filter((child) =>
          canEnter(ctx.profile, ctx.layersOf(child.path) ?? []),
        )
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
      declaredSinglePage && items.length === 1 && items[0]?.kind === 'page'
        ? items[0]
        : undefined;
    out.push({
      key: groupKey,
      labelKey: group.labelKey,
      railLabelKey:
        group.railLabelKey ?? group.labelKey ?? firstItemLabelKey(items),
      icon: resolveGroupIcon(group.icon, items),
      active: isGroupActive(items),
      singlePagePath: singlePage?.path,
      collapsible: Boolean(group.labelKey && group.collapsible),
      items,
    });
  });
  return out;
}

/** True when any page inside the group (direct page or folder child) matches `pagePath`. */
export function groupContainsPage(
  group: MenuGroup,
  pagePath: string | undefined,
): boolean {
  if (!pagePath) return false;
  return group.items.some((item) =>
    item.kind === 'page'
      ? item.path === pagePath
      : item.children.some((child) => child.path === pagePath),
  );
}

/** Picks the active owning domain: prefers a non-favorites domain so favorited pages keep their own domain highlighted. */
export function resolveActiveGroup(
  groups: readonly MenuGroup[],
): MenuGroup | undefined {
  return (
    groups.find((g) => g.key !== FAVORITES_KEY && g.active) ??
    groups.find((g) => g.active)
  );
}

/**
 * Picks which top-level domain the secondary panel displays: an explicit user selection wins while present; otherwise
 * prefer the active non-favorites domain, then any active domain, then the first domain.
 */
export function findActiveGroup(
  groups: readonly MenuGroup[],
  selectedGroupKey?: string | null,
): MenuGroup | undefined {
  if (selectedGroupKey) {
    const selected = groups.find((g) => g.key === selectedGroupKey);
    if (selected) return selected;
  }
  return resolveActiveGroup(groups) ?? groups[0];
}

export type NavShellState = {
  selectedGroupKey: string | null;
  folderOpen: Record<string, boolean>;
  groupOpen: Record<string, boolean>;
};

export const INITIAL_NAV_SHELL_STATE: NavShellState = {
  selectedGroupKey: null,
  folderOpen: {},
  groupOpen: {},
};

/**
 * Reconciles navigation shell state on a route change: clears an explicit dual-rail domain override once navigation
 * leaves that domain, and auto-expands any folder or collapsible group containing the destination page regardless of
 * which sidebar mode or drawer is currently mounted.
 */
export function reconcileNavRoute(
  state: NavShellState,
  groups: readonly MenuGroup[],
  currentPage: string | undefined,
): NavShellState {
  let selectedGroupKey = state.selectedGroupKey;
  if (selectedGroupKey) {
    const selected = groups.find((g) => g.key === selectedGroupKey);
    if (!selected || !groupContainsPage(selected, currentPage)) {
      selectedGroupKey = null;
    }
  }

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

  if (
    selectedGroupKey === state.selectedGroupKey &&
    !nextFolderOpen &&
    !nextGroupOpen
  ) {
    return state;
  }
  return {
    selectedGroupKey,
    folderOpen: nextFolderOpen ?? state.folderOpen,
    groupOpen: nextGroupOpen ?? state.groupOpen,
  };
}

export const selectNavGroup = (
  state: NavShellState,
  selectedGroupKey: string | null,
): NavShellState =>
  state.selectedGroupKey === selectedGroupKey
    ? state
    : { ...state, selectedGroupKey };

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

const firstItemLabelKey = (items: readonly MenuItem[]): string | undefined => {
  const first = items[0];
  if (!first) return undefined;
  return first.kind === 'page' ? first.titleKey : first.labelKey;
};

const resolveGroupIcon = (
  explicit: LucideIcon | undefined,
  items: readonly MenuItem[],
): LucideIcon => {
  if (explicit) return explicit;
  const firstItemIcon = items.find((item) => item.icon)?.icon;
  if (firstItemIcon) return firstItemIcon;
  const firstChildIcon = items
    .flatMap((item) => (item.kind === 'folder' ? item.children : []))
    .find((child) => child.icon)?.icon;
  return firstChildIcon ?? FolderIcon;
};

/** Menu items always show the page name: the list holds only pages, never sub-views. */
const toPage = (leaf: NavLeaf, ctx: MenuContext): MenuPage => ({
  kind: 'page',
  path: leaf.path,
  titleKey: pageTitleKey(ctx.layersOf(leaf.path) ?? []),
  icon: leaf.icon,
  active: ctx.currentPage === leaf.path,
});
