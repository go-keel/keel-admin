//go:build integration

package data

import (
	"context"
	"fmt"
	"slices"
	"sync"
	"testing"

	"gorm.io/gorm"

	coredata "github.com/go-keel/keel-admin/internal/core/data"
	"github.com/go-keel/keel-admin/internal/core/sys/biz"
)

// Favorites added at the same time from several browsers all survive on every dialect: UpdateSettings reads and
// writes under the row lock, so no add overwrites another with a stale list.
func TestUpdateSettingsConcurrentAddsAllKept(t *testing.T) {
	forEachDB(t, func(t *testing.T, db *gorm.DB) {
		if err := db.Exec(`INSERT INTO sys_user (id,username,password,nickname,dept_id) VALUES (1,'alice','x','Alice',1)`).Error; err != nil {
			t.Fatalf("seed: %v", err)
		}
		repo := NewUserAdminRepo(&coredata.Data{DB: db})
		ctx := context.Background()

		const n = 20
		want := make([]string, 0, n)
		start := make(chan struct{})
		var wg sync.WaitGroup
		errs := make([]error, n)
		for i := range n {
			path := fmt.Sprintf("/p%02d", i)
			want = append(want, path)
			wg.Go(func() {
				<-start
				_, errs[i] = repo.UpdateSettings(ctx, 1, func(s *biz.UserSettings) error {
					s.FavoriteMenus = append(s.FavoriteMenus, path)
					return nil
				})
			})
		}
		close(start)
		wg.Wait()
		for i, err := range errs {
			if err != nil {
				t.Fatalf("add %d: %v", i, err)
			}
		}

		got, err := repo.UpdateSettings(ctx, 1, func(*biz.UserSettings) error { return nil })
		if err != nil {
			t.Fatalf("read back: %v", err)
		}
		if slices.Sort(got.FavoriteMenus); !slices.Equal(got.FavoriteMenus, want) {
			t.Fatalf("favorites = %v, want all %d of %v", got.FavoriteMenus, n, want)
		}
	})
}
