import { createFileRoute, Link } from '@tanstack/react-router';
import {
  ArrowUpRightIcon,
  Building2Icon,
  ClockIcon,
  FolderTreeIcon,
  KeyRoundIcon,
  type LucideIcon,
  NewspaperIcon,
  ScrollTextIcon,
  ShieldCheckIcon,
  ShieldIcon,
  UserIcon,
  UsersIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent } from '@/components/ui/card';
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty';
import { usePageAccess } from '@/hooks/use-page-access';
import { useProfile } from '@/hooks/use-profile';
import { useBusinessTimeZone } from '@/hooks/use-timezone';
import { tDynamic } from '@/lib/i18n';
import { getPreview } from '@/lib/preview';
import { pageTitleKey } from '@/lib/route-meta';
import { formatTimeZoneOffset } from '@/lib/timezone';
import { cn } from '@/lib/utils';
import type { NavLeaf } from '@/nav';

export const Route = createFileRoute('/_app/')({
  staticData: { titleKey: 'app:workbench.title' },
  component: HomePage,
});

/**
 * Shortcuts on the workbench, in display order. Only paths and icons: the title and the permission check come from the
 * route's staticData, like the sidebar, so an entry the account cannot open is not shown.
 */
const shortcuts: { path: NavLeaf['path']; icon: LucideIcon }[] = [
  { path: '/notices', icon: NewspaperIcon }, // Example: delete after forking
  { path: '/notices/categories', icon: FolderTreeIcon }, // Example: delete after forking
  { path: '/sys/users', icon: UsersIcon },
  { path: '/sys/roles', icon: ShieldIcon },
  { path: '/sys/depts', icon: Building2Icon },
  { path: '/sys/audit', icon: ScrollTextIcon },
];

/** Landing page (`/`): session summary from real state + permitted shortcuts; the page name shows in the header only. */
function HomePage() {
  const { t } = useTranslation('app');
  const { t: tSys } = useTranslation('sys');
  const profile = useProfile();
  const businessTz = useBusinessTimeZone();
  const preview = getPreview();
  const access = usePageAccess();

  const entries = shortcuts.flatMap(({ path, icon }) =>
    access.canOpen(path)
      ? [
          {
            path,
            icon,
            title: tDynamic(pageTitleKey(access.layersOf(path) ?? []), path),
          },
        ]
      : [],
  );

  const displayName = profile.nickname || profile.username || '—';
  const usernameDetail =
    profile.nickname && profile.username ? `@${profile.username}` : undefined;

  const accessLabel = preview
    ? tSys('preview.active', {
        roles: preview.names.join(tSys('format.listSeparator')),
      })
    : profile.isRoot
      ? tSys('users.root')
      : t('workbench.permCount', { count: profile.perms?.length ?? 0 });

  const tzOffset = formatTimeZoneOffset(businessTz);

  return (
    <div className="flex flex-col gap-5">
      <section
        aria-label={t('workbench.account')}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <SummaryCard
          icon={<UserIcon className="size-4" />}
          label={t('workbench.account')}
          value={displayName}
          detail={usernameDetail}
        />
        <SummaryCard
          icon={
            <ShieldCheckIcon
              className={cn('size-4', preview && 'text-warning')}
            />
          }
          label={t('workbench.access')}
          value={accessLabel}
          className={cn(preview && 'bg-warning/5 ring-warning/40')}
        />
        <SummaryCard
          icon={<ClockIcon className="size-4" />}
          label={t('workbench.businessTimeZone')}
          value={businessTz}
          detail={tzOffset}
          monoDetail
        />
        <SummaryCard
          icon={<KeyRoundIcon className="size-4" />}
          label={t('workbench.authenticator')}
          value={
            <span className="inline-flex items-center gap-2">
              <span
                aria-hidden="true"
                className={cn(
                  'size-2 rounded-full',
                  profile.otpBound ? 'bg-success' : 'bg-muted-foreground/40',
                )}
              />
              <span>
                {profile.otpBound
                  ? tSys('users.otpBound')
                  : tSys('users.otpUnbound')}
              </span>
            </span>
          }
        />
      </section>

      {entries.length > 0 ? (
        <section className="flex flex-col gap-2.5">
          <h2 className="font-medium text-muted-foreground text-xs">
            {t('workbench.shortcuts')}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {entries.map(({ path, icon: Icon, title }) => (
              <Link
                key={path}
                to={path}
                className="group flex items-center gap-3 rounded-xl bg-card px-3.5 py-3 ring-1 ring-foreground/10 transition-colors hover:bg-accent/40 hover:ring-foreground/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/70 text-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-sm text-foreground">
                  {title}
                </span>
                <ArrowUpRightIcon className="size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" />
              </Link>
            ))}
          </div>
        </section>
      ) : (
        <Card>
          <Empty className="border-0 py-6">
            <EmptyHeader>
              <EmptyTitle>{t('workbench.emptyShortcutsTitle')}</EmptyTitle>
              <EmptyDescription>
                {t('workbench.emptyShortcutsDesc')}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </Card>
      )}
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  detail,
  monoDetail,
  className,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  detail?: string;
  monoDetail?: boolean;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardContent className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="font-medium text-muted-foreground text-[13px]">
            {label}
          </div>
          <div className="mt-1.5 truncate font-semibold text-xl tracking-tight text-foreground">
            {value}
          </div>
          {detail ? (
            <div
              className={cn(
                'mt-1 truncate text-muted-foreground text-xs',
                monoDetail && 'font-mono tabular-nums',
              )}
            >
              {detail}
            </div>
          ) : null}
        </div>
        <span
          aria-hidden="true"
          className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/50 text-muted-foreground"
        >
          {icon}
        </span>
      </CardContent>
    </Card>
  );
}
