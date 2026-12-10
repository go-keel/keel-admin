import { useQuery } from '@tanstack/react-query';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  LockIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import {
  ActionDialog,
  FormDialog,
  ResourceSheet,
  SheetActionFooter,
} from '@/components/containers';
import { DataRegion } from '@/components/data-region';
import {
  DetailList,
  DetailRow,
  INDETERMINATE_CHECKBOX,
  StatusBadge,
  TitledGroup,
} from '@/components/fields';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { deptOptionsQueryOptions } from '@/lib/depts';
import { asSet, tr, useDetailForm } from '@/lib/form';
import { tDynamic } from '@/lib/i18n';
import {
  catalogOf,
  closuresMap,
  deselect,
  filterPermCatalog,
  lockedMap,
  partitionGrantedPerms,
  permNameMap,
  selectWithDeps,
  toggleMany,
} from '@/lib/perm-deps';
import {
  applyScopePatch,
  byResource,
  canonicalizeManageDepts,
  hasValidResourceGrants,
  SCOPE_TYPES,
  scopeAllowed,
  toggleManageDept,
} from '@/lib/role-editor';
import {
  assignableCandidatesQueryOptions,
  type DataScopeItem,
  deleteRole,
  type PermGroup,
  type PermissionDef,
  permissionsQueryOptions,
  type RoleFormValues,
  type RoleListItem,
  resourcesQueryOptions,
  roleDetailQueryOptions,
  saveRole,
} from '@/lib/roles';
import { buildTree, type TreeNode } from '@/lib/tree';
import { cn } from '@/lib/utils';

const EMPTY: RoleFormValues = {
  code: '',
  name: '',
  status: 1,
  sensitive: 0,
  forceOtp: 0,
  perms: [],
  assignableRoleIds: [],
  manageDeptIds: [],
  scopes: [],
};

const roleSchema = z.object({
  code: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(64),
  status: z.number().int(),
  sensitive: z.number().int(),
  forceOtp: z.number().int(),
  perms: z.array(z.string()),
  assignableRoleIds: z.array(z.string()),
  manageDeptIds: z.array(z.string()),
  scopes: z
    .array(z.custom<DataScopeItem>())
    .refine(hasValidResourceGrants, { error: tr('roles.scopeGrantRequired') }),
});

/**
 * Role configuration dialog: sectioned FormDialog keeping one form, one Save, and one step-up point across basic
 * info, permissions, assignable roles, manageable departments, and data scopes.
 */
