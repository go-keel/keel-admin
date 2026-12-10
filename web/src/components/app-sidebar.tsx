import { useTranslation } from 'react-i18next';
import { useShellNav } from '@/components/shell-nav-context';
import { DesktopDualRail } from './sidebar/dual-rail';
import { MobileNavDrawer } from './sidebar/mobile-drawer';
import { DesktopSingleSidebar } from './sidebar/single-sidebar';

/**
 * Navigation shell:
 * 1. Desktop (`>=768px`) renders either `DesktopDualRail` (`navMode === 'dual'`) or `DesktopSingleSidebar`
 *    (`navMode === 'single'`), collapsed/expanded at the sidebar bottom footer or via `[`.
 * 2. Mobile (`<768px`) always renders `MobileNavDrawer` as a unified vertical grouped tree.
 */
export function AppSidebar() {
  useTranslation();
  const { navMode } = useShellNav();
  return (
    <>
      {navMode === 'dual' ? <DesktopDualRail /> : <DesktopSingleSidebar />}
      <MobileNavDrawer />
    </>
  );
}
