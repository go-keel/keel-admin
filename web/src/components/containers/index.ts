/**
 * The containers (full rules: docs/admin/forms.md, "Container roles"):
 *
 * - Dialog: a form to submit (create, edit) uses FormDialog; independent topics side by side (the profile) use
 *   SectionDialog with a SectionForm per form; confirming one action uses ActionDialog by default.
 * - Popover (ConfirmPopover): a button shown directly on the page may also confirm its action in a popover anchored to
 *   the button; the page decides. An action inside a "⋯" menu can only use a dialog.
 * - Drawer (ResourceSheet): viewing one row's information; the page decides whether it holds buttons.
 *
 * The containers own only the rules of the shell (whether a click outside closes it, whether edits need confirming
 * before closing, how busy and failed states look); the page writes the fields inside the shadcn way.
 */
export { ActionDialog, ConfirmPopover } from './confirm';
export { FormDialog } from './form-dialog';
export { KeepLastOpen } from './keep-last-open';
export { ResourceSheet } from './resource-sheet';
export { SectionDialog, SectionForm } from './section-dialog';
export type { DialogSection } from './shared';
