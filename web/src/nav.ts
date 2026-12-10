import {
  FolderTreeIcon,
  LayoutGridIcon,
  type LucideIcon,
  MegaphoneIcon,
  NewspaperIcon,
} from 'lucide-react';
import type { FileRouteTypes } from '@/routeTree.gen';

/**
 * Main menu list (assembly seam). A derived repo adds its business menus here without touching the sidebar component.
 *
 * Only paths and icons: titles and permission codes are in the routes' staticData (see lib/route-meta.ts), and the
 * sidebar filters visibility level by level from that staticData, so permission codes are written once. Menu items
 * always show the page name.
 *
 * Hierarchy depth is capped at 3 levels: 2-level (`NavGroup -> NavLeaf[]`) and 3-level (`NavGroup -> NavFolder[]`)
 * groups coexist across domains, while mixing direct pages and folders inside the same `NavGroup` is disallowed at
 * compile time.
 *
 * The kernel owns only two groups, neither here: **My favorites** always first (driven by user settings, not a
 * build-time list) and **System** always last. This list sits between them, rendered in declaration order.
 */
export type NavLeaf = {
  /**
   * Only real route paths are accepted: the type comes from the generated route tree, so a wrong path fails to compile.
   * Uses `to` rather than `fullPaths`: an `index.tsx` under a directory carries a trailing slash in the latter
   * (`/xxx/`), while `<Link to>` takes the normalised one (`/xxx`).
   *
   * Points to a page, not to a sub-view inside a page: sub-views are reached from the page's own tab bar.
   */
  path: FileRouteTypes['to'];
  icon: LucideIcon;
};

/**
 * A parent used only for grouping: not a page itself; forms the fixed three-level hierarchy (`NavGroup` ->
 * `NavFolder[]` -> `NavLeaf[]`), rendered as a fixed-expanded section in dual-rail Column 2 and a collapsible folder in
 * single-column/mobile trees. Nesting stops here, children have no children. Rules and reasons in `docs/admin/pages.md`,
 * "Sidebar menu".
 */
export type NavFolder = {
  /** i18n key of the display name: it has no route, so there is no staticData.titleKey */
  labelKey: string;
  icon?: LucideIcon;
  /** Each child is a separate page with its own required icon; when the user has permission for none of them, the
   * parent does not appear at all */
  children: NavLeaf[];
};

export type NavGroup = {
  /** i18n key of the group heading (single-column/mobile) and secondary panel title (dual-rail); omitting it
   * renders the group flat with no heading in single-column/mobile views */
  labelKey?: string;
  /** Short 2–4 character i18n key shown beneath the icon in the dual-rail primary rail; falls back to labelKey */
  railLabelKey?: string;
  /** Icon drawn in the dual-rail primary rail; falls back to the first accessible item icon or a generic folder */
  icon?: LucideIcon;
  /** Clicking the label collapses the group in single-column and mobile views when collapsible is true; ignored in
   * dual-rail mode */
  collapsible?: boolean;
  /** Either direct pages (Level 2) or grouping folders (Level 3); never mixed inside one group. */
  items: (NavLeaf & { children?: never })[] | NavFolder[];
};

export const nav: NavGroup[] = [
  // Overview domain holds `/` (and any dashboard/landing pages a derived repo adds) as a formal Level 1 domain,
  // keeping both columns consistent in dual-rail mode while letting a single-page domain navigate directly on rail
  // click.
  //
  // The landing page has one kernel rule: the logo and the error pages' "Back to home" all point to `/`, so it gets no
  // favorites star; the logo is its permanent entry. This follows the path, not the group it is in.
  {
    labelKey: 'app:nav.overview',
    railLabelKey: 'app:nav.overviewRail',
    icon: LayoutGridIcon,
    items: [{ path: '/', icon: LayoutGridIcon }],
  },
  // Example: delete after forking (the whole group). Level 3 business group (`NavGroup -> NavFolder -> NavLeaf[]`).
  {
    labelKey: 'app:nav.ops',
    railLabelKey: 'app:nav.opsRail',
    icon: MegaphoneIcon,
    items: [
      {
        labelKey: 'app:nav.notices',
        icon: MegaphoneIcon,
        children: [
          { path: '/notices/categories', icon: FolderTreeIcon },
          { path: '/notices', icon: NewspaperIcon },
        ],
      },
    ],
  },
];
