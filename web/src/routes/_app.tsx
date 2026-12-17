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
import { SidebarInset } from '@/components/ui/sidebar';
import { Skeleton } from '@/components/ui/skeleton';
import { type ContextData, loadContextData } from '@/features';
import { useCurrentContext } from '@/hooks/use-current-context';
import { useProfile } from '@/hooks/use-profile';
import { isSessionKilled } from '@/lib/api';
import { contextDataQuery, contextOf, contextSearch } from '@/lib/context';
import type { Profile } from '@/lib/perm';
import { profileQueryOptions, systemInfoQueryOptions } from '@/lib/query';
import { gateTarget } from '@/lib/route-meta';
import {
  setDefaultBusinessTimeZone,
  syncBusinessTimeZone,
} from '@/lib/timezone';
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
 *      and the sub-view each check their own code) against the profile and the available features of the URL's context
 *      (lib/context.ts, read synchronously); unpermitted goes to /403, permitted but unavailable to the home page with
 *      a short notice, and no loader sends anything. After entry the same rule runs at render (`useCurrentPageGate`).
 * The context parameters (web/src/features.ts) are declared here and kept on every navigation below, so a tab keeps
 * its context and links (opened in a new tab included) carry it.
 */
export const Route = createFileRoute('/_app')({
  ...contextSearch,
  beforeLoad: async ({ context, location, matches, preload }) => {
    // The identity does not hold (one of the session-invalid reasons): sign in again and come back.
    const toLoginOrRethrow = (error: unknown): never => {
      if (isSessionKilled(error)) {
        throw redirect({ to: '/login', search: { redirect: location.href } });
      }
      throw error;
    };
    let profile: Profile;
    let data: ContextData | undefined;
    try {
      // The derived repo's context data (web/src/features.ts) comes with the profile, so the gate below judges pages
      // with it, never with a guess made before it arrived.
      const [p, systemInfo, d] = await Promise.all([
        context.queryClient.ensureQueryData(profileQueryOptions),
        context.queryClient.ensureQueryData(systemInfoQueryOptions),
        loadContextData
          ? context.queryClient.ensureQueryData(contextDataQuery)
          : undefined,
      ]);
      profile = p;
      data = d;
      // Seed the server default business time zone; calling it again is a no-op and never overwrites the one the
      // URL's context maps to.
      if (systemInfo.businessTimeZone) {
        setDefaultBusinessTimeZone(systemInfo.businessTimeZone);
      }
    } catch (error) {
      toLoginOrRethrow(error);
      throw error;
    }
    const current = contextOf(location.search, data);
    // Before any page below loads: reads outside React and every request (lib/api.ts) use the new context's business
    // time zone from the first fetch on. A preload is not a navigation and changes nothing.
    if (!preload) syncBusinessTimeZone(current.businessTimeZone);
    const target = gateTarget(
      profile,
      current.availableFeatures,
      location.pathname,
      matches.map((match) => match.staticData),
    );
    if (target === '/') {
      if (!preload) notifyUnavailable();
      // replace: going Back would only land here again.
      throw redirect({ to: '/', replace: true });
    }
    // /403 is outside the shell, where the context parameters are not kept: carry them, so leaving it keeps the
    // context.
    if (target) {
      throw redirect({
        to: target,
        search: current.context,
      });
    }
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
    <ShellNavProvider
      className={
        shell.layout.stickyHeader ? 'h-dvh overflow-hidden' : 'min-h-dvh'
      }
    >
      {/* Fixed inset frame powered by shadcn SidebarProvider (`bg-sidebar` outer backdrop + flush-top `SidebarInset`
          workspace column stacking `AppHeader` above page content). */}
      <AppSidebar />
      <SidebarInset
        className={cn(
          'min-h-0 min-w-0 bg-background md:peer-data-[variant=inset]:m-0 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-none md:peer-data-[variant=inset]:border-l md:peer-data-[variant=inset]:border-border md:peer-data-[variant=inset]:shadow-none md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-0',
          shell.layout.stickyHeader ? 'overflow-hidden' : 'overflow-x-clip',
        )}
      >
        <AppHeader />
        <div
          className={cn(
            'min-w-0 flex-1 p-4',
            shell.layout.stickyHeader && 'overflow-x-hidden overflow-y-auto',
            shell.layout.contentFullWidth || 'mx-auto w-full max-w-6xl',
          )}
        >
          {stays ? <Outlet /> : null}
        </div>
      </SidebarInset>
    </ShellNavProvider>
  );
}

/**
 * After entry the shell decides the current page again on every render, by the same rule as beforeLoad: when the
 * profile (refetched when the tab regains focus, permission-model/frontend.md §14) or the available features (the
 * URL's context changes on a switch) change so that the page may not stay, the shell stops rendering it in that same
 * render, then leaves for /403 or the home page. The page never renders under the new state, so its queries never
 * fetch for it. Not router.invalidate(): re-running beforeLoad would first re-run the leaving page's loaders.
 */
function useCurrentPageGate(): boolean {
  const profile = useProfile();
  const { context, availableFeatures: features } = useCurrentContext();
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
      void router.navigate({ to: target, search: context });
    }
  }, [target, router, context]);
  return target === undefined;
}

const notifyUnavailable = () =>
  toast.info(i18n.t('error.unavailable'), { id: 'unavailable' });

function ShellSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-4">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}
