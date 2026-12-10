import { ChevronDownIcon, ChevronUpIcon, XIcon } from 'lucide-react';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailed } from '@/components/data-region';
import { DateRangePicker, DateTimeRangePicker } from '@/components/date-picker';
import {
  SearchSelect,
  type SearchSelectOption,
  type SearchSelectSource,
} from '@/components/search-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTimeZone } from '@/hooks/use-timezone';
import {
  type FilterOption as BaseFilterOption,
  type FilterOptions as BaseFilterOptions,
  buildResetFilterValues,
  computeNextFilterDraft,
  deriveFilterChips,
  resolveFilterOptions,
} from '@/lib/filter-bar';
import { loadState, type QueryLike, retryFailed } from '@/lib/load-state';
import {
  formatRange,
  instantRangeOfWall,
  parseRange,
  wallRangeOfInstant,
} from '@/lib/time-range';

const TEXT_DEBOUNCE_MS = 350;

/**
 * The filter bar of a list page. Declarative: given a list of fields, it renders instant controls (selects and date
 * ranges apply immediately; text/number inputs debounce and also submit immediately on Enter or clear) plus removable
 * active filter chips underneath.
 *
 * It has no shell of its own: pass it as `DataTable`'s `toolbar`, and the header section of the table card wraps it.
 */
export type FilterOption = BaseFilterOption & SearchSelectOption;

export type FilterOptions<K extends string = string> = BaseFilterOptions<K>;

/**
 * One field of the filter bar. `K` is the range of keys: used through `useList` it takes the list definition's keys,
 * so a misspelled key (not in the list definition) does not compile; otherwise the item would still render, but the
 * selected value would be dropped by the list definition on submit and the filter would silently not apply. Used on
 * its own (without `useList`) it is any string.
 */
type FilterFieldBase<K extends string = string> =
  | { key: K; label: string; type: 'input'; placeholder?: string }
  | { key: K; label: string; type: 'number'; placeholder?: string }
  | {
      key: K;
      label: string;
      type: 'select';
      /**
       * Static options, or a function of the current draft for cascading selects: when an upstream filter changes and
       * the current value is no longer in the returned list, `FilterBar` clears it back to "All".
       */
      options: FilterOptions<K>;
      /**
       * When the options come from an endpoint, pass that query's result: if it failed, the dropdown shows "Failed to
       * load" and a retry.
       */
      load?: QueryLike;
      /**
       * Turns off the automatic "All" item, for selects that cannot have "All" (a concrete value must be selected).
       * Off by default: most filter selects should have "All"; a derived repo cannot change the kernel, so the switch
       * is provided up front.
       */
      hideAllOption?: boolean;
    }
  | {
      key: K;
      label: string;
      type: 'treeSelect';
      /** Options already indented by level (the page flattens the tree; the filter bar knows nothing of trees). */
      options: FilterOptions<K>;
      load?: QueryLike;
      hideAllOption?: boolean;
    }
  /**
   * Time filters, matching one-to-one how the same-named field is written in the list definition (`ListField` in
   * `lib/list.ts`): `zone: 'business'` is the fixed kind and picks business days in the business time zone; without it
   * is the following kind and picks in the display time zone.
   */
  | { key: K; label: string; type: 'dateRange'; zone?: 'business' }
  | { key: K; label: string; type: 'timeRange' }
  /**
   * Searchable select: for options that keep growing with the business and cannot be given all at once (see
   * GLOSSARY.md, "option set").
   */
  | ({ key: K; label: string; type: 'searchSelect' } & SearchSelectSource)
  /**
   * A page-defined control: the filter bar hands `render` the value being edited for this field and its setter;
   * search, reset and backfill work as for built-in fields. The value is still a string (it ends up in the URL). Write
   * the label into the control the way the built-in select does; `label` is the "Label:" prefix the filter bar has
   * prepared, put it straight into the control.
   */
  | {
      key: K;
      label: string;
      type: 'custom';
      /** Optional formatter for the active filter chip display when the raw URL string is an ID or composite value. */
      formatValue?: (value: string) => string;
      render: (props: {
        value: string;
        onChange: (value: string) => void;
        label: ReactNode;
      }) => ReactNode;
    };

export type FilterField<K extends string = string> = FilterFieldBase<K> & {
  /** Secondary fields collapse behind the "More filters" toggle until expanded or prefilled from URL. */
  secondary?: boolean;
};

export type FilterValues<K extends string = string> = Record<K, string>;

