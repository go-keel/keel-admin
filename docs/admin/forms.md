<!-- Shared file: carried verbatim; never localized outside its source repository.
     Checked by scripts/check-cross-repo-sync.sh; see docs/upgrading-protocol.md. -->

# Frontend forms, confirmations and list page state

Read this before writing a form, a confirmation, a dialog or drawer, a success message or a list page's URL state.
The first half is the rules (which content goes in which container, how forms validate, whether to say something after
success); the second half is the steps to follow. This page is a frontend convention of keel-admin and has no
counterpart among the guides in `docs/guides/`. Visual tokens, spacing rhythm, and page archetypes are in
`docs/admin/design-system.md`. Live example: the kernel's `web/src/routes/_app/sys/-users.tsx` (one
form for create and edit, step-up, a composite control).

**How the interface looks and behaves is a recommendation, not a requirement.** The rules below on which container to
use, how containers stack, how fields are laid out and when to show a message fit most admin pages; when a use case is
better served otherwise, do that and say why in a one-line comment beside it. Rules whose reason is data, permissions
or security stay requirements, and so does what the kernel's containers do: for different behaviour, build your own
container from `Dialog` / `Sheet` rather than changing the kernel.

## Rules

### Container roles

**A form to submit goes in a dialog; confirming an action always uses a centered `ActionDialog`; a drawer is for
viewing; a related list that needs paging goes back to its own page.**
Not chosen: by noun and verb (viewing and editing in a drawer whose open state is in the URL), because a one-field
form then slides out a whole panel, an outside click silently drops a half-filled form, and the URL state reopens on
Back and loses its context on refresh; by form length (short in a dialog, long in a drawer), because every form would
weigh its field count, while long forms use the dialog's section navigation; or mixing popover confirmation on inline
buttons with dialog confirmation in overflow menus, because two confirmation models for the same kind of operation
fragment muscle memory. The cost: a refresh closes whatever popped up and returns to page 1, and the record being
edited cannot be shared as a link; a detail that must be shareable gets its own page. Seven supporting rules:

1. **Form dialog** (`FormDialog`): create and edit share one form and one dialog, and whatever is one action on one
   object and is changed under the same threshold is merged into one submit. **An edit form does not sit on the page**:
   the page shows only the current values, a button opens the dialog to change them, and the initial values are fetched
   when it opens (`docs/adr/admin-0006-form-initial-values-fetch-detail.md`). **Whether a form is split into sections is
   decided by whether splitting makes it easier to fill in, not by counting groups**: split only when the parts are
   independent of each other and so long that one scroll makes fields hard to find; keep the required fields together
   (in the first section), never in several; keep together what is filled in by looking at each other, and never split
   one list (stages in order, say) across sections. No split: the default size, the groups following each other in one
   scroll, separated by `TitledGroup` headings. Split: pass `sections`, and the form becomes the large dialog with
   section navigation on the left (role configuration): still one form and one Save for every section; a failed submit
   switches to the first section with an error, and every section with an error carries a destructive warning icon
   (`AlertCircleIcon`) in the navigation until it is fixed. The large dialog has a fixed size and height, so switching
   sections does not make it jump, and each `DialogSection` may pass an optional `badge` (such as selected counts
   rendered in `tabular-nums`) shown in `SectionNav`. No width of your own, so forms of a kind look alike. Clicking
   outside closes it while unchanged, and is ignored once edited, submitting, holding a step-up code/dialog, or showing
   a discard confirmation; closing after changes asks whether to discard them.
   An action that collects validated parameters (start a recalculation over a time range) is a `FormDialog` too, not an
   `ActionDialog` with hand-managed state: pass `submitLabel` with the action's name, so the button does not say Save
   when nothing is being saved.
