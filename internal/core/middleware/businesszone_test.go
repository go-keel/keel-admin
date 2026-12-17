package middleware

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/go-kratos/kratos/v3/transport"

	"github.com/go-keel/keel-admin/internal/core/timefmt"
)

func TestBusinessZone_RequestZoneElseDefault(t *testing.T) {
	def, err := time.LoadLocation("Asia/Shanghai")
	if err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		name, header, want string
	}{
		{"no header: the configured default", "", "Asia/Shanghai"},
		{"a known zone: the tab's context", "Asia/Bangkok", "Asia/Bangkok"},
		{"an unknown name: the default", "Nowhere/Nothing", "Asia/Shanghai"},
		{"the server machine's zone is never meant: the default", "Local", "Asia/Shanghai"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			h := mapHeader{}
			if c.header != "" {
				h[timefmt.BusinessZoneHeader] = c.header
			}
			ctx := transport.NewServerContext(context.Background(), &fakeTransport{header: h})
			var got *time.Location
			_, err := BusinessZone(def)(func(ctx context.Context, _ any) (any, error) {
				got = timefmt.BusinessZone(ctx)
				return nil, nil
			})(ctx, nil)
			if err != nil {
				t.Fatalf("middleware: %v", err)
			}
			if got.String() != c.want {
				t.Fatalf("zone = %s, want %s", got, c.want)
			}
		})
	}
}

func TestBusinessZoneHTTP_RawRouteGetsTheSameZone(t *testing.T) {
	def := time.UTC
	var got *time.Location
	h := BusinessZoneHTTP(def)(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		got = timefmt.BusinessZone(r.Context())
	}))
	r := httptest.NewRequest(http.MethodGet, "/v1/report/download", nil)
	r.Header.Set(timefmt.BusinessZoneHeader, "Asia/Bangkok")
	h.ServeHTTP(httptest.NewRecorder(), r)
	if got.String() != "Asia/Bangkok" {
		t.Fatalf("zone = %s, want Asia/Bangkok", got)
	}
}
