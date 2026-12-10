/**
 * The containers (full rules: docs/admin/forms.md, "Container roles"):
 *
 * - Dialog: a form to submit (create, edit) uses FormDialog; independent topics side by side (the profile) use
 *   SectionDialog with a SectionForm per form; confirming one action uses ActionDialog uniformly across the site.
 * - Drawer (ResourceSheet): viewing one row's information; pages needing actions use SheetActionFooter.
 *
 * The containers own only the rules of the shell (whether a click outside closes it, whether edits need confirming
 * before closing, how busy and failed states look); the page writes the fields inside the shadcn way.
 */
export { ActionDialog } from './confirm';
export { FormDialog } from './form-dialog';
export { KeepLastOpen } from './keep-last-open';
export { ResourceSheet, SheetActionFooter } from './resource-sheet';
export { SectionDialog, SectionForm } from './section-dialog';
export type { DialogSection } from './shared';
