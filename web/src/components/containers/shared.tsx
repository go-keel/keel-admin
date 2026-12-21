import { AlertCircleIcon } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { OtpField } from '@/components/credential-inputs';
import { LoadFailed } from '@/components/data-region';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '@/hooks/use-profile';
import { loadState, type QueryLike, retryFailed } from '@/lib/load-state';
import {
  isOtpComplete,
  nextOtpAfterError,
  shouldBlockPointerDismissal,
} from '@/lib/step-up';
import { KeepLastOpen } from './keep-last-open';

/**
 * The sentence to say after success; omitted means no toast. **Give it only for actions with no visible change on
 * screen**: a new row in the list or a changed status column already says it, and a toast on top is noise (the test is
 * in docs/admin/forms.md, "Success messages").
 *
 * When one action has more than one outcome (really executed / only submitted for approval), give a function: its
 * argument is the confirm function's return value, and returning undefined sends nothing. The argument type is
 * inferred from the confirm function; it cannot be inferred when the confirm function is an inline arrow without
 * parameter types placed after `success`, so annotate the parameter or move the confirm function before `success`.
 */
export type SuccessText<R> = string | ((result: R) => string | undefined);

export function toastSuccess<R>(
  success: SuccessText<R> | undefined,
  result: R,
) {
  const text = typeof success === 'function' ? success(result) : success;
  if (text) toast.success(text);
}

/** A section of a dialog with section navigation: one entry on the left, and the content shown for it. */
export type DialogSection = {
  id: string;
  title: string;
  badge?: ReactNode;
  content: ReactNode;
};

/** An element marking itself invalid the shadcn way (`aria-invalid` on a control, `data-invalid` on a Field/FieldSet). */
export const INVALID = '[aria-invalid="true"], [data-invalid="true"]';

// While the "discard changes" confirmation sits above it, the dialog shrinks, moves down and dims (the Base UI nested
// dialog pattern): the upper layer draws no backdrop, and two same-colored layers without this separation do not show
// which one is on top.
export const NESTED_DIALOG =
  'translate-y-[calc(-50%+1.25rem*var(--nested-dialogs))] scale-[calc(1-0.1*var(--nested-dialogs))] transition-[translate,scale] ease-out after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:bg-black/5 after:opacity-0 after:transition-opacity data-nested-dialog-open:after:opacity-100';

// Drawers stay docked to the viewport edge rather than scaling like centered dialogs, so they separate from a nested
// dialog or sheet above them by dimming alone. z-30 keeps the veil above sticky table headers/columns inside the body.
export const NESTED_SHEET =
  'after:pointer-events-none after:absolute after:inset-0 after:z-30 after:bg-black/5 after:opacity-0 after:transition-opacity data-nested-dialog-open:after:opacity-100';

// Fill the screen on narrow screens: a long form scrolling in a small padded box is harder to fill in.
export const FULL_SCREEN_ON_MOBILE =
  'max-sm:top-0 max-sm:left-0 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none';

// The two sizes (docs/admin/forms.md, "Container roles"): the default for a form in one scroll, and the large one
// with section navigation, whose fixed height keeps the dialog from jumping as sections switch.
export const DIALOG_DEFAULT = 'max-h-[calc(100dvh-2rem)] sm:max-w-2xl';
export const DIALOG_LARGE = 'sm:h-[min(42rem,calc(100dvh-2rem))] sm:max-w-4xl';

/**
 * The left navigation of a dialog with sections; on narrow screens a scrolling row on top. `flagged` sections carry
 * a warning icon (`AlertCircleIcon`, a form dialog's sections with errors).
 */
