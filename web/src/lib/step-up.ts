import { isCodeRejected } from './api';

/** Number of digits in a one-time code: the server's TOTP is fixed at 6. */
export const OTP_LENGTH = 6;

export const isOtpComplete = (code: string): boolean =>
  code.length >= OTP_LENGTH;

export const isPrimarySubmitShortcut = (e: {
  metaKey: boolean;
  ctrlKey: boolean;
  key: string;
}): boolean => (e.metaKey || e.ctrlKey) && e.key === 'Enter';

export const shouldBlockPointerDismissal = (state: {
  dirty?: boolean;
  busy?: boolean;
  hasCode?: boolean;
  asking?: boolean;
  confirming?: boolean;
}): boolean =>
  Boolean(
    state.dirty ||
      state.busy ||
      state.hasCode ||
      state.asking ||
      state.confirming,
  );

/**
 * Decides how step-up OTP state reacts after a failed request:
 * - Single-page forms (`inline`) and confirmations (`confirm`) always clear the entered code because the server may
 *   have counted it as consumed.
 * - Sectioned prompts (`prompt`) keep the small OTP dialog open and clear the code only when the server rejected the
 *   code itself; other validation/business failures close the prompt so the user can fix the form fields.
 */
export function nextOtpAfterError(
  mode: 'inline' | 'prompt' | 'confirm',
  error: unknown,
): { clearCode: boolean; closePrompt: boolean } {
  if (mode !== 'prompt') {
    return { clearCode: true, closePrompt: false };
  }
  return isCodeRejected(error)
    ? { clearCode: true, closePrompt: false }
    : { clearCode: false, closePrompt: true };
}