2. **Section dialog** (`SectionDialog`): the same large dialog with section navigation, for sections that are
   **independent topics**, each with its own content: its own form with its own Save (`SectionForm`), a list of actions,
   or read-only information (the profile: "Basic info" is a form edited in place, "Security" is rows of actions and
   read-only items). Leaving a section that has unsaved changes, by switching sections or by closing, first asks whether
   to discard them; nothing saves automatically, because a save can fail server-side validation and an automatic save
   has nowhere good to say so. **Whether sections are one form or independent is decided by one question: does saving
   one section on its own make sense?** No (they are parts of one object, so a half-saved object is a state nobody
   wants; and always when creating, since the object does not exist yet) → `FormDialog` with `sections`. Yes, or a
   section is not a form at all → `SectionDialog`. When the use case does not settle it, ask whoever asked for the
   feature instead of picking one. Permission is a constraint, not the criterion: content under different thresholds (a
   different permission code, or step-up versus none) never shares one form. Inside a section dialog, **a change that
   affects signing in or needs a one-time code (password, authenticator) is a row whose button opens its own dialog**:
   such a change must close its input when it is done (a new password ends the session), which a section that stays
   open cannot do. Ordinary fields are edited in the section's form.
3. **Action dialog** (`ActionDialog`) is the single container for confirming any destructive or state-changing action
   (whether triggered from a row button, a `⋯` menu item, a bulk action bar, or a form action) and collecting its
   parameters on the way (disable, delete, reset, collecting the step-up code). Pass a specific verb in `confirmLabel`
   matching the action title (such as `"Delete"` or `"Sign out"`, rather than a generic `"Confirm"`). **Greying out while
   submitting, refusing to close during the request, staying put on failure and closing itself on success all belong to
   the container**; the page supplies only a confirm function. While parameters the action collects are not filled in
   yet, grey out the confirm button with `confirmDisabled`; `FormDialog`, `SectionForm`, and `ActionDialog` all support
   `Cmd/Ctrl + Enter` to trigger the primary submit/confirm action when enabled.
4. **Popovers** (Popover / Select) serve instant choices that change no resource data (time zone, language, preset), and
   reversible "tick a few, look, then decide" values (permission preview). `ThemePresetMenu` handles preset selection in
   the header bar, while `ColorModeToggle` is the one-click light/dark button shared by the header bar, `/login`, and
   `/403` when enabled in `shell.ts`.
5. **Drawer** (`ResourceSheet`): viewing one row's information, plus related summaries that fit on one screen (when
   there are more, show only the first few plus "View all ↗"); each related summary is shown or hidden by its own view
   permission. Pass the record name as `title`, its secondary identifier as `description`, status/flag pills as
   `badges`, optional operational metadata as `meta`, and (when transitioning into an action such as Edit) right-aligned
   `footer` buttons (`[Close]` + primary CTA). Follow "Detail drawers (`ResourceSheet`)" below. **The list hands the
   drawer only the ID, and the drawer fetches the details by that ID**, and the same goes for dialogs, so what is shown
   is never a stale copy of a list row. The exceptions are inline edits, and a name used only to recognise the object (in
   a confirmation prompt or a title), which may travel with the ID while the action itself sends only the ID
   (`docs/adr/admin-0006-form-initial-values-fetch-detail.md` "Viewing also goes by ID"). A dialog may float over a
   drawer, but **a drawer does not open another drawer**: a second layer of the same kind hides where the user came
   from.
6. **A related list that needs paging opens its own list page in a new browser tab, with the filter values carried
   along** (a real `<a href target=_blank rel=noopener>`, with ↗ in the text), instead of embedding a copy in the
   current page. A row-level entry goes in the `href` of a `RowAction`, **generated by the router from the target
   page** (`router.buildLocation({ to, search }).href`, never assembled by hand, so a misspelled key fails to
   compile); the shared part renders it as a real link with ↗. **Prefer a real link to `window.open`**: the latter
   takes away middle click, Cmd+click and right-click "copy link". This is about **jumping from a row to the list it
   relates to** (for example "View articles in this category ↗" on each row of article category management), not a
   header button that jumps somewhere the sidebar menu already goes: that is a duplicate entry and is not built.
7. **Flows with an order**: a flow that is the page itself (forced binding at login) unfolds in place; one started
   from a button (binding an authenticator in the profile) goes into a plain dialog (`Dialog`) that does not close on
   an outside click, above the section dialog when that is where the button is.

