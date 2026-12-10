import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '@/components/data-region';
import { Button } from '@/components/ui/button';
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from '@/components/ui/combobox';
import { nextBatchOffset } from '@/lib/table';
import { cn } from '@/lib/utils';

export type SearchSelectOption = { value: string; label: string };

/**
 * The data source of a searchable select, provided by the page (the kernel handles only the interaction). `load` maps
 * one-to-one to the parameters of a batched options endpoint: with `ids` it returns only those items (to show the
 * names of selected items), otherwise it fetches by keyword in batches, returning the first batch for an empty keyword.
 * Usually exported once from the domain's API file and used by several pages (such as `userOptionsSource` in
 * `lib/users.ts`), in filter bars and forms alike.
 */
export type SearchSelectSource = {
  /** Cache prefix: the same data source uses the same one, different sources must not collide. */
  queryKey: readonly unknown[];
  /** Items per batch, at most the endpoint's limit. */
  pageSize: number;
  load: (query: {
    keyword?: string;
    offset?: number;
    limit?: number;
    ids?: string[];
  }) => Promise<{ items: SearchSelectOption[]; total: number }>;
};

/** Fetch by keyword only after typing pauses this long, not a request on every keystroke. */
const SEARCH_DEBOUNCE_MS = 300;

function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return settled;
}

/**
 * Searchable select for options that keep growing with the business (shadcn Combobox with the component's own
 * client-side filtering off; all options come from the server through `source.load`): once open it fetches in batches
 * by the typed keyword, the first batch for an empty keyword, and the next batch when scrolled to the bottom; the
 * selected item's name is fetched separately with `ids`, so it shows after a refresh, on a shared link, or in an edit
 * form's initial values too. The value is the option's `value`, `''` for none.
 *
 * - `emptyOption`: the label of a first item, shown with an empty keyword, that clears the value (the filter bar passes
 *   "All"; an optional form field may pass "None"). Without it there is no such item, and an empty value shows
 *   `placeholder`.
 * - Like `Input`, the trigger fills its parent (`w-full`), so it lines up with the other fields of a form; in a row
 *   (the filter bar) pass `className="w-auto"` to shrink it to its content.
 * - In a form, wire it like any control (`docs/admin/forms.md`, "Fields"): `field.value` / `field.onChange`, `id`,
 *   `aria-invalid`, `aria-required`.
 */
export function SearchSelect({
  source,
  value,
  onChange,
  onLabelChange,
  label,
  emptyOption,
  placeholder,
  id,
  disabled,
  className,
  'aria-invalid': ariaInvalid,
  'aria-required': ariaRequired,
}: {
  source: SearchSelectSource;
  value: string;
  onChange: (value: string) => void;
  /** Called whenever the selected item's resolved display label changes (empty when cleared). */
  onLabelChange?: (label: string) => void;
  /** Shown inside the trigger before the value (the filter bar's field label). */
  label?: ReactNode;
  emptyOption?: string;
  placeholder?: string;
  id?: string;
  disabled?: boolean;
  /** Merged into the trigger's classes. */
  className?: string;
  'aria-invalid'?: boolean;
  'aria-required'?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const settledKeyword = useDebounced(keyword.trim(), SEARCH_DEBOUNCE_MS);

  const batches = useInfiniteQuery({
    queryKey: [...source.queryKey, 'search', settledKeyword, source.pageSize],
    queryFn: ({ pageParam }) =>
      source.load({
        keyword: settledKeyword,
        offset: pageParam,
        limit: source.pageSize,
      }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => nextBatchOffset(pages, last.total),
    enabled: open,
  });
  const picked = useQuery({
    queryKey: [...source.queryKey, 'ids', value],
    queryFn: () => source.load({ ids: [value] }),
    enabled: value !== '',
  });

  // A batch arrived but the list does not fill a screen yet (no scrollbar, so no scrolling to the bottom), and more
  // remain: fetch on.
  const listRef = useRef<HTMLDivElement>(null);
  const { data, hasNextPage, isFetchingNextPage, fetchNextPage } = batches;
  useEffect(() => {
    const el = listRef.current;
    if (!el || !data || !hasNextPage || isFetchingNextPage) return;
    if (el.scrollHeight <= el.clientHeight) void fetchNextPage();
  }, [data, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const empty: SearchSelectOption | null =
    emptyOption === undefined ? null : { value: '', label: emptyOption };
  const loaded = batches.data?.pages.flatMap((p) => p.items) ?? [];
  const items = settledKeyword || !empty ? loaded : [empty, ...loaded];
  // When the name cannot be fetched (record deleted, no permission), show the raw value, not a blank.
  const selected: SearchSelectOption | null = value
    ? (picked.data?.items[0] ??
      loaded.find((o) => o.value === value) ?? { value, label: value })
    : empty;

  const resolvedLabel = value ? (selected?.label ?? value) : '';
  const onLabelChangeRef = useRef(onLabelChange);
  onLabelChangeRef.current = onLabelChange;
  useEffect(() => {
    onLabelChangeRef.current?.(resolvedLabel);
  }, [resolvedLabel]);

  return (
    <Combobox
      items={items}
      filter={null}
      value={selected}
      onValueChange={(o: SearchSelectOption | null) => onChange(o?.value ?? '')}
      itemToStringLabel={(o: SearchSelectOption) => o.label}
      isItemEqualToValue={(a: SearchSelectOption, b: SearchSelectOption) =>
        a.value === b.value
      }
      inputValue={keyword}
      onInputValueChange={setKeyword}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setKeyword('');
      }}
      disabled={disabled}
    >
      <ComboboxTrigger
        render={
          <Button
            variant="outline"
            className={cn('w-full justify-start font-normal', className)}
            id={id}
            aria-invalid={ariaInvalid}
            aria-required={ariaRequired}
          />
        }
      >
        {label}
        <span className="truncate">
          {selected ? (
            <ComboboxValue />
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
        </span>
      </ComboboxTrigger>
      <ComboboxContent className="w-auto min-w-(--anchor-width)">
        <ComboboxInput
          showTrigger={false}
          placeholder={t('filter.searchPlaceholder')}
        />
        <ComboboxEmpty>
          {batches.isFetching ? t('filter.loading') : t('filter.noMatch')}
        </ComboboxEmpty>
        <ComboboxList
          ref={listRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            // Fetch the next batch less than one row from the bottom; waiting for the very bottom shows a stretch of
            // blank.
            const nearEnd =
              el.scrollTop + el.clientHeight >= el.scrollHeight - 32;
            if (nearEnd && batches.hasNextPage && !batches.isFetchingNextPage) {
              void batches.fetchNextPage();
            }
          }}
        >
          {(o: SearchSelectOption) => (
            <ComboboxItem key={o.value} value={o}>
              {o.label}
            </ComboboxItem>
          )}
        </ComboboxList>
        {(batches.isPending && batches.isFetching && loaded.length === 0) ||
        batches.isFetchingNextPage ? (
          <p className="py-2 text-center text-muted-foreground text-xs">
            {t('filter.loading')}
          </p>
        ) : null}
        {/* Options failed to load: with an empty item or loaded pages the list is not empty, so the failure goes below
            the list rather than into an empty state. */}
        {batches.isError ? (
          <LoadFailed
            className="py-3"
            onRetry={() =>
              void (batches.data ? batches.fetchNextPage() : batches.refetch())
            }
          />
        ) : null}
      </ComboboxContent>
    </Combobox>
  );
}
