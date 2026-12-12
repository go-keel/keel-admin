import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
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
import type { QueryLike } from '@/lib/load-state';
import { sectionAfterInvalidSubmit } from '@/lib/sections';
import {
  isPrimarySubmitShortcut,
  shouldBlockPointerDismissal,
} from '@/lib/step-up';
import { cn } from '@/lib/utils';
import { KeepLastOpen } from './keep-last-open';
import {
  bodyState,
  DIALOG_DEFAULT,
  DIALOG_LARGE,
  type DialogSection,
  DiscardConfirm,
  FormBody,
  FULL_SCREEN_ON_MOBILE,
  INVALID,
  NESTED_DIALOG,
  SectionNav,
  type SuccessText,
  useStepUp,
} from './shared';

/**
 * Form dialog: anything that submits a form, such as create and edit, uses it. It owns only the rules of the shell;
 * the page writes the fields inside the shadcn way, each with `orientation="responsive"` so it is a row:
 *
 * - **A click outside closes only when unchanged**: when no fields have been modified (and not submitting or collecting
 *   step-up), clicking the backdrop dismisses the dialog immediately; once edited, outside clicks are ignored to prevent
 *   losing a form from a stray click, while Esc, Cancel, and × confirm via "Discard unsaved changes?".
 * - **Confirm when edited**: if the values differ from the initial values at open, ask "Discard unsaved changes?"
 *   before closing; close directly when unchanged. The form library decides "edited", the page reports nothing.
 * - **The button is disabled while submitting to prevent double clicks**; failure stays put (the request layer has
 *   already toasted the error), only success closes it.
 * - With `needOtp`, the one-time code is typed above the buttons; with `sections`, Save asks for it in a small dialog
 *   once the fields pass validation (`useStepUp`). The code goes to onSubmit with the submission. A form has at most
 *   one step-up point (ADR admin-0007).
 *
 * Fields go either in `children` (groups one after the other in one scroll) or, when splitting makes the form easier
 * to fill in (`docs/admin/forms.md`, "Container roles"; never by the number of groups), in `sections`: the large
 * dialog with section navigation on the left, still one form and one Save. All sections stay mounted (only the current
 * one is shown), so their values and errors survive switching; a submit that fails validation switches to the section
 * with the first error and marks every section with an error in the navigation. No width option, so forms of a kind
 * look alike. Fills the screen on narrow screens.
 */
