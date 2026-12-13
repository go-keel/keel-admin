import { RestrictToVerticalAxis } from '@dnd-kit/abstract/modifiers';
import {
  Accessibility,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/dom';
import { RestrictToElement } from '@dnd-kit/dom/modifiers';
import { move } from '@dnd-kit/helpers';
import { DragDropProvider } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import { Link } from '@tanstack/react-router';
import { GripVerticalIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NAV_FOCUS_RING } from '@/components/shell-nav-context';
import { Button } from '@/components/ui/button';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { reorderFavorites } from '@/lib/favorites';
import type { MenuPage } from '@/lib/nav-model';
import { cn } from '@/lib/utils';

export type FavoriteNavItem = {
  item: MenuPage;
  title: string;
};

/**
 * Favorites group sortable by dragging inside the sidebar panel or mobile drawer.
 *
 * **Keyboard sorting stays available**: Tab focuses the handle, Space picks up, arrow keys move, Space drops. Keeping
 * the drag handle inside the unified item capsule avoids visual detachment while remaining discoverable to keyboard
 * and touch users.
 *
 * The order is saved to the server as a whole-list overwrite (see `reorderFavorites` in `lib/favorites.ts`).
 */
export function SortableFavorites({
  items,
}: {
  items: readonly FavoriteNavItem[];
}) {
  const { t } = useTranslation();
  const paths = items.map(({ item }) => item.path);
  const titleByPath = new Map<string, string>(
    items.map(({ item, title }) => [item.path, title]),
  );
  const nameOf = (id: unknown) => {
    const key = String(id);
    return titleByPath.get(key) ?? key;
  };

  return (
    <DragDropProvider
      // Keep drag movement locked inside the vertical list rather than spilling across the canvas.
      modifiers={(defaults) => [
        ...defaults,
        RestrictToVerticalAxis,
        RestrictToElement.configure({
          element: (op) => op.source?.element?.parentElement ?? null,
        }),
      ]}
      plugins={(defaults) => [
        ...defaults,
        Accessibility.configure({
          announcements: {
            dragstart: ({ operation }: DragStartEvent) =>
              t('nav.dragStart', { name: nameOf(operation.source?.id) }),
            dragend: ({ operation, canceled }: DragEndEvent) =>
              canceled
                ? undefined
                : t('nav.dragEnd', { name: nameOf(operation.source?.id) }),
          },
        }),
      ]}
      onDragEnd={(event) => {
        if (event.canceled) return;
        const next = move(paths, event);
        if (next.every((path, i) => path === paths[i])) return;
        // No local rollback on failure: the full list returned by the server overwrites it (the middleware has already
        // toasted the error).
        void reorderFavorites(next);
      }}
    >
      <SidebarMenu>
        {items.map(({ item, title }, index) => (
          <SortableItem
            key={item.path}
            item={item}
            title={title}
            index={index}
          />
        ))}
      </SidebarMenu>
    </DragDropProvider>
  );
}

function SortableItem({
  item,
  title,
  index,
}: {
  item: MenuPage;
  title: string;
  index: number;
}) {
  const { t } = useTranslation();
  const { isMobile, setOpenMobile } = useSidebar();
  const { ref, handleRef, isDragging } = useSortable({ id: item.path, index });
  const Icon = item.icon;

  return (
    <SidebarMenuItem
      ref={ref}
      className={cn(
        'group/fav flex items-center gap-1 rounded-md pr-1 transition-colors duration-150',
        isDragging && 'z-10 bg-sidebar shadow-md ring-1 ring-sidebar-border',
        item.active
          ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
          : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/75 hover:text-sidebar-accent-foreground',
      )}
    >
      <div className="min-w-0 flex-1">
        <SidebarMenuButton
          isActive={false}
          tooltip={title}
          className={cn(
            NAV_FOCUS_RING,
            'hover:bg-transparent active:bg-transparent',
            isMobile && 'min-h-11 py-2',
          )}
          render={
            <Link
              to={item.path}
              aria-current={item.active ? 'page' : undefined}
              onClick={() => setOpenMobile(false)}
            />
          }
        >
          <Icon />
          <span>{title}</span>
        </SidebarMenuButton>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        ref={handleRef}
        data-slot="fav-drag-handle"
        aria-label={t('nav.dragHandle')}
        className={cn(
          'cursor-grab rounded-sm text-sidebar-foreground/65 transition-opacity duration-150 hover:bg-sidebar-accent dark:hover:bg-sidebar-accent hover:text-sidebar-accent-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-sidebar-ring active:cursor-grabbing',
          isDragging
            ? 'opacity-100'
            : 'opacity-0 group-hover/fav:opacity-75 group-focus-within/fav:opacity-75',
        )}
      >
        <GripVerticalIcon className="size-3.5" />
      </Button>
    </SidebarMenuItem>
  );
}
