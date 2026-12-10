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
import { GripVerticalIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActiveBar } from '@/components/sidebar/shared';
import { Button } from '@/components/ui/button';
import { reorderFavorites } from '@/lib/favorites';
import { cn } from '@/lib/utils';

export type SortableFavoriteItem = {
  path: string;
  title: string;
  active: boolean;
};

/**
 * A favorites group sortable by dragging inside the sidebar panel or mobile drawer.
 *
 * **Keyboard sorting stays available**: Tab focuses the handle, Space picks up, arrow keys move, Space drops. Keeping
 * the drag handle inside the unified item capsule avoids visual detachment while remaining discoverable to keyboard
 * and touch users.
 *
 * The order is saved to the server as a whole-list overwrite (see `reorderFavorites` in `lib/favorites.ts`).
 */
export function SortableFavorites<T extends SortableFavoriteItem>({
  items,
  render,
}: {
  items: readonly T[];
  render: (item: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const paths = items.map((item) => item.path);
  const titleByPath = new Map(items.map((item) => [item.path, item.title]));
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
      <ul className="flex flex-col gap-0.5">
        {items.map((item, index) => (
          <SortableItem
            key={item.path}
            id={item.path}
            index={index}
            active={item.active}
          >
            {render(item)}
          </SortableItem>
        ))}
      </ul>
    </DragDropProvider>
  );
}

function SortableItem({
  id,
  index,
  active,
  children,
}: {
  id: string;
  index: number;
  active: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { ref, handleRef, isDragging } = useSortable({ id, index });

  return (
    <li
      ref={ref}
      className={cn(
        'group/fav relative flex items-center gap-1 rounded-md pr-1 transition-colors duration-150',
        isDragging && 'z-10 bg-sidebar shadow-md ring-1 ring-sidebar-border',
        active
          ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
          : 'text-sidebar-foreground/85 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground',
      )}
    >
      {active ? <ActiveBar className="left-0.5" /> : null}
      <div className="min-w-0 flex-1">{children}</div>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        ref={handleRef}
        data-slot="fav-drag-handle"
        aria-label={t('nav.dragHandle')}
        className={cn(
          'cursor-grab rounded-sm text-muted-foreground transition-opacity duration-150 hover:bg-sidebar-accent dark:hover:bg-sidebar-accent hover:text-sidebar-accent-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-sidebar-ring active:cursor-grabbing',
          isDragging
            ? 'opacity-100'
            : 'opacity-40 group-hover/fav:opacity-80 group-focus-within/fav:opacity-80',
        )}
      >
        <GripVerticalIcon className="size-3.5" />
      </Button>
    </li>
  );
}
