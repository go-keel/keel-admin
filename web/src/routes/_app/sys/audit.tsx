import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ResourceSheet } from '@/components/containers';
import { DataRegion } from '@/components/data-region';
import { DataTable, type DataTableColumn } from '@/components/data-table';
import { CopyButton, DateTimeText } from '@/components/fields';
import { FilterBar, type FilterOption } from '@/components/filter-bar';
import { RowActions } from '@/components/row-actions';
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useList } from '@/hooks/use-list';
import {
  type AuditLogListItem,
  auditActionOptions,
  auditActionsQueryOptions,
  auditDetailQueryOptions,
  auditLogList,
} from '@/lib/audit';

/**
 * Audit log: records left by successful operations bound to Audit. **Filters are in the URL**: copying the link lands
 * straight on "this person, this action, on 1 September" instead of three more clicks. Login attempts are on their own
 * page (login logs): the two lists differ in data, columns and filters, and each has its own view code.
 */
export const Route = createFileRoute('/_app/sys/audit')({
  staticData: { titleKey: 'nav.audit', perm: 'sys:audit:view' },
  ...auditLogList.route,
  component: AuditPage,
});

function AuditPage() {
  const { t } = useTranslation();
  const list = useList(auditLogList, Route);
  // Action options use the same view code as the page (the gate follows the purpose, admin-0008).
  const actions = useQuery(auditActionsQueryOptions);
  const groups = actions.data?.groups ?? [];
  // Opening and closing the details drawer is an action inside the page, not in the URL (container rules).
  const [viewing, setViewing] = useState<string>();

  // Target type options come from the action list, which is grouped by target type and already translated by the server.
  // "All" is added as the first item by FilterBar; do not write it here.
  const targetOptions: FilterOption[] = useMemo(
    () =>
      groups.map((g) => ({
        value: g.target ?? '',
        label: g.name || g.target || '',
      })),
    [groups],
  );

  const columns = useAuditColumns(setViewing);

  return (
    <div className="flex flex-col gap-4">
      <DataTable<AuditLogListItem>
        tableKey="sys.audit"
        toolbar={
          <FilterBar
            fields={[
              {
                key: 'operatorKeyword',
                label: t('audit.operator'),
                type: 'input',
              },
              {
                key: 'targetType',
                label: t('audit.targetType'),
                type: 'select',
                options: targetOptions,
                load: actions,
              },
              {
                key: 'action',
                label: t('audit.action'),
                type: 'select',
                options: (draft) =>
                  auditActionOptions(groups, draft.targetType),
                load: actions,
              },
              {
                key: 'targetId',
                label: t('audit.targetId'),
                type: 'input',
                secondary: true,
              },
              { key: 'ip', label: 'IP', type: 'input', secondary: true },
              { key: 'created', label: t('audit.range'), type: 'dateRange' },
            ]}
            {...list.filterBar}
          />
        }
        columns={columns}
        pinning={{ start: ['id'], end: ['actions'] }}
        {...list.table}
      />
      <PayloadSheet id={viewing} onClose={() => setViewing(undefined)} />
    </div>
  );
}

function useAuditColumns(
  onView: (id: string) => void,
): DataTableColumn<AuditLogListItem>[] {
  const { t } = useTranslation();
  return useMemo(
    () => [
      { id: 'id', accessorKey: 'id', header: 'ID', meta: { fitContent: true } },
      {
        id: 'operator',
        header: t('audit.operator'),
        size: 160,
        // When the operator has been deleted the backend gives empty (audit outlives accounts); fall back to the ID.
        cell: ({ row }) => row.original.operatorName || row.original.operatorId,
      },
      // Action and target type show the names translated by the server in the request language; raw codes appear in
      // title attribute and the details sheet.
      {
        id: 'action',
        header: t('audit.action'),
        size: 240,
        cell: ({ row }) => (
          <span className="block truncate" title={row.original.action}>
            {row.original.actionName || row.original.action}
          </span>
        ),
      },
      {
        id: 'targetType',
        header: t('audit.targetType'),
        meta: { fitContent: true },
        cell: ({ row }) => (
          <span title={row.original.targetType}>
            {row.original.targetName || row.original.targetType}
          </span>
        ),
      },
      {
        id: 'targetId',
        accessorKey: 'targetId',
        header: t('audit.targetId'),
        size: 120,
      },
      {
        id: 'ip',
        accessorKey: 'ip',
        header: 'IP',
        meta: { fitContent: true },
      },
      {
        id: 'createdAt',
        header: t('audit.time'),
        meta: { fitContent: true },
        cell: ({ row }) => <DateTimeText value={row.original.createdAt} />,
      },
      {
        id: 'actions',
        header: t('table.actions'),
        cell: ({ row }) => (
          <RowActions
            actions={[
              {
                kind: 'button',
                key: 'view',
                label: t('action.detail'),
                onSelect: () => onView(row.original.id ?? ''),
              },
            ]}
          />
        ),
      },
    ],
    [t, onView],
  );
}

