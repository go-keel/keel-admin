import {
  ChevronDownIcon,
  ExternalLinkIcon,
  MoreHorizontalIcon,
} from 'lucide-react';
import { Fragment, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActionDialog } from '@/components/containers';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  isRowActionGroup,
  needsRowActionSeparator,
  type RowActionCellShape,
  type RowActionGroupShape,
  type RowActionNodeShape,
  resolveRowActions,
  resolveSplitCell,
} from '@/lib/row-actions';
import { cn } from '@/lib/utils';

/**
 * Row actions: what the page writes is what the row shows. Each cell of the actions column sets `kind`, chosen by
 * these three cases:
 *
 * - `button`: a single action the page always shows, or one bound to one permission code;
 * - `menu`: a set of actions belonging to one business domain. The button text is the set's group name ("Funds ⌄"),
 *   not a specific action; without `label` it is a "⋯" icon button. When the user has no permission for any item in
 *   the set, the cell is not rendered, so the page need not check for empty;
 * - `split`: like `menu`, but the action marked `primary` moves to the left half as a direct button, and the ⋯ on the
 *   right half holds the rest. **Without an item marked `primary` the whole cell is drawn as a `menu`**: when the
 *   primary action has no permission, the second one does not move up, so the primary slot stays predictable and the
 *   actions column does not jump on permission changes. A dangerous action is not moved up even when marked (putting
 *   delete or disable in the handiest place should be avoided anyway); if it is the only one left after moving up, it
 *   is an ordinary button.
 *
 * The choice comes down to one test: **can these actions get a group name the user understands at a glance**. If not
 * (only "More" or "Other" fits), they are not a group: give each its own `button` cell, and leave what does not fit
 * to `maxInline`. What none of the three can express (a switch, a status badge, a progress bar) is written as JSX in
 * `cell` directly, and the kernel promises nothing about that column; but the container rules are site-wide, and a
 * hand-written column is still bound by them.
 *
 * A menu item is either an action or a named set of actions (`RowActionGroup`, which may nest). **Flatten when it
 * can be flattened, nest when it cannot**: groups at the menu's first level are laid flat as "title + those items",
 * deeper ones become submenus; when `maxInline` folds this cell into "⋯", everything drops one level and the formerly
 * flat level uses submenus: two levels of titles on one plane do not show which belongs to which. The trade-off is in
 * `docs/admin/tables.md`, "Actions column".
 *
 * The action itself (the same whether shown on a button or tucked into a menu) is one of three:
 * - `onSelect` is an in-place action (open a drawer, open a dialog);
 * - `confirm` is an action that needs confirming first: whether exposed directly on the row or tucked into a menu,
 *   confirmation opens the centered `ActionDialog` consistently;
 * - `href` **goes to the list related to this row** with the filter values set. It must be a real link, not
 *   `window.open`: middle-click, Cmd+click and right-click "copy link" are what a user rightly expects from a link,
 *   and simulating it with a click callback takes them all away. An item with href gets a ↗ suffix and opens in a new
 *   browser tab: the current page's filter state should not be replaced.
 */
export type RowAction = {
  key: string;
  label: string;
  /**
   * The icon to the left of the menu item. Whether it is drawn on a **button** is up to the cell: `button` and `menu`
   * draw it when given, `split` needs `showIcon`; icons do not appear on their own, so button rows stay visually
   * consistent unless explicitly opted in.
   */
  icon?: ReactNode;
  onSelect?: () => void;
  /** The address of the related list (with filter values). */
  href?: string;
  confirm?: {
    title: string;
    description?: string;
    needOtp?: boolean;
    /**
     * The sentence to say after success; do not give it for actions with a visible change on screen (see
     * ActionDialog). Fixed text only: the actions of a row share one array with differing return types, which cannot
     * match a toast function's argument; an action whose message depends on what it returns uses `onSelect` to open
     * an ActionDialog.
     */
    success?: string;
    onConfirm: (otpCode: string) => Promise<void>;
  };
  /**
   * The color of the button on the row; neutral borderless `ghost` styling when omitted. `positive` is the one that moves the queue a
   * step forward (confirm, approve), at most one per row; `destructive` is a dangerous action, and the confirm button
   * of its confirmation turns red with it.
   */
  tone?: 'positive' | 'destructive';
  /**
   * This item is the primary action of its `split`, moved to the left half button. Only the first marked one in a cell
   * counts; after the page filters by permission it may not be in the array at all, and the cell then falls back to a
   * `menu` by itself. The kernel cannot see filtered-out items, and without this mark could not tell whether the first
   * item is the primary action or one that moved up.
   */
  primary?: boolean;
  /**
   * Unavailable for this row right now: the button on the row and the menu item are disabled and cannot be clicked,
   * and `onSelect` / `href` / `confirm` do not fire. The page passes availability as decided by the server; the kernel
   * does not infer it.
   */
  disabled?: boolean;
  /**
   * Why it is unavailable, shown only with `disabled`: as a hover tooltip on the row's button, as a line under the name
   * in a menu item.
   */
  disabledReason?: string;
};