export function SectionNav({
  sections,
  active,
  flagged = [],
  onSelect,
}: {
  sections: readonly DialogSection[];
  active: string;
  flagged?: readonly string[];
  onSelect: (id: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <nav className="flex shrink-0 gap-1 overflow-x-auto border-b p-2 sm:w-56 sm:flex-col sm:overflow-y-auto sm:border-r sm:border-b-0">
      {sections.map((s) => (
        <Button
          key={s.id}
          type="button"
          // The current item uses secondary, the rest ghost: the selected state is left to button variants.
          variant={active === s.id ? 'secondary' : 'ghost'}
          className="shrink-0 justify-start"
          aria-current={active === s.id ? 'true' : undefined}
          onClick={() => onSelect(s.id)}
        >
          <span className="truncate">{s.title}</span>
          {s.badge !== undefined || flagged.includes(s.id) ? (
            <span className="ml-auto flex shrink-0 items-center gap-1.5">
              {s.badge !== undefined && s.badge !== 0 ? (
                <span className="text-muted-foreground text-xs tabular-nums">
                  {s.badge}
                </span>
              ) : null}
              {flagged.includes(s.id) ? (
                <>
                  <AlertCircleIcon
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-destructive"
                  />
                  <span className="sr-only">{t('form.sectionInvalid')}</span>
                </>
              ) : null}
            </span>
          ) : null}
        </Button>
      ))}
    </nav>
  );
}

/** "Discard unsaved changes?", rendered inside the dialog it guards so focus and Esc close the upper layer first. */
export function DiscardConfirm({
  open,
  onOpenChange,
  onDiscard,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDiscard: () => void;
}) {
  const { t } = useTranslation();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('form.discardTitle')}</AlertDialogTitle>
          {/* The title says it all; this is for screen readers only. */}
          <AlertDialogDescription className="sr-only">
            {t('form.discardDesc')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('form.keepEditing')}</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive-solid text-destructive-solid-foreground hover:bg-destructive-solid/90"
            onClick={() => {
              onOpenChange(false);
              onDiscard();
            }}
          >
            {t('form.discard')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * The body of a form, shared by the form dialog and the section form: failed → "Failed to load" with a retry;
 * loading → a skeleton; otherwise the fields as rows (`data-field-rows`: fields with `orientation="responsive"` put
 * their first child, the name, in a left column; global CSS in styles/index.css), under an optional notice.
 */
export function FormBody({
  state,
  queries,
  notice,
  children,
}: {
  state: 'loading' | 'failed' | 'ready';
  queries?: readonly QueryLike[];
  notice?: ReactNode;
  children: ReactNode;
}) {
  if (state === 'failed') {
    return <LoadFailed onRetry={() => retryFailed(queries ?? [])} />;
  }
  if (state === 'loading') {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-2/3" />
      </div>
    );
  }
  return (
    <FieldGroup data-field-rows>
      {notice}
      {children}
    </FieldGroup>
  );
}

/**
 * Shared execution wrapper for dialog and confirmation actions: drives `busy` state around `exec`, flushes `busy`
 * to false before closing so `KeepLastOpen` never freezes a spinner frame during exit, toasts success, and delegates
 * failures to `onError`.
 */
async function runContainerAction<R>({
  setBusy,
  exec,
  success,
  onDone,
  onSuccess,
  onError,
}: {
  setBusy: (busy: boolean) => void;
  exec: () => R | false | Promise<R | false>;
  success?: SuccessText<R>;
  onDone: () => void;
  onSuccess?: () => void;
  onError: (error: unknown) => void;
}) {
  setBusy(true);
  try {
    const result = await exec();
    // Leave the busy state in a render of its own before closing: a closing popup freezes its last frame
    // (KeepLastOpen), which would otherwise show the busy button through the exit animation.
    flushSync(() => setBusy(false));
    onSuccess?.();
    if (result !== false) {
      toastSuccess(success, result as R);
      onDone();
    }
  } catch (e) {
    // The request layer has already toasted the error (the frontend has only two rules); stay put to retry.
    onError(e);
  } finally {
    setBusy(false);
  }
}

/**
 * Confirmation flow for `ActionDialog`: collects an optional OTP code inline, clears the previous round's code on
 * every open (and on failure, since a submitted code may be consumed), greys out while running, and closes on success.
 */
export function useActionExecution<R>({
  open,
  needOtp,
  success,
  onDone,
}: {
  open: boolean;
  needOtp?: boolean;
  success?: SuccessText<R>;
  onDone: () => void;
}) {
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);

  // Clear on open, not on close: after success the container closes itself, not necessarily through the close callback.
  useEffect(() => {
    if (open) setOtp('');
  }, [open]);

  const run = (exec: (otpCode: string) => R | false | Promise<R | false>) =>
    runContainerAction({
      setBusy,
      exec: () => exec(otp),
      success,
      onDone,
      onError: (e) => {
        if (nextOtpAfterError('confirm', e).clearCode) setOtp('');
      },
    });

  return {
    otp,
    setOtp,
    otpIncomplete: Boolean(needOtp) && !isOtpComplete(otp),
    busy,
    run,
  };
}

