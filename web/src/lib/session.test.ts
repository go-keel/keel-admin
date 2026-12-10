import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';
import { clearPreview, getPreview, setPreview } from './preview';
import {
  invalidateTranslatableQueries,
  loginMetaQueryOptions,
  queryClient,
  systemInfoQueryOptions,
} from './query';
import {
  endSession,
  logout,
  prepareNewSession,
  setLoginNavigator,
} from './session';

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: toastError } }));

beforeEach(() => {
  localStorage.clear();
  queryClient.clear();
  toastError.mockClear();
  window.history.pushState({}, '', '/sys/users?page=2');
  setLoginNavigator(vi.fn());
});

afterEach(() => {
  vi.restoreAllMocks();
  clearPreview();
  queryClient.clear();
});

describe('logout', () => {
  it('clears preview, cancels active queries, navigates, and drops session cache only after navigation settles', async () => {
    const events: string[] = [];
    setPreview({ ids: '1', names: ['Ops'] });
    queryClient.setQueryData(loginMetaQueryOptions.queryKey, {
      captchaEnabled: false,
    });
    queryClient.setQueryData(['sys', 'profile'], { userId: '1' });

    const postSpy = vi.spyOn(api, 'POST').mockImplementation(async () => {
      events.push('api.POST');
      return {
        data: {},
        response: new Response('{}', { status: 200 }),
      } as never;
    });
    const cancelSpy = vi
      .spyOn(queryClient, 'cancelQueries')
      .mockImplementation(async () => {
        events.push('cancelQueries');
      });

    let resolveNav!: () => void;
    const navPromise = new Promise<void>((r) => {
      resolveNav = r;
    });
    setLoginNavigator((redirect) => {
      events.push(`navigate:${redirect ?? 'none'}`);
      return navPromise;
    });

    const pending = logout();
    await vi.waitFor(() => expect(events).toContain('navigate:none'));
    expect(getPreview()).toBeUndefined();
    // Session cache must still be intact until navigation finishes unmounting `/_app`.
    expect(queryClient.getQueryData(['sys', 'profile'])).toEqual({
      userId: '1',
    });

    resolveNav();
    await pending;

    expect(postSpy).toHaveBeenCalledWith('/v1/sys/auth/logout', { body: {} });
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['api.POST', 'cancelQueries', 'navigate:none']);
    expect(queryClient.getQueryData(['sys', 'profile'])).toBeUndefined();
    expect(queryClient.getQueryData(loginMetaQueryOptions.queryKey)).toEqual({
      captchaEnabled: false,
    });
  });

  it('throws on failure without clearing preview, cache, or navigating', async () => {
    setPreview({ ids: '2', names: ['Audit'] });
    queryClient.setQueryData(['sys', 'profile'], { userId: '1' });
    const nav = vi.fn();
    setLoginNavigator(nav);
    vi.spyOn(api, 'POST').mockRejectedValue(new Error('network error'));

    await expect(logout()).rejects.toThrow('network error');
    expect(getPreview()).toEqual({ ids: '2', names: ['Audit'] });
    expect(queryClient.getQueryData(['sys', 'profile'])).toEqual({
      userId: '1',
    });
    expect(nav).not.toHaveBeenCalled();
  });
});

describe('endSession', () => {
  it('suppresses concurrent SESSION_EXPIRED toasts after silent exit, deduplicates logout fetch, passes redirect, and clears cache after navigation', async () => {
    setPreview({ ids: '3', names: ['Ops'] });
    queryClient.setQueryData(loginMetaQueryOptions.queryKey, {
      captchaEnabled: true,
    });
    queryClient.setQueryData(['sys', 'profile'], { userId: '1' });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response('{}', { status: 200 }));
    let resolveNav!: () => void;
    const nav = vi.fn(
      () =>
        new Promise<void>((r) => {
          resolveNav = r;
        }),
    );
    setLoginNavigator(nav);

    endSession({ silent: true });
    // Concurrent 401 failing before route transition finishes
    endSession({ text: 'Session ended' });
    // Subsequent 401 failing after landing on /login
    window.history.pushState({}, '', '/login');
    endSession({ text: 'Session ended' });

    expect(toastError).not.toHaveBeenCalled();
    expect(getPreview()).toBeUndefined();
    expect(nav).toHaveBeenCalledTimes(1);
    expect(nav).toHaveBeenCalledWith('/sys/users?page=2');
    // Cache stays resident until navigator resolves
    expect(queryClient.getQueryData(['sys', 'profile'])).toEqual({
      userId: '1',
    });

    resolveNav();
    await vi.waitFor(() =>
      expect(queryClient.getQueryData(['sys', 'profile'])).toBeUndefined(),
    );
    expect(queryClient.getQueryData(loginMetaQueryOptions.queryKey)).toEqual({
      captchaEnabled: true,
    });

    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    await Promise.resolve();

    // A normal SESSION_EXPIRED from an authenticated route resets silent state and shows the toast
    window.history.pushState({}, '', '/sys/roles');
    endSession({ text: 'Session ended' });
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith('Session ended', {
      id: 'Session ended',
    });
    expect(nav).toHaveBeenLastCalledWith('/sys/roles');
  });
});

describe('prepareNewSession', () => {
  it('clears preview and session queries while preserving login-meta', () => {
    setPreview({ ids: '3', names: ['Ops'] });
    queryClient.setQueryData(loginMetaQueryOptions.queryKey, {
      captchaEnabled: true,
    });
    queryClient.setQueryData(['sys', 'profile'], { userId: '1' });
    queryClient.setQueryData(['notices', 'list'], { items: [] });

    prepareNewSession();

    expect(getPreview()).toBeUndefined();
    expect(queryClient.getQueryData(['sys', 'profile'])).toBeUndefined();
    expect(queryClient.getQueryData(['notices', 'list'])).toBeUndefined();
    expect(queryClient.getQueryData(loginMetaQueryOptions.queryKey)).toEqual({
      captchaEnabled: true,
    });
  });
});

describe('invalidateTranslatableQueries', () => {
  it('invalidates translatable queries while skipping login-meta and system-info', async () => {
    queryClient.setQueryData(loginMetaQueryOptions.queryKey, {
      captchaEnabled: false,
    });
    queryClient.setQueryData(systemInfoQueryOptions.queryKey, {
      businessTimeZone: 'UTC',
    });
    queryClient.setQueryData(['sys', 'profile'], { userId: '1' });
    queryClient.setQueryData(['notices', 'list'], { items: [] });

    await invalidateTranslatableQueries();

    expect(
      queryClient.getQueryState(loginMetaQueryOptions.queryKey)?.isInvalidated,
    ).toBe(false);
    expect(
      queryClient.getQueryState(systemInfoQueryOptions.queryKey)?.isInvalidated,
    ).toBe(false);
    expect(queryClient.getQueryState(['sys', 'profile'])?.isInvalidated).toBe(
      true,
    );
    expect(queryClient.getQueryState(['notices', 'list'])?.isInvalidated).toBe(
      true,
    );
  });
});