An overlay you build yourself from `Dialog` / `Sheet` wraps its content in `KeepLastOpen`
(`web/src/components/containers/`): after closing it holds the last frame until the exit animation finishes;
otherwise the state the page clears on close is drawn as an empty box during the exit. The kernel's containers
already wrap it, so do not wrap them again.

On mobile, form dialogs, section dialogs and drawers go full screen and action dialogs stay centred; section
navigation becomes a scrolling row on top; the rules are the same. **A form has at most one step-up point**; the
reasons are in `docs/adr/admin-0007-operation-split-and-step-up-placement.md`. Where a form with
`needOtp` collects the code is the container's (`docs/admin/permission.md`, "step-up"): a form on one page has it above
its buttons, and a request that fails empties it; a form inside section navigation (`FormDialog` with `sections`,
`SectionForm`) asks for it when Save passes validation, in a small dialog holding only the code: Enter there submits; a
refused code (wrong, already used) keeps the dialog open for the next one, and any other failure goes back to the form.

### Forms

**react-hook-form + zod, with fields written the way the shadcn docs write them (`Controller` + `Field`); the kernel
does not wrap inputs**, so a field reads exactly like the upstream docs and gains no second API to learn. The
exceptions are controls shadcn has no ready component for: the password input, the one-time code input and the date
and time pickers (see `docs/admin/pages.md` "Controls and sizes"). The kernel provides only containers and logic:
`FormDialog`, `useZodForm` in `lib/form.ts` (zod wired in, validation timing set, back to the initial values on every
open, revalidation after a language switch), the shared error copy, and rule functions such as `tr()` and
`ipWhitelist()`. Rules are written in zod and aligned with the constraints in the server's proto; the copy for common
errors comes from the kernel, and specific copy uses `tr()` (the entry is looked up at validation time, so a language
switch does not leave it in the old language). The first submit validates everything, later changes validate as you
go; **the submit button stays clickable**: fields that fail turn red with the reason and the cursor jumps to the
first one, and the button is greyed out only while submitting, or while editing before the details have arrived.
Server errors are still shown as a toast and are not attached to fields. Required controls carry `aria-required` (a
group of checkboxes carries `data-required` on its `FieldSet`), and the label gets a red asterisk automatically.

**Fields in a dialog are rows: the name, with at most one line of description under it, on the left; the control on
the right.** A form of labels stacked above controls in a narrow dialog is a tall strip that takes twice the scrolling.
Write it with shadcn's own `orientation="responsive"` on `Field`, which turns back to stacked on a narrow screen;
the name column's width is the container's, and pages pass none. A control that needs room (a list of checkboxes, a
tree, multi-line text) keeps the default stacked layout and takes the whole row. **One field per row**: values that
belong side by side (a start and end date, an amount and its currency) are one field with a composite control, under
one name.

**Form initial values always come fresh from the detail endpoint (`Get<Resource>`), never from list rows or frontend
cache; correspondingly, list endpoints send only the fields the list shows.** Writing stale data back is data loss,
not a display lag: a form filled from an old list row silently overwrites whatever changed since
(`docs/adr/admin-0006-form-initial-values-fetch-detail.md`). Every editable resource has a detail endpoint; without
one, build no edit entry.

**Operations are split along permission boundaries, not by how many backend endpoints there are**: within one action
on one object, whatever the same people can change under the same threshold (permission code, with or without step-up)
is merged into one form and one submit, and only what needs different permissions is split. Independent topics (the
sections of a section dialog) are not merged even under the same threshold. **A form has at most one step-up point**,
so the user enters a one-time code once per submit (`docs/adr/admin-0007-operation-split-and-step-up-placement.md`).

**The frontend never infers whether a configuration takes effect.** Function codes, data scope and management
boundary are orthogonal dimensions and none can be inferred from another, so a frontend guess is wrong in exactly the
cases that matter. To tell people whether a setting has an effect, the server returns the verdict; otherwise say
nothing (`docs/admin/permission-model/README.md` §3).

### Success messages

