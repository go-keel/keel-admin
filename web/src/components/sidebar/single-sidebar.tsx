import { Link } from '@tanstack/react-router';
import { FolderIcon } from 'lucide-react';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '@/components/brand-logo';
import { useShellNav } from '@/components/shell-nav-context';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { brandTitle } from '@/lib/brand';
import { tDynamic } from '@/lib/i18n';
import { FAVORITES_KEY, type MenuGroup } from '@/lib/nav-model';
import { cn } from '@/lib/utils';
import { GroupedNavTree, SubNavItems, SubNavPageLink } from './nav-tree';
import {
  ActiveBar,
  CollapsedRailFlyout,
  groupFullLabel,
  MOTION_EASE,
  NAV_FOCUS_RING,
  pageTitleOf,
  SIDEBAR_PANEL_ID,
  SidebarCollapseToggle,
} from './shared';

function CollapsedSingleNav({ groups }: { groups: readonly MenuGroup[] }) {
  const [flyoutId, setFlyoutId] = useState<string | null>(null);

  return (
    <div className="flex flex-col items-center gap-1">
      {groups.map((group, index) => {
        const divider =
          index > 0 ? (
            <div
              aria-hidden="true"
              className="my-1.5 w-6 shrink-0 border-t border-sidebar-border/80"
            />
          ) : null;

        if (group.key === FAVORITES_KEY) {
          const FavIcon = group.icon;
          return (
            <Fragment key={group.key}>
              {divider}
              <CollapsedRailFlyout
                label={groupFullLabel(group)}
                active={group.active}
                open={flyoutId === FAVORITES_KEY}
                onOpenChange={(open) =>
                  setFlyoutId(open ? FAVORITES_KEY : null)
                }
                icon={<FavIcon className="size-4 shrink-0" />}
              >
                <div className="max-h-[70vh] overflow-y-auto p-2">
                  <SubNavItems
                    group={group}
                    onNavigate={() => setFlyoutId(null)}
                  />
                </div>
              </CollapsedRailFlyout>
            </Fragment>
          );
        }

        return (
          <Fragment key={group.key}>
            {divider}
            {group.items.map((item) => {
              if (item.kind === 'page') {
                const title = pageTitleOf(item);
                const Icon = item.icon;
                return (
                  <Tooltip key={item.path}>
                    <TooltipTrigger
                      render={
                        <Link
                          to={item.path}
                          aria-label={title}
                          aria-current={item.active ? 'page' : undefined}
                          onClick={() => setFlyoutId(null)}
                          className={cn(
                            'relative flex size-9 items-center justify-center rounded-md transition-[colors,transform] duration-150 active:scale-[0.97]',
                            NAV_FOCUS_RING,
                            item.active
                              ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                              : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground',
                          )}
                        />
                      }
                    >
                      {item.active ? <ActiveBar /> : null}
                      <Icon className="size-4 shrink-0" />
                    </TooltipTrigger>
                    <TooltipContent side="right">{title}</TooltipContent>
                  </Tooltip>
                );
              }

              const id = item.key;
              const label = tDynamic(item.labelKey, item.labelKey);
              const FolderItemIcon = item.icon ?? FolderIcon;
              return (
                <CollapsedRailFlyout
                  key={id}
                  label={label}
                  active={item.inside}
                  open={flyoutId === id}
                  onOpenChange={(open) => setFlyoutId(open ? id : null)}
                  icon={<FolderItemIcon className="size-4 shrink-0" />}
                >
                  <ul className="flex flex-col gap-0.5 p-2">
                    {item.children.map((child) => (
                      <li key={child.path}>
                        <SubNavPageLink
                          item={child}
                          title={pageTitleOf(child)}
                          onNavigate={() => setFlyoutId(null)}
                        />
                      </li>
                    ))}
                  </ul>
                </CollapsedRailFlyout>
              );
            })}
          </Fragment>
        );
      })}
    </div>
  );
}

/** Single-column desktop sidebar that switches between an expanded grouped tree and an icon rail with flyouts. */
export function DesktopSingleSidebar() {
  const { t } = useTranslation();
  const { groups, sidebarOpen, toggleSidebar } = useShellNav();
  const title = brandTitle();

  return (
    <aside
      id={SIDEBAR_PANEL_ID}
      data-keel-motion=""
      aria-label={t('nav.primaryNav')}
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col overflow-x-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 md:flex',
        MOTION_EASE,
        sidebarOpen
          ? 'w-(--keel-sidebar-width,232px)'
          : 'w-(--keel-sidebar-collapsed-width,56px)',
      )}
    >
      <div
        className={cn(
          'flex h-12 shrink-0 items-center border-b border-sidebar-border',
          sidebarOpen ? 'px-3' : 'justify-center',
        )}
      >
        <Tooltip>
          <TooltipTrigger
            render={
              <Link
                to="/"
                aria-label={title}
                className={cn(
                  'flex items-center rounded-md transition-[colors,transform] duration-150 active:scale-[0.97]',
                  sidebarOpen
                    ? 'min-w-0 flex-1 gap-2 py-1 pr-2'
                    : 'size-9 justify-center hover:bg-sidebar-accent/70',
                  NAV_FOCUS_RING,
                )}
              />
            }
          >
            <BrandLogo className="size-7 shrink-0 rounded-md object-contain ring-1 ring-border" />
            {sidebarOpen ? (
              <span className="truncate text-sm font-semibold">{title}</span>
            ) : null}
          </TooltipTrigger>
          {!sidebarOpen ? (
            <TooltipContent side="right">{title}</TooltipContent>
          ) : null}
        </Tooltip>
      </div>
      <nav
        aria-label={t('nav.primaryNav')}
        className={cn(
          'flex-1 overflow-y-auto',
          sidebarOpen ? 'p-2.5' : 'px-2 py-2.5',
        )}
      >
        {sidebarOpen ? (
          <div
            key="expanded"
            data-keel-motion=""
            className="animate-[keel-fade-in_150ms_ease-out]"
          >
            <GroupedNavTree groups={groups} />
          </div>
        ) : (
          <div
            key="collapsed"
            data-keel-motion=""
            className="animate-[keel-fade-in_150ms_ease-out]"
          >
            <CollapsedSingleNav groups={groups} />
          </div>
        )}
      </nav>
      <div
        className={cn(
          'flex h-12 shrink-0 items-center border-t border-sidebar-border',
          sidebarOpen ? 'px-2' : 'justify-center',
        )}
      >
        <SidebarCollapseToggle
          mode="single"
          sidebarOpen={sidebarOpen}
          onToggle={toggleSidebar}
        />
      </div>
    </aside>
  );
}
