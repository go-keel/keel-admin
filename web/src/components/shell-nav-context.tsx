import { useRouter, useRouterState } from '@tanstack/react-router';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { useNavMode } from '@/hooks/use-nav-mode';
import { useProfile } from '@/hooks/use-profile';
import { favoritePaths } from '@/lib/favorites';
import {
  buildMenu,
  findActiveGroup,
  INITIAL_NAV_SHELL_STATE,
  type MenuGroup,
  reconcileNavRoute,
  resolveActiveGroup,
  selectNavGroup,
  setNavFolderOpen,
  setNavGroupOpen,
} from '@/lib/nav-model';
import { currentPageOf, routeLayersOf } from '@/lib/route-meta';
import {
  getSidebarOpen,
  type NavMode,
  setSidebarOpen as persistSidebarOpen,
} from '@/lib/sidebar';
import { nav } from '@/nav';

type ShellNavContextValue = {
  navMode: NavMode;
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  isMobile: boolean;
  groups: MenuGroup[];
  activeGroup: MenuGroup | undefined;
  viewedGroup: MenuGroup | undefined;
  selectGroup: (groupKey: string | null) => void;
  pinGroup: (groupKey: string) => void;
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

/**
 * Coordinates the desktop dual/single sidebar shell and mobile drawer: filtered navigation domains from `nav.ts`,
 * active vs viewed domain state, persistent collapse preference, session-remembered folder/group expansion, `[`
 * shortcut handling, and responsive drawer cleanup.
 */
export function ShellNavProvider({ children }: { children: ReactNode }) {
  const profile = useProfile();
  const router = useRouter();
  const currentPage = useRouterState({
    select: (s) => currentPageOf(s.matches)?.path,
  });
  const favorites = favoritePaths(profile);
  const isMobile = useIsMobile();
  const navMode = useNavMode();

  const layersOf = useCallback(
    (path: string) => routeLayersOf(router, path),
    [router],
  );
  const groups = useMemo(
    () =>
      buildMenu(nav, {
        profile,
        layersOf,
        currentPage,
        favorites,
      }),
    [profile, layersOf, currentPage, favorites],
  );

  const [sidebarOpen, setSidebarState] = useState(getSidebarOpen);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navState, setNavState] = useState(() =>
    reconcileNavRoute(INITIAL_NAV_SHELL_STATE, groups, currentPage),
  );

  // Follow route transitions centrally so auto-expand and domain override cleanup apply regardless of which sidebar
  // mode or mobile drawer is currently mounted.
  const [prevPage, setPrevPage] = useState(currentPage);
  if (currentPage !== prevPage) {
    setPrevPage(currentPage);
    setNavState((prev) => reconcileNavRoute(prev, groups, currentPage));
  }

  // Close the mobile drawer whenever navigation lands on another page or the viewport crosses into desktop width.
  useEffect(() => {
    void currentPage;
    setMobileOpen(false);
  }, [currentPage]);

  useEffect(() => {
    if (!isMobile) setMobileOpen(false);
  }, [isMobile]);

  const toggleSidebar = useCallback(() => {
    setSidebarState((prev) => {
      const next = !prev;
      persistSidebarOpen(next);
      return next;
    });
  }, []);

  const activeGroup = useMemo(() => resolveActiveGroup(groups), [groups]);

  const viewedGroup = useMemo(
    () => findActiveGroup(groups, navState.selectedGroupKey),
    [groups, navState.selectedGroupKey],
  );

  const canToggleSidebar = groups.length > 0;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '[') return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;
      if (isMobile || !canToggleSidebar) return;
      event.preventDefault();
      toggleSidebar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobile, canToggleSidebar, toggleSidebar]);

  const selectGroup = useCallback((groupKey: string | null) => {
    setNavState((prev) => selectNavGroup(prev, groupKey));
  }, []);

  const pinGroup = useCallback((groupKey: string) => {
    setNavState((prev) => selectNavGroup(prev, groupKey));
    setSidebarState(true);
    persistSidebarOpen(true);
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
      navMode,
      sidebarOpen,
      toggleSidebar,
      mobileOpen,
      setMobileOpen,
      isMobile,
      groups,
      activeGroup,
      viewedGroup,
      selectGroup,
      pinGroup,
      isFolderOpen,
      setFolderOpen,
      isGroupOpen,
      setGroupOpen,
    }),
    [
      navMode,
      sidebarOpen,
      toggleSidebar,
      mobileOpen,
      isMobile,
      groups,
      activeGroup,
      viewedGroup,
      selectGroup,
      pinGroup,
      isFolderOpen,
      setFolderOpen,
      isGroupOpen,
      setGroupOpen,
    ],
  );

  return (
    <ShellNavContext.Provider value={value}>
      {children}
    </ShellNavContext.Provider>
  );
}

export function useShellNav(): ShellNavContextValue {
  const ctx = useContext(ShellNavContext);
  if (!ctx) {
    throw new Error('useShellNav must be used within a ShellNavProvider.');
  }
  return ctx;
}
