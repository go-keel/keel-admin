import {
  createFileRoute,
  Outlet,
  redirect,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { AppHeader } from '@/components/app-header';
import { AppSidebar } from '@/components/app-sidebar';
import { ServerError } from '@/components/exception';
import { ShellNavProvider } from '@/components/shell-nav-context';
import { Skeleton } from '@/components/ui/skeleton';
import { useProfile } from '@/hooks/use-profile';
import { isSessionKilled } from '@/lib/api';
import type { Profile } from '@/lib/perm';
import { profileQueryOptions, systemInfoQueryOptions } from '@/lib/query';
import { canEnter } from '@/lib/route-meta';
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
 */
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ context, location, matches }) => {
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
      if (isSessionKilled(error)) {
        throw redirect({ to: '/login', search: { redirect: location.href } });
      }
      throw error;
    }
    if (
      !canEnter(
        profile,
        matches.map((match) => match.staticData),
      )
    ) {
      throw redirect({ to: '/403' });
    }
    return { profile };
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
  useRecheckGateOnProfileChange();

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
 * beforeLoad is the only 403 gate. The profile is refetched when the tab regains focus (permission-model/frontend.md
 * §14); when it changes, have the router run beforeLoad again (TanStack Router's way to re-check after an auth change),
 * so a page whose permission was just revoked goes to /403 instead of staying open with its old data. Skipped on the
 * first render: beforeLoad has just run with this very profile.
 */
function useRecheckGateOnProfileChange() {
  const profile = useProfile();
  const router = useRouter();
  const checked = useRef(profile);
  useEffect(() => {
    if (checked.current === profile) return;
    checked.current = profile;
    void router.invalidate();
  }, [profile, router]);
}

function ShellSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
