import type { QueryClient } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  Outlet,
  useRouter,
  useRouterState,
} from '@tanstack/react-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import '@/components/containers/portal.css';
import { NotFound, ServerError } from '@/components/exception';
import { OfflineBanner } from '@/components/offline-banner';
import { Toaster } from '@/components/ui/sonner';
import { UpdateChecker } from '@/components/update-checker';
import { brandTitle } from '@/lib/brand';
import { tDynamic } from '@/lib/i18n';
import { documentTitleOf } from '@/lib/route-meta';

/** Root layout. The only site-wide resident widgets live here: the toast container, offline banner, update check. */
export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    component: RootLayout,
    notFoundComponent: NotFound,
    errorComponent: ServerError,
  },
);

function RootLayout() {
  return (
    <>
      <DocumentTitle />
      <Outlet />
      <Toaster position="bottom-right" richColors />
      <OfflineBanner />
      <UpdateChecker />
    </>
  );
}

/**
 * Browser tab title: the titles of each level joined from inner to outer, then the brand name (`Categories · Articles ·
 * Brand`; a page without levels is `Current page · Brand`). Pages without a title (such as the login page) show only
 * the brand name. Titles are still written only in the routes' staticData, the same single source as the menu and page
 * header. The router's `head`/`HeadContent` is deliberately not used: it would declare the title again on every route,
 * a second copy that drifts.
 */
function syncDocumentTitle(next: string, forceIpc = false): void {
  if (document.title !== next) {
    document.title = next;
    return;
  }
  if (!forceIpc) return;
  // Same-document history.back() restores the previous history entry's browser tab title while Blink's DOM
  // document.title still equals `next`, making a direct reassignment a Blink no-op. A visually identical
  // zero-width-space toggle across one frame forces Blink to send UpdateTitle IPC back to the browser process.
  const probe = `${next}\u200b`;
  document.title = probe;
  requestAnimationFrame(() => {
    if (document.title === probe) {
      document.title = next;
    }
  });
}

function DocumentTitle() {
  // Subscribe to language changes: the title uses tDynamic with dynamic keys, so t's static dependency does not track
  // it.
  useTranslation();
  const router = useRouter();
  const title = useRouterState({
    select: (s) => documentTitleOf(s.matches, brandTitle(), tDynamic),
  });

  useEffect(() => {
    syncDocumentTitle(title, false);
  }, [title]);

  // Re-sync on router lifecycle events reading live router matches: a history.back() from /login restores the previous
  // entry's browser title via popstate; when the auth guard bounces back to /login, history.replaceState runs
  // synchronously with onBeforeNavigate before the async transition settles on onResolved.
  useEffect(() => {
    const offBefore = router.subscribe('onBeforeNavigate', (e) => {
      if (e.toLocation.pathname === '/login') {
        syncDocumentTitle(brandTitle(), true);
      }
    });
    const offResolved = router.subscribe('onResolved', () => {
      syncDocumentTitle(
        documentTitleOf(router.state.matches, brandTitle(), tDynamic),
        true,
      );
    });
    return () => {
      offBefore();
      offResolved();
    };
  }, [router]);
  return null;
}