export function RoleForm({
  open,
  id,
  onClose,
}: {
  open: boolean;
  id?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  // Not sent while the dialog is closed: the whole permission catalogue should not be fetched to render a list page.
  const permsQuery = useQuery({ ...permissionsQueryOptions, enabled: open });
  const resourcesQuery = useQuery({ ...resourcesQueryOptions, enabled: open });
  const deptsQuery = useQuery({ ...deptOptionsQueryOptions, enabled: open });
  const rolesQuery = useQuery({
    ...assignableCandidatesQueryOptions,
    enabled: open,
  });
  const perms = permsQuery.data;
  const resources = resourcesQuery.data?.items ?? [];
  const depts = deptsQuery.data?.items ?? [];
  const allRoles = rolesQuery.data?.items ?? [];

  // Full-replacement semantics: initial values must be fetched from details (useDetailForm), unchanged parts are sent
  // back as is.
  const { form, detail } = useDetailForm(roleSchema, {
    open,
    defaultValues: EMPTY,
    detail: id
      ? {
          query: roleDetailQueryOptions(id),
          toValues: (r) => ({
            code: r.code ?? '',
            name: r.name ?? '',
            status: r.status ?? 1,
            sensitive: r.sensitive ?? 0,
            forceOtp: r.forceOtp ?? 0,
            perms: asSet(r.perms ?? []),
            assignableRoleIds: asSet(
              (r.assignableRoles ?? []).map((x) => x.id ?? ''),
            ),
            manageDeptIds: canonicalizeManageDepts(
              (r.manageDepts ?? []).map((x) => x.id ?? ''),
              depts,
            ),
            scopes: asSet(
              (r.scopes ?? []).map((s) =>
                s.resourceIds ? { ...s, resourceIds: asSet(s.resourceIds) } : s,
              ),
              byResource,
            ),
          }),
        }
      : undefined,
  });

  // The permission tree, assignable roles, manageable departments and data scope are custom composite controls: they
  // read with watch, write with setValue and mark themselves dirty, so "Discard unsaved changes" recognises them. Every
  // write goes through asSet, so restoring the original selection counts as unchanged.
  const [selectedPerms, assignable, manageDepts, scopes] = form.watch([
    'perms',
    'assignableRoleIds',
    'manageDeptIds',
    'scopes',
  ]);
  const dirty = { shouldDirty: true } as const;
  // Draft cache preserves picked grant IDs when temporarily toggling a resource away from RESOURCE_GRANT and back.
  const grantCache = useRef<Record<string, string[]>>({});
  useEffect(() => {
    if (!open) grantCache.current = {};
  }, [open]);

  const setScope = (res: string, patch: Partial<DataScopeItem>) => {
    const next = applyScopePatch(scopes, grantCache.current, res, patch);
    grantCache.current = next.grantCache;
    form.setValue(
      'scopes',
      next.scopes,
      form.formState.isSubmitted ? { ...dirty, shouldValidate: true } : dirty,
    );
  };

  return (
    <FormDialog
      open={open}
      onClose={onClose}
      title={id ? t('roles.edit') : t('roles.create')}
      form={form}
      needOtp
      // Options and details together are this form's data: with any part missing it cannot be filled, so nobody ticks
      // boxes over incomplete options.
      queries={[detail, permsQuery, resourcesQuery, deptsQuery, rolesQuery]}
      onSubmit={(v, otp) => saveRole(id, v, otp)}
      // Creating adds a row, which the screen shows by itself; editing mostly changes permissions, assignable roles,
      // manageable departments or data scope, none shown in the list, so only edit speaks up (criterion in
      // docs/admin/forms.md, "Success messages").
      success={id ? t('roles.saved') : undefined}
      sections={[
        {
          id: 'basic',
          title: t('roles.basic'),
          content: (
            <>
              <Controller
                name="code"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field
                    orientation="responsive"
                    data-invalid={fieldState.invalid}
                  >
                    <FieldLabel htmlFor="role-code">
                      {t('roles.code')}
                    </FieldLabel>
                    <Input
                      {...field}
                      id="role-code"
                      // The code is the role's identity and cannot be changed on edit: changing it means a different role.
                      disabled={Boolean(id)}
                      aria-required={!id}
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : null}
                  </Field>
                )}
              />
              <Controller
                name="name"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field
                    orientation="responsive"
                    data-invalid={fieldState.invalid}
                  >
                    <FieldLabel htmlFor="role-name">
                      {t('roles.name')}
                    </FieldLabel>
                    <Input
                      {...field}
                      id="role-name"
                      aria-required
                      aria-invalid={fieldState.invalid}
                    />
                    {fieldState.invalid ? (
                      <FieldError errors={[fieldState.error]} />
                    ) : null}
                  </Field>
                )}
              />
              <Controller
                name="forceOtp"
                control={form.control}
                render={({ field }) => (
                  <SwitchRow
                    id="role-force-otp"
                    label={t('roles.forceOtp')}
                    checked={field.value === 1}
                    onChange={(c) => field.onChange(c ? 1 : 0)}
                  />
                )}
              />
              <Controller
                name="sensitive"
                control={form.control}
                render={({ field }) => (
                  <SwitchRow
                    id="role-sensitive"
                    label={t('roles.sensitive')}
                    hint={t('roles.sensitiveHint')}
                    checked={field.value === 1}
                    onChange={(c) => field.onChange(c ? 1 : 0)}
                  />
                )}
              />
              <Controller
                name="status"
                control={form.control}
                render={({ field }) => (
                  <SwitchRow
                    id="role-status"
                    label={t('roles.status')}
                    checked={field.value === 1}
                    onChange={(c) => field.onChange(c ? 1 : 0)}
                  />
                )}
              />
            </>
          ),
        },
        {
          id: 'perms',
          title: t('roles.perms'),
          badge: selectedPerms.length,
          content: (
            <>
              <PermTree
                defs={perms?.items ?? []}
                groups={perms?.groups ?? []}
                selected={selectedPerms}
                onChange={(next) => form.setValue('perms', asSet(next), dirty)}
              />
            </>
          ),
        },
        {
          id: 'assignable',
          title: t('roles.assignable'),
          badge: assignable.length,
          content: (() => {
            // Exclude itself: a role being able to hand out itself is meaningless.
            const candidates = allRoles.filter((x) => x.id !== id);
            return (
              <Card size="sm">
                <CardContent>
                  {candidates.length === 0 ? (
                    <p className="py-4 text-center text-muted-foreground text-sm">
                      {t('table.empty')}
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {candidates.map((x) => (
                        <CheckRow
                          key={x.id}
                          id={`assign-${x.id}`}
                          label={x.name ?? ''}
                          checked={assignable.includes(x.id ?? '')}
                          onChange={(c) =>
                            form.setValue(
                              'assignableRoleIds',
                              asSet(
                                c
                                  ? [...assignable, x.id ?? '']
                                  : assignable.filter((y) => y !== x.id),
                              ),
                              dirty,
                            )
                          }
                        />
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })(),
        },
        {
          id: 'manageDepts',
          title: t('roles.manageDepts'),
          badge: manageDepts.length,
          content: (
            <div className="flex flex-col gap-2">
              <FieldDescription>{t('roles.manageDeptsHint')}</FieldDescription>
              <DeptCheckTree
                depts={depts}
                selected={manageDepts}
                onToggle={(deptId, checked) =>
                  form.setValue(
                    'manageDeptIds',
                    toggleManageDept(manageDepts, deptId, checked, depts),
                    dirty,
                  )
                }
              />
            </div>
          ),
        },
        {
          id: 'scopes',
          title: t('roles.scopes'),
          badge: scopes.length,
          content: (
            <>
              <FieldDescription>{t('roles.scopesHint')}</FieldDescription>
              {resources.map((res) => {
                const cur = scopes.find((s) => s.resourceType === res.res);
                const activeScope = cur?.scopeType || 'none';
                const configured = Boolean(cur?.scopeType);
                const missingGrant =
                  cur?.scopeType === 'RESOURCE_GRANT' &&
                  (cur.resourceIds?.length ?? 0) === 0;
                const grantInvalid = Boolean(
                  form.formState.errors.scopes && missingGrant,
                );
                return (
                  <Card key={res.res} size="sm" className="gap-0 py-0">
                    <CardHeader className="items-center border-b bg-muted/40 py-2.5 [.border-b]:pb-2.5">
                      <CardTitle>{res.name || res.res}</CardTitle>
                      <CardAction className="self-center">
                        <Badge
                          variant={configured ? 'secondary' : 'outline'}
                          className={cn(!configured && 'text-muted-foreground')}
                        >
                          {tDynamic(`roles.scope.${activeScope}`, activeScope)}
                        </Badge>
                      </CardAction>
                    </CardHeader>
                    <CardContent className="p-3.5">
                      <FieldSet
                        className="gap-3"
                        data-invalid={grantInvalid || undefined}
                        aria-invalid={grantInvalid || undefined}
                      >
                        <FieldLegend className="sr-only">
                          {res.name || res.res}
                        </FieldLegend>
                        <RadioGroup
                          // "Not configured" uses none as a placeholder: the radio group needs a value meaning it is
                          // selected.
                          value={activeScope}
                          onValueChange={(v) =>
                            setScope(
                              res.res ?? '',
                              v === 'none'
                                ? { scopeType: '' }
                                : { scopeType: String(v), resourceIds: [] },
                            )
                          }
                          className="flex flex-wrap gap-x-5 gap-y-2.5"
                        >
                          {[
                            ...SCOPE_TYPES.filter((tp) =>
                              scopeAllowed(res, tp),
                            ),
                            'none' as const,
                          ].map((tp) => (
                            <Field
                              key={tp}
                              orientation="horizontal"
                              className="w-auto"
                            >
                              <RadioGroupItem
                                value={tp}
                                id={`scope-${res.res}-${tp}`}
                              />
                              <FieldLabel
                                htmlFor={`scope-${res.res}-${tp}`}
                                className="cursor-pointer font-normal text-xs select-none"
                              >
                                {t(`roles.scope.${tp}`)}
                              </FieldLabel>
                            </Field>
                          ))}
                        </RadioGroup>
                        {/* Explicit assignment lists options returned by the resource registry, showing an explicit
                            empty notice if none are registered. */}
                        {cur?.scopeType === 'RESOURCE_GRANT' ? (
                          <>
                            <Separator />
                            {(res.grantOptions ?? []).length === 0 ? (
                              <p className="text-muted-foreground text-xs">
                                {t('table.empty')}
                              </p>
                            ) : (
                              <div className="grid grid-cols-2 gap-2">
                                {(res.grantOptions ?? []).map((o) => (
                                  <CheckRow
                                    key={o.id}
                                    id={`grant-${res.res}-${o.id}`}
                                    label={o.label ?? ''}
                                    invalid={grantInvalid}
                                    checked={(cur.resourceIds ?? []).includes(
                                      o.id ?? '',
                                    )}
                                    onChange={(c) =>
                                      setScope(res.res ?? '', {
                                        resourceIds: asSet(
                                          c
                                            ? [
                                                ...(cur.resourceIds ?? []),
                                                o.id ?? '',
                                              ]
                                            : (cur.resourceIds ?? []).filter(
                                                (x) => x !== o.id,
                                              ),
                                        ),
                                      })
                                    }
                                  />
                                ))}
                              </div>
                            )}
                            {grantInvalid ? (
                              <FieldError>
                                {form.formState.errors.scopes?.message ||
                                  t('roles.scopeGrantRequired')}
                              </FieldError>
                            ) : null}
                          </>
                        ) : null}
                      </FieldSet>
                    </CardContent>
                  </Card>
                );
              })}
            </>
          ),
        },
      ]}
    />
  );
}

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Field orientation="horizontal" className="items-center">
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {hint ? <FieldDescription>{hint}</FieldDescription> : null}
      </FieldContent>
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
    </Field>
  );
}