**Say something after success only when the screen shows no change.** Failure is always a toast
(`docs/admin/errors.md` "The frontend has two rules"); success is not. There is one test: **after the action, does the
interface itself tell the user it worked?** A new row in the list, a status column changing from "Active" to
"Disabled", an authenticator column changing to "Not bound": the screen has already said it, and another "Operation
succeeded" says the same thing twice; after a few clicks it is noise, and the messages that matter drown in it.
Conversely, resetting a password, forcing a sign-out, changing super administrator status, or editing a role where
only its permissions changed: after the click the screen looks as if nothing happened, so a message is needed. One
case matters most: **a result that looks like a failure should be explained**. After changing the password in the
profile, the session ends at once and the user is sent back to the login page; without a sentence like "Your password
has been changed. Sign in again with the new password.", what the user sees is "the form cleared and I was thrown
out".

The container sends the message; the page supplies only the copy, through `success` on `ActionDialog` /
`FormDialog` (`confirm.success` on a `RowAction`). Without it, nothing is sent. **Do not call `toast.success` in a page**:
what happens after success (closing the dialog, showing the message) belongs to the container, for the same reason as
"grey out while submitting, stay put on failure". The copy states what happened and its consequence on the user's side
(such as "All sign-in sessions have ended"), never "Operation succeeded" and never implementation details (the criteria
for user-facing text: `docs/practices/user-text.md`). The two
defaults point in opposite directions on purpose: failure speaks by default because a forgotten handler swallows an
error silently; success stays silent by default because a missing confirmation costs one more look at the screen,
while too many messages teach users to ignore all of them. What is judged is this result, not the action: the same
action may change the screen once and only be submitted for approval another time, so an action with more than one
outcome passes the container's `success` a function that picks the copy from the confirm function's return value
(`confirm.success` on a `RowAction` takes fixed text only; such an action opens an `ActionDialog` from `onSelect`). How
to write it: see "Confirming an action" below.

## A dialog form

1. **Rules**: `z.object({...})`, with constraints aligned with `buf.validate` in the server's proto; the server is
   still the last gate. Required text is `.trim().min(1)`, so the error reads "Required" rather than "At least 1
   character". When create and edit have different required fields, write one schema for each and pick by `id`.
2. **Form instance** (`web/src/lib/form.ts`): use `useDetailForm` when initial values are fetched (edit), and
   `useZodForm` for create-only forms:

   ```tsx
   const { form, detail } = useDetailForm(schema, {
     open, // back to the initial values on every open
     defaultValues: EMPTY, // create
     detail: id ? { query: xxxDetailQueryOptions(id), toValues } : undefined, // edit
   });
   // pass detail to FormDialog's queries: saving is blocked until the details arrive or when they fail
   ```

   It handles fetching the details fresh (refetched on every open, dropped on close, sent only while open) and
   filling the form only once; the query options need not say so.

3. **Shell** (`FormDialog` in `web/src/components/containers/`):

   ```tsx
   <FormDialog
     open={open}
     onClose={onClose}
     title={id ? t('xxx.edit') : t('xxx.create')}
     form={form}
     needOtp // only when step-up is required: the container collects the code and passes it to onSubmit
     // details and options: skeleton while pending, error and retry on failure; no saving in either case
     queries={[detail, deptsQuery]}
     onSubmit={(v, otp) => saveXxx(id, v, otp)}
   >
   ```

   Every piece of data the form uses (the details when editing, dropdown options) goes into `queries`; disabled ones
   (the details when creating, options not fetched for lack of permission) do not count. Anything else to wait for
   (such as filling finishing) goes in `loading`.

   `onSubmit` throwing = failure (the request layer has shown the toast), and the dialog stays put; returning `false`
   = the page blocked it itself (call `form.setError(...)` first to mark the field), and it also stays put; anything
   else is success and the dialog closes. Backdrop dismissal while unchanged, blocking outside clicks once edited or
   submitting, confirming discarded changes and greying out while submitting are all handled by `FormDialog`; the page
   writes none of them. A form that is easier to
   fill in when split passes `sections` instead of children (rule 1 under "Container roles" above), and switching to the
   section with an error is the container's too:

   ```tsx
   <FormDialog
     /* …the same props as above… */
     sections={[
       { id: 'basic', title: t('xxx.basic'), content: <>…fields…</> },
       { id: 'perms', title: t('xxx.perms'), content: <>…fields…</> },
       { id: 'scope', title: t('xxx.scope'), content: <>…fields…</> },
     ]}
   />
   ```

   Every section stays mounted while the dialog is open (only the current one is shown), so values and errors survive
   switching. A section with independent topics instead uses `SectionDialog` with the same `sections` shape, and a
   section that is a form wraps its fields in `SectionForm` (`form`, `onSubmit`, `queries`, `loading`, `needOtp`,
   `success`; its Save button uses the fixed save label): it has its own Save and `Cmd/Ctrl + Enter` shortcut, and
   success keeps the dialog open with the saved values as the new unchanged state. Only the current section of a
   `SectionDialog` is mounted, so its forms start fresh on every visit.

