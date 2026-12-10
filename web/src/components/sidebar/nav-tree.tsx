import { Link } from '@tanstack/react-router';
import { ChevronRightIcon } from 'lucide-react';
import { useShellNav } from '@/components/shell-nav-context';
import { SortableFavorites } from '@/components/sortable-favorites';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { tDynamic } from '@/lib/i18n';
import {
  FAVORITES_KEY,
  type MenuFolder,
  type MenuGroup,
  type MenuItem,
  type MenuPage,
} from '@/lib/nav-model';
import { cn } from '@/lib/utils';
import {
  ActiveBar,
  groupFullLabel,
  MOTION_EASE,
  NAV_FOCUS_RING,
  pageTitleOf,
} from './shared';

/** Single page link row inside a sub-nav panel, flyout popover, or mobile drawer. */
export function SubNavPageLink({
  item,
  title,
  mobile = false,
  inCapsule = false,
  nested = false,
  onNavigate,
}: {
  item: MenuPage;
  title: string;
  mobile?: boolean;
  inCapsule?: boolean;
  nested?: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <Link
      to={item.path}
      aria-current={item.active ? 'page' : undefined}
      onClick={onNavigate}
      className={cn(
        'relative flex w-full items-center gap-2 rounded-md px-2.5 text-sm transition-colors duration-150',
        mobile ? 'min-h-11 py-2' : 'h-8',
        NAV_FOCUS_RING,
        inCapsule
          ? null
          : item.active
            ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
            : nested
              ? 'text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground'
              : 'text-sidebar-foreground/85 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground',
      )}
    >
      {!inCapsule && item.active ? (
        <ActiveBar
          className={
            nested ? 'left-[calc(-1*(var(--spacing)*2.5+1px))]' : 'left-0.5'
          }
        />
      ) : null}
      <Icon className="size-4 shrink-0" />
      <span className="truncate">{title}</span>
    </Link>
  );
}

