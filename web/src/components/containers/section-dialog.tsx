import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { QueryLike } from '@/lib/load-state';
import {
  isPrimarySubmitShortcut,
  shouldBlockPointerDismissal,
} from '@/lib/step-up';
import { cn } from '@/lib/utils';
import { KeepLastOpen } from './keep-last-open';
import {
  bodyState,
  DIALOG_LARGE,
  type DialogSection,
  DiscardConfirm,
  FormBody,
  FULL_SCREEN_ON_MOBILE,
  NESTED_DIALOG,
  SectionNav,
  type SuccessText,
  useStepUp,
} from './shared';

/** Lets the form in the current section report unsaved changes, busy state, and active step-up prompts. */
const SectionStateContext = createContext<{
  setDirty: (dirty: boolean) => void;
  setBusy: (busy: boolean) => void;
  setStepUpActive: (active: boolean) => void;
}>({ setDirty: () => {}, setBusy: () => {}, setStepUpActive: () => {} });

/**
 * Section dialog: the large dialog with section navigation, for sections that are **independent topics**, each with
 * its own content (docs/admin/forms.md, "Container roles"): a `SectionForm` with its own Save, rows of actions, or
 * read-only information. One form split into sections is a `FormDialog` with `sections` instead.
 *
 * Only the current section is mounted: switching away drops its unsaved edits and the next visit starts from fresh
 * values. So leaving a section whose `SectionForm` has unsaved changes, by switching or by closing, first asks whether
 * to discard them. Clicking outside closes the dialog when unchanged, and is ignored once the current section is
 * edited, matching `FormDialog`. Open/closed and the current section are page state, not in the URL; every open starts
 * on the first section.
 */
export function SectionDialog({
  open,
  onClose,
  title,
  description,
  sections,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  sections: readonly DialogSection[];
}) {
  const [active, setActive] = useState(sections[0]?.id ?? '');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stepUpActive, setStepUpActive] = useState(false);
  // The leave waiting for "discard?": a section to switch to, or null to close.
  const [leaving, setLeaving] = useState<{ to: string | null } | null>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only on open; sections is a fresh array every render
  useEffect(() => {
    if (open) {
      setActive(sections[0]?.id ?? '');
      setBusy(false);
      setStepUpActive(false);
      setLeaving(null);
    }
  }, [open]);

  const leave = (to: string | null) => {
    if (busy || stepUpActive || to === active) return;
    if (dirty) setLeaving({ to });
    else if (to === null) onClose();
    else setActive(to);
  };

  const current = sections.find((s) => s.id === active) ?? sections[0];
  const stateValue = useMemo(
    () => ({ setDirty, setBusy, setStepUpActive }),
    [],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) leave(null);
      }}
      disablePointerDismissal={shouldBlockPointerDismissal({
        dirty,
        busy,
        asking: stepUpActive,
        confirming: leaving !== null,
      })}
    >
      <DialogContent
        className={cn(
          'flex flex-col gap-0 p-0',
          DIALOG_LARGE,
          NESTED_DIALOG,
          FULL_SCREEN_ON_MOBILE,
        )}
      >
        <KeepLastOpen open={open}>
          <DialogHeader className="border-b px-5 py-4 pr-12">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className={cn(!description && 'sr-only')}>
              {description ?? title}
            </DialogDescription>
          </DialogHeader>
          <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
            <SectionNav sections={sections} active={active} onSelect={leave} />
            <div
              key={current?.id}
              className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4"
            >
              <SectionStateContext.Provider value={stateValue}>
                {current?.content}
              </SectionStateContext.Provider>
            </div>
          </div>
        </KeepLastOpen>

        <DiscardConfirm
          open={leaving !== null}
          onOpenChange={(next) => next || setLeaving(null)}
          onDiscard={() => {
            const to = leaving?.to ?? null;
            setDirty(false);
            if (to === null) onClose();
            else setActive(to);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * The form of one section in a `SectionDialog`, with its own Save at the bottom. The same conventions as the form
 * dialog (`queries`, `loading`, `needOtp`, `success`, onSubmit's throw / `false` / success), except that success does
 * not close anything: the saved values become the new unchanged state, so leaving no longer asks. A change that
 * affects signing in or needs a one-time code (password, authenticator) is not a field here but a row whose button
 * opens its own dialog (docs/admin/forms.md, "Container roles").
 */
export function SectionForm<T extends FieldValues, R>({
  form,
  onSubmit,
  needOtp,
  queries,
  loading: busy,
  success,
  children,
}: {
  form: UseFormReturn<T>;
  onSubmit: (values: T, otpCode: string) => Promise<R | false>;
  needOtp?: boolean;
  queries?: readonly QueryLike[];
  loading?: boolean;
  success?: SuccessText<R>;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const formRef = useRef<HTMLFormElement>(null);
  const { setDirty, setBusy, setStepUpActive } =
    useContext(SectionStateContext);
  const step = useStepUp({
    needOtp,
    open: true,
    success,
    // Saved: what is on screen is now the unchanged state, so leaving no longer asks.
    onDone: () => form.reset(form.getValues()),
  });

  const { isDirty } = form.formState;
  useEffect(() => setDirty(isDirty), [isDirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);
  useEffect(() => setBusy(step.busy), [step.busy, setBusy]);
  useEffect(() => () => setBusy(false), [setBusy]);
  const stepUpActive = step.asking || step.hasCode;
  useEffect(
    () => setStepUpActive(stepUpActive),
    [stepUpActive, setStepUpActive],
  );
  useEffect(() => () => setStepUpActive(false), [setStepUpActive]);

  const state = bodyState(queries, busy);
  const submit = form.handleSubmit((values) =>
    step.submit((otp) => onSubmit(values, otp)),
  );

  return (
    <>
      <form
        ref={formRef}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => void submit(e)}
        onKeyDown={(e) => {
          if (
            isPrimarySubmitShortcut(e) &&
            state === 'ready' &&
            !step.busy &&
            !step.blocked &&
            !step.asking
          ) {
            e.preventDefault();
            formRef.current?.requestSubmit();
          }
        }}
      >
        <FormBody state={state} queries={queries} notice={step.notice}>
          {children}
        </FormBody>
        <div className="flex justify-end">
          <Button
            type="submit"
            disabled={state !== 'ready' || step.busy || step.blocked}
          >
            {step.busy ? t('action.saving') : t('action.save')}
          </Button>
        </div>
      </form>
      {step.prompt}
    </>
  );
}
