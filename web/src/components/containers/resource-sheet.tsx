import type { ReactNode } from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { KeepLastOpen } from './keep-last-open';

/**
 * Resource drawer: views one row's information, plus related summaries that fit on one screen (a related list that
 * needs paging goes to its own page). Open/closed is page state, not in the URL. Two widths: the default for ordinary
 * details, `wide` for details with many sections.
 */
export function ResourceSheet({
  open,
  onClose,
  title,
  description,
  size = 'default',
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  size?: 'default' | 'wide';
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Sheet open={open} onOpenChange={(next) => next || onClose()}>
      <SheetContent
        // The width must carry the same data-[side] variant prefix as the base class: the base class's
        // `data-[side=right]:sm:max-w-sm` is more specific than a bare `sm:max-w-3xl`, and tailwind-merge does not
        // see them as conflicting, so without the prefix no width takes effect.
        className={cn(
          'flex w-full flex-col gap-0 p-0',
          size === 'wide'
            ? 'data-[side=right]:sm:max-w-3xl'
            : 'data-[side=right]:sm:max-w-md',
        )}
      >
        <KeepLastOpen open={open}>
          <SheetHeader className="border-b">
            <SheetTitle>{title}</SheetTitle>
            {description ? (
              <SheetDescription>{description}</SheetDescription>
            ) : (
              // A Sheet must have a readable title and description; without a description give a hidden one, so a
              // screen reader does not stop on a dialog with only a title.
              <SheetDescription className="sr-only">{title}</SheetDescription>
            )}
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-4">{children}</div>
          {footer ? <div className="border-t p-4">{footer}</div> : null}
        </KeepLastOpen>
      </SheetContent>
    </Sheet>
  );
}
