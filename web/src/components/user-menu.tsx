import { ChevronsUpDownIcon, LogOutIcon, UserIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenuButton, useSidebar } from '@/components/ui/sidebar';
import { useProfile } from '@/hooks/use-profile';
import { logout } from '@/lib/session';

/** Account menu rendered inside shadcn `SidebarFooter`; `ProfileDialog` stays mounted at the shell level. */
export function UserMenu({ onOpenProfile }: { onOpenProfile: () => void }) {
  const { t } = useTranslation();
  const { isMobile, state } = useSidebar();
  const collapsed = state === 'collapsed' && !isMobile;
  const profile = useProfile();
  const name = profile.nickname || profile.username || '';
  // With a nickname, the second line adds the username: nicknames can repeat, usernames cannot.
  const username = profile.nickname ? profile.username : undefined;
  const subtitle = profile.isRoot
    ? t('users.root')
    : username
      ? `@${username}`
      : undefined;
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton
            size="lg"
            tooltip={menuOpen ? undefined : name}
            aria-label={name}
            className="hover:bg-sidebar-accent/70 aria-expanded:bg-sidebar-accent group-data-[collapsible=icon]:rounded-full"
          />
        }
      >
        <Avatar className="size-8 shrink-0">
          <AvatarFace name={name} src={profile.avatar} surface="sidebar" />
        </Avatar>
        <div className="grid min-w-0 flex-1 text-left leading-tight">
          <span className="truncate font-medium text-sm">{name}</span>
          {subtitle ? (
            <span className="truncate text-sidebar-foreground/65 text-xs">
              {subtitle}
            </span>
          ) : null}
        </div>
        <ChevronsUpDownIcon
          aria-hidden="true"
          className="ml-auto size-4 shrink-0 text-sidebar-foreground/65"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={collapsed ? 'right' : 'top'}
        align={collapsed ? 'end' : 'start'}
        sideOffset={collapsed ? 10 : 4}
        className={collapsed ? 'w-56' : 'w-(--anchor-width)'}
      >
        <div className="flex items-center gap-2 px-1.5 py-1.5">
          <Avatar className="size-8 shrink-0">
            <AvatarFace name={name} src={profile.avatar} />
          </Avatar>
          <div className="grid min-w-0 flex-1 text-left leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-medium text-sm">{name}</span>
              {profile.isRoot ? (
                <Badge
                  variant="secondary"
                  className="h-4 shrink-0 rounded-sm px-1 font-medium text-[10px]"
                >
                  {t('users.root')}
                </Badge>
              ) : null}
            </div>
            {username ? (
              <span className="truncate font-mono text-muted-foreground text-xs">
                @{username}
              </span>
            ) : null}
          </div>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onClick={onOpenProfile}>
            <UserIcon />
            {t('account.profile')}
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={async () => {
            await logout();
          }}
        >
          <LogOutIcon />
          {t('account.logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AvatarFace({
  name,
  src,
  surface = 'popover',
}: {
  name: string;
  src?: string;
  surface?: 'sidebar' | 'popover';
}) {
  return (
    <>
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback
        className={
          surface === 'sidebar'
            ? 'bg-sidebar-accent font-medium text-sidebar-foreground text-xs'
            : 'bg-muted font-medium text-muted-foreground text-xs'
        }
      >
        {name.slice(0, 1).toUpperCase() || <UserIcon />}
      </AvatarFallback>
    </>
  );
}
