<!-- Shared file: carried verbatim; never localized outside its source repository.
     Checked by scripts/check-cross-repo-sync.sh; see docs/upgrading-protocol.md. -->

# Errors: reason ranges, registration and the frontend

Read this before adding a domain error or a reason, handling an error in the frontend, or
changing code that fails with a `keel-admin/<id>` error, together with `docs/guides/errors.md`.

The guide covers the error propagation chain, how each layer wraps and logs, and sentinel mappings; this page covers
only what an admin built on keel-admin adds. `<pkg>` is the proto package directory under `admin_api/`.

## Adding a domain error: four places

1. Add the reason in the business package's `admin_api/<pkg>/v1/error_reason.proto`, never in the kernel's
   `admin_api/keel_admin/v1/error_reason.proto` (kernel, taken from upstream whole). **A business reason's name must not
   reuse a kernel reason's**: callers and the frontend's generated reason type see only the name. → `make proto`.
2. Add the sentinel in `internal/biz/errors.go`.
3. Add the mapping in the module's errors function in `internal/service/errors.go`, the one its `server.Module`
   sets as `Errors`. The business area **appends its mappings to the kernel's sentinel group** instead of building
   its own: `kernel.Middleware(chain, business)` starts from the kernel's mappings and calls each module's `Errors` on
   top. A module without `Errors` has its domain errors answered as 500s.
4. Add the messages to every `internal/i18n/app.<lang>.toml` this repository ships. The kernel does not check that business
   entries are fully translated, and missing ones fall back to English; a derived repo that wants a guarantee adds
   its own check. Write the entries by hand; this repository has no `i18n-extract` / `i18n-merge` targets. goi18n's
   extract writes every message it finds into one set of files, while the copy here is split by owner: kernel
   entries in `sys.*.toml` (replaced as a whole on upgrade) and business entries in `app.*.toml` (this repository's
   own). Permission and resource names are looked up by IDs built from their codes, which extract cannot see anyway.

**The frontend needs no registration for a new reason**: the default toast is right (see "The frontend has two
rules" below).

```go
// internal/service/errors.go (a fictional ErrArticleNotFound; the article module sets Errors: articleErrors)
func articleErrors(g *sentinel.Group) {
    g.OnMessage(biz.ErrArticleNotFound, &goi18n.Message{ID: "ErrArticleNotFound", Other: "Article not found."}, v1.ErrorArticleNotFound)
}
```

`OnMessage` is Keel's (`keel:docs/middleware.md#sentinel`), used the same way by the kernel and the business area: it
looks the message up in the current language, falls back to English, and hands it to the reason's constructor. Text
translated outside the sentinel uses `locale.Localize`, which falls back the same way.

## The reason is the contract, the HTTP status is derived

The response body is always Kratos's `{code, reason, message}`, with `message` already localized by
`Accept-Language` (`keel:docs/http.md#error-responses`). A 401 covers three situations with entirely different
meanings: the identity does not hold (go to the login page), the login flow is not finished (wrong captcha, OTP
needed: show it in place), and a step-up refusal (show the message: the code is collected before sending, see
`docs/admin/permission.md`, "step-up"). HTTP cannot express the difference, so **clients dispatch on the reason, not
the status**.

The status is still chosen by meaning: pick it per `docs/guides/errors.md` "HTTP status codes"; in this repository
401 is limited to identity not holding + login flow not finished + step-up. Changing a reason's status changes client
behaviour, so treat it as a breaking change.

## The frontend has two rules

In `web/src/lib/api.ts` (with session teardown and login navigation orchestrated in `web/src/lib/session.ts`): the three
session-invalid reasons (`UNAUTHORIZED` / `UNAUTHENTICATED` / `SESSION_EXPIRED`, all from the framework and the kernel
middleware; a business reason never joins this list) clear the login state and go to the login page, and
`SESSION_EXPIRED` also toasts its message on the way: the session was ended on purpose (password changed or reset,
authenticator reset, account disabled, kicked out), and the user should know it was not their mistake; the other two
also mean "never signed in", where that sentence would confuse; **every other non-2xx shows a toast**. There is
deliberately no third kind such as "left to the caller, no global message": once someone forgets to handle it, the
error is swallowed silently. Nothing dispatches on the status, and no reason gets a second copy of its message in
the frontend: the server's localized `message` is the one copy. A page's extra handling (opening the code dialog,
clearing a one-time credential, navigating) is **added on top of** the toast, never instead of it. Global toasts
render at `bottom-right` so they do not obscure header controls or the offline banner, and `/403` renders a
"Sign out and switch account" exit when not in permission preview mode.

## A failed fetch affects only its block

The two rules above decide whether a failure is announced or redirects; this section decides what the page looks
like after a failure: **a failed request makes only the block that uses that data show "failed to load" with a
retry; the rest of the page keeps showing and keeps working.** The trade-offs are in
`docs/adr/admin-0009-fetch-failure-affects-only-its-block.md`.

- **Pages fetch data only with `useQuery`, and kernel parts draw the failure**: a display block uses `DataRegion`
  (`web/src/components/data-region.tsx`, which hands out the data only inside its `children`); a table gets the query
  result through `DataTable`'s `query` (list pages get this from `useList`); a form dialog passes the detail and
  option queries to `FormDialog`'s `queries` (a confirmation dialog likewise to `ActionDialog`'s `queries`); a filter
  dropdown's options are given as `load` on the field.
