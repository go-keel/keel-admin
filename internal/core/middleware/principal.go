package middleware

import (
	"context"
	stderrors "errors"
	"log/slog"
	"net/http"
	"strconv"
	"strings"

	"github.com/go-kratos/kratos/v3/errors"
	"github.com/go-kratos/kratos/v3/middleware"
	"github.com/go-kratos/kratos/v3/transport"
	khttp "github.com/go-kratos/kratos/v3/transport/http"

	"github.com/go-keel/keel-admin/internal/core/perm"
	"github.com/go-keel/keel-admin/internal/core/sys/biz"
	kauth "github.com/go-keel/keel/middleware/auth"
	"github.com/go-keel/keel/mw"
)

// PreviewHeader carries the role IDs (CSV) that root is previewing. It takes effect only when the resolved principal
// is root: it only reduces permissions, never raises them, and a non-root request with this header is ignored.
const PreviewHeader = "X-Preview-Roles"

// PrincipalResolver loads the full principal (roles → effective perms) for a
// user, rejecting stale sessions whose token ver claim no longer matches the
// persisted token_version. Implemented by the biz layer.
type PrincipalResolver interface {
	ResolveWithVersion(ctx context.Context, userID int64, ver int) (*perm.Principal, error)
	// RolePerms resolves role IDs into the effective permission set; unknown
	// IDs contribute nothing.
	RolePerms(ctx context.Context, roleIDs []int64) (perm.Set, error)
}

// Principal reads JWT claims already verified by Keel's auth middleware
// (mw.SlotAuth) and resolves the caller into a perm.Principal in ctx.
// Login-state (token validity) is enforced upstream by Keel auth — here we
// also enforce token_version freshness (session invalidation on password
// change/reset, disable, or kick) before translating claims into a principal.
func Principal(resolver PrincipalResolver) mw.Middleware {
	return func(next middleware.Handler) middleware.Handler {
		return func(ctx context.Context, req any) (any, error) {
			var hdr string
			if tr, ok := transport.FromServerContext(ctx); ok {
				hdr = tr.RequestHeader().Get(PreviewHeader)
			}
			p, err := resolve(ctx, resolver, hdr)
			switch {
			case err != nil:
				// No principal, but leave the answer for it: an anonymous operation (Login with a stale cookie) must
				// still run, and for the rest Authz returns this answer instead of a bare "login required".
				return next(context.WithValue(ctx, sessionFailureKey{}, err), req)
			case p == nil:
				return next(ctx, req) // anonymous (e.g. Login); Authz decides
			default:
				return next(perm.NewContext(ctx, p), req)
			}
		}
	}
}

// RequirePrincipal wraps a raw route (an http.Handler that skips most of the chain) so its handler gets the principal
// the way a contract endpoint does, with perm.Current, resolved by Principal's rule. A request with no principal is
// answered as the chain answers a bound operation, with the same structured errors: no token is 401 UNAUTHENTICATED, an
// ended session 401 SESSION_EXPIRED, a server fault 500, and a bind-scope token 403 (Authz confines it to the binding
// operations). Mount it inside sc.RequireLogin().
func RequirePrincipal(resolver PrincipalResolver) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ctx := r.Context()
			if claims, ok := kauth.FromContext(ctx); ok && claims["scope"] == biz.BindScope {
				khttp.DefaultErrorEncoder(w, r, localized(ctx, ErrForbidden, "ErrForbidden"))
				return
			}
			p, err := resolve(ctx, resolver, r.Header.Get(PreviewHeader))
			if err == nil && p == nil {
				err = noPrincipal(ctx)
			}
			if err != nil {
				khttp.DefaultErrorEncoder(w, r, err)
				return
			}
			next.ServeHTTP(w, r.WithContext(perm.NewContext(ctx, p)))
		})
	}
}

// resolve turns the verified claims in ctx into a principal. None, or a sub that is not a user ID, is anonymous (nil,
// nil); a verified token that resolves to no principal returns the answer for it (sessionFailure). previewHdr is the
// PreviewHeader value, honored only for root.
func resolve(ctx context.Context, resolver PrincipalResolver, previewHdr string) (*perm.Principal, error) {
	claims, ok := kauth.FromContext(ctx)
	if !ok {
		return nil, nil
	}
	sub, _ := claims["sub"].(string)
	id, err := strconv.ParseInt(sub, 10, 64)
	if err != nil || id == 0 {
		return nil, nil
	}
	ver, _ := claims["ver"].(float64)
	p, err := resolver.ResolveWithVersion(ctx, id, int(ver))
	if err != nil {
		return nil, sessionFailure(ctx, err)
	}
	if p.IsRoot {
		p = preview(ctx, resolver, p, previewHdr)
	}
	return p, nil
}

var (
	// ErrSessionEnded: the token is valid, but the account ended its sessions on purpose (token_version bumped by a
	// password change or reset, an authenticator reset, a kick), was disabled or no longer exists. Not UNAUTHENTICATED: the frontend
	// tells the user their session was ended, which "login required" (also a first visit) cannot. Disabled gets the
	// same answer, so a stale cookie learns nothing about the account's state.
	ErrSessionEnded = errors.Unauthorized("SESSION_EXPIRED", "session expired")
	// ErrPrincipalUnavailable: resolving the principal failed on the server (the database). Answering "login required"
	// would send every signed-in user to the login page over a passing fault; it is a server fault, failing closed.
	ErrPrincipalUnavailable = errors.InternalServer("UNEXPECTED_ERROR", "principal unavailable")
)

// sessionFailureKey holds the answer for a verified token that resolved to no principal (see sessionFailure).
type sessionFailureKey struct{}

// sessionFailure turns why a verified token gave no principal into the answer for an operation that needs one. Only
// the resolver's caller knows the cause, so the cause is classified here and Authz just returns the result.
func sessionFailure(ctx context.Context, err error) *errors.Error {
	switch {
	case stderrors.Is(err, biz.ErrSessionExpired), stderrors.Is(err, biz.ErrUserDisabled),
		stderrors.Is(err, biz.ErrUserNotFound):
		return localized(ctx, ErrSessionEnded, "ErrSessionExpired")
	default:
		slog.ErrorContext(ctx, "resolve principal failed", "error", err)
		return localized(ctx, ErrPrincipalUnavailable, "ErrUnexpectedError")
	}
}

// preview turns root into an ordinary principal holding only the roles listed in the header (reduced-permission
// preview). UserID/DeptID stay root's own: it simulates "only these roles", not another user, so audit attribution
// and the "own dept" of data scope are computed for root. If resolution fails, root stays as is: role codes are
// cached and failures are rare, the subject is root anyway, and the worst case is one request not reduced.
func preview(ctx context.Context, resolver PrincipalResolver, p *perm.Principal, hdr string) *perm.Principal {
	if hdr == "" {
		return p
	}
	var ids []int64
	for _, s := range strings.Split(hdr, ",") {
		if id, err := strconv.ParseInt(strings.TrimSpace(s), 10, 64); err == nil && id > 0 {
			ids = append(ids, id)
		}
	}
	if len(ids) == 0 {
		return p
	}
	perms, err := resolver.RolePerms(ctx, ids)
	if err != nil {
		return p
	}
	return &perm.Principal{UserID: p.UserID, DeptID: p.DeptID, RoleIDs: ids, Perms: perms}
}
