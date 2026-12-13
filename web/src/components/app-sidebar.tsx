import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '@/components/brand-logo';
import { ProfileDialog } from '@/components/profile-dialog';
import {
  NAV_FOCUS_RING,
  SIDEBAR_PANEL_ID,
} from '@/components/shell-nav-context';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { UserMenu } from '@/components/user-menu';
import { brandTitle } from '@/lib/brand';
import { cn } from '@/lib/utils';
import { GroupedNavTree } from './sidebar/nav-tree';

/**
 * Navigation shell built on shadcn `Sidebar` (`variant="inset"`, `collapsible="icon"`):
 * 1. Desktop (`>=768px`) renders the collapsible sidebar with brand header, grouped navigation tree, and footer `UserMenu`.
 * 2. Mobile (`<768px`) automatically switches to shadcn's slide-out `Sheet` drawer sharing the same tree and `UserMenu`.
 * 3. `ProfileDialog` stays mounted outside `<Sidebar>` so closing the mobile drawer never unmounts an open dialog.
 */
export function AppSidebar() {
  const { t } = useTranslation();
  const { isMobile, setOpenMobile } = useSidebar();
  const [profileOpen, setProfileOpen] = useState(false);
  const title = brandTitle();

  return (
    <>
      <Sidebar
        id={SIDEBAR_PANEL_ID}
        variant="inset"
        collapsible="icon"
        aria-label={t('nav.primaryNav')}
      >
        <SidebarHeader>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                tooltip={title}
                className={cn(
                  'hover:bg-sidebar-accent/70 active:scale-[0.97]',
                  isMobile && 'min-h-12',
                  NAV_FOCUS_RING,
                )}
                render={
                  <Link
                    to="/"
                    aria-label={title}
                    onClick={() => setOpenMobile(false)}
                  />
                }
              >
                <BrandLogo className="size-8 shrink-0 rounded-md object-contain ring-1 ring-sidebar-foreground/15" />
                <span className="truncate font-semibold text-sm leading-tight tracking-tight text-sidebar-accent-foreground">
                  {title}
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        <SidebarContent>
          <GroupedNavTree />
        </SidebarContent>

        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <UserMenu onOpenProfile={() => setProfileOpen(true)} />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>

      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}
