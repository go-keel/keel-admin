import { Link } from '@tanstack/react-router';
import { XIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '@/components/brand-logo';
import { useShellNav } from '@/components/shell-nav-context';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { brandTitle } from '@/lib/brand';
import { cn } from '@/lib/utils';
import { GroupedNavTree } from './nav-tree';
import { RAIL_FOCUS_RING } from './shared';

/** Mobile slide-out navigation drawer rendering all domain groups as a unified vertical tree. */
export function MobileNavDrawer() {
  const { t } = useTranslation();
  const { groups, isMobile, mobileOpen, setMobileOpen } = useShellNav();
  const title = brandTitle();

  return (
    <Sheet open={isMobile && mobileOpen} onOpenChange={setMobileOpen}>
      <SheetContent
        side="left"
        showCloseButton={false}
        aria-label={t('nav.primaryNav')}
        className="w-[300px] max-w-[85vw] gap-0 bg-sidebar p-0 text-sidebar-foreground md:hidden"
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-rail-border bg-rail px-3 text-rail-active-foreground">
          <Link
            to="/"
            onClick={() => setMobileOpen(false)}
            className={cn(
              'flex min-h-11 min-w-0 items-center gap-2 rounded-md pr-2',
              RAIL_FOCUS_RING,
            )}
          >
            <BrandLogo className="size-6 shrink-0 rounded object-contain ring-1 ring-rail-foreground/20" />
            <span className="truncate text-sm font-semibold">{title}</span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('nav.closeMenu')}
            className="size-11 text-rail-foreground hover:bg-rail-active hover:text-rail-active-foreground"
            onClick={() => setMobileOpen(false)}
          >
            <XIcon className="size-4" />
          </Button>
        </div>

        <nav
          aria-label={t('nav.primaryNav')}
          className="flex-1 overflow-y-auto p-2.5"
        >
          <GroupedNavTree
            groups={groups}
            mobile
            onNavigate={() => setMobileOpen(false)}
          />
        </nav>
      </SheetContent>
    </Sheet>
  );
}