function CheckRow({
  id,
  label,
  checked,
  invalid,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  invalid?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <Checkbox
        id={id}
        checked={checked}
        aria-invalid={invalid || undefined}
        onCheckedChange={(c) => onChange(Boolean(c))}
      />
      <FieldLabel htmlFor={id} className="cursor-pointer font-normal">
        {label}
      </FieldLabel>
    </div>
  );
}

type DeptOption = { id?: string; parentId?: string; name?: string };

/**
 * Recursive department checkbox tree with real structural indentation and vertical guide lines so parent/child
 * relationships read at a glance without collapsing spaces.
 */
function DeptCheckTree({
  depts,
  selected,
  onToggle,
}: {
  depts: readonly DeptOption[];
  selected: string[];
  onToggle: (id: string, checked: boolean) => void;
}) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const tree = useMemo(() => buildTree(depts), [depts]);

  const setOpen = (deptId: string, open: boolean) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (open) next.delete(deptId);
      else next.add(deptId);
      return next;
    });

  const renderNode = (
    node: TreeNode<DeptOption>,
    siblingsHaveChildren: boolean,
    inherited: boolean,
  ) => {
    const deptId = node.id ?? '';
    const hasChildren = node.children.length > 0;
    const isOpen = !collapsed.has(deptId);
    const directChecked = selected.includes(deptId);
    const checked = inherited || directChecked;
    const row = (
      <div className="flex items-center gap-2 rounded-md px-1.5 py-1.5 transition-colors hover:bg-muted/50">
        {hasChildren ? (
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground"
                aria-label={t('roles.toggleGroupNamed', {
                  name: node.name ?? '',
                })}
              />
            }
          >
            {isOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
          </CollapsibleTrigger>
        ) : siblingsHaveChildren ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-hidden="true"
            tabIndex={-1}
            className="invisible pointer-events-none"
          />
        ) : null}
        <Checkbox
          id={`dept-${deptId}`}
          checked={checked}
          disabled={inherited}
          onCheckedChange={(c) => onToggle(deptId, Boolean(c))}
        />
        <FieldLabel
          htmlFor={`dept-${deptId}`}
          className={cn(
            'font-normal text-sm select-none',
            inherited
              ? 'cursor-default text-muted-foreground'
              : 'cursor-pointer',
          )}
        >
          {node.name ?? ''}
        </FieldLabel>
        {inherited ? (
          <Badge
            variant="outline"
            className="ml-auto font-normal text-muted-foreground"
          >
            {t('roles.inheritedFromParent')}
          </Badge>
        ) : null}
      </div>
    );

    if (!hasChildren) {
      return <div key={deptId}>{row}</div>;
    }

    return (
      <Collapsible
        key={deptId}
        open={isOpen}
        onOpenChange={(open) => setOpen(deptId, open)}
      >
        {row}
        <CollapsibleContent className="ml-4 border-l border-border pl-8">
          <div className="flex flex-col gap-0.5 pt-0.5">
            {renderLevel(node.children, checked)}
          </div>
        </CollapsibleContent>
      </Collapsible>
    );
  };

  const renderLevel = (
    nodes: readonly TreeNode<DeptOption>[],
    inherited = false,
  ) => {
    const siblingsHaveChildren = nodes.some((n) => n.children.length > 0);
    return nodes.map((node) =>
      renderNode(node, siblingsHaveChildren, inherited),
    );
  };

  return (
    <Card size="sm" className="py-2">
      <CardContent className="px-2">
        {tree.length === 0 ? (
          <p className="py-4 text-center text-muted-foreground text-sm">
            {t('table.empty')}
          </p>
        ) : (
          <div className="flex flex-col gap-0.5">{renderLevel(tree)}</div>
        )}
      </CardContent>
    </Card>
  );
}