/** A named set of actions, which may nest. */
export type RowActionGroup = RowActionGroupShape<RowAction>;

/** One menu item: an action, or a named set of actions. */
export type RowActionNode = RowActionNodeShape<RowAction>;

/** One cell of the actions column. */
export type RowActionItem = RowActionCellShape<RowAction, ReactNode>;

export function RowActions({
  actions,
  maxInline,
}: {
  actions: RowActionItem[];
  /**
   * The most cells this column holds, **with the unnamed "⋯" at the end counting as one**: if everything fits, all
   * are laid flat; if not, the last cell goes to "⋯" and the rest fold into it. The column therefore stays capped at
   * this many cells wide without manual sizing. **Without it everything is laid flat**: how many fit is this table's
   * business, not the kernel's. Write it only when the number of cells varies with permissions and a narrow table
   * cannot hold them; when unsure, leave it out.
   */
  maxInline?: number;
}) {
  // Any inline or folded item with `confirm` opens a centered ActionDialog.
  const [pending, setPending] = useState<RowAction>();
  const { inline, folded } = resolveRowActions(actions, maxInline);
  if (inline.length === 0 && folded.length === 0) return null;

  return (
    <div className="-ms-1.5 inline-flex items-center gap-1">
      {inline.map((a) => (
        <InlineItem key={a.key} item={a} onPending={setPending} />
      ))}
      {folded.length > 0 ? (
        <ActionMenu>
          <FoldedBody items={folded} onPending={setPending} />
        </ActionMenu>
      ) : null}
      {pending?.confirm ? (
        <ActionDialog
          open
          onOpenChange={(next) => {
            if (!next) setPending(undefined);
          }}
          title={pending.confirm.title}
          description={pending.confirm.description}
          needOtp={pending.confirm.needOtp}
          destructive={pending.tone === 'destructive'}
          confirmLabel={pending.label}
          success={pending.confirm.success}
          onConfirm={(otp) => pending.confirm?.onConfirm(otp)}
        />
      ) : null}
    </div>
  );
}

/** How one cell looks on the row. */
function InlineItem({
  item: a,
  onPending,
}: {
  item: RowActionItem;
  onPending: (a: RowAction) => void;
}) {
  if (a.kind === 'button')
    return <ActionButton action={a} showIcon onPending={onPending} />;
  const { primary, rest } = resolveSplitCell(a);
  if (!primary) {
    return (
      <ActionMenu label={a.label} icon={a.kind === 'menu' ? a.icon : undefined}>
        <MenuNodes nodes={rest} onPending={onPending} />
      </ActionMenu>
    );
  }
  const button = (
    <ActionButton
      action={primary}
      showIcon={a.kind === 'split' && a.showIcon}
      onPending={onPending}
    />
  );
  if (rest.length === 0) return button;
  return (
    <div className="inline-flex items-center gap-0.5">
      {button}
      <ActionMenu>
        <MenuNodes nodes={rest} onPending={onPending} />
      </ActionMenu>
    </div>
  );
}

/**
 * The cells `maxInline` folds into "⋯": one section per cell, headed by its group name, its contents one level down.
 */
function FoldedBody({
  items,
  onPending,
}: {
  items: RowActionItem[];
  onPending: (a: RowAction) => void;
}) {
  return items.map((a, i) => {
    const prev = items[i - 1];
    const sep = needsRowActionSeparator(
      prev ? prev.kind !== 'button' : undefined,
      a.kind !== 'button',
    );
    return (
      <Fragment key={a.key}>
        {sep ? <DropdownMenuSeparator /> : null}
        {a.kind === 'button' ? (
          <MenuAction action={a} onPending={onPending} />
        ) : (
          // The title must be inside the Group: Base UI's GroupLabel connects aria-labelledby through the group's
          // context, and outside it throws MenuGroupContext is missing.
          <DropdownMenuGroup>
            {a.label ? <DropdownMenuLabel>{a.label}</DropdownMenuLabel> : null}
            <MenuNodes nodes={a.items} nested onPending={onPending} />
          </DropdownMenuGroup>
        )}
      </Fragment>
    );
  });
}

/**
 * Menu contents. Groups are laid flat as "title + those items"; once `nested` (already under a title, or this cell
 * folded into "⋯" and taking the section title) they become submenus: two levels of titles on one plane do not show
 * which governs which items.
 */
