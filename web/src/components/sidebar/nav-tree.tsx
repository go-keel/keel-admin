import { Link } from '@tanstack/react-router';
import { ChevronRightIcon, FolderIcon, StarIcon } from 'lucide-react';
import { type ReactElement, type ReactNode, useState } from 'react';
import { NAV_FOCUS_RING, useShellNav } from '@/components/shell-nav-context';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { tDynamic } from '@/lib/i18n';
import {
  FAVORITES_KEY,
  type MenuFolder,
  type MenuGroup,
  type MenuItem,
  type MenuPage,
} from '@/lib/nav-model';
import { cn } from '@/lib/utils';
import { SortableFavorites } from './sortable-favorites';

const MOTION_EASE = 'ease-[cubic-bezier(0.16,1,0.3,1)]';

const FLYOUT_SURFACE_CLASS =
  'gap-0 overflow-hidden rounded-lg border border-sidebar-border bg-sidebar p-0 text-sidebar-foreground shadow-xl ring-0 duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] data-closed:duration-100';

const pageTitleOf = (item: MenuPage): string =>
  item.titleKey ? tDynamic(item.titleKey, item.path) : item.path;

/** Icon button with flyout popover used by collapsed icon-rail folder and favorites items. */
function CollapsedRailFlyout({
  label,
  active,
  open,
  onOpenChange,
  icon,
  children,
}: {
  label: string;
  active: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  icon: ReactElement;
  children: ReactNode;
}) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <SidebarMenuButton
            tooltip={open ? undefined : label}
            isActive={active || open}
            aria-label={label}
            aria-expanded={open}
            aria-current={active ? 'true' : undefined}
            className={cn(
              'relative text-sidebar-foreground/80',
              NAV_FOCUS_RING,
            )}
          />
        }
      >
        {icon}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-1 bottom-1 size-1 rounded-full bg-current opacity-55"
        />
      </PopoverTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={10}
        className={cn('w-56', FLYOUT_SURFACE_CLASS)}
      >
        <div className="flex h-9 items-center border-b border-sidebar-border px-3 text-xs font-semibold text-sidebar-foreground/65">
          <span className="truncate">{label}</span>
        </div>
        {children}
      </PopoverContent>
    </Popover>
  );
}

