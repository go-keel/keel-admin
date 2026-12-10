import { Link } from '@tanstack/react-router';
import { PinIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '@/components/brand-logo';
import { useShellNav } from '@/components/shell-nav-context';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent } from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { brandTitle } from '@/lib/brand';
import { FAVORITES_KEY, type MenuGroup } from '@/lib/nav-model';
import { cn } from '@/lib/utils';
import { SubNavItems } from './nav-tree';
import {
  FLYOUT_SURFACE_CLASS,
  groupFullLabel,
  groupRailLabel,
  MOTION_EASE,
  PopoverTooltipTrigger,
  RAIL_FOCUS_RING,
  SIDEBAR_PANEL_ID,
  SidebarCollapseToggle,
} from './shared';

const railTileClass = (highlighted: boolean, active: boolean) =>
  cn(
    'relative flex h-[52px] w-full flex-col items-center justify-center gap-1 rounded-md px-1 text-center transition-[colors,transform] duration-150 active:scale-[0.97]',
    RAIL_FOCUS_RING,
    highlighted
      ? 'bg-rail-active text-rail-active-foreground hover:bg-rail-active dark:hover:bg-rail-active hover:text-rail-active-foreground aria-expanded:bg-rail-active aria-expanded:text-rail-active-foreground'
      : active
        ? 'text-rail-active-foreground hover:bg-rail-active/60 dark:hover:bg-rail-active/60 hover:text-rail-active-foreground aria-expanded:bg-rail-active/60 aria-expanded:text-rail-active-foreground'
        : 'text-rail-foreground hover:bg-rail-active/60 dark:hover:bg-rail-active/60 hover:text-rail-active-foreground aria-expanded:bg-rail-active/60 aria-expanded:text-rail-active-foreground',
  );

function RailTileContent({
  group,
  active,
}: {
  group: MenuGroup;
  active: boolean;
}) {
  const Icon = group.icon;
  return (
    <>
      {active ? (
        <span
          aria-hidden="true"
          className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-keel-accent"
        />
      ) : null}
      <Icon className="size-[18px] shrink-0" strokeWidth={1.75} />
      <span className="w-full truncate text-[11.5px] leading-tight font-medium">
        {groupRailLabel(group)}
      </span>
    </>
  );
}