/**
 * The request body of one audit record: fetched by ID from the detail endpoint (list rows carry no body). Valid JSON is
 * indented, invalid shown as is, empty gets a note; on failure only this block of the drawer shows "Failed to load".
 */
function PayloadSheet({ id, onClose }: { id?: string; onClose: () => void }) {
  const { t } = useTranslation();
  const query = useQuery(auditDetailQueryOptions(id ?? ''));
  const row = query.data;

  return (
    <ResourceSheet
      open={id !== undefined}
      onClose={onClose}
      size="wide"
      title={t('audit.payload')}
      description={
        row
          ? `${row.actionName || row.action} · ${row.targetName || row.targetType} ${row.targetId}`
          : undefined
      }
      meta={
        row ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>
                <span className="text-muted-foreground">
                  {t('format.labeled', { label: t('audit.operator') })}{' '}
                </span>
                <span className="font-medium">
                  {row.operatorName || row.operatorId}
                </span>
              </span>
              {row.ip ? (
                <span className="font-mono text-muted-foreground">
                  {row.ip}
                </span>
              ) : null}
            </div>
            {row.createdAt ? (
              <span className="text-muted-foreground">
                <DateTimeText value={row.createdAt} />
              </span>
            ) : null}
          </div>
        ) : query.isPending ? (
          <Skeleton className="h-4 w-56" />
        ) : undefined
      }
    >
      <DataRegion query={query}>
        {(detail) => (
          <div className="flex flex-col gap-4">
            {detail.action || detail.targetType ? (
              <div className="flex flex-wrap gap-2 font-mono text-muted-foreground text-xs">
                {detail.action ? <span>{detail.action}</span> : null}
                {detail.targetType ? <span>{detail.targetType}</span> : null}
              </div>
            ) : null}
            {detail.reason ? (
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground text-sm">
                  {t('audit.reason')}
                </span>
                <p className="text-sm">{detail.reason}</p>
              </div>
            ) : null}
            <Payload raw={detail.requestPayload ?? ''} />
          </div>
        )}
      </DataRegion>
    </ResourceSheet>
  );
}

function Payload({ raw }: { raw: string }) {
  const { t } = useTranslation();
  let body = raw;
  let isJson = false;
  try {
    if (raw) {
      body = JSON.stringify(JSON.parse(raw), null, 2);
      isJson = true;
    }
  } catch {
    // Not valid JSON: show it as is; that is itself the evidence to look at.
  }
  return body ? (
    <Card size="sm" className="gap-0 bg-muted/40 py-0">
      <CardHeader className="items-center border-b bg-muted/50 py-2 [.border-b]:pb-2">
        <CardTitle className="font-mono font-normal text-muted-foreground text-xs">
          {isJson ? 'JSON' : 'RAW'}
        </CardTitle>
        <CardAction className="self-center">
          <CopyButton value={body} />
        </CardAction>
      </CardHeader>
      <CardContent className="p-0">
        <pre className="overflow-x-auto p-3.5 text-xs">{body}</pre>
      </CardContent>
    </Card>
  ) : (
    <p className="text-muted-foreground text-sm">{t('audit.noPayload')}</p>
  );
}
