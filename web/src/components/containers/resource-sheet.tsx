import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { KeepLastOpen } from './keep-last-open';
import { NESTED_SHEET } from './shared';

/**
 * Resource drawer: views one row's details plus related summaries that fit on one screen (a related list that needs
 * paging opens its own route). Open/closed is page state, not in the URL.
 *
 * Standard structure (`docs/admin/forms.md`, "Detail drawers (`ResourceSheet`)"):
 * - **Identity header**: `title` names the record (or action title while loading), optional `badges` sit inline with the
 *   title, and `description` shows the secondary identifier (code, `@username`, action summary). Do not repeat header
 *   values in the body.
 * - **Optional `meta` strip**: rendered below the header on muted ground only for operational/log metadata (operator,
 *   IP, timestamp).
 * - **Three desktop-first width tiers**: `default` (`512px` -> `576px`) for standard attributes, `wide` (`672px` ->
 *   `768px` -> `896px`) for multi-section configs or payloads, and `xl` (`672px` -> `896px` -> `1024px` -> `1152px`) for
 *   complex wide dashboards/inspector drawers; all fall back to `w-full` on mobile (`<640px`).
 * - **Above-the-fold priority**: place compact `DetailList` (`columns={2 | 3}`) attribute/boundary grids ahead of
 *   variable-length sections (permissions, recent logs, payloads) so key state is visible without scrolling.
 * - **Footer**: omit on pure read-only drawers; when the drawer transitions into an action (such as Edit), pass
 *   right-aligned `[Close]` + primary CTA buttons styled like `DialogFooter`.
 */
export function ResourceSheet({
  open,
  onClose,
  title,
  description,
  badges,
  meta,
  size = 'default',
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  /** Optional status/flag badges rendered inline next to the header title. */
  badges?: ReactNode;
  /** Optional operational metadata strip rendered directly below the header (operator, timestamp, IP). */
  meta?: ReactNode;
  size?: 'default' | 'wide' | 'xl';
  children: ReactNode;
  footer?: ReactNode;
}) {
  const widthClass =
    size === 'xl'
      ? 'data-[side=right]:sm:max-w-2xl data-[side=right]:lg:max-w-4xl data-[side=right]:xl:max-w-5xl data-[side=right]:2xl:max-w-6xl'
      : size === 'wide'
        ? 'data-[side=right]:sm:max-w-2xl data-[side=right]:lg:max-w-3xl data-[side=right]:xl:max-w-4xl'
        : 'data-[side=right]:sm:max-w-lg data-[side=right]:lg:max-w-xl';

  return (
    <Sheet open={open} onOpenChange={(next) => next || onClose()}>
      <SheetContent
        // Width and mobile full-width carry the same `data-[side=right]` prefix as `ui/sheet.tsx` so tailwind-merge
        // cleanly overrides the base `data-[side=right]:w-3/4` and `data-[side=right]:sm:max-w-sm`.
        className={cn(
          'flex flex-col gap-0 p-0 data-[side=right]:w-full',
          widthClass,
          NESTED_SHEET,
        )}
      >
        <KeepLastOpen open={open}>
          <SheetHeader className="gap-1.5 border-b px-5 py-4 pr-12 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <SheetTitle className="truncate">{title}</SheetTitle>
              {badges ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  {badges}
                </div>
              ) : null}
            </div>
            {description ? (
              <SheetDescription className="line-clamp-2">
                {description}
              </SheetDescription>
            ) : (
              // A Sheet must have a readable title and description; without a description give a hidden one, so a
              // screen reader does not stop on a dialog with only a title.
              <SheetDescription className="sr-only">{title}</SheetDescription>
            )}
          </SheetHeader>
          {meta ? (
            <div className="border-b bg-muted/40 px-5 py-2.5 sm:px-6">
              {meta}
            </div>
          ) : null}
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            {children}
          </div>
          {footer ? (
            <SheetFooter className="mt-0 flex-row items-center justify-end border-t bg-muted/50 px-5 py-3.5 sm:px-6">
              {footer}
            </SheetFooter>
          ) : null}
        </KeepLastOpen>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Standard `[Close]` + primary CTA footer pair for `ResourceSheet`: clicking the action button closes the drawer before
 * invoking `onAction`.
 */
export function SheetActionFooter({
  onClose,
  onAction,
  actionLabel,
}: {
  onClose: () => void;
  onAction: () => void;
  actionLabel?: string;
}) {
  const { t } = useTranslation();
  return (
    <>
      <Button type="button" variant="outline" onClick={onClose}>
        {t('action.close')}
      </Button>
      <Button
        type="button"
        onClick={() => {
          onClose();
          onAction();
        }}
      >
        {actionLabel ?? t('action.edit')}
      </Button>
    </>
  );
}
