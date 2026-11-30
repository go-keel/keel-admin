package main

import (
	"github.com/go-keel/keel"
	"github.com/go-keel/keel-admin/internal/conf"
	// The business area's packages (internal/biz|data|service) share names with core/sys, so they are imported with
	// aliases.
	nbiz "github.com/go-keel/keel-admin/internal/biz"
	ndata "github.com/go-keel/keel-admin/internal/data"
	"github.com/go-keel/keel-admin/internal/server"
	nsvc "github.com/go-keel/keel-admin/internal/service"
	"github.com/go-keel/keel/core/kconfig"
	"github.com/go-keel/keel/core/kdb"
	"github.com/go-keel/keel/core/kotel"
	"github.com/go-keel/keel/core/kredis"
	"github.com/go-keel/keel/mw"
)

// wireApp assembles dependencies by hand: constructed in dependency order, cleaned up in reverse (LIFO).
func wireApp(bootstrap *kconfig.Dynamic[conf.Bootstrap]) (*keel.App, func(), error) {
	var cleanups []func()
	cleanup := func() {
		for i := len(cleanups) - 1; i >= 0; i-- {
			cleanups[i]()
		}
	}

	config, err := kconfig.NewConfig()
	if err != nil {
		return nil, cleanup, err
	}

	otelCleanup, err := kotel.Setup(config)
	if err != nil {
		return nil, cleanup, err
	}
	cleanups = append(cleanups, otelCleanup)

	keel.SetupLogger(config)
	// Both databases are required, and a missing one fails right here: db = admin database (all sys_* tables),
	// bizDB = business database (the business area's own tables). default belongs to the derived repo's own code, and
	// the kernel, as a guest, takes a named instance; this and why there is no fallback: ADR admin-0002.
	// Data scope filtering (permdata.ApplyScope) builds WHERE only on the business tables' own owner columns, with no
	// cross-database JOIN, so two databases and one (both sources set to the same DSN) behave the same.
	db, dbCleanup, err := kdb.NewNamedDB(config, "admin")
	if err != nil {
		return nil, cleanup, err
	}
	cleanups = append(cleanups, dbCleanup)

	bizDB, bizCleanup, err := kdb.NewDB(config)
	if err != nil {
		return nil, cleanup, err
	}
	cleanups = append(cleanups, bizCleanup)

	redis, redisCleanup, err := kredis.NewRedis(config)
	if err != nil {
		return nil, cleanup, err
	}
	cleanups = append(cleanups, redisCleanup)

	// The kernel: the sys_* domain on the admin database, its services, captcha and the permission middleware's
	// dependencies. sys.* of app.yaml is read once here (restart after a change).
	kernel, kernelCleanup, err := server.NewKernel(config, bootstrap.Get().Sys, db, redis)
	cleanups = append(cleanups, kernelCleanup)
	if err != nil {
		return nil, cleanup, err
	}

	// Example: delete after forking (up to noticeCategoryService)
	// notice: the first resident of the business area (internal/biz|data|service), proving that business stays out of
	// core/sys. Injecting kernel.Scope and kernel.GrantRevoker (perm.ScopeResolver and perm.GrantRevoker) across the
	// business area / kernel boundary is legitimate: notice depends only on core/perm interfaces and does not import
	// core/sys. GrantRevoker cleans up explicit-assignment rows after a category is deleted (business code never
	// writes sys_* tables directly).
	noticeRepo := ndata.NewNoticeRepo(ndata.NewData(bizDB))
	noticeUseCase := nbiz.NewNoticeUseCase(noticeRepo, kernel.Scope, kernel.GrantRevoker)
	noticeService := nsvc.NewNoticeService(noticeUseCase, kernel.RefRepo, kernel.BusinessZone)
	noticeCategoryService := nsvc.NewNoticeCategoryService(noticeUseCase)

	// The business area as the kernel sees it: the business domains and every module's declarations, HTTP services
	// and error mappings. The kernel registers the permissions and seals the registry in NewHTTPServer.
	business := newBusiness(noticeService, noticeCategoryService, noticeRepo) // Example: delete after forking (the arguments only)

	// The chain: Keel's defaults, then the kernel's links (principal, authz, audit, locale, sentinel); your own
	// middleware goes in after this call, before or after a named link (docs/admin/assembly.md).
	chain := mw.Default(config)
	kernel.Middleware(chain, business)

	// The business area's raw routes (http.Handlers that skip most of the chain, such as webhooks and downloads) are
	// passed after business as further arguments; the kernel mounts the SPA after them.
	httpSrv, err := kernel.NewHTTPServer(chain, business)
	if err != nil {
		return nil, cleanup, err
	}
	app, err := keel.NewApp(config, httpSrv)
	if err != nil {
		return nil, cleanup, err
	}
	return app, cleanup, nil
}

// newBusiness lists the business area for the kernel: the business domains (internal/biz/domains.go) and one module
// per business module (internal/service/module.go). Adding a module adds the dependencies its constructor takes as
// parameters and one line here; cmd/admin/registration_test.go builds the same value with nil for each parameter.
func newBusiness(
	notice *nsvc.NoticeService, noticeCategory *nsvc.NoticeCategoryService, noticeRepo nbiz.NoticeRepo, // Example: delete after forking
) server.Business {
	return server.Business{
		Domains: nbiz.Domains,
		Modules: []server.Module{
			nsvc.NoticeModule(notice, noticeCategory, noticeRepo), // Example: delete after forking
		},
	}
}
