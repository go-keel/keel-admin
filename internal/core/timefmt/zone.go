package timefmt

import (
	"context"
	"sync"
	"time"
)

// BusinessZoneHeader carries the business time zone of the browser tab that sent the request: the one its context maps
// to (web/src/lib/context.ts). The frontend sends it only when that differs from the configured default.
const BusinessZoneHeader = "X-Business-Time-Zone"

type zoneKey struct{}

// WithBusinessZone returns ctx carrying loc as the request's business time zone. The kernel's middleware calls it for
// every request; tests of a handler call it to choose the zone.
func WithBusinessZone(ctx context.Context, loc *time.Location) context.Context {
	return context.WithValue(ctx, zoneKey{}, loc)
}

// BusinessZone is the request's business time zone: the one the request named, else the configured default
// (sys.business_time_zone). Use it in handlers to convert business days (ParseDateRange) and to tell "today". Outside
// a request (a task, a cron job) there is none: use the default the kernel exposes, kernel.BusinessZone.
//
// Trusting the browser here is safe: the zone only decides where a day starts, never what the caller may read.
func BusinessZone(ctx context.Context) *time.Location {
	if loc, ok := ctx.Value(zoneKey{}).(*time.Location); ok {
		return loc
	}
	return time.UTC // no request: a caller error, but never a panic in a handler test
}

var zones sync.Map // name → *time.Location; only names that loaded, so the map stays as small as the zones in use

// LoadBusinessZone resolves a zone a request named, or nil when it is empty, "Local" (the server machine's zone, never
// meant by a browser) or not a zone the Go runtime knows; the caller then uses the default.
func LoadBusinessZone(name string) *time.Location {
	if name == "" || name == "Local" {
		return nil
	}
	if loc, ok := zones.Load(name); ok {
		return loc.(*time.Location)
	}
	loc, err := time.LoadLocation(name)
	if err != nil {
		return nil
	}
	zones.Store(name, loc)
	return loc
}
