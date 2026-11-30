//go:build integration

package data

import (
	"context"
	"testing"

	"gorm.io/gorm"

	coredata "github.com/go-keel/keel-admin/internal/core/data"
	"github.com/go-keel/keel-admin/internal/core/sys/biz"
	"github.com/go-keel/keel-admin/internal/testdb"
)

// The schema script inserts the root department with an explicit id 1; on PostgreSQL that does not move the identity
// sequence, so the script moves it with setval. Creating a department on a database just built from the script must
// get an id after the seed instead of colliding on the primary key. This test keeps the seed, so it opens the
// database with testdb.ForEachDB directly instead of forEachDB, which deletes it.
func TestSchemaSeedAdvancesDeptSequence(t *testing.T) {
	testdb.ForEachDB(t, []string{"admin"}, func(t *testing.T, db *gorm.DB) {
		d := &biz.Dept{ParentID: 1, Ancestors: "0,1,", Name: "First", Status: 1}
		if err := NewDeptRepo(&coredata.Data{DB: db}).Create(context.Background(), d); err != nil {
			t.Fatalf("Create on a freshly built database: %v", err)
		}
		if d.ID <= 1 {
			t.Fatalf("new department id = %d, want > 1 (after the root seed)", d.ID)
		}
	})
}