function PermTree({
  defs,
  groups,
  selected,
  onChange,
}: {
  defs: PermissionDef[];
  groups: PermGroup[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const { t, i18n } = useTranslation();
  // Search term and collapse state are not form data: closing the dialog unmounts the tree, and the next open starts
  // fresh.
  const [query, setQuery] = useState('');
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const catalog = useMemo(() => catalogOf(defs, groups), [defs, groups]);
  const locked = useMemo(() => lockedMap(selected, defs), [selected, defs]);
  const closures = useMemo(() => closuresMap(defs), [defs]);
  const nameByCode = useMemo(() => permNameMap(defs), [defs]);
  const allKeys = useMemo(
    () =>
      catalog.flatMap((dom) => [
        dom.domain,
        ...dom.modules.map((m) => `${dom.domain}:${m.module}`),
      ]),
    [catalog],
  );
  const anyCollapsed = allKeys.some((k) => collapsed.has(k));
  const filtering = query.trim() !== '' || selectedOnly;

  const names = (codes: string[]) =>
    new Intl.ListFormat(i18n.language).format(
      codes.map((c) => nameByCode.get(c) ?? c),
    );
  // Expand everything while filtering so matching permissions are immediately visible.
  const isOpen = (key: string) => filtering || !collapsed.has(key);
  const setOpen = (key: string, open: boolean) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (open) next.delete(key);
      else next.add(key);
      return next;
    });

  // Group ticks and counts scope strictly to visible hits while searching or filtering to selected, so toggling a group
  // header only changes the permissions currently shown.
  const shown = useMemo(
    () => filterPermCatalog(catalog, selected, query, selectedOnly),
    [catalog, selected, query, selectedOnly],
  );

  const leaf = (d: PermissionDef) => {
    const code = d.code ?? '';
    const isChecked = selected.includes(code);
    const lockedBy = locked.get(code);
    const needs = closures.get(code) ?? [];
    return (
      <div
        key={code}
        className={cn(
          'flex flex-col gap-1 py-2 pr-3.5 pl-11 transition-colors hover:bg-muted/30',
          isChecked && 'bg-primary/[0.025]',
        )}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <Checkbox
              id={`perm-${code}`}
              checked={isChecked}
              // Locked while another ticked code depends on it: the server expands it on grant anyway, so being able to
              // untick it in the UI would disagree with what actually takes effect.
              disabled={lockedBy !== undefined}
              onCheckedChange={(c) =>
                onChange(
                  c
                    ? selectWithDeps(selected, code, defs)
                    : deselect(selected, code, defs),
                )
              }
            />
            <FieldLabel
              htmlFor={`perm-${code}`}
              className="min-w-0 cursor-pointer flex-wrap items-baseline gap-x-2 gap-y-0.5 font-normal"
            >
              <span className="text-foreground">{d.name || code}</span>
              {d.name ? (
                <code className="font-mono text-muted-foreground text-xs">
                  {code}
                </code>
              ) : null}
            </FieldLabel>
          </div>
          {d.requireOtp || needs.length > 0 ? (
            <div className="flex shrink-0 items-center gap-1.5">
              {d.requireOtp ? (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        aria-label={t('roles.permOtpHint')}
                        className="h-auto p-0 hover:bg-transparent"
                      />
                    }
                  >
                    <StatusBadge tone="warn">{t('roles.permOtp')}</StatusBadge>
                  </TooltipTrigger>
                  <TooltipContent>{t('roles.permOtpHint')}</TooltipContent>
                </Tooltip>
              ) : null}
              {needs.length > 0 ? (
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        aria-label={t('roles.permNeedsHint', {
                          names: names(needs),
                        })}
                        className="h-auto p-0 hover:bg-transparent"
                      />
                    }
                  >
                    <Badge
                      variant="secondary"
                      className="font-normal text-muted-foreground"
                    >
                      {t('roles.permNeeds', { n: needs.length })}
                    </Badge>
                  </TooltipTrigger>
                  <TooltipContent>
                    {t('roles.permNeedsHint', { names: names(needs) })}
                  </TooltipContent>
                </Tooltip>
              ) : null}
            </div>
          ) : null}
        </div>
        {lockedBy ? (
          <p className="flex items-center gap-1 pl-6 text-muted-foreground text-xs">
            <LockIcon aria-hidden className="size-3 shrink-0" />
            <span>{t('roles.lockedBy', { names: names(lockedBy) })}</span>
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="sticky -top-4 z-10 -mx-4 -mt-4 mb-1 flex items-center gap-2 border-b bg-popover px-4 pt-4 pb-3">
        <InputGroup className="flex-1 bg-transparent">
          <InputGroupAddon
            align="inline-start"
            className="text-muted-foreground"
          >
            <SearchIcon className="size-3.5" />
          </InputGroupAddon>
          <InputGroupInput
            aria-label={t('roles.permSearch')}
            value={query}
            placeholder={t('roles.permSearch')}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query ? (
            <InputGroupAddon align="inline-end">
              <InputGroupButton
                size="icon-xs"
                aria-label={t('filter.clear')}
                onClick={() => setQuery('')}
              >
                <XIcon className="size-3.5" />
              </InputGroupButton>
            </InputGroupAddon>
          ) : null}
        </InputGroup>
        <Button
          type="button"
          variant={selectedOnly ? 'secondary' : 'outline'}
          size="sm"
          className="shrink-0"
          aria-pressed={selectedOnly}
          onClick={() => setSelectedOnly((v) => !v)}
        >
          {t('roles.selectedOnly')}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          disabled={filtering}
          onClick={() =>
            setCollapsed(anyCollapsed ? new Set() : new Set(allKeys))
          }
        >
          {t(anyCollapsed ? 'roles.expandAll' : 'roles.collapseAll')}
        </Button>
      </div>

      {shown.length === 0 ? (
        <p className="py-6 text-center text-muted-foreground text-sm">
          {t('table.empty')}
        </p>
      ) : null}

      <div className="flex flex-col gap-3">
        {shown.map((dom) => {
          const domPicked = dom.codes.filter((c) =>
            selected.includes(c),
          ).length;
          const domOpen = isOpen(dom.domain);
          return (
            <Card key={dom.domain} size="sm" className="gap-0 py-0">
              <Collapsible
                open={domOpen}
                onOpenChange={(o) => setOpen(dom.domain, o)}
              >
                <CardHeader
                  className={cn(
                    'items-center bg-muted/40 py-2.5 [.border-b]:pb-2.5',
                    domOpen && 'border-b',
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Checkbox
                      id={`perm-group-${dom.domain}`}
                      checked={domPicked > 0 && domPicked === dom.codes.length}
                      indeterminate={
                        domPicked > 0 && domPicked < dom.codes.length
                      }
                      className={INDETERMINATE_CHECKBOX}
                      onCheckedChange={(c) =>
                        onChange(
                          toggleMany(selected, dom.codes, Boolean(c), defs),
                        )
                      }
                    />
                    <FieldLabel
                      htmlFor={`perm-group-${dom.domain}`}
                      className="cursor-pointer font-medium text-sm select-none"
                    >
                      {dom.name}
                    </FieldLabel>
                    {/* sys is the business domain reserved by the kernel, a different kind of thing from business codes;
                        marked at the domain level. */}
                    {dom.domain === 'sys' ? (
                      <Badge variant="secondary">{t('roles.kernel')}</Badge>
                    ) : null}
                  </div>
                  <CardAction className="flex items-center gap-1.5 self-center">
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {domPicked}/{dom.codes.length}
                    </span>
                    <CollapsibleTrigger
                      render={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={t('roles.toggleGroupNamed', {
                            name: dom.name,
                          })}
                        />
                      }
                    >
                      {domOpen ? <ChevronDownIcon /> : <ChevronRightIcon />}
                    </CollapsibleTrigger>
                  </CardAction>
                </CardHeader>
                <CollapsibleContent className="divide-y divide-border/60">
                  {dom.modules.map((m) => {
                    const key = `${dom.domain}:${m.module}`;
                    const modPicked = m.codes.filter((c) =>
                      selected.includes(c),
                    ).length;
                    const modOpen = isOpen(key);
                    return (
                      <Collapsible
                        key={key}
                        open={modOpen}
                        onOpenChange={(o) => setOpen(key, o)}
                      >
                        <div
                          className={cn(
                            'flex items-center justify-between gap-2 bg-muted/15 px-3.5 py-2',
                            modOpen && 'border-b border-border/40',
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <CollapsibleTrigger
                              render={
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  className="text-muted-foreground"
                                  aria-label={t('roles.toggleGroupNamed', {
                                    name: m.name,
                                  })}
                                />
                              }
                            >
                              {modOpen ? (
                                <ChevronDownIcon />
                              ) : (
                                <ChevronRightIcon />
                              )}
                            </CollapsibleTrigger>
                            <Checkbox
                              id={`perm-group-${key}`}
                              checked={
                                modPicked > 0 && modPicked === m.codes.length
                              }
                              indeterminate={
                                modPicked > 0 && modPicked < m.codes.length
                              }
                              className={INDETERMINATE_CHECKBOX}
                              onCheckedChange={(c) =>
                                onChange(
                                  toggleMany(
                                    selected,
                                    m.codes,
                                    Boolean(c),
                                    defs,
                                  ),
                                )
                              }
                            />
                            <FieldLabel
                              htmlFor={`perm-group-${key}`}
                              className="cursor-pointer font-medium text-muted-foreground text-xs select-none"
                            >
                              {m.name}
                            </FieldLabel>
                          </div>
                          <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                            {modPicked}/{m.codes.length}
                          </span>
                        </div>
                        <CollapsibleContent className="divide-y divide-border/40">
                          {m.hits.map(leaf)}
                        </CollapsibleContent>
                      </Collapsible>
                    );
                  })}
                </CollapsibleContent>
              </Collapsible>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/** Details drawer: permissions, the three boundary dimensions and data scope shown read-only, placeholders when
 * unset. */
export function RoleDetail({
  open,
  id,
  onClose,
  onEdit,
}: {
  open: boolean;
  id?: string;
  onClose: () => void;
  onEdit?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const detail = useQuery(roleDetailQueryOptions(id ?? ''));
  const data = detail.data;
  // Codes and resources are shown as names: "View departments" reads better than sys:dept:view; the code stays in the
  // tooltip. Not sent while the drawer is closed, as with the form.
  const permsQuery = useQuery({ ...permissionsQueryOptions, enabled: open });
  const resourcesQuery = useQuery({ ...resourcesQueryOptions, enabled: open });
  const perms = permsQuery.data;
  const resources = resourcesQuery.data?.items ?? [];
  const none = <span className="text-muted-foreground">{t('roles.none')}</span>;

  const grantedCount = new Set(data?.perms ?? []).size;
  const catalog = catalogOf(perms?.items ?? [], perms?.groups ?? []);
  const { groups: grantedGroups, unknown } = partitionGrantedPerms(
    data?.perms ?? [],
    catalog,
    perms?.items ?? [],
  );

  return (
    <ResourceSheet
      open={open}
      onClose={onClose}
      size="wide"
      title={data?.name || t('action.detail')}
      description={
        data?.code ? (
          <span className="font-mono text-xs">{data.code}</span>
        ) : undefined
      }
      badges={
        data ? (
          <>
            {data.forceOtp === 1 ? (
              <StatusBadge tone="warn">{t('roles.forceOtp')}</StatusBadge>
            ) : null}
            {data.sensitive === 1 ? (
              <StatusBadge tone="warn">{t('roles.sensitive')}</StatusBadge>
            ) : null}
            <StatusBadge tone={data.status === 1 ? 'ok' : 'danger'}>
              {data.status === 1 ? t('users.enabled') : t('users.disabled')}
            </StatusBadge>
          </>
        ) : undefined
      }
      footer={
        data && id && onEdit ? (
          <SheetActionFooter onClose={onClose} onAction={() => onEdit(id)} />
        ) : undefined
      }
    >
      <DataRegion query={detail} requires={[permsQuery, resourcesQuery]}>
        {(data) => (
          <div className="flex flex-col gap-5 text-sm">
            <DetailList columns={2}>
              <DetailRow
                label={t('roles.assignable')}
                value={
                  (data.assignableRoles ?? []).length === 0
                    ? none
                    : (data.assignableRoles ?? [])
                        .map((r) => r.name)
                        .join(t('format.listSeparator'))
                }
              />
              <DetailRow
                label={t('roles.manageDepts')}
                value={
                  (data.manageDepts ?? []).length === 0
                    ? none
                    : (data.manageDepts ?? [])
                        .map((d) => d.name)
                        .join(t('format.listSeparator'))
                }
              />
              <DetailRow
                span="full"
                label={t('roles.scopes')}
                value={
                  (data.scopes ?? []).length === 0 ? (
                    none
                  ) : (
                    <div className="flex flex-col gap-1">
                      {(data.scopes ?? []).map((s) => {
                        const res = resources.find(
                          (r) => r.res === s.resourceType,
                        );
                        // Explicitly assigned instances look up their names in the resource's options; when not
                        // found (instance deleted) fall back to #id.
                        const label = (rid: string) =>
                          res?.grantOptions?.find((o) => o.id === rid)?.label ||
                          `#${rid}`;
                        return (
                          <p key={s.resourceType}>
                            {t('format.labeled', {
                              label: res?.name || s.resourceType || '',
                            })}
                            {s.resourceIds?.length
                              ? t('format.withDetail', {
                                  main: tDynamic(
                                    `roles.scope.${s.scopeType}`,
                                    s.scopeType ?? '',
                                  ),
                                  detail: s.resourceIds
                                    .map(label)
                                    .join(t('format.listSeparator')),
                                })
                              : tDynamic(
                                  `roles.scope.${s.scopeType}`,
                                  s.scopeType ?? '',
                                )}
                          </p>
                        );
                      })}
                    </div>
                  )
                }
              />
            </DetailList>
            <Separator />
            <TitledGroup
              title={t('roles.perms')}
              extra={
                <span className="font-normal text-muted-foreground text-xs tabular-nums">
                  {grantedCount}
                </span>
              }
              className="py-0"
            >
              {grantedCount === 0 ? (
                none
              ) : (
                <div className="flex flex-col gap-3">
                  {grantedGroups.map((g) => (
                    <div
                      key={`${g.domain}:${g.module}`}
                      className="flex flex-col gap-1.5"
                    >
                      <p className="text-muted-foreground text-xs">
                        {g.domainName} · {g.moduleName}
                      </p>
                      <div className="flex flex-wrap gap-1">
                        {g.defs.map((d) => (
                          <Badge key={d.code} variant="secondary">
                            {d.name || d.code}
                            {d.name && d.code ? (
                              <span className="ml-1 font-mono text-[11px] opacity-70">
                                {d.code}
                              </span>
                            ) : null}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ))}
                  {unknown.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {unknown.map((c) => (
                        <Badge key={c} variant="outline">
                          {c}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </TitledGroup>
          </div>
        )}
      </DataRegion>
    </ResourceSheet>
  );
}

/** Delete: dialog confirmation + code. Deleting a role revokes immediately, so a mistaken delete costs more than a
 * mistaken edit. */
export function RoleDeleteDialog({
  role,
  onClose,
}: {
  role?: RoleListItem;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  return (
    <ActionDialog
      open={role !== undefined}
      onOpenChange={(next) => next || onClose()}
      title={t('roles.delete')}
      description={t('roles.deleteHint', { name: role?.name ?? '' })}
      confirmLabel={t('action.delete')}
      needOtp
      destructive
      onConfirm={async (otp) => {
        if (!role) return;
        await deleteRole(role.id ?? '', otp);
      }}
    />
  );
}
