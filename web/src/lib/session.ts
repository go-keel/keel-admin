import { toast } from 'sonner';
import { api, setSessionInvalidatedHandler } from './api';
import { clearPreview } from './preview';
import { clearSessionCache, queryClient } from './query';

const LOGIN_PATH = '/login';

export type LoginNavigator = (redirect?: string) => unknown;

// Default fallback before main.tsx registers the router navigator.
let loginNavigator: LoginNavigator = (redirect) => {
  window.location.replace(
    redirect
      ? `${LOGIN_PATH}?redirect=${encodeURIComponent(redirect)}`
      : LOGIN_PATH,
  );
};

export const setLoginNavigator = (navigator: LoginNavigator): void => {
  loginNavigator = navigator;
};

let logoutInFlight = false;
// Set when an intentional exit (explicit logout or changing one's own password) sends the user to /login:
// concurrent in-flight requests that fail with SESSION_EXPIRED on the way out must not toast over it.
let silentLoginRedirect = false;

/**
 * Explicit user-initiated logout. Calls the server endpoint through `api` so failures toast and keep the user on the
 * current page; on success, suppresses concurrent 401 toasts, cancels active queries before unmounting `/_app`,
 * navigates to `/login`, and clears cached session queries only after navigation settles.
 */
export async function logout(): Promise<void> {
  await api.POST('/v1/sys/auth/logout', { body: {} });
  silentLoginRedirect = true;
  clearPreview();
  // Cancel in-flight queries instead of clearing while `/_app` is still mounted: clearing active suspending queries
  // triggers an immediate refetch against the cleared cookie and produces a spurious 401.
  await queryClient.cancelQueries();
  try {
    await loginNavigator();
  } finally {
    clearSessionCache();
  }
}

/**
 * Ends the session from passive 401 invalidation (`SESSION_KILLED`) or intentional silent termination (such as changing
 * one's own password): deduplicates server cookie clearing via raw `fetch`, suppresses duplicate toasts, cancels active
 * queries, navigates to `/login` with the current return path, and drops session cache after navigation completes.
 */
export function endSession(opts?: { text?: string; silent?: boolean }): void {
  const { pathname, search } = window.location;
  const silent = Boolean(opts?.silent || !opts?.text);
  if (pathname === LOGIN_PATH) {
    if (opts?.text && !silent && !silentLoginRedirect) {
      toast.error(opts.text, { id: opts.text });
    }
    return;
  }
  if (logoutInFlight && silentLoginRedirect) {
    return;
  }
  silentLoginRedirect = silent;
  // The cookie is httpOnly and the frontend cannot delete it: ask the server to clear it, otherwise the browser keeps
  // sending a dead ticket and every request ends in a wasted 401. Not through `api`: it would hit the middleware again.
  if (!logoutInFlight) {
    logoutInFlight = true;
    void fetch('/v1/sys/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
      .catch(() => {})
      .finally(() => {
        logoutInFlight = false;
      });
  }
  if (opts?.text && !silent) toast.error(opts.text, { id: opts.text });
  clearPreview();
  void queryClient.cancelQueries();
  void Promise.resolve(loginNavigator(pathname + search)).finally(
    clearSessionCache,
  );
}

/**
 * Resets any residual preview and session-bound cache when a new sign-in succeeds while preserving `login-meta`, so a
 * previously expired session never leaks stale data or role previews into the new identity.
 */
export function prepareNewSession(): void {
  silentLoginRedirect = false;
  clearPreview();
  clearSessionCache();
}

setSessionInvalidatedHandler((text) => endSession({ text }));