4. **Fields** follow the shadcn docs, one `Controller` per field:

   ```tsx
   <Controller
     name="name"
     control={form.control}
     render={({ field, fieldState }) => (
       <Field orientation="responsive" data-invalid={fieldState.invalid}>
         <FieldLabel htmlFor="xxx-name">{t('xxx.name')}</FieldLabel>
         <Input {...field} id="xxx-name" aria-required aria-invalid={fieldState.invalid} />
         {fieldState.invalid ? <FieldError errors={[fieldState.error]} /> : null}
       </Field>
     )}
   />
   ```

   - Required: the control carries `aria-required`, and the label gets a red asterisk automatically; when a group of
     checkboxes is required as a whole, put `data-required` on the `FieldSet`.
   - Number inputs: keep a local string draft (or convert carefully) so users can temporarily clear the field to `""` or
     type `-` without snapping back to `0` mid-edit, normalizing empty/invalid input back to the numeric default on blur.
   - `Select` / `Switch` / `Checkbox`: connect `field.value` and `field.onChange` to their controlled props.
   - A choice whose options keep growing with the business (users, customers, any table that grows) uses
     `SearchSelect` from `components/search-select.tsx`: pass the data source (`queryKey`, `pageSize`, `load`; example:
     `userOptionsSource` in `lib/users.ts`) via the required `source` prop (`<SearchSelect source={...} ... />`), never
     a `Select` of a full option list nor a copy of the control, alongside `value` / `onChange` from `field`, plus `id`,
     `aria-invalid`, `aria-required` and a `placeholder` for the empty state. An optional field that may be cleared
     passes `emptyOption` (for example "None"), the item that clears it.

5. **Custom-drawn composite controls** (such as the permission tree): read with `form.watch(...)`, write with
   `form.setValue(name, value, { shouldDirty: true })`. Without `shouldDirty`, "discard unsaved changes" does not see
   that it changed.

## Error copy

- Required, length, numeric bounds and minimum selections are mapped to `form.*` entries by `web/src/lib/form.ts`;
  schemas carry no copy for them.
- When the message must say something specific, use `tr('entry', params)`:
  `z.string().refine(ok, { error: tr('xxx.bad') })`. **Do not write `t('xxx.bad')`**: that is a string fixed when
  the page loads, so revalidation after a language switch still shows the old language. `optionalEmail()` is a ready
  example.
- Server errors are still shown as a toast by the request layer and are not attached to fields.

## Confirming an action

- Every action confirmation uses `ActionDialog` (`open` / `onOpenChange` / `onConfirm(otp)` / `needOtp` /
  `destructive` / `confirmLabel`); `ActionDialog` and `DiscardConfirm` style `destructive` confirm actions with solid
  high-contrast `bg-destructive-solid text-destructive-solid-foreground` tokens (`--destructive-solid` and
  `--destructive-solid-foreground` in both light and dark modes), and `ActionDialog` shows `{t('action.submitting')}`
  with `aria-busy` while awaiting `onConfirm`. `onConfirm` throwing = failure, it stays put for a retry (with any
  inline OTP input emptied via `nextOtpAfterError` because the server may have counted the code as used, and the error
  shown as a toast); returning `false` = the page blocked it itself, and it also stays put; anything else is success and
  the dialog closes itself. `ActionDialog`, `SectionForm`, and `FormDialog` share this convention and support
  `Cmd/Ctrl + Enter` to submit/confirm when enabled, disabling Cancel and switching/closing while submitting. Greying
  out while submitting and refusing to close during the
  request also belong to the container; the page passes no busy state. While parameters the action collects are not
  filled in yet, grey out the confirm button with `confirmDisabled`; when the parameters need data from an endpoint
  (such as dropdown options), pass the query results to `queries`, and confirming is blocked while they are pending or
  failed, as with `FormDialog`.