/** Dual-column desktop navigation: primary icon+label rail paired with a collapsible contextual sub-nav panel. */
export function DesktopDualRail() {
  const { t } = useTranslation();
  const {
    groups,
    activeGroup,
    viewedGroup,
    sidebarOpen,
    toggleSidebar,
    selectGroup,
    pinGroup,
  } = useShellNav();
  const [flyoutKey, setFlyoutKey] = useState<string | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const [pinFocusTick, setPinFocusTick] = useState(0);
  const title = brandTitle();

  const showSecondary = Boolean(sidebarOpen && viewedGroup);

  // Clear any collapsed flyout key when expanding so re-collapsing later never reopens a stale popover.
  useEffect(() => {
    if (sidebarOpen) {
      setFlyoutKey(null);
    }
  }, [sidebarOpen]);

  useEffect(() => {
    if (pinFocusTick === 0 || !sidebarOpen) return;
    const frame = requestAnimationFrame(() => {
      const firstFocusable = panelRef.current?.querySelector<HTMLElement>(
        'a[href], button:not([disabled])',
      );
      firstFocusable?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [pinFocusTick, sidebarOpen]);

  const renderRailItem = (group: MenuGroup, index: number) => {
    const isActiveDomain = activeGroup?.key === group.key;
    const isPanelTarget = Boolean(
      showSecondary && viewedGroup?.key === group.key,
    );
    const singlePath = group.singlePagePath;
    const fullLabel = groupFullLabel(group);
    const isFlyoutOpen = !sidebarOpen && flyoutKey === group.key;
    const highlighted =
      isPanelTarget || isFlyoutOpen || (isActiveDomain && !showSecondary);
    const divider =
      group.key === FAVORITES_KEY && index < groups.length - 1 ? (
        <div
          aria-hidden="true"
          className="my-1 w-8 shrink-0 border-b border-rail-border"
        />
      ) : null;

    if (singlePath) {
      return (
        <div key={group.key} className="flex w-full flex-col items-center">
          <Tooltip>
            <TooltipTrigger
              render={
                <Link
                  to={singlePath}
                  aria-current={isActiveDomain ? 'page' : undefined}
                  onClick={() => {
                    setFlyoutKey(null);
                    selectGroup(null);
                  }}
                  className={railTileClass(highlighted, isActiveDomain)}
                />
              }
            >
              <RailTileContent group={group} active={isActiveDomain} />
            </TooltipTrigger>
            <TooltipContent side="right">{fullLabel}</TooltipContent>
          </Tooltip>
          {divider}
        </div>
      );
    }

    if (sidebarOpen) {
      return (
        <div key={group.key} className="flex w-full flex-col items-center">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  aria-current={isActiveDomain ? 'true' : undefined}
                  aria-pressed={isPanelTarget}
                  onClick={() => {
                    setFlyoutKey(null);
                    selectGroup(group.key);
                  }}
                  className={railTileClass(highlighted, isActiveDomain)}
                />
              }
            >
              <RailTileContent group={group} active={isActiveDomain} />
            </TooltipTrigger>
            <TooltipContent side="right">{fullLabel}</TooltipContent>
          </Tooltip>
          {divider}
        </div>
      );
    }

    return (
      <div key={group.key} className="flex w-full flex-col items-center">
        <Popover
          open={isFlyoutOpen}
          onOpenChange={(open) => setFlyoutKey(open ? group.key : null)}
        >
          <PopoverTooltipTrigger
            label={fullLabel}
            popoverOpen={isFlyoutOpen}
            trigger={
              <Button
                type="button"
                variant="ghost"
                aria-label={fullLabel}
                aria-expanded={isFlyoutOpen}
                aria-current={isActiveDomain ? 'true' : undefined}
                className={railTileClass(highlighted, isActiveDomain)}
              />
            }
          >
            <RailTileContent group={group} active={isActiveDomain} />
          </PopoverTooltipTrigger>
          <PopoverContent
            side="right"
            align="start"
            sideOffset={10}
            className={cn(
              'w-(--keel-subnav-width,224px) min-w-56',
              FLYOUT_SURFACE_CLASS,
            )}
          >
            <div className="flex h-10 items-center justify-between border-b border-sidebar-border px-3.5">
              <span className="truncate text-sm font-semibold tracking-[-0.01em] text-sidebar-foreground">
                {fullLabel}
              </span>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t('nav.pinSubNav')}
                      className="size-7 text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                      onClick={() => {
                        pinGroup(group.key);
                        setPinFocusTick((n) => n + 1);
                        setFlyoutKey(null);
                      }}
                    />
                  }
                >
                  <PinIcon className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent side="right">
                  {t('nav.pinSubNav')}
                </TooltipContent>
              </Tooltip>
            </div>
            <div className="max-h-[70vh] overflow-y-auto px-2 py-2.5">
              <SubNavItems
                group={group}
                fixedFolders
                onNavigate={() => setFlyoutKey(null)}
              />
            </div>
          </PopoverContent>
        </Popover>
        {divider}
      </div>
    );
  };

  return (
    <div className="hidden md:flex shrink-0">
      <div className="sticky top-0 z-30 flex h-dvh w-(--keel-rail-width,68px) shrink-0 flex-col items-center border-r border-rail-border bg-rail text-rail-foreground select-none">
        <div className="flex h-12 w-full shrink-0 items-center justify-center border-b border-rail-border">
          <Tooltip>
            <TooltipTrigger
              render={
                <Link
                  to="/"
                  aria-label={title}
                  onClick={() => {
                    setFlyoutKey(null);
                    selectGroup(null);
                  }}
                  className={cn(
                    'flex size-9 items-center justify-center rounded-md transition-[colors,transform] duration-150 hover:bg-rail-active/70 active:scale-[0.97]',
                    RAIL_FOCUS_RING,
                  )}
                />
              }
            >
              <BrandLogo className="size-7 rounded-md object-contain ring-1 ring-rail-foreground/20" />
            </TooltipTrigger>
            <TooltipContent side="right">{title}</TooltipContent>
          </Tooltip>
        </div>

        <nav
          aria-label={t('nav.primaryNav')}
          className="flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-1.5 py-2.5"
        >
          {groups.map(renderRailItem)}
        </nav>

        <div className="flex h-12 w-full shrink-0 items-center justify-center border-t border-rail-border">
          <SidebarCollapseToggle
            mode="rail"
            sidebarOpen={sidebarOpen}
            onToggle={toggleSidebar}
          />
        </div>
      </div>

      <aside
        id={SIDEBAR_PANEL_ID}
        ref={panelRef}
        data-keel-motion=""
        aria-label={
          viewedGroup ? groupFullLabel(viewedGroup) : t('nav.primaryNav')
        }
        aria-hidden={!showSecondary}
        inert={!showSecondary}
        className={cn(
          'sticky top-0 flex h-dvh shrink-0 flex-col overflow-hidden bg-sidebar text-sidebar-foreground transition-[width,opacity,border-color] duration-200',
          MOTION_EASE,
          showSecondary
            ? 'w-(--keel-subnav-width,224px) border-r border-sidebar-border opacity-100'
            : 'w-0 border-r-0 border-transparent opacity-0',
        )}
      >
        {viewedGroup ? (
          <div
            key={viewedGroup.key}
            data-keel-motion=""
            className="flex h-full w-(--keel-subnav-width,224px) shrink-0 animate-[keel-panel-in_160ms_cubic-bezier(0.16,1,0.3,1)] flex-col"
          >
            <div className="flex h-12 shrink-0 items-center border-b border-sidebar-border px-4">
              <span className="truncate text-sm font-semibold tracking-[-0.01em] text-sidebar-foreground">
                {groupFullLabel(viewedGroup)}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto px-2 py-3">
              <SubNavItems group={viewedGroup} fixedFolders />
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