- **The page frame does not touch data**: the page header, primary actions and filter bar are drawn outside the data
  block and show whether requests succeed or not.
- **Data that could not be fetched is never shown as empty**: `data?.items ?? []` passed straight into a list, form
  or dropdown turns a failure into "no data", which is not allowed.
- **When data is already on screen and a background refetch fails, keep showing the old data**, with only the
  request layer's toast.
- **Prefetching fires and forgets, never waits or throws**: in a `loader`, write
  `void queryClient.prefetchQuery(...)`.
- **Patterns that throw errors to the route are banned**: no `useSuspenseQuery` family and no `ensureQueryData` under
  `routes/`; Biome reports them (overrides in `web/biome.json`). The authenticated shell `routes/_app.tsx` is the
  exception.
- **The kernel's suspending reads only read data the shell prefetched and never evicts (`gcTime` infinite)**
  (`useProfile`): once the cache is evicted, the next read suspends the whole page. Other values the shell brings in
  are written into a module and read synchronously (the business time zone through `setBusinessTimeZone` /
  `useBusinessTimeZone`).
- **Only two whole-page failures remain**: frontend code throwing while rendering, and the authenticated shell
  failing to fetch the profile or the derived repo's available features (`web/src/features.ts`; for reasons other than
  an invalid session), which shows a full-screen "something went wrong" with a retry, because without them there is no
  menu and no permission or availability check. An invalid session still
  goes to the login page.

## Contract-layer validation messages

A request that fails the proto annotations returns reason `VALIDATOR` with the validation library's English text,
naming the field and the constraint, in every language (`keel:docs/middleware.md#validate`). It is for developers:
frontend forms validate against the same constraints first, so normal use never reaches this point, and a `VALIDATOR`
error means a form is missing a check. The frontend shows it like any other error; it gets no message-file entry.

## Kernel startup errors carry rule IDs

Errors the kernel returns at startup or registration (the permission registry, `sys.*` config, captcha wiring) are
built with `errs.Rules.New` / `errs.Rules.Wrap` from `internal/core/errs` and read `keel-admin/<id>: ...`. Each ID
has a section in `docs/admin/startup-errors.md`, which `internal/core/errs/errs_test.go` checks, so the explanation
and the fix are one lookup away. **Look the ID up there before changing code**: the section says which rule was broken
and how to fix it, and editing the kernel to silence the error breaks that rule for every derived repo. Errors reading
`keel/<id>` come from the framework and are documented in Keel.

## Anti-patterns

- ❌ Adding a business reason to the kernel's `error_reason.proto`, or naming one like a kernel reason.
- ❌ The business area importing the kernel's `core/sys/service` to reuse its translation helper.
- ❌ The frontend dispatching on the HTTP status, or keeping a second copy of a reason's message in the frontend.
- ❌ A page using `useSuspenseQuery`, or `ensureQueryData` in a `loader`: one failed request replaces the whole page
  with an error page.
- ❌ Drawing `useQuery(...).data?.items ?? []` without looking at the failure: data that could not be fetched shows
  as "no data".
- ❌ Changing kernel code to make a `keel-admin/<id>` startup error go away without reading its section first.