/** Single page link row using shadcn `SidebarMenuButton`. */
function SidebarPageLink({
  item,
  title,
  inFlyout = false,
  onNavigate,
}: {
  item: MenuPage;
  title: string;
  inFlyout?: boolean;
  onNavigate?: () => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const Icon = item.icon;
  const mobile = isMobile && !inFlyout;

  return (
    <SidebarMenuButton
      isActive={item.active}
      tooltip={inFlyout ? undefined : title}
      className={cn(
        NAV_FOCUS_RING,
        mobile && 'min-h-11 py-2',
        !item.active && 'text-sidebar-foreground/80 hover:bg-sidebar-accent/75',
      )}
      render={
        <Link
          to={item.path}
          aria-current={item.active ? 'page' : undefined}
          onClick={() => {
            setOpenMobile(false);
            onNavigate?.();
          }}
        />
      }
    >
      <Icon />
      <span>{title}</span>
    </SidebarMenuButton>
  );
}

function SidebarNavFolder({
  item,
  collapsed,
  flyoutOpen,
  onFlyoutOpenChange,
}: {
  item: MenuFolder;
  collapsed: boolean;
  flyoutOpen: boolean;
  onFlyoutOpenChange: (open: boolean) => void;
}) {
  const { isMobile, setOpenMobile } = useSidebar();
  const { isFolderOpen, setFolderOpen } = useShellNav();
  const open = isFolderOpen(item.key, item.inside);

  const Icon = item.icon;
  const label = tDynamic(item.labelKey, item.labelKey);

  if (collapsed) {
    const FolderItemIcon = Icon ?? FolderIcon;
    return (
      <SidebarMenuItem>
        <CollapsedRailFlyout
          label={label}
          active={item.inside}
          open={flyoutOpen}
          onOpenChange={onFlyoutOpenChange}
          icon={<FolderItemIcon />}
        >
          <SidebarMenu className="p-2">
            {item.children.map((child) => (
              <SidebarMenuItem key={child.path}>
                <SidebarPageLink
                  item={child}
                  title={pageTitleOf(child)}
                  inFlyout
                  onNavigate={() => onFlyoutOpenChange(false)}
                />
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </CollapsedRailFlyout>
      </SidebarMenuItem>
    );
  }

  return (
    <SidebarMenuItem>
      <Collapsible
        open={open}
        onOpenChange={(next) => setFolderOpen(item.key, next)}
      >
        <CollapsibleTrigger
          render={
            <SidebarMenuButton
              className={cn(
                'group/folder text-sidebar-foreground/80 hover:bg-sidebar-accent/75',
                isMobile && 'min-h-11 py-2',
                NAV_FOCUS_RING,
              )}
            />
          }
        >
          {Icon ? <Icon /> : null}
          <span>{label}</span>
          <ChevronRightIcon
            className={cn(
              'ml-auto size-3.5 shrink-0 transition-transform duration-200 group-data-panel-open/folder:rotate-90',
              MOTION_EASE,
            )}
          />
        </CollapsibleTrigger>
        <CollapsibleContent
          data-keel-motion=""
          className={cn(
            'h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 data-starting-style:h-0 data-starting-style:opacity-0 data-ending-style:h-0 data-ending-style:opacity-0',
            MOTION_EASE,
          )}
        >
          <SidebarMenuSub className="gap-0 border-sidebar-border/80">
            {item.children.map((child) => {
              const ChildIcon = child.icon;
              return (
                <SidebarMenuSubItem key={child.path}>
                  <SidebarMenuSubButton
                    isActive={child.active}
                    className={cn(
                      NAV_FOCUS_RING,
                      isMobile ? 'min-h-11 py-2' : 'h-8',
                      !child.active &&
                        'text-sidebar-foreground/80 hover:bg-sidebar-accent/75',
                    )}
                    render={
                      <Link
                        to={child.path}
                        aria-current={child.active ? 'page' : undefined}
                        onClick={() => setOpenMobile(false)}
                      />
                    }
                  >
                    <ChildIcon />
                    <span>{pageTitleOf(child)}</span>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              );
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </Collapsible>
    </SidebarMenuItem>
  );
}

function GroupMenuItems({
  group,
  collapsed,
  flyoutId,
  setFlyoutId,
}: {
  group: MenuGroup;
  collapsed: boolean;
  flyoutId: string | null;
  setFlyoutId: (id: string | null) => void;
}) {
  const renderItem = (item: MenuItem) =>
    item.kind === 'page' ? (
      <SidebarMenuItem key={item.path}>
        <SidebarPageLink item={item} title={pageTitleOf(item)} />
      </SidebarMenuItem>
    ) : (
      <SidebarNavFolder
        key={item.key}
        item={item}
        collapsed={collapsed}
        flyoutOpen={flyoutId === item.key}
        onFlyoutOpenChange={(open) => setFlyoutId(open ? item.key : null)}
      />
    );

  return <SidebarMenu>{group.items.map(renderItem)}</SidebarMenu>;
}

/** Vertical grouped navigation tree rendered inside shadcn `SidebarContent`. */
export function GroupedNavTree() {
  const { state, isMobile } = useSidebar();
  const { groups, isGroupOpen, setGroupOpen } = useShellNav();
  const [flyoutId, setFlyoutId] = useState<string | null>(null);
  const collapsed = state === 'collapsed' && !isMobile;

  return (
    <>
      {groups.map((group) => {
        const groupLabel = group.labelKey
          ? tDynamic(group.labelKey, group.labelKey)
          : '';

        if (group.key === FAVORITES_KEY) {
          const items = group.items
            .filter((i): i is MenuPage => i.kind === 'page')
            .map((item) => ({
              item,
              title: pageTitleOf(item),
            }));

          return (
            <SidebarGroup key={group.key}>
              <SidebarGroupLabel className="h-7 text-[11px] text-sidebar-foreground/60 group-data-[collapsible=icon]:pointer-events-none">
                {groupLabel}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                {collapsed ? (
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <CollapsedRailFlyout
                        label={groupLabel}
                        active={group.active}
                        open={flyoutId === FAVORITES_KEY}
                        onOpenChange={(open) =>
                          setFlyoutId(open ? FAVORITES_KEY : null)
                        }
                        icon={<StarIcon />}
                      >
                        <div className="max-h-[70vh] overflow-y-auto p-2">
                          <SidebarMenu>
                            {items.map(({ item, title }) => (
                              <SidebarMenuItem key={item.path}>
                                <SidebarPageLink
                                  item={item}
                                  title={title}
                                  inFlyout
                                  onNavigate={() => setFlyoutId(null)}
                                />
                              </SidebarMenuItem>
                            ))}
                          </SidebarMenu>
                        </div>
                      </CollapsedRailFlyout>
                    </SidebarMenuItem>
                  </SidebarMenu>
                ) : (
                  <SortableFavorites items={items} />
                )}
              </SidebarGroupContent>
            </SidebarGroup>
          );
        }

        if (!group.labelKey) {
          return (
            <SidebarGroup key={group.key}>
              <SidebarGroupContent>
                <GroupMenuItems
                  group={group}
                  collapsed={collapsed}
                  flyoutId={flyoutId}
                  setFlyoutId={setFlyoutId}
                />
              </SidebarGroupContent>
            </SidebarGroup>
          );
        }

        if (group.collapsible) {
          const open = collapsed ? true : isGroupOpen(group.key);
          return (
            <Collapsible
              key={group.key}
              open={open}
              onOpenChange={(next) => setGroupOpen(group.key, next)}
            >
              <SidebarGroup>
                <CollapsibleTrigger
                  render={
                    <SidebarGroupLabel
                      className={cn(
                        'group/section text-[11px] text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground group-data-[collapsible=icon]:pointer-events-none',
                        isMobile ? 'min-h-11 py-2' : 'h-7',
                        NAV_FOCUS_RING,
                      )}
                    />
                  }
                >
                  <span className="truncate">{groupLabel}</span>
                  <ChevronRightIcon
                    className={cn(
                      'ml-auto size-3.5 shrink-0 transition-transform duration-200 group-data-panel-open/section:rotate-90',
                      MOTION_EASE,
                    )}
                  />
                </CollapsibleTrigger>
                <CollapsibleContent
                  data-keel-motion=""
                  className={cn(
                    'h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 data-starting-style:h-0 data-starting-style:opacity-0 data-ending-style:h-0 data-ending-style:opacity-0',
                    MOTION_EASE,
                  )}
                >
                  <SidebarGroupContent>
                    <GroupMenuItems
                      group={group}
                      collapsed={collapsed}
                      flyoutId={flyoutId}
                      setFlyoutId={setFlyoutId}
                    />
                  </SidebarGroupContent>
                </CollapsibleContent>
              </SidebarGroup>
            </Collapsible>
          );
        }

        return (
          <SidebarGroup key={group.key}>
            <SidebarGroupLabel className="h-7 text-[11px] text-sidebar-foreground/60 group-data-[collapsible=icon]:pointer-events-none">
              {groupLabel}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <GroupMenuItems
                group={group}
                collapsed={collapsed}
                flyoutId={flyoutId}
                setFlyoutId={setFlyoutId}
              />
            </SidebarGroupContent>
          </SidebarGroup>
        );
      })}
    </>
  );
}
