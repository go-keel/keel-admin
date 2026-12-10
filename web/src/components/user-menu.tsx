import { ChevronDownIcon, LogOutIcon, UserIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProfileDialog } from '@/components/profile-dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useProfile } from '@/hooks/use-profile';
import { logout } from '@/lib/session';
import { cn } from '@/lib/utils';

/** Account menu: the only entry to one's own account (the profile dialog); the bottom of the sidebar has no second one. */
export function UserMenu() {
  const { t } = useTranslation();
  const profile = useProfile();
  const name = profile.nickname || profile.username || '';
  // With a nickname, the second line adds the username: nicknames can repeat, usernames cannot.
  const username = profile.nickname ? profile.username : undefined;
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              aria-label={name}
              className="h-8 gap-2 rounded-md pl-1 pr-1.5 text-foreground transition-colors hover:bg-accent aria-expanded:bg-accent sm:pr-2"
            />
          }
        >
          <Avatar size="sm">
            <AvatarFace name={name} src={profile.avatar} />
          </Avatar>
          <span className="hidden max-w-28 truncate font-medium text-[13px] md:inline">
            {name}
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className={cn(
              'hidden size-3.5 shrink-0 text-muted-foreground/70 transition-transform duration-150 sm:inline',
              menuOpen && 'rotate-180',
            )}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60 p-1.5">
          <div className="flex items-center gap-2.5 rounded-md bg-muted/50 px-2.5 py-2">
            <Avatar>
              <AvatarFace name={name} src={profile.avatar} />
            </Avatar>
            <div className="grid min-w-0 flex-1 gap-0.5 text-sm leading-tight">
              <span className="truncate font-semibold">{name}</span>
              {username ? (
                <span className="truncate font-mono text-muted-foreground text-xs">
                  @{username}
                </span>
              ) : null}
              {profile.isRoot ? (
                <span className="mt-0.5 inline-flex w-fit items-center rounded bg-primary/10 px-1.5 py-0.5 font-medium text-[10px] text-primary">
                  {t('users.root')}
                </span>
              ) : null}
            </div>
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem
              className="rounded-md py-1.5"
              onClick={() => setProfileOpen(true)}
            >
              <UserIcon />
              {t('account.profile')}
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            className="rounded-md py-1.5"
            onClick={async () => {
              await logout();
            }}
          >
            <LogOutIcon />
            {t('account.logout')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ProfileDialog open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}

function AvatarFace({ name, src }: { name: string; src?: string }) {
  return (
    <>
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback className="bg-primary font-semibold text-[11px] text-primary-foreground">
        {name.slice(0, 1).toUpperCase() || <UserIcon />}
      </AvatarFallback>
    </>
  );
}