export function FormDialog<T extends FieldValues, R>({
  open,
  onClose,
  title,
  description,
  form,
  onSubmit,
  needOtp,
  queries,
  loading: busy,
  success,
  submitLabel,
  ...body
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  form: UseFormReturn<T>;
  /**
   * Submit. A throw = failure (the request layer has already toasted the error), the dialog stays put; returning
   * `false` = the page blocked it itself (for example, marked a field with form.setError), also stays put; anything
   * else is success.
   */
  onSubmit: (values: T, otpCode: string) => Promise<R | false>;
  needOtp?: boolean;
  /**
   * Data the form needs (details when editing, dropdown options): pass the `useQuery` result directly. Not yet
   * arrived: the body shows a skeleton and Save is disabled, so nobody starts filling an empty form; failed: the body
   * becomes "Failed to load" with a retry, Save is disabled too, so an empty form is never submitted as the current
   * values. A query that is not enabled (details when creating) does not count.
   */
  queries?: readonly QueryLike[];
  /**
   * Other things to wait for besides data (such as the form finishing its backfill): shows only a skeleton, never
   * fails.
   */
  loading?: boolean;
  /** The sentence to say after success; the function form gets onSubmit's return value (see `SuccessText`). */
  success?: SuccessText<R>;
  /**
   * The submit button's label when submitting starts an action rather than saving data (such as "Start
   * recalculation"); while submitting it reads "Submitting…". Without it the button says Save.
   */
  submitLabel?: string;
} & (
  | { children: ReactNode; sections?: never }
  | { sections: readonly DialogSection[]; children?: never }
)) {
  const { t } = useTranslation();
  const formRef = useRef<HTMLFormElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const sections = body.sections;
  const [active, setActive] = useState(sections?.[0]?.id ?? '');
  const [flagged, setFlagged] = useState<string[]>([]);
  const step = useStepUp({
    needOtp,
    inline: !sections,
    open,
    success,
    onDone: onClose,
  });

  // Clear the previous round's submission traces on every open.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only on open; sections is a fresh array every render
  useEffect(() => {
    if (open) {
      setTried(false);
      setConfirming(false);
      setFlagged([]);
      setActive(sections?.[0]?.id ?? '');
    }
  }, [open]);

  // Reset section scroll position when switching tabs so users land at the top of the next section.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on active section change only
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [active]);

  const state = bodyState(queries, busy);
  const { isDirty, errors } = form.formState;
  const submitting = step.busy;

  // Sections in error, read from the rendered fields (they mark themselves the shadcn way), so a page declares no
  // field-to-section map that could miss one. No dependency array: errors arrive with the fields' own re-render.
  useEffect(() => {
    if (!sections || !tried) return;
    const next = invalidSections(formRef.current, sections);
    setFlagged((prev) => (prev.join() === next.join() ? prev : next));
  });
  void errors; // subscribe to error changes so the effect above re-runs

  const requestClose = () => {
    if (submitting) return;
    if (isDirty) setConfirming(true);
    else onClose();
  };

  const submit = form.handleSubmit(
    (values) => step.submit((otp) => onSubmit(values, otp)),
    () => {
      if (!sections) return;
      // The library's own focus lands on a hidden field when the first error is in another section: switch to that
      // section after the fields have rendered their errors, then focus the first invalid control in it.
      requestAnimationFrame(() => {
        const invalid = invalidSections(formRef.current, sections);
        const target = sectionAfterInvalidSubmit(active, invalid);
        setActive(target);
        requestAnimationFrame(() => {
          formRef.current
            ?.querySelector<HTMLElement>(
              `[data-section-id="${target}"] [aria-invalid="true"]`,
            )
            ?.focus();
        });
      });
    },
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
      disablePointerDismissal={shouldBlockPointerDismissal({
        dirty: isDirty,
        busy: submitting,
        hasCode: step.hasCode,
        asking: step.asking,
      })}
    >
      <DialogContent
        className={cn(
          'flex flex-col gap-0 p-0',
          sections ? DIALOG_LARGE : DIALOG_DEFAULT,
          NESTED_DIALOG,
          FULL_SCREEN_ON_MOBILE,
        )}
        onKeyDown={(e) => {
          if (
            isPrimarySubmitShortcut(e) &&
            state === 'ready' &&
            !submitting &&
            !step.blocked &&
            !confirming &&
            !step.asking
          ) {
            e.preventDefault();
            formRef.current?.requestSubmit();
          }
        }}
      >
        {/* The form layer is what freezes; the discard confirmation sits outside and plays its own exit on close. */}
        <KeepLastOpen open={open}>
          <form
            ref={formRef}
            noValidate
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e) => {
              setTried(true);
              void submit(e);
            }}
          >
            <DialogHeader className="border-b px-5 py-4 pr-12">
              <DialogTitle>{title}</DialogTitle>
              {/* A dialog must have a readable description; without one give a hidden one, so a screen reader does not
                  stop on a box with only a title. */}
              <DialogDescription className={cn(!description && 'sr-only')}>
                {description ?? title}
              </DialogDescription>
            </DialogHeader>
            {sections ? (
              <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
                <SectionNav
                  sections={sections}
                  active={active}
                  flagged={flagged}
                  onSelect={setActive}
                />
                <div
                  ref={scrollRef}
                  className="min-h-0 flex-1 overflow-y-auto px-5 py-4"
                >
                  <FormBody
                    state={state}
                    queries={queries}
                    notice={step.notice}
                  >
                    {sections.map((s) => (
                      <div
                        key={s.id}
                        data-section-id={s.id}
                        hidden={s.id !== active}
                      >
                        <FieldGroup data-field-rows>{s.content}</FieldGroup>
                      </div>
                    ))}
                  </FormBody>
                </div>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                <FormBody state={state} queries={queries} notice={step.notice}>
                  {body.children}
                </FormBody>
              </div>
            )}
            {state === 'ready' ? step.field(tried) : null}
            <DialogFooter className="m-0 px-5 py-3.5">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={requestClose}
              >
                {t('action.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={state !== 'ready' || submitting || step.blocked}
              >
                {submitting
                  ? t(
                      submitLabel === undefined
                        ? 'action.saving'
                        : 'action.submitting',
                    )
                  : (submitLabel ?? t('action.save'))}
              </Button>
            </DialogFooter>
          </form>
        </KeepLastOpen>

        {step.prompt}
        <DiscardConfirm
          open={confirming}
          onOpenChange={setConfirming}
          onDiscard={onClose}
        />
      </DialogContent>
    </Dialog>
  );
}

function invalidSections(
  root: HTMLElement | null,
  sections: readonly DialogSection[],
): string[] {
  if (!root) return [];
  return sections
    .filter((s) =>
      root.querySelector(`[data-section-id="${s.id}"] :is(${INVALID})`),
    )
    .map((s) => s.id);
}
