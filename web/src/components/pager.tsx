import { ChevronsLeftIcon, ChevronsRightIcon } from 'lucide-react';
import { type FormEvent, type ReactNode, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination';
import {
  NARROW_PAGE_WINDOW_SIZE,
  PAGE_WINDOW_SIZE,
  pageCount,
  pageWindow,
  parsePageJump,
} from '@/lib/table';
import { cn } from '@/lib/utils';

export type PagerProps = {
  /** Current page, starting at 1. */
  page: number;
  onPageChange: (page: number) => void;
  /** Layout of the outer box; `contents` lets the parts wrap as items of the caller's own flex row. */
  className?: string;
} & (
  | {
      /** Total record count: page numbers, last page and page jump are shown. */
      total: number;
      pageSize: number;
      more?: never;
    }
  | {
      /** For an endpoint that returns no total, only whether a next page exists: "Page N" replaces the numbers. */
      more: boolean;
      total?: never;
      pageSize?: never;
    }
);

/**
 * The paginator: `DataTable` renders it in its footer, and a list that is not a `DataTable` (cards in a sheet), or a
 * table whose endpoint returns no total, renders it directly. Renders nothing while there is only one page.
 *
 * It holds no page state, so the `href="#"` only gives shadcn's Pagination the `<a>` it wants; every click calls
 * preventDefault and invokes `onPageChange`.
 *
 * Narrow screens drop what does not fit, so that previous and next always stay in view: first page and last page hide
 * below `lg`; below `sm` the page jump and the ellipses hide too, and three page numbers remain instead of five. What
 * these save is "a few more clicks", not "unreachable".
 */
export function Pager({
  page,
  onPageChange,
  total,
  pageSize,
  more,
  className,
}: PagerProps) {
  const { t } = useTranslation();
  const pages = total === undefined ? undefined : pageCount(total, pageSize);
  const current = Math.min(Math.max(1, page), pages ?? Infinity);
  const canPrev = current > 1;
  const canNext = pages === undefined ? Boolean(more) : current < pages;
  if (!canPrev && !canNext) return null;

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-end gap-3 text-xs',
        className,
      )}
    >
      <Pagination className="mx-0 w-auto justify-end">
        <PaginationContent className="gap-1">
          <EdgeLink
            label={t('table.firstPage')}
            enabled={canPrev}
            onGo={() => onPageChange(1)}
          >
            <ChevronsLeftIcon />
          </EdgeLink>
          <PaginationItem>
            <PaginationPrevious
              text={t('table.prev')}
              aria-label={t('table.prevPage')}
              {...linkProps(canPrev, () => onPageChange(current - 1))}
            />
          </PaginationItem>
          {pages === undefined ? (
            <PaginationItem
              aria-current="page"
              className="px-2 text-muted-foreground tabular-nums"
            >
              {t('table.pageN', { page: current })}
            </PaginationItem>
          ) : (
            <PageNumbers
              current={current}
              pages={pages}
              onPageChange={onPageChange}
            />
          )}
          <PaginationItem>
            <PaginationNext
              text={t('table.next')}
              aria-label={t('table.nextPage')}
              {...linkProps(canNext, () => onPageChange(current + 1))}
            />
          </PaginationItem>
          {pages === undefined ? null : (
            <EdgeLink
              label={t('table.lastPage')}
              enabled={canNext}
              onGo={() => onPageChange(pages)}
            >
              <ChevronsRightIcon />
            </EdgeLink>
          )}
        </PaginationContent>
      </Pagination>
      {pages !== undefined && pages > PAGE_WINDOW_SIZE ? (
        <PageJump page={current} pages={pages} onPageChange={onPageChange} />
      ) : null}
    </div>
  );
}

const linkProps = (enabled: boolean, onGo: () => void) => ({
  href: '#',
  'aria-disabled': !enabled,
  tabIndex: enabled ? undefined : -1,
  className: cn(!enabled && 'pointer-events-none opacity-50'),
  onClick: (e: React.MouseEvent) => {
    e.preventDefault();
    if (enabled) onGo();
  },
});

function EdgeLink({
  label,
  enabled,
  onGo,
  children,
}: {
  label: string;
  enabled: boolean;
  onGo: () => void;
  children: ReactNode;
}) {
  return (
    <PaginationItem className="hidden lg:block">
      <PaginationLink aria-label={label} {...linkProps(enabled, onGo)}>
        {children}
      </PaginationLink>
    </PaginationItem>
  );
}

function PageNumbers({
  current,
  pages,
  onPageChange,
}: {
  current: number;
  pages: number;
  onPageChange: (page: number) => void;
}) {
  const win = pageWindow(current, pages);
  const narrow = pageWindow(current, pages, NARROW_PAGE_WINDOW_SIZE);
  // pageWindow guarantees non-empty, but noUncheckedIndexedAccess does not accept the guarantee.
  const firstShown = win[0] ?? 1;
  const lastShown = win[win.length - 1] ?? pages;
  return (
    <>
      {firstShown > 1 ? (
        <PaginationItem className="hidden sm:block">
          <PaginationEllipsis />
        </PaginationItem>
      ) : null}
      {win.map((n) => (
        <PaginationItem
          key={n}
          className={cn(!narrow.includes(n) && 'hidden sm:block')}
        >
          <PaginationLink
            isActive={n === current}
            {...linkProps(true, () => onPageChange(n))}
          >
            {n}
          </PaginationLink>
        </PaginationItem>
      ))}
      {lastShown < pages ? (
        <PaginationItem className="hidden sm:block">
          <PaginationEllipsis />
        </PaginationItem>
      ) : null}
    </>
  );
}

/**
 * Direct page-jump input rendered beside the page numbers when total pages exceed the 5-page window. Pressing Enter submits
 * the parsed page clamped to `1..pages`; unsubmitted drafts clear on blur, Escape, or page change.
 */
function PageJump({
  page,
  pages,
  onPageChange,
}: {
  page: number;
  pages: number;
  onPageChange: (page: number) => void;
}) {
  const { t } = useTranslation();
  const current = Math.min(Math.max(1, page), pages);
  const [draft, setDraft] = useState('');
  const [seenPage, setSeenPage] = useState(current);
  if (current !== seenPage) {
    setSeenPage(current);
    setDraft('');
  }
  const inputRef = useRef<HTMLInputElement>(null);
  const [prefix = '', suffix = ''] = t('table.jumpTo', { input: '\0' })
    .split('\0')
    .map((s) => s.trim());

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const target = parsePageJump(draft, pages);
    setDraft('');
    inputRef.current?.blur();
    if (target !== undefined && target !== current) onPageChange(target);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="hidden items-center gap-1.5 text-muted-foreground sm:flex"
    >
      {prefix ? <span className="whitespace-nowrap">{prefix}</span> : null}
      <Input
        ref={inputRef}
        type="text"
        inputMode="numeric"
        value={draft}
        placeholder={String(current)}
        aria-label={t('table.jumpToPage')}
        className="h-8 w-14 px-2 text-center tabular-nums"
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            setDraft('');
            inputRef.current?.blur();
          }
        }}
        onBlur={() => setDraft('')}
      />
      {suffix ? <span className="whitespace-nowrap">{suffix}</span> : null}
    </form>
  );
}
