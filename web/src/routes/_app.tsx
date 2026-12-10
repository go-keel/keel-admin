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
import {
  type AvailableFeatures,
  ensureAvailableFeatures,
} from '@/lib/availability';
import type { Profile } from '@/lib/perm';
import { profileQueryOptions, systemInfoQueryOptions } from '@/lib/query';
import { canEnter, sendsHome } from '@/lib/route-meta';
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
 *   2. 403 gate: the staticData of every route level the target URL matches is checked (the page level and the sub-view
 *      each check their own code); if it cannot be entered, go to /403, and no loader sends anything.
 *   3. Availability gate (lib/availability.ts): the derived repo's available-features query is awaited like the profile;
 *      permitted but unavailable goes to the home page with a short notice, not to /403: "your account may not" and
 *      "this is not offered here" are different answers.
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
    const layers = matches.map((match) => match.staticData);
    if (!canEnter(profile, layers)) {
      throw redirect({ to: '/403' });
    }
    // After the permission check, so an unpermitted page still goes to /403 when the query fails. A failure here fails
    // the screen like the profile's, with a retry.
    const features: AvailableFeatures = await ensureAvailableFeatures(
      context.queryClient,
    ).catch(toLoginOrRethrow);
    if (sendsHome(location.pathname, features, layers)) {
      if (!preload) {
        toast.info(i18n.t('error.unavailable'), { id: 'unavailable' });
      }
      // replace: going Back would only land here again.
      throw redirect({ to: '/', replace: true });
    }
    // What was checked, so the shell re-checks against these and not against whatever its first render sees.
    return { profile, features };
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
  useRecheckGate();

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
            <Outlet />
          </main>
        </div>
      </div>
    </ShellNavProvider>
  );
}

/**
 * beforeLoad is the only 403 and availability gate. The profile is refetched when the tab regains focus
 * (permission-model/frontend.md §14), and the derived repo refetches its available-features query when it switches; when
 * either changes, have the router run beforeLoad again (TanStack Router's way to re-check after an auth change), so a
 * page whose permission was just revoked goes to /403, and one that just became unavailable goes home, instead of
 * staying open with its old data. The baseline is what beforeLoad actually checked (its returned context), not the
 * first render's values: features set between the check and the commit must still trigger a re-check.
 */
function useRecheckGate() {
  const profile = useProfile();
  const features = useAvailableFeatures();
  const router = useRouter();
  const checked = Route.useRouteContext();
  useEffect(() => {
    if (checked.profile === profile && checked.features === features) return;
    void router.invalidate();
  }, [checked, profile, features, router]);
}

function ShellSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
