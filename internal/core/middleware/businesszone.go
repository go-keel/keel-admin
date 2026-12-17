package middleware

import (
	"context"
	"net/http"
	"time"

	"github.com/go-kratos/kratos/v3/middleware"
	"github.com/go-kratos/kratos/v3/transport"

	"github.com/go-keel/keel-admin/internal/core/timefmt"
	"github.com/go-keel/keel/mw"
)

// BusinessZone puts the request's business time zone into ctx (timefmt.BusinessZone): the zone named by the
// X-Business-Time-Zone header when the Go runtime knows it, else def, the configured sys.business_time_zone. An
// unknown name falls back silently: it only shifts where a day starts, as a stale tab would.
func BusinessZone(def *time.Location) mw.Middleware {
	return func(next middleware.Handler) middleware.Handler {
		return func(ctx context.Context, req any) (any, error) {
			var name string
			if tr, ok := transport.FromServerContext(ctx); ok {
				name = tr.RequestHeader().Get(timefmt.BusinessZoneHeader)
			}
			return next(timefmt.WithBusinessZone(ctx, requestZone(name, def)), req)
		}
	}
}

// BusinessZoneHTTP does what BusinessZone does for a raw route, which skips the chain: the kernel applies it inside
// RequirePrincipal, so a download converts business days as a contract endpoint does.
func BusinessZoneHTTP(def *time.Location) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			loc := requestZone(r.Header.Get(timefmt.BusinessZoneHeader), def)
			next.ServeHTTP(w, r.WithContext(timefmt.WithBusinessZone(r.Context(), loc)))
		})
	}
}

func requestZone(name string, def *time.Location) *time.Location {
	if named := timefmt.LoadBusinessZone(name); named != nil {
		return named
	}
	return def
}