export function FilterBar<K extends string = string>({
  fields,
  values,
  onSubmit,
  onReset,
  revision = 0,
}: {
  fields: FilterField<K>[];
  /** The current values from the URL: refresh, shared links, Back and Forward all backfill from here. */
  values: FilterValues<K>;
  /**
   * Incremented to reset the draft to `values` even when the values have not changed (such as clicking a sidebar link
   * to this page); given by `useList`.
   */
  revision?: number;
  onSubmit: (values: FilterValues<K>) => void;
  onReset: () => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<FilterValues<K>>(values);
  const draftRef = useRef(draft);
  draftRef.current = draft;

  const [searchLabels, setSearchLabels] = useState<Record<string, string>>({});
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelDebounce = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const primaryFields = fields.filter((f) => !f.secondary);
  const secondaryFields = fields.filter((f) => f.secondary);
  const [showMore, setShowMore] = useState(() =>
    secondaryFields.some((f) => Boolean(values[f.key])),
  );

  // When the URL changes (Back, arriving with filter values from outside), backfill the draft again, but compare by
  // value, not by object reference. Uses the "adjusting state during render" pattern from the React docs.
  const valuesKey = JSON.stringify([revision, values]);
  const [prevValuesKey, setPrevValuesKey] = useState(valuesKey);
  if (valuesKey !== prevValuesKey) {
    setPrevValuesKey(valuesKey);
    setDraft(values);
    draftRef.current = values;
    if (secondaryFields.some((f) => Boolean(values[f.key]))) {
      setShowMore(true);
    }
  }

  useEffect(() => {
    void valuesKey;
    return () => cancelDebounce();
  }, [valuesKey, cancelDebounce]);

  const updateField = (
    key: K,
    value: string,
    mode: 'immediate' | 'debounced',
  ) => {
    const next = computeNextFilterDraft(fields, draftRef.current, key, value);
    draftRef.current = next;
    setDraft(next);
    cancelDebounce();
    if (mode === 'immediate') {
      onSubmit(next);
    } else {
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        onSubmit(draftRef.current);
      }, TEXT_DEBOUNCE_MS);
    }
  };

  const handleReset = () => {
    cancelDebounce();
    const { resetAll, nextValues } = buildResetFilterValues(fields, values);
    draftRef.current = nextValues;
    setDraft(nextValues);
    if (resetAll) onReset();
    else onSubmit(nextValues);
  };

  const {
    chips: activeChips,
    hasRemovable,
    activeSecondaryCount,
  } = deriveFilterChips(fields, values, searchLabels);

  const renderField = (field: FilterField<K>) => {
    const resolvedOptions =
      field.type === 'select' || field.type === 'treeSelect'
        ? resolveFilterOptions(field.options, draft)
        : undefined;
    const isText = field.type === 'input' || field.type === 'number';
    return (
      <FilterControl
        key={field.key}
        field={field}
        value={draft[field.key] ?? ''}
        resolvedOptions={resolvedOptions}
        onChange={(v, immediate) =>
          updateField(
            field.key,
            v,
            !isText || immediate ? 'immediate' : 'debounced',
          )
        }
        onSearchLabelChange={(label) =>
          setSearchLabels((prev) =>
            prev[field.key] === label ? prev : { ...prev, [field.key]: label },
          )
        }
      />
    );
  };

  return (
    <div className="flex flex-col gap-2.5">
      <form
        className="flex flex-wrap items-center gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          cancelDebounce();
          onSubmit(draftRef.current);
        }}
      >
        <Button
          type="submit"
          hidden
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
        />
        {primaryFields.map(renderField)}
        {showMore ? secondaryFields.map(renderField) : null}
        {secondaryFields.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            onClick={() => setShowMore((v) => !v)}
          >
            {showMore ? <ChevronUpIcon /> : <ChevronDownIcon />}
            <span>{t(showMore ? 'filter.less' : 'filter.more')}</span>
            {!showMore && activeSecondaryCount > 0 ? (
              <Badge
                variant="secondary"
                className="h-4 min-w-4 px-1 font-mono text-[11px] tabular-nums"
              >
                {activeSecondaryCount}
              </Badge>
            ) : null}
          </Button>
        ) : null}
      </form>

      {activeChips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeChips.map((chip) => (
            <Badge
              key={chip.key}
              variant="secondary"
              className="h-6 max-w-64 gap-1 rounded-md pr-1 pl-2 font-normal"
            >
              <span className="shrink-0 text-muted-foreground">
                {t('format.labeled', { label: chip.label })}
              </span>
              <span className="truncate font-medium text-foreground">
                {chip.display}
              </span>
              {chip.removable ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('filter.remove', { label: chip.label })}
                  onClick={() => updateField(chip.key, '', 'immediate')}
                  className="size-4.5 shrink-0 rounded-sm text-muted-foreground hover:text-foreground"
                >
                  <XIcon className="size-3" />
                </Button>
              ) : null}
            </Badge>
          ))}
          {hasRemovable ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              onClick={handleReset}
            >
              {t('filter.reset')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function FilterControl<K extends string>({
  field,
  value,
  resolvedOptions,
  onChange,
  onSearchLabelChange,
}: {
  field: FilterField<K>;
  value: string;
  resolvedOptions?: FilterOption[];
  onChange: (value: string, immediate?: boolean) => void;
  onSearchLabelChange?: (label: string) => void;
}) {
  const { t } = useTranslation();
  const displayZone = useTimeZone();
  // The label prefix in selects and date ranges, in grey to set it apart from the value after it.
  const label = (
    <span className="text-muted-foreground">
      {t('format.labeled', { label: field.label })}
    </span>
  );
  if (field.type === 'select' || field.type === 'treeSelect') {
    const baseOptions = resolvedOptions ?? [];
    const options = field.hideAllOption
      ? baseOptions
      : [{ value: '', label: t('filter.all') }, ...baseOptions];
    const current = options.some((o) => o.value === value)
      ? value
      : (options[0]?.value ?? '');
    return (
      <Select
        value={current}
        onValueChange={(v) => onChange(v ?? '', true)}
        items={Object.fromEntries(options.map((o) => [o.value, o.label]))}
      >
        <SelectTrigger>
          {label}
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          <SelectGroup>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectGroup>
          {field.load && loadState([field.load]) === 'failed' ? (
            <LoadFailed
              className="py-3"
              onRetry={() => retryFailed(field.load ? [field.load] : [])}
            />
          ) : null}
        </SelectContent>
      </Select>
    );
  }
  if (field.type === 'dateRange') {
    return (
      <DateRangePicker
        label={label}
        placeholder={t('filter.all')}
        zone={field.zone ?? 'display'}
        presets
        value={parseRange(value, 'date')}
        onChange={(r) => onChange(formatRange(r), true)}
      />
    );
  }
  if (field.type === 'timeRange') {
    const range = parseRange(value, 'time');
    return (
      <DateTimeRangePicker
        label={label}
        placeholder={t('filter.all')}
        presets
        value={range && instantRangeOfWall(range, displayZone)}
        onChange={(r) =>
          onChange(formatRange(wallRangeOfInstant(r, displayZone)), true)
        }
      />
    );
  }
  if (field.type === 'searchSelect') {
    return (
      <SearchSelect
        label={label}
        source={field}
        value={value}
        onChange={(v) => onChange(v, true)}
        onLabelChange={onSearchLabelChange}
        emptyOption={t('filter.all')}
        className="w-auto"
      />
    );
  }
  if (field.type === 'custom') {
    return field.render({
      value,
      onChange: (v) => onChange(v, true),
      label,
    });
  }
  return (
    <InputGroup className="w-full max-w-full bg-transparent sm:w-auto">
      <InputGroupAddon
        align="inline-start"
        className="shrink-0 whitespace-nowrap font-normal text-muted-foreground"
      >
        {t('format.labeled', { label: field.label })}
      </InputGroupAddon>
      <InputGroupInput
        aria-label={field.label}
        className={
          field.placeholder
            ? 'w-64 min-w-20 flex-auto'
            : 'w-32 min-w-20 flex-auto'
        }
        type={field.type === 'number' ? 'number' : 'text'}
        inputMode={field.type === 'number' ? 'numeric' : undefined}
        placeholder={field.placeholder ?? t('filter.searchPlaceholder')}
        value={value}
        onChange={(e) => onChange(e.target.value, false)}
      />
      <InputGroupAddon align="inline-end" className="shrink-0">
        <InputGroupButton
          size="icon-xs"
          aria-label={value ? t('filter.clear') : undefined}
          aria-hidden={!value || undefined}
          tabIndex={value ? undefined : -1}
          className={value ? undefined : 'invisible pointer-events-none'}
          onClick={() => {
            if (value) onChange('', true);
          }}
        >
          <XIcon className="size-3.5" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