- **Pass the success message as `success`** (same name on `FormDialog` and `ActionDialog`; on a `RowAction` it is
  `confirm.success`); without it, nothing is sent. Give it only to actions whose effect the screen does not show; the
  test and the counterexamples are under "Success messages" above. Do not call `toast.success` in a page.
- For an action with more than one kind of result (actually executed / only submitted for approval), pass a function
  to `success`: `success={(r) => (r.submittedForReview ? t('…') : undefined)}`. Its argument is the confirm function's
  return value, and returning `undefined` sends nothing. When the confirm function is an inline arrow, annotate its
  parameter type (`(otp: string) => …`); otherwise `success`, which comes before it, cannot infer its argument type.
  `confirm.success` on a `RowAction` takes only fixed copy; for such actions, open an `ActionDialog` from `onSelect`.
- On a table row: give the `RowAction` `confirm: { title, description, needOtp, success, onConfirm }` (`ActionDialog`'s
  `confirmLabel` and `destructive` come from the `RowAction`'s `label` and `tone`; note `RowAction.confirm.onConfirm`
  has type `(otpCode: string) => Promise<void>`, so an action that may return `false` to stay open uses `onSelect` +
  `ActionDialog`). `RowActions` routes every `confirm` into a centered `ActionDialog` (whether exposed inline or inside
  the `⋯` menu).

## Detail drawers (`ResourceSheet`)

- **Single Identity Header (never repeat header fields in the body)**: `title` displays the record's primary name when
  loaded (falling back to `action.detail` while loading), `badges` renders status and flag `StatusBadge`/`Badge` pills
  inline beside the title, and `description` displays the secondary identifier (code, `@username`, or action summary).
  Keep header content out of `<dl>` or a redundant "Basic info" group so the drawer opens straight onto attributes,
  permissions, or payloads.
- **Operational `meta` strip**: reserve `meta` for log/event drawers (such as `PayloadSheet`) that surface operator, IP,
  and timestamp context directly under the header.
- **Desktop-first width tiers for high-density data**: pick `size` according to desktop information volume while
  falling back cleanly to full viewport width (`w-full`) below `640px`, with `px-5 sm:px-6` horizontal padding:
  - `default` (`512px` at `sm`, `576px` at `lg+`): flat attributes + a short related summary (`UserDetail`).
  - `wide` (`672px` at `sm`, `768px` at `lg`, `896px` at `xl+`): permission matrices, multi-section specs, or code/JSON
    payloads (`RoleDetail`, `PayloadSheet`).
  - `xl` (`672px` at `sm`, `896px` at `lg`, `1024px` at `xl`, `1152px` at `2xl+`): complex inspector views with large
    tables or multi-column attribute grids.
- **Above-the-fold priority and multi-column grids**: place fixed-size `DetailList` (`columns={1 | 2 | 3}`) attribute or
  boundary grids above variable-length lists (permissions, login logs, payloads) so key boundaries remain visible
  without scrolling. Use `DetailRow` inside `DetailList`: single-column lists render horizontal `label | value` rows,
  while `columns={2 | 3}` automatically stacks compact `label / value` cells (pass `span="full"` for long allowlists,
  scopes, or multi-badge values). Compose section containers, headers, dividers, tags, and footers from shadcn
  primitives (`Card`, `Badge`, `Button`, `Separator`, `SheetFooter`) rather than hand-rolled borders or raw HTML
  buttons; use `TitledGroup` (with `extra` for counts or right-aligned `"View all ↗"` links), `StatusBadge` for state
  values, and `CopyButton` on code/payload headers.
- **Footer only when an action belongs here**: omit `footer` on pure inspection drawers (users close with `Esc`, outside
  click, or the top-right `×`). When a drawer transitions into an edit or state action, pass `SheetActionFooter` (from
  `@/components/containers`; accepts `{ onClose, onAction, actionLabel? }`, defaulting to `action.edit`) to render
  right-aligned `[Close]` outline + primary CTA buttons styled to match `DialogFooter` — clicking the CTA closes the
  drawer before invoking `onAction`.

