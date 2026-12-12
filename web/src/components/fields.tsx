import { CheckIcon, CopyIcon, XIcon } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { DateZone } from '@/components/date-picker';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
} from '@/components/ui/combobox';
import { Field, FieldLabel } from '@/components/ui/field';
import { useZone } from '@/hooks/use-timezone';
import { addIPEntries, IP_SEPARATORS, ipEntries } from '@/lib/ip-whitelist';
import {
  EMPTY_TIME,
  formatDateTime,
  formatTimeZoneShortName,
} from '@/lib/timezone';
import { cn } from '@/lib/utils';

/**
 * A titled group of content inside drawers and form dialogs: the groups of a form in one scroll need a readable
 * boundary between them. Not a section of a dialog with section navigation (`sections` on the dialogs).
 */
export function TitledGroup({
  title,
  hint,
  extra,
  className,
  children,
}: {
  title: ReactNode;
  hint?: string;
  /** Optional right-aligned header slot (count badge, View-all link, Copy button). */
  extra?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn('flex flex-col gap-3 py-2', className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="font-medium text-sm">{title}</h3>
          {hint ? (
            <p className="text-muted-foreground text-xs">{hint}</p>
          ) : null}
        </div>
        {extra ? <div className="shrink-0">{extra}</div> : null}
      </div>
      {children}
    </section>
  );
}

/**
 * Login attempt list: success / failure badge, time, IP. Shared by the user detail drawer and "Recent logins" on the
 * profile page.
 */
export function LoginAttempts({
  items,
}: {
  items: readonly {
    id?: string;
    success?: boolean;
    createdAt?: string;
    ip?: string;
  }[];
}) {
  const { t } = useTranslation();
  if (items.length === 0) {
    return <p className="text-muted-foreground text-sm">{t('table.empty')}</p>;
  }
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {items.map((l) => (
        <li key={l.id} className="flex flex-wrap items-center gap-2">
          {l.success ? (
            <StatusBadge tone="ok">{t('audit.success')}</StatusBadge>
          ) : (
            <StatusBadge tone="danger">{t('audit.failure')}</StatusBadge>
          )}
          <DateTimeText value={l.createdAt} />
          <span className="text-muted-foreground">{l.ip}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Responsive read-only key/value grid (`<dl>`). Use `columns={1}` for compact inline rows, or `columns={2 | 3}` on
 * desktop drawers to eliminate long vertical scrolls on large screens.
 */
export function DetailList({
  columns = 1,
  className,
  children,
}: {
  columns?: 1 | 2 | 3;
  className?: string;
  children: ReactNode;
}) {
  if (columns === 1) {
    return (
      <dl className={cn('flex flex-col gap-3 text-sm', className)}>
        {children}
      </dl>
    );
  }
  return (
    <dl
      data-layout="grid"
      className={cn(
        'grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2',
        columns === 3 && 'xl:grid-cols-3',
        className,
      )}
    >
      {children}
    </dl>
  );
}

/**
 * One item of read-only information inside `<DetailList>` or `<dl>`: horizontal `label | value` in 1-column lists,
 * switching automatically to stacked `label / value` inside multi-column `DetailList` grids. Pass `span="full"` for
 * long multi-badge or allowlist values. A missing value shows "-".
 */
export function DetailRow({
  label,
  value,
  span,
}: {
  label: string;
  value: ReactNode;
  span?: 'full';
}) {
  return (
    <div
      className={cn(
        'grid grid-cols-[7.5rem_1fr] items-baseline gap-x-3 gap-y-1 [[data-layout=grid]_&]:flex [[data-layout=grid]_&]:flex-col [[data-layout=grid]_&]:gap-1',
        span === 'full' && 'sm:col-span-2 xl:col-span-full',
      )}
    >
      <dt className="text-muted-foreground [[data-layout=grid]_&]:text-xs">
        {label}
      </dt>
      <dd className="min-w-0 break-words">{value || '-'}</dd>
    </div>
  );
}

/**
 * Indeterminate state of group checkboxes: shadcn's Checkbox draws only the tick, so Base UI's `data-indeterminate`
 * attribute is styled here to draw a centered dash without editing generated `components/ui/checkbox.tsx`.
 */
export const INDETERMINATE_CHECKBOX =
  "data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground data-indeterminate:[&_svg]:hidden data-indeterminate:before:absolute data-indeterminate:before:h-0.5 data-indeterminate:before:w-2 data-indeterminate:before:rounded-full data-indeterminate:before:bg-current data-indeterminate:before:content-['']";

/** Compact copy button for raw payloads, IDs, codes, or setup secrets. */
export function CopyButton({
  value,
  variant = 'ghost',
  size = 'xs',
  disabled,
  copyLabel,
  copiedLabel,
  failedLabel,
  className,
}: {
  value: string;
  variant?: React.ComponentProps<typeof Button>['variant'];
  size?: React.ComponentProps<typeof Button>['size'];
  disabled?: boolean;
  copyLabel?: string;
  copiedLabel?: string;
  failedLabel?: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const copyText = copyLabel ?? t('action.copy');
  const copiedText = copiedLabel ?? t('action.copied');
  const failedText = failedLabel ?? t('action.copyFailed');

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    if (!navigator.clipboard?.writeText) {
      toast.error(failedText);
      return;
    }
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      toast.error(failedText);
    }
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      disabled={disabled}
      className={cn(
        variant === 'ghost' &&
          'min-w-16 text-muted-foreground hover:text-foreground',
        className,
      )}
      onClick={() => void handleCopy()}
    >
      {copied ? (
        <>
          <CheckIcon />
          {copiedText}
        </>
      ) : (
        <>
          <CopyIcon />
          {copyText}
        </>
      )}
      <span className="sr-only" aria-live="polite">
        {copied ? copiedText : ''}
      </span>
    </Button>
  );
}

/**
 * Status badge: enum and yes/no values are shown as a small colored badge rather than a line of black text.
 *
 * Four levels are enough; more and people have to guess what each color means:
 * - `ok`     holds, normal, done: green
 * - `warn`   to do, a step missing, needs attention but is not an error: yellow
 * - `danger` disabled, failed, something is wrong: red
 * - `muted`  a neutral fact, neither good nor bad (not bound, but not required either): gray
 *
 * Colors come from three semantic tokens, `--success` / `--warning` / `--destructive`. They **deliberately do not
 * follow the brand preset**: green = holds, yellow = to do, red = wrong reads the same under any preset, whereas
 * coloring "normal" with the brand color would make it an orange "normal" under a preset with an orange primary.
 */
const TONE = {
  ok: 'border-success/30 bg-success/10 text-success',
  warn: 'border-warning/30 bg-warning/10 text-warning',
  danger: 'border-destructive/30 bg-destructive/10 text-destructive',
  muted: 'border-border bg-muted text-muted-foreground',
} as const;

export function StatusBadge({
  tone,
  children,
}: {
  tone: keyof typeof TONE;
  children: ReactNode;
}) {
  return (
    <Badge variant="outline" className={cn('rounded-md', TONE[tone])}>
      {children}
    </Badge>
  );
}

/**
 * By default the time follows the display time zone chosen in the header; an instant that only makes sense in the
 * business time zone (such as a send time scheduled in the business time zone) gets `zone="business"`, always shown in
 * the business time zone regardless of the header. The backend sends only UTC RFC3339 and conversion happens only here,
 * so every place that shows a time uses this component instead of calling formatDateTime itself.
 *
 * **With a time zone label** (`2026-07-25 22:01:59 (UTC)`): the same digits are different instants in different time
 * zones, and the header dropdown can change at any time. Repeating it on every row of a column is redundant, but
 * without it a screenshot sent to a colleague, or your own look the next day, cannot tell whose midnight it is.
 */
export function DateTimeText({
  value,
  zone,
}: {
  value?: string | null;
  zone?: DateZone;
}) {
  const timeZone = useZone(zone);
  const text = formatDateTime(value, timeZone);
  // An empty value gets no time zone: "-(UTC)" means nothing.
  if (text === EMPTY_TIME) {
    return <span className="text-muted-foreground">{text}</span>;
  }
  return (
    <span className="whitespace-nowrap tabular-nums">
      {text}
      <span className="ml-1 text-muted-foreground text-xs">
        ({formatTimeZoneShortName(timeZone)})
      </span>
    </span>
  );
}

/**
 * Avatar field: a locally picked image becomes a data URI. The size limit is **decided by the server**
 * (biz.MaxAvatarBytes); the limit here only rejects early to save a round trip that is bound to fail; when the two
 * differ, the server wins.
 */
export function AvatarField({
  value,
  onChange,
  maxBytes = 512 * 1024,
}: {
  value: string;
  onChange: (dataUri: string) => void;
  maxBytes?: number;
}) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const id = useId();

  return (
    <Field orientation="responsive">
      <FieldLabel htmlFor={id}>{t('field.avatar')}</FieldLabel>
      <div className="flex items-center gap-3">
        <Avatar className="size-16">
          {value ? <AvatarImage src={value} alt="" /> : null}
          <AvatarFallback />
        </Avatar>
        {/* The native file input is hidden and triggered by the "choose image" button next to it: shadcn has no file
            picker component, so this is an exception to "prefer shadcn controls". */}
        <input
          id={id}
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            // Picking the same file twice must still fire change: clear the input value.
            e.target.value = '';
            if (!file) return;
            if (file.size > maxBytes) {
              onChange(value);
              // The over-limit message goes through toast (the single global voice), not a permanent error line in the
              // field.
              toast.error(t('field.avatarTooLarge'));
              return;
            }
            const reader = new FileReader();
            reader.onload = () => onChange(String(reader.result ?? ''));
            reader.readAsDataURL(file);
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => inputRef.current?.click()}
        >
          {t('field.pickImage')}
        </Button>
        {value ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('field.clearAvatar')}
            onClick={() => onChange('')}
          >
            <XIcon />
          </Button>
        ) : null}
      </div>
    </Field>
  );
}

