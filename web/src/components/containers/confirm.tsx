import { type ReactElement, type ReactNode, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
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
import { FieldGroup } from '@/components/ui/field';
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { loadState, type QueryLike, retryFailed } from '@/lib/load-state';
import { cn } from '@/lib/utils';
import { KeepLastOpen } from './keep-last-open';
import { type SuccessText, toastSuccess } from './shared';

/**
 * The flow for confirming one action, shared by the two confirm containers (ActionDialog, ConfirmPopover), not
 * exported: collects the one-time code in the confirmation itself, clears the previous round's code on every open (a
 * code is single-use, so submitting the old one always fails), is busy while running; a throw = failure, stay put (the
 * request layer has already toasted the error); returning `false` = the page blocked it itself, also stay put; anything
 * else is success: say the sentence (`success`), then the container closes (`onDone`). A missing code disables the
 * confirm button (like `confirmDisabled`). Forms collect theirs in `useStepUp`.
 */
function useConfirmFlow<R>({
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

  const run = async (
    exec: (otpCode: string) => R | false | Promise<R | false>,
  ) => {
    setBusy(true);
    try {
      const result = await exec(otp);
      // Leave the busy state in a render of its own before closing: a closing popup freezes its last frame
      // (KeepLastOpen), which would otherwise show the busy button through the exit animation.
      flushSync(() => setBusy(false));
      if (result !== false) {
        toastSuccess(success, result as R);
        onDone();
      }
    } catch {
      // The request layer has already toasted the error (the frontend has only two rules); stay put to retry.
    } finally {
      setBusy(false);
    }
  };

  return {
    otp,
    setOtp,
    otpMissing: Boolean(needOtp) && otp === '',
    busy,
    run,
  };
}

/**
 * Action dialog: confirms one one-off action, optionally collecting an OTP code along the way.
 *
 * Actions with `needOtp` collect their code here: one action, one point, so it does not compete with other forms for
 * the headroom of `sys.otp.max_uses` (ADR admin-0007).
 *
 * Deliberately no `<form>` and no Enter: these actions often cannot be undone and need a deliberate click on Confirm;
 * Enter is too easy, and typing the code and pressing it would execute. That the form dialog submits on Enter is no
 * reason to match it here.
 */
export function ActionDialog<R>({
  open,
  onOpenChange,
  title,
  description,
  needOtp,
  confirmLabel,
  destructive,
  confirmDisabled,
  queries,
  success,
  onConfirm,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  needOtp?: boolean;
  confirmLabel?: string;
  destructive?: boolean;
  /**
   * The action's own parameters are not filled in yet (such as a new password too short for a reset): the confirm
   * button is disabled. **Do not use it to mean "submitting"**: the dialog disables itself while submitting.
   */
  confirmDisabled?: boolean;
  /**
   * Data the action's parameters need (such as dropdown options): pass the `useQuery` result directly, judged as in
   * `FormDialog`: not yet arrived, the parameter area shows a skeleton; failed, it becomes "Failed to load" with a
   * retry; neither allows confirming. A query that is not enabled does not count.
   */
  queries?: readonly QueryLike[];
  /** The sentence to say after success; the function form gets onConfirm's return value (see `SuccessText`). */
  success?: SuccessText<R>;
  /**
   * Confirm. The argument is the collected OTP code (an empty string without needOtp). A throw = failure, the dialog
   * stays put to retry (the request layer has already toasted the error); returning `false` = the page blocked it
   * itself, also stays put; anything else is success, and the dialog closes itself.
   */
  onConfirm: (otpCode: string) => R | false | Promise<R | false>;
  /** Other parameters the action collects (such as the new password for a reset). */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const state = queries ? loadState(queries) : 'ready';
  // Disabling while submitting, staying put on failure and closing on success all belong to the container
  // (useConfirmFlow): the page gives only a confirm function. Making every page write this again means one copy misses
  // a spot, and there is one more place where you can click again before the request returns.
  const { otp, setOtp, otpMissing, busy, run } = useConfirmFlow({
    open,
    needOtp,
    success,
    onDone: () => onOpenChange(false),
  });

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // Do not close while the request is running: Esc and backdrop clicks are stopped here, Cancel is disabled
        // separately.
        if (busy) return;
        onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <KeepLastOpen open={open}>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            {/* Error text is toasted by the global rules, the dialog does not repeat it; otherwise the same error is
                said twice. */}
            <AlertDialogDescription>
              {description ?? title}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {state === 'failed' ? (
            <LoadFailed onRetry={() => retryFailed(queries ?? [])} />
          ) : state === 'loading' ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-2/3" />
            </div>
          ) : (
            <FieldGroup>
              {children}
              {needOtp ? <OtpField value={otp} onChange={setOtp} /> : null}
            </FieldGroup>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>
              {t('action.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={
                busy || state !== 'ready' || confirmDisabled || otpMissing
              }
              className={cn(
                destructive &&
                  'bg-destructive text-white hover:bg-destructive/90',
              )}
              onClick={(e) => {
                // Not the default "close on click": failure stays put to retry, useConfirmFlow closes on success.
                e.preventDefault();
                void run(onConfirm);
              }}
            >
              {confirmLabel ?? t('action.confirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </KeepLastOpen>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * Popover confirmation: a button shown directly on the page (on a row, in the page header, on the bulk bar) may use it
 * to confirm one action in a popover anchored to the button, instead of a dialog; the page decides by consistency
 * across the page and feel (the container rules). An action inside a "⋯" menu cannot use it: once the menu closes, the
 * popover has no button to anchor to; RowActions does this split for table row actions itself.
 *
 * Same conventions as ActionDialog: optionally collects a one-time code; failure stays put (the error has already been
 * toasted), only success closes it; deliberately no Enter either, for the reason given on ActionDialog.
 */
export function ConfirmPopover<R>({
  trigger,
  title,
  description,
  confirmLabel,
  destructive,
  needOtp,
  success,
  onConfirm,
}: {
  /** The trigger button itself (a `<Button>` element); the popover is anchored to it. */
  trigger: ReactElement;
  title: string;
  description?: string;
  confirmLabel?: string;
  destructive?: boolean;
  needOtp?: boolean;
  /** The sentence to say after success; the function form gets onConfirm's return value (see `SuccessText`). */
  success?: SuccessText<R>;
  /** As in ActionDialog: a throw or `false` stays put, anything else is success and closes. */
  onConfirm: (otpCode: string) => Promise<R | false>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { otp, setOtp, otpMissing, busy, run } = useConfirmFlow({
    open,
    needOtp,
    success,
    onDone: close,
  });

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (next) setOpen(true);
        else close();
      }}
    >
      <PopoverTrigger render={trigger} />
      <PopoverContent align="end">
        <KeepLastOpen open={open}>
          <PopoverHeader>
            <PopoverTitle>{title}</PopoverTitle>
            {description ? (
              <PopoverDescription>{description}</PopoverDescription>
            ) : null}
          </PopoverHeader>
          {needOtp ? <OtpField value={otp} onChange={setOtp} /> : null}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={close}>
              {t('action.cancel')}
            </Button>
            <Button
              size="sm"
              variant={destructive ? 'destructive' : 'default'}
              disabled={busy || otpMissing}
              onClick={() => void run(onConfirm)}
            >
              {confirmLabel ?? t('action.confirm')}
            </Button>
          </div>
        </KeepLastOpen>
      </PopoverContent>
    </Popover>
  );
}
