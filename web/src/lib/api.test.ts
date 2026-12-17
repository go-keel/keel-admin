import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  api,
  applyRequestHeaders,
  dispatchError,
  isCodeRejected,
  performErrorAction,
  setSessionInvalidatedHandler,
  stepUp,
} from './api';
import { clearPreview, setPreview } from './preview';

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: toastError } }));

afterEach(() => {
  localStorage.clear();
  toastError.mockClear();
});

describe('dispatchError: only two rules', () => {
  it('the three SESSION_KILLED reasons go to login; only SESSION_EXPIRED also says why', () => {
    for (const reason of ['UNAUTHORIZED', 'UNAUTHENTICATED']) {
      expect(dispatchError({ reason, message: 'Not signed in' })).toEqual({
        kind: 'login',
      });
    }
    expect(
      dispatchError({ reason: 'SESSION_EXPIRED', message: 'Session ended' }),
    ).toEqual({ kind: 'login', text: 'Session ended' });
  });

  it('401s from the login flow and step-up are not session kills: decided by reason, not status code', () => {
    for (const reason of [
      'INVALID_CREDENTIAL',
      'CAPTCHA_INVALID',
      'OTP_STEPUP',
    ]) {
      expect(dispatchError({ reason, message: 'x' })).toEqual({
        kind: 'toast',
        text: 'x',
      });
    }
  });

  it('every other non-2xx toasts the server-localized message', () => {
    expect(
      dispatchError({
        reason: 'DEPT_NOT_EMPTY',
        message: 'Department is not empty',
      }),
    ).toEqual({ kind: 'toast', text: 'Department is not empty' });
  });

  it('falls back to the fallback text the caller gives when there is no body', () => {
    expect(dispatchError(undefined, 'Bad Gateway')).toEqual({
      kind: 'toast',
      text: 'Bad Gateway',
    });
  });

  it('does nothing without even a fallback text, never an empty toast', () => {
    expect(dispatchError(undefined)).toEqual({ kind: 'none' });
  });
});

describe('header injection', () => {
  it('always sends Accept-Language', () => {
    const headers = new Headers();
    applyRequestHeaders(headers);
    expect(headers.get('Accept-Language')).toBeTruthy();
  });

  it('sends X-Preview-Roles while previewing, not after leaving', () => {
    setPreview({ ids: '3,7', names: ['Operations'] });
    const on = new Headers();
    applyRequestHeaders(on);
    expect(on.get('X-Preview-Roles')).toBe('3,7');

    clearPreview();
    const off = new Headers();
    applyRequestHeaders(off);
    expect(off.get('X-Preview-Roles')).toBeNull();
  });

  it("sends the context's business time zone only when the context has one", async () => {
    const { syncBusinessTimeZone } = await import('./timezone');
    const none = new Headers();
    applyRequestHeaders(none);
    expect(none.get('X-Business-Time-Zone')).toBeNull(); // the server's default applies

    syncBusinessTimeZone('Asia/Bangkok');
    const set = new Headers();
    applyRequestHeaders(set);
    expect(set.get('X-Business-Time-Zone')).toBe('Asia/Bangkok');
    syncBusinessTimeZone(undefined);
  });

  it('never injects Authorization: the session token is in an httpOnly cookie', () => {
    const headers = new Headers();
    applyRequestHeaders(headers);
    expect(headers.get('Authorization')).toBeNull();
  });

  it('stepUp is the only entry point for X-OTP-Code', () => {
    expect(stepUp('123456')).toEqual({ headers: { 'X-OTP-Code': '123456' } });
  });
});

describe('performErrorAction: the same message does not stack', () => {
  it('the toast ID is the text itself: when page prefetch and component fetch both fail, one remains', () => {
    performErrorAction({ kind: 'toast', text: 'Invalid request' });
    performErrorAction({ kind: 'toast', text: 'Invalid request' });
    expect(toastError).toHaveBeenCalledTimes(2);
    for (const call of toastError.mock.calls) {
      expect(call).toEqual(['Invalid request', { id: 'Invalid request' }]);
    }
  });

  it('delegates login actions to the registered session-invalidated handler', () => {
    const handler = vi.fn();
    setSessionInvalidatedHandler(handler);
    performErrorAction({ kind: 'login', text: 'Session ended' });
    performErrorAction({ kind: 'login' });
    expect(handler).toHaveBeenNthCalledWith(1, 'Session ended');
    expect(handler).toHaveBeenNthCalledWith(2, undefined);
  });
});

describe('network failure: one localized toast, not the browser wording', () => {
  it('several requests failing at once give one toast ID, never "Failed to fetch"', async () => {
    // An absolute baseUrl only because Node's Request rejects the relative one the browser resolves.
    const init = {
      baseUrl: 'http://localhost',
      fetch: () => Promise.reject(new TypeError('Failed to fetch')),
    };
    await Promise.allSettled([
      api.GET('/v1/sys/auth/login-meta', init),
      api.GET('/v1/sys/auth/login-meta', init),
    ]);
    expect(toastError).toHaveBeenCalledTimes(2);
    const [first, second] = toastError.mock.calls;
    expect(first).toEqual(second);
    expect(first?.[0]).not.toContain('Failed to fetch');
    expect(first?.[1]).toEqual({ id: first?.[0] });
  });
});

describe('isCodeRejected', () => {
  it('is true only for a refused code', () => {
    const err = (reason: string) =>
      new ApiError({ code: 401, reason, message: '' }, 401);
    expect(isCodeRejected(err('OTP_INVALID'))).toBe(true);
    expect(isCodeRejected(err('OTP_ALREADY_USED'))).toBe(true);
    expect(isCodeRejected(err('ROLE_EXISTS'))).toBe(false);
    expect(isCodeRejected(new Error('x'))).toBe(false);
  });
});
