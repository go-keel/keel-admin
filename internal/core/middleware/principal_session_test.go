package middleware

import (
	"context"
	stderrors "errors"
	"fmt"
	"testing"

	"github.com/go-kratos/kratos/v3/errors"
	"github.com/go-kratos/kratos/v3/transport"
	jwtv5 "github.com/golang-jwt/jwt/v5"

	"github.com/go-keel/keel-admin/internal/core/perm"
	"github.com/go-keel/keel-admin/internal/core/sys/biz"
	kauth "github.com/go-keel/keel/middleware/auth"
)

const loginOnlyOp = "/api.keel_admin.v1.AuthService/GetMyAccount"

// An operation that needs a principal is answered, through the real Principal → Authz chain, by why there is none:
// no token is "login required"; a session ended on purpose, or an account disabled or gone, is SESSION_EXPIRED so
// the frontend can say so; a server fault is a 500 rather than sending every signed-in user to the login page.
func TestNoPrincipalAnswersByCause(t *testing.T) {
	perm.ResetForTest()
	t.Cleanup(perm.ResetForTest)
	perm.MustRegisterKernel(nil, perm.Bindings{loginOnlyOp: {}}, nil)
	if err := perm.Seal(nil); err != nil {
		t.Fatalf("seal: %v", err)
	}

	cases := []struct {
		name       string
		noToken    bool
		resolveErr error
		code       int32
		reason     string
	}{
		{name: "no token", noToken: true, code: 401, reason: "UNAUTHENTICATED"},
		{name: "token version bumped", resolveErr: biz.ErrSessionExpired, code: 401, reason: "SESSION_EXPIRED"},
		{name: "account disabled", resolveErr: biz.ErrUserDisabled, code: 401, reason: "SESSION_EXPIRED"},
		{name: "account gone", resolveErr: fmt.Errorf("find: %w", biz.ErrUserNotFound), code: 401, reason: "SESSION_EXPIRED"},
		{name: "database down", resolveErr: stderrors.New("connection refused"), code: 500, reason: "UNEXPECTED_ERROR"},
		{name: "resolved", code: 0},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			ctx := transport.NewServerContext(context.Background(), &fakeTransport{op: loginOnlyOp, header: mapHeader{}})
			if !c.noToken {
				ctx = kauth.NewContext(ctx, jwtv5.MapClaims{"sub": "1", "ver": float64(0)})
			}
			r := &fakeResolver{principal: &perm.Principal{UserID: 1}, resolveErr: c.resolveErr}
			called := false
			next := func(context.Context, any) (any, error) { called = true; return nil, nil }

			_, err := Principal(r)(Authz(&fakeStepUp{})(next))(ctx, nil)
			if c.code == 0 {
				if err != nil || !called {
					t.Fatalf("resolved principal: err %v, handler called %v; want it to run", err, called)
				}
				return
			}
			e := errors.FromError(err)
			if called || e.Code != c.code || e.Reason != c.reason {
				t.Errorf("got %d %s (handler called %v), want %d %s", e.Code, e.Reason, called, c.code, c.reason)
			}
		})
	}
}
