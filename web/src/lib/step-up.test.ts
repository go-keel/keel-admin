import { describe, expect, it } from 'vitest';
import { ApiError } from './api';
import {
  isOtpComplete,
  isPrimarySubmitShortcut,
  nextOtpAfterError,
  OTP_LENGTH,
  shouldBlockPointerDismissal,
} from './step-up';

describe('isOtpComplete', () => {
  it('requires all OTP_LENGTH digits', () => {
    expect(isOtpComplete('')).toBe(false);
    expect(isOtpComplete('12345')).toBe(false);
    expect(isOtpComplete('1'.repeat(OTP_LENGTH))).toBe(true);
  });
});

describe('isPrimarySubmitShortcut', () => {
  it('matches Cmd/Ctrl + Enter and ignores bare Enter or other keys', () => {
    expect(
      isPrimarySubmitShortcut({ metaKey: true, ctrlKey: false, key: 'Enter' }),
    ).toBe(true);
    expect(
      isPrimarySubmitShortcut({ metaKey: false, ctrlKey: true, key: 'Enter' }),
    ).toBe(true);
    expect(
      isPrimarySubmitShortcut({ metaKey: false, ctrlKey: false, key: 'Enter' }),
    ).toBe(false);
    expect(
      isPrimarySubmitShortcut({ metaKey: true, ctrlKey: false, key: 'Escape' }),
    ).toBe(false);
  });
});

describe('shouldBlockPointerDismissal', () => {
  it('blocks dismissal whenever dirty, busy, holding an OTP code, prompting for OTP, or confirming discard', () => {
    expect(shouldBlockPointerDismissal({})).toBe(false);
    expect(shouldBlockPointerDismissal({ dirty: true })).toBe(true);
    expect(shouldBlockPointerDismissal({ busy: true })).toBe(true);
    expect(shouldBlockPointerDismissal({ hasCode: true })).toBe(true);
    expect(shouldBlockPointerDismissal({ asking: true })).toBe(true);
    expect(shouldBlockPointerDismissal({ confirming: true })).toBe(true);
  });
});

describe('nextOtpAfterError', () => {
  const err = (reason: string) =>
    new ApiError({ code: 401, reason, message: 'err' }, 401);

  it('always clears OTP on inline and confirm failures without closing a prompt', () => {
    expect(nextOtpAfterError('inline', err('ROLE_EXISTS'))).toEqual({
      clearCode: true,
      closePrompt: false,
    });
    expect(nextOtpAfterError('confirm', err('USER_LOCKED'))).toEqual({
      clearCode: true,
      closePrompt: false,
    });
  });

  it('keeps sectioned OTP prompt open and clears code on OTP rejection, otherwise closes prompt', () => {
    expect(nextOtpAfterError('prompt', err('OTP_INVALID'))).toEqual({
      clearCode: true,
      closePrompt: false,
    });
    expect(nextOtpAfterError('prompt', err('OTP_ALREADY_USED'))).toEqual({
      clearCode: true,
      closePrompt: false,
    });
    expect(nextOtpAfterError('prompt', err('NAME_DUPLICATE'))).toEqual({
      clearCode: false,
      closePrompt: true,
    });
  });
});
