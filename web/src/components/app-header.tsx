import { useRouterState } from '@tanstack/react-router';
import { PanelLeftIcon, StarIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PreviewMenu } from '@/components/preview-menu';
import { AppearanceMenu, RegionMenu } from '@/components/shell-controls';
import { useShellNav } from '@/components/shell-nav-context';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { UserMenu } from '@/components/user-menu';
import { HeaderEnd, HeaderStart } from '@/header';
import { useProfile } from '@/hooks/use-profile';
import { canFavorite, favoritePaths, toggleFavorite } from '@/lib/favorites';
import { tDynamic } from '@/lib/i18n';
import { currentPageOf } from '@/lib/route-meta';
import { cn } from '@/lib/utils';
import { shell } from '@/shell';

export function AppHeader() {
  // Subscribe to language changes: the page name goes through tDynamic with dynamic keys, which t cannot track
  // statically; without subscribing, after a language switch the header would stay in the old language (as with the
  // sidebar).
  const { t } = useTranslation();
  const page = useRouterState({ select: (s) => currentPageOf(s.matches) });
  const { setMobileOpen } = useShellNav();

  const pageTitle = page ? tDynamic(page.titleKey, page.path) : undefined;

  return (
    <header
      className={cn(
        'flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-4 lg:px-6',
        // Translucent with backdrop blur while sticky: content scrolling underneath shows through faintly without
        // sacrificing crisp contrast for controls.
        shell.layout.stickyHeader &&
          'sticky top-0 z-20 bg-background/90 backdrop-blur-md supports-[backdrop-filter]:bg-background/80',
      )}
    >
      <Button
        variant="ghost"
        size="icon"
        className="-ml-1 md:hidden"
        aria-label={t('nav.openMenu')}
        onClick={() => setMobileOpen(true)}
      >
        <PanelLeftIcon className="size-4" />
      </Button>
      {/* The page name is shown only here; the page header in the content area does not repeat it. On a sub-view it
          shows the page the sub-view belongs to, which is also what the star favorites. */}
      {page && pageTitle ? (
        <>
          <Separator
            orientation="vertical"
            className="h-4 data-vertical:self-center md:hidden"
          />
          <div className="flex min-w-0 items-center gap-1.5">
            {canFavorite(page.path) ? (
              <FavoriteButton path={page.path} />
            ) : null}
            <h1 className="truncate font-semibold text-[15px] text-foreground tracking-[-0.015em]">
              {pageTitle}
            </h1>
          </div>
        </>
      ) : null}
      {/* Between the page name and the buttons on the right belongs to the derived repo (web/src/header.tsx): left
          slot, flexible space, right slot. */}
      <div className="flex items-center gap-2 empty:hidden">
        <HeaderStart />
      </div>
      {/* Order: derived repo's right slot -> time zone & language -> appearance (color mode, preset, layout) ->
          permission preview -> divider -> account menu. */}
      <div className="ml-auto flex items-center gap-1">
        <HeaderEnd />
        <div className="peer flex items-center gap-1 empty:hidden">
          <RegionMenu />
          <AppearanceMenu />
          <PreviewMenu />
        </div>
        <Separator
          orientation="vertical"
          className="mx-1 hidden h-4 bg-border/80 peer-empty:hidden data-vertical:self-center sm:block"
        />
        <UserMenu />
      </div>
    </header>
  );
}

/** Favorite the current page. Sits before the page name in the header, always visible and keyboard reachable. */
function FavoriteButton({ path }: { path: string }) {
  const { t } = useTranslation();
  const favorited = favoritePaths(useProfile()).includes(path);
  const [popKey, setPopKey] = useState(0);
  const label = t(favorited ? 'nav.unfavorite' : 'nav.favorite');
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            aria-pressed={favorited}
            className={cn(
              'transition-[colors,transform] active:scale-95',
              favorited
                ? 'text-keel-accent hover:bg-accent hover:text-keel-accent'
                : 'text-muted-foreground/50 hover:bg-accent hover:text-foreground',
            )}
            onClick={() => {
              if (!favorited) {
                setPopKey((n) => n + 1);
              }
              void toggleFavorite(path, favorited);
            }}
          />
        }
      >
        <StarIcon
          key={favorited && popKey > 0 ? popKey : 'idle'}
          data-keel-motion=""
          className={cn(
            'size-4 transition-colors duration-150',
            favorited && 'fill-keel-accent text-keel-accent',
            favorited &&
              popKey > 0 &&
              'animate-[keel-star-pop_220ms_cubic-bezier(0.16,1,0.3,1)]',
          )}
        />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