## List page URL and pagination

- The list definition goes in the domain's API file: `export const xxxList = defineList({ queryKey, fields, fetch,
  getRowId })` (`web/src/lib/list.ts`). Each entry in `fields` picks `{ type: 'text' }`, `{ type: 'number' }`,
  `{ type: 'dateRange' }` (add `zone: 'business'` for the fixed kind) or `{ type: 'timeRange' }`; any other conversion
  is `{ type: 'custom', toParams }` (a pure function). The `queryKey` prefix matches the domain's invalidations. A list
  whose data changes slowly and whose request is heavy may add `staleTime` (milliseconds): within that time the same
  data is reused without a new request; without it, every use refetches in the background. Queries that are not lists
  set the same option in their own `queryOptions`.
- A list whose data depends on a value outside the URL, such as the brand chosen in your header switcher, adds
  `keyedBy: { get, subscribe }` (`ListKey` in `web/src/lib/list.ts`), defined once beside that value and shared by
  every list that depends on it. `get` returns the value as a string, synchronously (`''` while not known: the list
  waits); `subscribe` registers a listener called whenever it may change, covering every source it derives from. The
  value goes into the query key after the prefix and reaches `fetch` as its second argument. A new value is a new
  result set: the list goes back to page 1, clears checked rows and never shows the previous value's rows meanwhile.
- The key of a time filter is the prefix of the endpoint's field names: the key `created` sends `createdFromAt` /
  `createdToAt` (the following kind) or `createdFromDate` / `createdToDate` (the fixed kind), and the field of the
  same name in `FilterBar` uses the same `type` and `zone`. How time is passed:
  `docs/adr/admin-0003-three-meanings-of-time-and-how-to-pass-them.md`.
- The route spreads `...xxxList.route` (URL declaration plus prefetching page 1); the page does
  `const list = useList(xxxList, Route)` (`web/src/hooks/use-list.ts`), then
  `<FilterBar fields={...} {...list.filterBar} />` and `<DataTable ... {...list.table} />`. Filter field keys can only
  be keys the list definition has, so a typo fails to compile; when the field list is first stored in a variable (for
  example with `useMemo`), annotate it as `FilterFieldsOf<typeof xxxList>`, or it escapes this check.
- After adding or deleting a route file under `web/src/routes/`, run `make routes` first (done automatically while
  `pnpm dev` runs) to regenerate `routeTree.gen.ts`, then `pnpm lint`; otherwise tsc reports the new path as unknown,
  which looks like a typo in the path.
- Dropdown filters do not include an "All" option; `FilterBar` adds it. A field that must not have "All" sets
  `hideAllOption: true` (which also omits the active chip's `×` clear button because clearing returns to "All"). Custom
  fields may supply `formatValue(value)` so active chips render human-readable values. `FilterBar` handles `Enter`
  inside text/number filter inputs as a form submit (applying the filter immediately without triggering unrelated select
  buttons).
- A filter whose options keep growing with the business uses `type: 'searchSelect'`: export a data source from the
  domain's API file (`queryKey`, batch size `pageSize`, `load`; example: `userOptionsSource` in `lib/users.ts`) and
  spread it into the field. Keyword search, loading the next batch when scrolled to the bottom, showing the selected
  item's name after a refresh, and resetting with the query are all handled by the filter bar, through the same
  `SearchSelect` forms use (with "All" as its empty item).
- A control the built-in fields cannot express uses `type: 'custom'` and renders its own control in
  `render({ value, onChange, label })`: `value` is the value this field is editing; call `onChange` on change, and
  query, reset and refill work as usual. Follow the built-in dropdowns for the label: put `label` inside the control.
- A link to a related list goes in the `href` of a `RowAction`, generated with
  `useRouter().buildLocation({ to: '/target/path', search: { key: value } }).href`, never assembled by hand.
- Dialogs and drawers open and close with `useState`: `editing` holds an id or `'new'`, `viewing` holds an id.