function MenuNodes({
  nodes,
  nested,
  onPending,
}: {
  nodes: RowActionNode[];
  nested?: boolean;
  onPending: (a: RowAction) => void;
}) {
  return nodes.map((n, i) => {
    const prev = nodes[i - 1];
    const curIsGroup = isRowActionGroup(n);
    const sep = needsRowActionSeparator(
      prev ? isRowActionGroup(prev) : undefined,
      curIsGroup,
    );
    return (
      <Fragment key={n.key}>
        {sep ? <DropdownMenuSeparator /> : null}
        {!isRowActionGroup(n) ? (
          <MenuAction action={n} onPending={onPending} />
        ) : !nested ? (
          // The title is inside the Group, for the same reason as in FoldedBody.
          <DropdownMenuGroup>
            <DropdownMenuLabel>{n.label}</DropdownMenuLabel>
            <MenuNodes nodes={n.items} nested onPending={onPending} />
          </DropdownMenuGroup>
        ) : (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>{n.label}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <MenuNodes nodes={n.items} nested onPending={onPending} />
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
      </Fragment>
    );
  });
}

/** One action in a menu. One that needs confirming is handed back up to confirm in a dialog. */
function MenuAction({
  action: a,
  onPending,
}: {
  action: RowAction;
  onPending: (a: RowAction) => void;
}) {
  if (a.disabled) {
    return (
      <DropdownMenuItem
        disabled
        className={cn(a.tone === 'destructive' && 'text-destructive')}
      >
        {a.icon}
        {a.disabledReason ? (
          <span className="flex flex-col">
            {a.label}
            <span className="text-xs text-muted-foreground">
              {a.disabledReason}
            </span>
          </span>
        ) : (
          a.label
        )}
      </DropdownMenuItem>
    );
  }
  if (a.href) {
    return (
      <DropdownMenuItem
        render={<a href={a.href} target="_blank" rel="noopener" />}
      >
        {a.icon}
        {a.label}
        <ExternalLinkIcon />
      </DropdownMenuItem>
    );
  }
  return (
    <DropdownMenuItem
      onClick={a.confirm ? () => onPending(a) : a.onSelect}
      className={cn(a.tone === 'destructive' && 'text-destructive')}
    >
      {a.icon}
      {a.label}
    </DropdownMenuItem>
  );
}

/**
 * One borderless ghost action shown on the row. All confirmations route to `ActionDialog` via `onPending` so row
 * actions stay visually quiet and uniform across inline buttons and folded menus.
 */
function ActionButton({
  action: a,
  showIcon,
  onPending,
}: {
  action: RowAction;
  /** Off by default: unspecified means not drawn, so a new call site added someday does not forget to turn it off. */
  showIcon?: boolean;
  onPending: (a: RowAction) => void;
}) {
  const className = cn(
    'h-7 px-1.5 font-medium',
    a.tone === 'destructive'
      ? 'text-destructive hover:bg-destructive/10 hover:text-destructive'
      : a.tone === 'positive'
        ? 'text-success hover:bg-success/10 hover:text-success'
        : 'text-foreground/85 hover:bg-accent hover:text-foreground',
  );
  // data-icon makes Button narrow the padding on the icon side (a shadcn convention); icon is any node, so the
  // attribute goes on a wrapping span, and contents creates no extra box.
  const icon =
    showIcon && a.icon ? (
      <span className="contents" data-icon="inline-start">
        {a.icon}
      </span>
    ) : null;
  if (a.disabled) {
    if (!a.disabledReason) {
      return (
        <Button variant="ghost" className={className} size="sm" disabled>
          {icon}
          {a.label}
        </Button>
      );
    }
    return (
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              className={cn(
                'cursor-not-allowed opacity-50 hover:bg-transparent',
                className,
              )}
              size="sm"
              aria-disabled="true"
              onClick={(e) => e.preventDefault()}
            />
          }
        >
          {icon}
          {a.label}
        </TooltipTrigger>
        <TooltipContent>{a.disabledReason}</TooltipContent>
      </Tooltip>
    );
  }
  if (a.href) {
    return (
      <Button
        variant="ghost"
        className={className}
        size="sm"
        nativeButton={false}
        render={<a href={a.href} target="_blank" rel="noopener" />}
      >
        {icon}
        {a.label}
        <ExternalLinkIcon data-icon="inline-end" />
      </Button>
    );
  }
  return (
    <Button
      variant="ghost"
      className={className}
      size="sm"
      onClick={a.confirm ? () => onPending(a) : a.onSelect}
    >
      {icon}
      {a.label}
    </Button>
  );
}

/** The menu shell: with a group name it is "Funds ⌄", without one a "⋯" icon button. */
function ActionMenu({
  label,
  icon,
  children,
}: {
  label?: string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size={label ? 'sm' : 'icon-sm'}
            aria-label={label ? undefined : t('table.moreActions')}
            className={cn(
              'text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground',
              label && 'px-1.5',
            )}
          />
        }
      >
        {label && icon ? (
          <span className="contents" data-icon="inline-start">
            {icon}
          </span>
        ) : null}
        {label}
        {label ? (
          <ChevronDownIcon data-icon="inline-end" />
        ) : (
          <MoreHorizontalIcon />
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}