function SubNavFolder({
  item,
  mobile = false,
  onNavigate,
}: {
  item: MenuFolder;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const { isFolderOpen, setFolderOpen } = useShellNav();
  const open = isFolderOpen(item.key, item.inside);

  const Icon = item.icon;
  const label = tDynamic(item.labelKey, item.labelKey);

  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => setFolderOpen(item.key, next)}
    >
      <CollapsibleTrigger
        className={cn(
          'group/folder flex w-full items-center gap-2 rounded-md px-2.5 text-sm font-medium text-sidebar-foreground/85 transition-colors duration-150 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground',
          mobile ? 'min-h-11 py-2' : 'h-8',
          NAV_FOCUS_RING,
        )}
      >
        {Icon ? <Icon className="size-4 shrink-0" /> : null}
        <span className="truncate">{label}</span>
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
        <ul className="mt-0.5 ml-[calc(var(--spacing)*2.5+8px)] flex flex-col gap-0.5 border-l border-sidebar-border/80 pl-2.5">
          {item.children.map((child) => (
            <li key={child.path}>
              <SubNavPageLink
                item={child}
                title={pageTitleOf(child)}
                mobile={mobile}
                nested
                onNavigate={onNavigate}
              />
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Items list for a single domain group (favorites drag-sort, fixed folders, or collapsible folders). */
export function SubNavItems({
  group,
  mobile = false,
  fixedFolders = false,
  onNavigate,
}: {
  group: MenuGroup;
  mobile?: boolean;
  fixedFolders?: boolean;
  onNavigate?: () => void;
}) {
  if (group.key === FAVORITES_KEY) {
    const items = group.items
      .filter((i): i is MenuPage => i.kind === 'page')
      .map((item) => ({
        item,
        path: item.path,
        title: pageTitleOf(item),
        active: item.active,
      }));
    return (
      <SortableFavorites
        items={items}
        render={({ item, title }) => (
          <SubNavPageLink
            item={item}
            title={title}
            mobile={mobile}
            inCapsule
            onNavigate={onNavigate}
          />
        )}
      />
    );
  }

  if (fixedFolders) {
    if (group.items[0]?.kind === 'folder') {
      return (
        <div className="flex flex-col gap-4">
          {group.items.map((item, index) => {
            if (item.kind !== 'folder') return null;
            const FolderIcon = item.icon;
            return (
              <div
                key={item.labelKey}
                className={cn(
                  'flex flex-col',
                  index > 0 && 'border-t border-sidebar-border/60 pt-4',
                )}
              >
                <div className="flex items-center gap-2 px-2 pb-1.5 text-xs font-semibold tracking-wide text-sidebar-foreground/70">
                  {FolderIcon ? (
                    <FolderIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  ) : null}
                  <span className="truncate">
                    {tDynamic(item.labelKey, item.labelKey)}
                  </span>
                </div>
                <ul className="ml-[calc(var(--spacing)*2+7px)] flex flex-col gap-0.5 border-l border-sidebar-border/80 pl-2.5">
                  {item.children.map((child) => (
                    <li key={child.path}>
                      <SubNavPageLink
                        item={child}
                        title={pageTitleOf(child)}
                        mobile={mobile}
                        nested
                        onNavigate={onNavigate}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      );
    }
    return (
      <ul className="flex flex-col gap-0.5">
        {group.items.map((item) =>
          item.kind === 'page' ? (
            <li key={item.path}>
              <SubNavPageLink
                item={item}
                title={pageTitleOf(item)}
                mobile={mobile}
                onNavigate={onNavigate}
              />
            </li>
          ) : null,
        )}
      </ul>
    );
  }

  const renderItem = (item: MenuItem) =>
    item.kind === 'page' ? (
      <li key={item.path}>
        <SubNavPageLink
          item={item}
          title={pageTitleOf(item)}
          mobile={mobile}
          onNavigate={onNavigate}
        />
      </li>
    ) : (
      <li key={item.key}>
        <SubNavFolder item={item} mobile={mobile} onNavigate={onNavigate} />
      </li>
    );

  return (
    <ul className="flex flex-col gap-0.5">{group.items.map(renderItem)}</ul>
  );
}

function CollapsibleNavGroup({
  group,
  mobile = false,
  onNavigate,
}: {
  group: MenuGroup;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const { isGroupOpen, setGroupOpen } = useShellNav();
  const open = isGroupOpen(group.key);

  return (
    <Collapsible
      open={open}
      onOpenChange={(next) => setGroupOpen(group.key, next)}
    >
      <CollapsibleTrigger
        className={cn(
          'group/section flex w-full items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold text-muted-foreground transition-colors duration-150 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
          mobile ? 'min-h-11 py-2' : 'h-7',
          NAV_FOCUS_RING,
        )}
      >
        <span className="truncate">{groupFullLabel(group)}</span>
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
        <div className="pt-0.5">
          <SubNavItems group={group} mobile={mobile} onNavigate={onNavigate} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

/** Vertical grouped navigation tree rendered inside the expanded single sidebar and mobile drawer. */
export function GroupedNavTree({
  groups,
  mobile = false,
  onNavigate,
}: {
  groups: readonly MenuGroup[];
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      {groups.map((group) => {
        if (!group.labelKey) {
          return (
            <section key={group.key}>
              <SubNavItems
                group={group}
                mobile={mobile}
                onNavigate={onNavigate}
              />
            </section>
          );
        }
        if (group.collapsible) {
          return (
            <section key={group.key}>
              <CollapsibleNavGroup
                group={group}
                mobile={mobile}
                onNavigate={onNavigate}
              />
            </section>
          );
        }
        return (
          <section key={group.key} className="flex flex-col gap-1">
            <h2 className="px-2.5 text-xs font-semibold text-muted-foreground">
              {groupFullLabel(group)}
            </h2>
            <SubNavItems
              group={group}
              mobile={mobile}
              onNavigate={onNavigate}
            />
          </section>
        );
      })}
    </div>
  );
}
