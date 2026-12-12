import { useQuery } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { FilterField } from '@/components/filter-bar';
import {
  initialListState,
  type ListDef,
  type ListEvent,
  type ListFields,
  type ListFilterValues,
  type ListSearch,
  nextListState,
  projectListView,
  resetUrlPatch,
  toFilterValues,
  toUrlPatch,
} from '@/lib/list';

const EMPTY_ROWS: never[] = [];
const noKey = () => '';
const noSubscribe = () => () => undefined;

/**
 * Type of a list page's filter field list: keys can only be keys of the list definition. Not needed when the field
 * list is an inline array (`FilterBar` infers it); when it is stored in a variable first (e.g. `useMemo`) and passed
 * later, annotate the variable with it, otherwise the keys widen to any string and do not match in `FilterBar`.
 */
export type FilterFieldsOf<L extends { fields: ListFields }> = FilterField<
  keyof L['fields'] & string
>[];

/**
 * Thin React/TanStack adapter around the pure paged-list state and projection module in `lib/list.ts`.
 * `route` only needs `useSearch` and `useNavigate` structurally; search values accept `string | number | undefined`.
 */
export function useList<F extends ListFields, T>(
  list: ListDef<F, T>,
  route: {
    useSearch: () => ListSearch;
    useNavigate: () => (opts: {
      search: <S extends object>(prev: S) => S;
      replace?: boolean;
    }) => unknown;
  },
) {
  const urlSearch = route.useSearch();
  const navigate = route.useNavigate();

  const listKey = useSyncExternalStore(
    list.keyedBy?.subscribe ?? noSubscribe,
    list.keyedBy?.get ?? noKey,
  );

  const [state, setState] = useState(() =>
    initialListState(urlSearch, listKey),
  );
  const dispatch = (event: ListEvent) =>
    setState((s) => nextListState(s, event));

  // Sync external URL changes (Back/Forward, sidebar link, address bar edits) in the same render pass.
  const urlKey = JSON.stringify(urlSearch);
  const [seenUrlKey, setSeenUrlKey] = useState(urlKey);
  if (urlKey !== seenUrlKey) {
    setSeenUrlKey(urlKey);
    dispatch({ type: 'urlChanged', search: urlSearch });
  }

  // Track list key changes separately from same-URL reopens so stale totals clear without bypassing `staleTime`.
  const [seenListKey, setSeenListKey] = useState(listKey);
  if (listKey !== seenListKey) {
    setSeenListKey(listKey);
    dispatch({ type: 'listKeyChanged', listKey });
  }

  // Navigating to the current URL again (clicking the active sidebar item) leaves the URL unchanged; handle via router event.
  const router = useRouter();
  useEffect(
    () =>
      router.subscribe('onBeforeNavigate', (e) => {
        if (!e.hrefChanged)
          setState((s) => nextListState(s, { type: 'reopened' }));
      }),
    [router],
  );

  const values = useMemo(
    () => toFilterValues(list.fields, state.applied),
    [list.fields, state.applied],
  );

  const query = useQuery(
    list.queryOptions(state.applied, state.page, state.pageSize, state.listKey),
  );
  const view = projectListView(list, state, query);

  if (
    view.observedTotal !== undefined &&
    view.observedTotal !== state.lastTotal
  ) {
    dispatch({ type: 'totalObserved', total: view.observedTotal });
  }

  const { refetch } = query;
  useEffect(() => {
    if (state.refetchTick > 0 && !view.waiting) {
      void refetch({ cancelRefetch: false });
    }
  }, [state.refetchTick, view.waiting, refetch]);

  const submit = (patch: Record<string, unknown>) => {
    const search = list.route.validateSearch.parse({
      ...state.applied,
      ...patch,
    }) as ListSearch;
    const next = nextListState(state, { type: 'submitted', search });
    if (next === state) {
      void refetch();
      return;
    }
    setState(next);
    void navigate({
      search: (prev) => ({ ...prev, ...resetUrlPatch(list.fields), ...search }),
      replace: true,
    });
  };

  return {
    search: state.applied,
    rows: view.rows ?? EMPTY_ROWS,
    fetching: query.isFetching,
    filterBar: {
      values,
      revision: state.revision,
      onSubmit: (v: ListFilterValues) => submit(toUrlPatch(list.fields, v)),
      onReset: () => submit(resetUrlPatch(list.fields)),
    },
    table: {
      query: view.tableQuery,
      total: view.total,
      page: state.page,
      pageSize: state.pageSize,
      onPageChange: (page: number) => dispatch({ type: 'pageChanged', page }),
      onPageSizeChange: (pageSize: number) =>
        dispatch({ type: 'pageSizeChanged', pageSize }),
      hasActiveFilters: view.hasActiveFilters,
      onResetFilters: () => submit(resetUrlPatch(list.fields)),
      resultSetKey: view.resultSetKey,
      ...(list.getRowId ? { getRowId: list.getRowId } : {}),
    },
  };
}
