import { useRouterState } from '@tanstack/react-router';
import { StarIcon } from 'lucide-react';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PreviewMenu } from '@/components/preview-menu';
import {
  ColorModeToggle,
  RegionMenu,
  ThemePresetMenu,
} from '@/components/shell-controls';
import { SIDEBAR_PANEL_ID, useShellNav } from '@/components/shell-nav-context';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger, useSidebar } from '@/components/ui/sidebar';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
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
  const { pageContext: pageCtx } = useShellNav();
  const { isMobile, open, openMobile } = useSidebar();

  const pageTitle = page ? tDynamic(page.titleKey, page.path) : undefined;
  const PageIcon = pageCtx?.icon;

  const sidebarExpanded = isMobile ? openMobile : open;
  const toggleLabel = isMobile
    ? t('nav.openMenu')
    : t(open ? 'nav.collapseSidebar' : 'nav.expandSidebar');

  const crumbs = [
    pageCtx?.groupLabelKey
      ? tDynamic(pageCtx.groupLabelKey, pageCtx.groupLabelKey)
      : undefined,
    pageCtx?.folderLabelKey
      ? tDynamic(pageCtx.folderLabelKey, pageCtx.folderLabelKey)
      : undefined,
  ].filter((v): v is string => Boolean(v));

  return (
    <header
      className={cn(
        'flex h-12 shrink-0 items-center gap-2 border-b border-border bg-muted/45 px-4',
        !shell.layout.stickyHeader && 'md:rounded-tl-[1.5rem]',
      )}
    >
      <Tooltip>
        <TooltipTrigger
          render={
            <SidebarTrigger
              aria-label={toggleLabel}
              aria-expanded={sidebarExpanded}
              aria-controls={SIDEBAR_PANEL_ID}
              aria-keyshortcuts={isMobile ? undefined : '['}
              className="-ml-1 size-7 text-muted-foreground hover:bg-accent hover:text-foreground"
            />
          }
        />
        <TooltipContent side="bottom">
          <span>{toggleLabel}</span>
          {isMobile ? null : <Kbd>[</Kbd>}
        </TooltipContent>
      </Tooltip>
      {/* The page name is shown only here; the page header in the content area does not repeat it. On a sub-view it
          shows the page the sub-view belongs to, which is also what the star favorites. */}
      {page && pageTitle ? (
        <>
          <Separator
            orientation="vertical"
            className="h-4 data-vertical:self-center"
          />
          <div className="flex min-w-0 items-center gap-1.5">
            {PageIcon ? (
              <PageIcon className="size-4 shrink-0 text-muted-foreground" />
            ) : null}
            <Breadcrumb className="min-w-0">
              <BreadcrumbList className="flex-nowrap gap-1.5 text-sm">
                {crumbs.map((crumb) => (
                  <Fragment key={crumb}>
                    <BreadcrumbItem className="hidden truncate sm:inline-flex">
                      {crumb}
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className="hidden sm:inline-flex">
                      /
                    </BreadcrumbSeparator>
                  </Fragment>
                ))}
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbPage className="min-w-0 truncate font-medium">
                    <h1 className="truncate font-medium text-foreground">
                      {pageTitle}
                    </h1>
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </BreadcrumbList>
            </Breadcrumb>
            {canFavorite(page.path) ? (
              <FavoriteButton path={page.path} />
            ) : null}
          </div>
        </>
      ) : null}
      {/* Between the page name and the buttons on the right belongs to the derived repo (web/src/header.tsx): left
          slot, flexible space, right slot. */}
      <div className="flex items-center gap-2 empty:hidden">
        <HeaderStart />
      </div>
      {/* Order: derived repo's right slot -> time zone & language -> theme preset -> color mode ->
          permission preview. */}
      <div className="ml-auto flex items-center gap-1">
        <HeaderEnd />
        <RegionMenu />
        <ThemePresetMenu />
        <ColorModeToggle />
        <PreviewMenu />
      </div>
    </header>
  );
}

/** Favorite the current page. Sits after the breadcrumb page title in the header, always visible and keyboard reachable. */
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
