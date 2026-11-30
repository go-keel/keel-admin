//go:build integration

package data

import (
	"context"
	"slices"
	"testing"

	"gorm.io/gorm"

	coredata "github.com/go-keel/keel-admin/internal/core/data"
)

// A department's subtree is itself and every department whose ancestors path contains it, matched as a whole path
// segment on every dialect: 12, 20, 120 and 200 share digits with 2 ("0,1,12,", "0,1,20,") but are outside its
// subtree. SubtreeDeptIDs (data scope) and ManageDeptIDs (a role managing department 2) must expand the same tree.
func TestDeptSubtree(t *testing.T) {
	forEachDB(t, func(t *testing.T, db *gorm.DB) {
		seed := []string{
			`INSERT INTO sys_dept (id,parent_id,ancestors,name) VALUES
				(1,0,'0,','Root'),(2,1,'0,1,','D2'),(3,2,'0,1,2,','D3'),
				(12,1,'0,1,','D12'),(120,12,'0,1,12,','D120'),(20,1,'0,1,','D20'),(200,20,'0,1,20,','D200')`,
			`INSERT INTO sys_role (id,code,name) VALUES (9,'r9','R9')`,
			`INSERT INTO sys_role_manage_dept (role_id,dept_id) VALUES (9,2)`,
		}
		for _, s := range seed {
			if err := db.Exec(s).Error; err != nil {
				t.Fatalf("seed: %v", err)
			}
		}
		data := &coredata.Data{DB: db}
		ctx := context.Background()
		want := []int64{2, 3}

		got, err := NewScopeRepo(data).SubtreeDeptIDs(ctx, 2)
		if err != nil {
			t.Fatalf("SubtreeDeptIDs: %v", err)
		}
		if slices.Sort(got); !slices.Equal(got, want) {
			t.Errorf("SubtreeDeptIDs(2) = %v, want %v", got, want)
		}

		got, err = NewARBACRepo(data).ManageDeptIDs(ctx, []int64{9})
		if err != nil {
			t.Fatalf("ManageDeptIDs: %v", err)
		}
		if slices.Sort(got); !slices.Equal(got, want) {
			t.Errorf("ManageDeptIDs(role managing 2) = %v, want %v", got, want)
		}
	})
}
