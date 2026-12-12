import { useRouterState } from '@tanstack/react-router';
import {
  type CSSProperties,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { SidebarProvider, useSidebar } from '@/components/ui/sidebar';
import { usePageAccess } from '@/hooks/use-page-access';
import { useProfile } from '@/hooks/use-profile';
import { favoritePaths } from '@/lib/favorites';
import {
  buildMenu,
  findPageContext,
  INITIAL_NAV_SHELL_STATE,
  type MenuGroup,
  type PageNavContext,
  reconcileNavRoute,
  setNavFolderOpen,
  setNavGroupOpen,
} from '@/lib/nav-model';
import { readPreference, writePreference } from '@/lib/preference';
import { currentPageOf } from '@/lib/route-meta';
import { cn } from '@/lib/utils';
import { nav } from '@/nav';

export const SIDEBAR_PANEL_ID = 'keel-sidebar-panel';

export const NAV_FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar';

const SIDEBAR_OPEN_KEY = 'keel_sidebar_open';

type ShellNavContextValue = {
  groups: MenuGroup[];
  pageContext: PageNavContext | undefined;
  isFolderOpen: (id: string, defaultOpen?: boolean) => boolean;
  setFolderOpen: (id: string, open: boolean) => void;
  isGroupOpen: (key: string) => boolean;
  setGroupOpen: (key: string, open: boolean) => void;
};

const ShellNavContext = createContext<ShellNavContextValue | null>(null);

const isEditableTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
};

const SIDEBAR_STYLE = {
  '--sidebar-width': 'var(--keel-sidebar-width, 240px)',
  '--sidebar-width-icon': 'var(--keel-sidebar-collapsed-width, 3rem)',
} as CSSProperties;

/**
 * Coordinates the shadcn `SidebarProvider` with Keel's route-filtered navigation domains from `nav.ts`, `localStorage`
 * collapse preference, active page breadcrumb context, session-remembered folder/group expansion, and `[` shortcut.
 */
export function ShellNavProvider({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const profile = useProfile();
  const currentPage = useRouterState({
    select: (s) => currentPageOf(s.matches)?.path,
  });
  const favorites = favoritePaths(profile);
  const access = usePageAccess();

  const groups = useMemo(
    () => buildMenu(nav, { access, currentPage, favorites }),
    [access, currentPage, favorites],
  );
  const pageContext = useMemo(
    () => findPageContext(groups, currentPage),
    [groups, currentPage],
  );

  // Expanded by default: someone arriving for the first time should see the menu first.
  const [sidebarOpen, setSidebarState] = useState(
    () => readPreference(SIDEBAR_OPEN_KEY) !== 'false',
  );
  const [navState, setNavState] = useState(() =>
    reconcileNavRoute(INITIAL_NAV_SHELL_STATE, groups),
  );

  // Follow route transitions centrally so auto-expand applies across both desktop sidebar and mobile drawer.
  const [prevPage, setPrevPage] = useState(currentPage);
  if (currentPage !== prevPage) {
    setPrevPage(currentPage);
    setNavState((prev) => reconcileNavRoute(prev, groups));
  }

  const handleSidebarOpenChange = useCallback((next: boolean) => {
    setSidebarState(next);
    writePreference(SIDEBAR_OPEN_KEY, String(next));
  }, []);

  const isFolderOpen = useCallback(
    (id: string, defaultOpen = false) => navState.folderOpen[id] ?? defaultOpen,
    [navState.folderOpen],
  );

  const setFolderOpen = useCallback((id: string, open: boolean) => {
    setNavState((prev) => setNavFolderOpen(prev, id, open));
  }, []);

  const isGroupOpen = useCallback(
    (key: string) => navState.groupOpen[key] ?? true,
    [navState.groupOpen],
  );

  const setGroupOpen = useCallback((key: string, open: boolean) => {
    setNavState((prev) => setNavGroupOpen(prev, key, open));
  }, []);

  const value = useMemo(
    (): ShellNavContextValue => ({
      groups,
      pageContext,
      isFolderOpen,
      setFolderOpen,
      isGroupOpen,
      setGroupOpen,
    }),
    [
      groups,
      pageContext,
      isFolderOpen,
      setFolderOpen,
      isGroupOpen,
      setGroupOpen,
    ],
  );

  return (
    <SidebarProvider
      open={sidebarOpen}
      onOpenChange={handleSidebarOpenChange}
      style={SIDEBAR_STYLE}
      className={cn('text-foreground', className)}
    >
      <ShellNavEffects canToggle={groups.length > 0} />
      <ShellNavContext.Provider value={value}>
        {children}
      </ShellNavContext.Provider>
    </SidebarProvider>
  );
}

function ShellNavEffects({ canToggle }: { canToggle: boolean }) {
  const { isMobile, toggleSidebar, setOpenMobile } = useSidebar();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  // Close the mobile sheet drawer whenever navigation lands on another route.
  useEffect(() => {
    void pathname;
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '[') return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (isMobile || !canToggle) return;
      event.preventDefault();
      toggleSidebar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobile, canToggle, toggleSidebar]);

  return null;
}

export function useShellNav(): ShellNavContextValue {
  const ctx = useContext(ShellNavContext);
  if (!ctx) {
    throw new Error('useShellNav must be used within a ShellNavProvider.');
  }
  return ctx;
}
