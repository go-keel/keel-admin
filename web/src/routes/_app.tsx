import {
  createFileRoute,
  Outlet,
  redirect,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import i18n from 'i18next';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { AppHeader } from '@/components/app-header';
import { AppSidebar } from '@/components/app-sidebar';
import { ServerError } from '@/components/exception';
import { ShellNavProvider } from '@/components/shell-nav-context';
import { Skeleton } from '@/components/ui/skeleton';
import { useAvailableFeatures } from '@/hooks/use-available-features';
import { useProfile } from '@/hooks/use-profile';
import { isSessionKilled } from '@/lib/api';
import { getAvailableFeatures } from '@/lib/availability';
import type { Profile } from '@/lib/perm';
import { profileQueryOptions, systemInfoQueryOptions } from '@/lib/query';
import { gateTarget } from '@/lib/route-meta';
import { setBusinessTimeZone } from '@/lib/timezone';
import { reloadIfUpdatePending } from '@/lib/update';
import { cn } from '@/lib/utils';
import { shell } from '@/shell';

/**
 * Authenticated shell: everything behind login hangs under it. Two things are done here so pages need not repeat them:
 *   1. Fetch the profile and system info (business time zone). If the identity does not hold (one of the three
 *      session-invalid reasons) redirect to login with `redirect`; any other failure (server error, offline) is not
 *      "not logged in", so the whole screen shows "Something went wrong" with a retry. Without the profile the menu
 *      cannot be drawn nor permissions checked; this is the only place a failed request may fail the whole screen
 *      (docs/admin/errors.md, "A failed fetch affects only its block");
 *   2. Entry gate (`gateTarget`): the staticData of every route level the target URL matches is checked (the page level
 *      and the sub-view each check their own code) against the profile and the available features (lib/availability.ts,
 *      read synchronously); unpermitted goes to /403, permitted but unavailable to the home page with a short notice,
 *      and no loader sends anything. After entry the same rule runs at render (`useCurrentPageGate`).
 */
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location, matches, preload }) => {
    // The identity does not hold (one of the session-invalid reasons): sign in again and come back.
    const toLoginOrRethrow = (error: unknown): never => {
      if (isSessionKilled(error)) {
        throw redirect({ to: '/login', search: { redirect: location.href } });
      }
      throw error;
    };
    let profile: Profile;
    try {
      const [p, systemInfo] = await Promise.all([
        context.queryClient.ensureQueryData(profileQueryOptions),
        context.queryClient.ensureQueryData(systemInfoQueryOptions),
      ]);
      profile = p;
      // The business time zone doubles as the last-resort default for the display time zone; calling it again is
      // harmless.
      if (systemInfo.businessTimeZone) {
        setBusinessTimeZone(systemInfo.businessTimeZone);
      }
    } catch (error) {
      toLoginOrRethrow(error);
      throw error;
    }
    const target = gateTarget(
      profile,
      getAvailableFeatures(),
      location.pathname,
      matches.map((match) => match.staticData),
    );
    if (target === '/') {
      if (!preload) notifyUnavailable();
      // replace: going Back would only land here again.
      throw redirect({ to: '/', replace: true });
    }
    if (target) throw redirect({ to: target });
  },
  component: AppShell,
  pendingComponent: ShellSkeleton,
  errorComponent: ServerError,
});

function AppShell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Once a new version has been detected, turn this page change into a full page load (see lib/update.ts)
  useEffect(() => {
    reloadIfUpdatePending(pathname);
  }, [pathname]);
  const stays = useCurrentPageGate();

  return (
    <ShellNavProvider>
      {/* Fixed frame architecture: full-height left sidebar (`AppSidebar`) + right column stacking top bar
          (`AppHeader`) over the content area (`main`). */}
      <div className="flex min-h-dvh w-full bg-background text-foreground">
        <AppSidebar />
        {/* min-w-0 keeps the flex column bounded so wide tables scroll inside their own container rather than
            widening the entire viewport. */}
        <div className="flex min-w-0 flex-1 flex-col bg-background">
          <AppHeader />
          <main
            className={cn(
              'min-w-0 flex-1 p-4 md:p-6',
              shell.layout.contentFullWidth || 'mx-auto w-full max-w-6xl',
            )}
          >
            {stays ? <Outlet /> : null}
          </main>
        </div>
      </div>
    </ShellNavProvider>
  );
}

/**
 * After entry the shell decides the current page again on every render, by the same rule as beforeLoad: when the
 * profile (refetched when the tab regains focus, permission-model/frontend.md §14) or the available features (set by
 * the derived repo on a switch) change so that the page may not stay, the shell stops rendering it in that same render,
 * then leaves for /403 or the home page. The page never renders under the new state, so its queries never fetch for
 * it. Not router.invalidate(): re-running beforeLoad would first re-run the leaving page's loaders.
 */
function useCurrentPageGate(): boolean {
  const profile = useProfile();
  const features = useAvailableFeatures();
  const router = useRouter();
  const matches = useRouterState({ select: (s) => s.matches });
  const target = gateTarget(
    profile,
    features,
    matches.at(-1)?.pathname ?? '/',
    matches.map((match) => match.staticData),
  );
  useEffect(() => {
    if (target === '/') {
      notifyUnavailable();
      void router.navigate({ to: '/', replace: true });
    } else if (target) {
      void router.navigate({ to: target });
    }
  }, [target, router]);
  return target === undefined;
}

const notifyUnavailable = () =>
  toast.info(i18n.t('error.unavailable'), { id: 'unavailable' });

function ShellSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
