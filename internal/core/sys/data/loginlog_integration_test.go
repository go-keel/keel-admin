//go:build integration

package data

import (
	"context"
	"slices"
	"testing"
	"time"

	"gorm.io/gorm"

	coredata "github.com/go-keel/keel-admin/internal/core/data"
	"github.com/go-keel/keel-admin/internal/core/sys/biz"
)

func loginIDs(t *testing.T, db *gorm.DB, f biz.LoginFilter) []int64 {
	t.Helper()
	recs, total, err := NewLoginLogger(&coredata.Data{DB: db}).List(context.Background(), f, 0, 50)
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	ids := []int64{}
	for _, r := range recs {
		ids = append(ids, r.ID)
	}
	slices.Sort(ids)
	if total != int64(len(ids)) {
		t.Fatalf("total = %d, rows = %d", total, len(ids))
	}
	return ids
}

// LIKE wildcards in the username match literally on every dialect: "u_" finds u_a, not uxa, and "%" finds nobody.
func TestLoginLogListUsernameIsLiteral(t *testing.T) {
	forEachDB(t, func(t *testing.T, db *gorm.DB) {
		if err := db.Exec(`INSERT INTO sys_login_log (id,username,status) VALUES (1,'u_a',1),(2,'uxa',1)`).Error; err != nil {
			t.Fatalf("seed: %v", err)
		}
		if got := loginIDs(t, db, biz.LoginFilter{Username: "u_"}); !slices.Equal(got, []int64{1}) {
			t.Errorf("username u_ => %v, want [1]", got)
		}
		if got := loginIDs(t, db, biz.LoginFilter{Username: "%"}); !slices.Equal(got, []int64{}) {
			t.Errorf("username %% => %v, want []", got)
		}
	})
}

// The time range is half-open [Start, End): a record exactly at Start is included, one exactly at End is not
// (ADR admin-0003).
func TestLoginLogListTimeRangeHalfOpen(t *testing.T) {
	forEachDB(t, func(t *testing.T, db *gorm.DB) {
		start := time.Date(2026, 9, 1, 16, 0, 0, 0, time.UTC)
		end := start.Add(time.Hour)
		if err := db.Exec(`INSERT INTO sys_login_log (id,username,status,created_at) VALUES (1,'a',1,?),(2,'b',1,?)`, start, end).Error; err != nil {
			t.Fatalf("seed: %v", err)
		}
		if got := loginIDs(t, db, biz.LoginFilter{Start: start, End: end}); !slices.Equal(got, []int64{1}) {
			t.Fatalf("[start, end) = %v, want [1]", got)
		}
	})
}