/**
 * The login IP allowlist as tags in one input: each entry is a removable tag, so the field reads as one value made of
 * a few entries. Enter or a separator (`IP_SEPARATORS`) turns the typed text into tags, a paste turns the whole list
 * into tags, Backspace in the empty input takes the last tag back for editing. A bad entry never becomes a tag: it
 * stays in the input with its error. The value stays the comma-separated text the server stores, the untagged text
 * included, so finishing the last entry without Enter loses nothing and the form still validates it.
 */
export function IpTagInput({
  id,
  value,
  onChange,
  onBlur,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  invalid?: boolean;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const [bad, setBad] = useState<string>();
  const all = ipEntries(value);
  const typed = draft.trim();
  // The value ends with the untagged text while there is some; the rest are tags.
  const entries = typed && all.at(-1) === typed ? all.slice(0, -1) : all;

  // The form reset the value (opened again, or for another user): the text left in the input belongs to the old one.
  useEffect(() => {
    if (typed && all.at(-1) !== typed) {
      setDraft('');
      setBad(undefined);
    }
  });

  const emit = (next: string[], text: string) => {
    setDraft(text);
    onChange([...next, text.trim()].filter(Boolean).join(', '));
  };
  const add = (text: string, keep = '') => {
    const r = addIPEntries(entries, text);
    setBad(r.bad);
    emit(r.entries, [r.rest, keep].filter(Boolean).join(' '));
  };

  return (
    <div className="flex flex-col gap-1.5">
      <Combobox
        multiple
        items={[]}
        value={entries}
        onValueChange={(next: string[]) => emit(next, draft)}
        inputValue={draft}
        onInputValueChange={(text, { reason }) => {
          // Only typing counts: the combobox also clears its input on its own (on blur, finding no matching item),
          // which would throw away what was typed.
          if (reason !== 'input-change') return;
          const parts = text.split(IP_SEPARATORS);
          // A separator was typed: what is before it becomes tags, what follows keeps being typed.
          if (parts.length > 1) add(parts.slice(0, -1).join(' '), parts.at(-1));
          else {
            setBad(undefined);
            emit(entries, text);
          }
        }}
      >
        <ComboboxChips>
          {entries.map((entry) => (
            <ComboboxChip key={entry}>{entry}</ComboboxChip>
          ))}
          <ComboboxChipsInput
            id={id}
            placeholder={entries.length === 0 ? '10.0.0.0/8' : undefined}
            aria-invalid={invalid || bad !== undefined}
            onPaste={(e) => {
              e.preventDefault();
              e.preventBaseUIHandler();
              add(`${draft} ${e.clipboardData.getData('text')}`);
            }}
            onKeyDown={(e) => {
              // Keys pressed while an input method is composing belong to it.
              if (e.nativeEvent.isComposing) return;
              if (e.key === 'Enter') {
                // Never submits the form from here: Enter means "this entry is done".
                e.preventDefault();
                e.preventBaseUIHandler();
                if (typed) add(draft);
              } else if (
                e.key === 'Backspace' &&
                draft === '' &&
                entries.length > 0
              ) {
                e.preventDefault();
                e.preventBaseUIHandler();
                emit(entries.slice(0, -1), entries.at(-1) ?? '');
              }
            }}
            onBlur={() => {
              if (typed) add(draft);
              onBlur?.();
            }}
          />
        </ComboboxChips>
      </Combobox>
      {/* The form reports a bad entry on submit; until then, say right away why the text did not become a tag. */}
      {bad !== undefined && !invalid ? (
        <p role="alert" className="text-destructive text-sm">
          {t('field.ipInvalid', { entry: bad })}
        </p>
      ) : null}
    </div>
  );
}

/** A stored login IP allowlist, read-only: the same tags as `IpTagInput`, so it reads the same where it is shown. */
export function IpTags({ value }: { value: string }) {
  return (
    <span className="flex flex-wrap gap-1">
      {ipEntries(value).map((entry) => (
        // Square corners like the input's tags, not the pill of a status badge.
        <Badge key={entry} variant="secondary" className="rounded-sm">
          {entry}
        </Badge>
      ))}
    </span>
  );
}
