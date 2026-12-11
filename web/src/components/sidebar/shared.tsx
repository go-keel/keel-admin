import {
  ChevronRightIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
} from 'lucide-react';
import { type ReactElement, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { tDynamic } from '@/lib/i18n';
import type { MenuGroup, MenuItem, MenuPage } from '@/lib/nav-model';
import { cn } from '@/lib/utils';

export const MOTION_EASE = 'ease-[cubic-bezier(0.16,1,0.3,1)]';

export const SIDEBAR_PANEL_ID = 'keel-sidebar-panel';

export const FLYOUT_SURFACE_CLASS =
  'gap-0 overflow-hidden rounded-lg border border-sidebar-border bg-sidebar p-0 text-sidebar-foreground shadow-xl ring-0 duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] data-closed:duration-100';

export const NAV_FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar';

export const RAIL_FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-keel-accent focus-visible:ring-offset-2 focus-visible:ring-offset-rail';

export const pageTitleOf = (item: MenuPage): string =>
  item.titleKey ? tDynamic(item.titleKey, item.path) : item.path;

const firstItemLabel = (items: readonly MenuItem[]): string => {
  const first = items[0];
  if (!first) return '';
  return first.kind === 'page'
    ? pageTitleOf(first)
    : tDynamic(first.labelKey, first.labelKey);
};

export const groupFullLabel = (group: MenuGroup): string => {
  if (group.labelKey) return tDynamic(group.labelKey, group.labelKey);
  if (group.railLabelKey)
    return tDynamic(group.railLabelKey, group.railLabelKey);
  return firstItemLabel(group.items);
};

export const groupRailLabel = (group: MenuGroup): string => {
  if (group.railLabelKey)
    return tDynamic(group.railLabelKey, group.railLabelKey);
  if (group.labelKey) return tDynamic(group.labelKey, group.labelKey);
  return firstItemLabel(group.items);
};

/** Left vertical keel-orange accent indicator shared by sidebar items and sortable favorites. */
export function ActiveBar({ className = 'left-0' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'absolute top-1.5 bottom-1.5 w-0.5 rounded-full bg-keel-accent',
        className,
      )}
    />
  );
}

/** Composes a tooltip and popover on the same icon trigger while suppressing the tooltip while open. */
export function PopoverTooltipTrigger({
  label,
  popoverOpen,
  side = 'right',
  trigger,
  children,
}: {
  label: string;
  popoverOpen: boolean;
  side?: 'right' | 'bottom';
  trigger: ReactElement;
  children: ReactNode;
}) {
  const [tipOpen, setTipOpen] = useState(false);

  return (
    <Tooltip open={!popoverOpen && tipOpen} onOpenChange={setTipOpen}>
      <TooltipTrigger render={<PopoverTrigger render={trigger} />}>
        {children}
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Icon button with flyout popover used by collapsed single-column navigation items. */
export function CollapsedRailFlyout({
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
      <PopoverTooltipTrigger
        label={label}
        popoverOpen={open}
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label={label}
            aria-expanded={open}
            aria-current={active ? 'true' : undefined}
            className={cn(
              'group/rail-pop relative rounded-md transition-[colors,transform] duration-150 active:scale-[0.97]',
              NAV_FOCUS_RING,
              active || open
                ? 'bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent dark:hover:bg-sidebar-accent hover:text-sidebar-accent-foreground aria-expanded:bg-sidebar-accent aria-expanded:text-sidebar-accent-foreground'
                : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/70 dark:hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground aria-expanded:bg-sidebar-accent aria-expanded:text-sidebar-accent-foreground',
            )}
          />
        }
      >
        {active ? <ActiveBar /> : null}
        {icon}
        <ChevronRightIcon
          aria-hidden="true"
          className="pointer-events-none absolute right-0.5 bottom-0.5 size-2.5 opacity-55 transition-opacity group-hover/rail-pop:opacity-90"
        />
      </PopoverTooltipTrigger>
      <PopoverContent
        side="right"
        align="start"
        sideOffset={10}
        className={cn('w-56', FLYOUT_SURFACE_CLASS)}
      >
        <div className="flex h-9 items-center border-b border-sidebar-border px-3 text-xs font-semibold text-muted-foreground">
          <span className="truncate">{label}</span>
        </div>
        {children}
      </PopoverContent>
    </Popover>
  );
}

/** Sidebar footer toggle shared by dual-rail and single-sidebar desktop modes. */
export function SidebarCollapseToggle({
  mode,
  sidebarOpen,
  onToggle,
}: {
  mode: 'rail' | 'single';
  sidebarOpen: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const label = t(sidebarOpen ? 'nav.collapseSidebar' : 'nav.expandSidebar');
  const expandedRow = mode === 'single' && sidebarOpen;
  const iconClass = mode === 'rail' ? 'size-[18px]' : 'size-4 shrink-0';
  const strokeWidth = mode === 'rail' ? 1.75 : undefined;

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            // No variant: ghost's aria-expanded colours (meant for menu triggers) would override the sidebar's own on a
            // dark rail or sidebar, and its hover once expanded.
            variant={null}
            size={expandedRow ? 'default' : 'icon-lg'}
            aria-label={label}
            aria-expanded={sidebarOpen}
            aria-controls={SIDEBAR_PANEL_ID}
            aria-keyshortcuts="["
            onClick={onToggle}
            className={cn(
              'rounded-md transition-[colors,transform] duration-150 active:scale-[0.97]',
              mode === 'rail'
                ? cn(
                    'text-rail-foreground hover:bg-rail-active/70 dark:hover:bg-rail-active/70 hover:text-rail-active-foreground',
                    RAIL_FOCUS_RING,
                  )
                : cn(
                    'text-muted-foreground hover:bg-sidebar-accent/70 dark:hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground',
                    expandedRow
                      ? 'w-full justify-start gap-2 px-2.5 font-normal text-sm'
                      : '',
                    NAV_FOCUS_RING,
                  ),
            )}
          />
        }
      >
        {expandedRow ? (
          <>
            <PanelLeftCloseIcon className={iconClass} />
            <span className="truncate">{label}</span>
            <kbd className="ml-auto rounded border border-sidebar-border bg-background/60 px-1.5 py-0.5 font-mono text-[11px] leading-none text-muted-foreground">
              [
            </kbd>
          </>
        ) : sidebarOpen ? (
          <PanelLeftCloseIcon className={iconClass} strokeWidth={strokeWidth} />
        ) : (
          <PanelLeftOpenIcon className={iconClass} strokeWidth={strokeWidth} />
        )}
      </TooltipTrigger>
      {!expandedRow ? (
        <TooltipContent side="right" className="flex items-center gap-1.5">
          <span>{label}</span>
          <kbd className="rounded bg-background/20 px-1 py-0.5 font-mono text-[11px]">
            [
          </kbd>
        </TooltipContent>
      ) : null}
    </Tooltip>
  );
}
