//go:build integration

package data

import (
	"context"
	"errors"
	"slices"
	"testing"
	"time"

	"gorm.io/gorm"

	coredata "github.com/go-keel/keel-admin/internal/core/data"
	"github.com/go-keel/keel-admin/internal/core/sys/biz"
)

// seedAudit inserts the operators and audit rows the audit list filters are asserted on.
func seedAudit(t *testing.T, db *gorm.DB) {
	t.Helper()
	stmts := []string{
		`INSERT INTO sys_user (id,username,password,nickname,dept_id) VALUES (1,'alice','x','Alice',1),(2,'bob','x','Bobby',1)`,
		// 3 is soft-deleted: the UI falls back to showing its ID in the operator column, and the keyword must not find it.
		`INSERT INTO sys_user (id,username,password,nickname,dept_id,deleted_at) VALUES (3,'zoe','x','Zoe',1,CURRENT_TIMESTAMP)`,
		// 4 and 5 differ only where 4 has an underscore: a keyword "u_" must match 4 alone.
		`INSERT INTO sys_user (id,username,password,nickname,dept_id) VALUES (4,'u_a','x','',1),(5,'uxa','x','',1)`,
		`INSERT INTO sys_audit_log (id,operator_id,action,target_type,target_id) VALUES
			(1,1,'user.update','user','1'),(2,2,'user.update','user','1'),(3,2,'role.update','role','1'),(4,3,'user.update','user','1'),
			(5,4,'user.update','user','1'),(6,5,'user.update','user','1')`,
	}
	for _, s := range stmts {
		if err := db.Exec(s).Error; err != nil {
			t.Fatalf("setup: %v", err)
		}
	}
}

func auditIDs(t *testing.T, repo biz.AuditRepo, f biz.AuditFilter) []int64 {
	t.Helper()
	logs, total, err := repo.List(context.Background(), f, 0, 50)
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	ids := make([]int64, 0, len(logs))
	for _, l := range logs {
		ids = append(ids, l.ID)
	}
	slices.Sort(ids)
	if total != int64(len(ids)) {
		t.Fatalf("total = %d, rows = %d", total, len(ids))
	}
	return ids
}

func TestAuditListOperatorKeyword(t *testing.T) {
	cases := []struct {
		name string
		f    biz.AuditFilter
		want []int64
	}{
		{"matches username", biz.AuditFilter{OperatorKeyword: "ali"}, []int64{1}},
		{"matches nickname", biz.AuditFilter{OperatorKeyword: "bby"}, []int64{2, 3}},
		// Matching nobody means no results; it must not degrade into "no filter" and return every record.
		{"matches nobody", biz.AuditFilter{OperatorKeyword: "nobody"}, []int64{}},
		{"soft-deleted account does not match", biz.AuditFilter{OperatorKeyword: "zoe"}, []int64{}},
		// The keyword condition contains an OR (username or nickname) and must be wrapped whole in the subquery;
		// otherwise it collapses into "action AND a OR b" and the second half escapes the other filters.
		// LIKE wildcards in the keyword match literally on every dialect.
		{"underscore is literal", biz.AuditFilter{OperatorKeyword: "u_"}, []int64{5}},
		{"percent is literal", biz.AuditFilter{OperatorKeyword: "%"}, []int64{}},
		{"applies together with other filters", biz.AuditFilter{OperatorKeyword: "b", Action: "role.update"}, []int64{3}},
	}
	forEachDB(t, func(t *testing.T, db *gorm.DB) {
		seedAudit(t, db)
		repo := NewAuditRepo(&coredata.Data{DB: db})
		for _, c := range cases {
			t.Run(c.name, func(t *testing.T) {
				if got := auditIDs(t, repo, c.f); !slices.Equal(got, c.want) {
					t.Errorf("got %v, want %v", got, c.want)
				}
			})
		}
	})
}

// The list does not read the request body or the reason (the list does not show them, and the body is large text);
// the detail view gets every field by ID, with the operator name, and reports ErrAuditLogNotFound when missing.
func TestAuditListOmitsPayloadAndGetReturnsIt(t *testing.T) {
	forEachDB(t, testAuditListOmitsPayloadAndGetReturnsIt)
}

func testAuditListOmitsPayloadAndGetReturnsIt(t *testing.T, db *gorm.DB) {
	seedAudit(t, db)
	if err := db.Exec(`UPDATE sys_audit_log SET request_payload = '{"name":"x"}', reason = 'fix' WHERE id = 1`).Error; err != nil {
		t.Fatalf("seed: %v", err)
	}
	repo := NewAuditRepo(&coredata.Data{DB: db})
	ctx := context.Background()

	logs, _, err := repo.List(ctx, biz.AuditFilter{}, 0, 50)
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	for _, l := range logs {
		if l.RequestPayload != "" || l.Reason != "" {
			t.Fatalf("list row %d carries payload/reason: %+v", l.ID, l)
		}
	}

	got, err := repo.Get(ctx, 1)
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	if got.RequestPayload != `{"name":"x"}` || got.Reason != "fix" || got.OperatorName != "alice" {
		t.Fatalf("Get(1) = %+v", got)
	}
	if _, err := repo.Get(ctx, 999); !errors.Is(err, biz.ErrAuditLogNotFound) {
		t.Fatalf("Get(999) err = %v, want ErrAuditLogNotFound", err)
	}
}

// The time range is half-open [Start, End): a record exactly at Start is included, one exactly at End is not
// (ADR admin-0003).
func TestAuditListTimeRangeHalfOpen(t *testing.T) {
	forEachDB(t, func(t *testing.T, db *gorm.DB) {
		seedAudit(t, db)
		start := time.Date(2026, 9, 1, 16, 0, 0, 0, time.UTC)
		end := start.Add(time.Hour)
		for id, at := range map[int64]time.Time{1: start, 2: end} {
			if err := db.Exec("UPDATE sys_audit_log SET created_at = ? WHERE id = ?", at, id).Error; err != nil {
				t.Fatalf("seed created_at: %v", err)
			}
		}
		repo := NewAuditRepo(&coredata.Data{DB: db})
		if got := auditIDs(t, repo, biz.AuditFilter{Start: start, End: end}); !slices.Equal(got, []int64{1}) {
			t.Fatalf("[start, end) = %v, want [1]", got)
		}
	})
}