/**
 * The step-up of a form (`needOtp`). One form, one submit, one code (ADR admin-0007).
 *
 * - `inline`, a form on one page: the code is typed above the form's own buttons (`field`). A failed request empties it
 *   (the server may have counted it as used); fields that fail validation send nothing, so it stays.
 * - Otherwise, a form inside section navigation: the code is asked for when Save passes validation, in a small dialog
 *   above the form holding only the code, so that it does not read as a field of whichever section is shown. Enter in
 *   it submits: Save was already a deliberate click (unlike ActionDialog, where Enter would be the only step). The
 *   server refused the code itself (wrong, already used): the prompt stays, emptied, for the next code. Any other
 *   failure closes it and goes back to the form, whose fields are what needs fixing. Either way the request layer has
 *   already said why.
 * - Without an authenticator bound, the form says so on top and Save is disabled, so nobody fills a whole form only to
 *   be stopped at the end.
 */
export function useStepUp<R>({
  needOtp,
  inline,
  open,
  success,
  onDone,
}: {
  needOtp?: boolean;
  inline?: boolean;
  open: boolean;
  success?: SuccessText<R>;
  onDone: () => void;
}) {
  const { otpBound } = useProfile();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState('');
  const pending = useRef<(code: string) => Promise<R | false>>(null);
  const fieldId = useId();

  useEffect(() => {
    if (!open) return;
    setAsking(false);
    setCode(''); // a code is single-use: never offer the previous round's
  }, [open]);

  const exec = (otp: string) => {
    const run = pending.current;
    if (!run) return Promise.resolve();
    return runContainerAction({
      setBusy,
      exec: () => run(otp),
      success,
      onDone,
      onSuccess: () => setAsking(false),
      onError: (e) => {
        const next = nextOtpAfterError(inline ? 'inline' : 'prompt', e);
        if (next.clearCode) setCode('');
        if (next.closePrompt) setAsking(false);
      },
    });
  };

  /** Called with the validated values' submission; asks for the code first when the form needs one. */
  const submit = async (run: (code: string) => Promise<R | false>) => {
    pending.current = run;
    if (!needOtp) return exec('');
    if (inline) {
      if (isOtpComplete(code)) return exec(code);
      document.getElementById(fieldId)?.focus();
      return;
    }
    setCode('');
    setAsking(true);
  };

  const blocked = Boolean(needOtp) && !otpBound;
  return {
    busy,
    blocked,
    asking,
    hasCode: code !== '',
    submit,
    notice: blocked ? <OtpField value="" onChange={() => {}} /> : null,
    /** The code above the form's buttons, with `inline`; `tried`: Save has been pressed, so an incomplete code is an error. */
    field: (tried: boolean) =>
      needOtp && inline && !blocked ? (
        <FieldGroup data-field-rows className="border-t p-4">
          <OtpField
            id={fieldId}
            orientation="responsive"
            value={code}
            onChange={setCode}
            invalid={tried && !isOtpComplete(code)}
          />
        </FieldGroup>
      ) : null,
    prompt:
      needOtp && !inline ? (
        <OtpPrompt
          open={asking}
          busy={busy}
          code={code}
          onCode={setCode}
          onCancel={() => setAsking(false)}
          onConfirm={() => void exec(code)}
        />
      ) : null,
  };
}

/** The small dialog of `useStepUp`: the code and Confirm, nothing else. */
function OtpPrompt({
  open,
  busy,
  code,
  onCode,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  busy: boolean;
  code: string;
  onCode: (code: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const incomplete = !isOtpComplete(code);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onCancel();
      }}
      disablePointerDismissal={shouldBlockPointerDismissal({
        busy,
        hasCode: code !== '',
      })}
    >
      <DialogContent className="sm:max-w-sm" showCloseButton={false}>
        <KeepLastOpen open={open}>
          <form
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              // A form inside a portal still bubbles through React to the form dialog's own form: stop it there.
              e.stopPropagation();
              if (!incomplete && !busy) onConfirm();
            }}
          >
            <DialogHeader>
              <DialogTitle>{t('form.otpTitle')}</DialogTitle>
              {/* The title says it all; this is for screen readers only. */}
              <DialogDescription className="sr-only">
                {t('form.otpDesc')}
              </DialogDescription>
            </DialogHeader>
            <FieldGroup>
              <OtpField value={code} onChange={onCode} autoFocus />
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onCancel}
              >
                {t('action.cancel')}
              </Button>
              <Button type="submit" disabled={busy || incomplete}>
                {busy ? t('action.saving') : t('action.confirm')}
              </Button>
            </DialogFooter>
          </form>
        </KeepLastOpen>
      </DialogContent>
    </Dialog>
  );
}

export function bodyState(
  queries: readonly QueryLike[] | undefined,
  busy: boolean | undefined,
): 'loading' | 'failed' | 'ready' {
  const state = queries ? loadState(queries) : 'ready';
  if (state === 'failed') return 'failed';
  return state === 'loading' || busy ? 'loading' : 'ready';
}
