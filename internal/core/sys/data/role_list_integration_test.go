//go:build integration

package data

import (
	"context"
	"slices"
	"testing"

	"gorm.io/gorm"

	coredata "github.com/go-keel/keel-admin/internal/core/data"
	"github.com/go-keel/keel-admin/internal/core/sys/biz"
)

// LIKE wildcards in the keyword match literally on every dialect, on the code and on the name.
func TestRoleListKeywordIsLiteral(t *testing.T) {
	forEachDB(t, func(t *testing.T, db *gorm.DB) {
		if err := db.Exec(`INSERT INTO sys_role (id,code,name) VALUES (1,'u_a','R1'),(2,'uxa','R2'),(3,'r3','n_b'),(4,'r4','nxb')`).Error; err != nil {
			t.Fatalf("seed: %v", err)
		}
		repo := NewRoleRepo(&coredata.Data{DB: db})
		cases := []struct {
			keyword string
			want    []int64
		}{
			{"u_", []int64{1}},
			{"n_", []int64{3}},
			{"%", []int64{}},
		}
		for _, c := range cases {
			rows, total, err := repo.List(context.Background(), biz.RoleFilter{Keyword: c.keyword}, 0, 50)
			if err != nil {
				t.Fatalf("List(%q): %v", c.keyword, err)
			}
			got := []int64{}
			for _, r := range rows {
				got = append(got, r.ID)
			}
			if !slices.Equal(got, c.want) || total != int64(len(c.want)) {
				t.Errorf("keyword %q => %v (total %d), want %v", c.keyword, got, total, c.want)
			}
		}
	})
}
