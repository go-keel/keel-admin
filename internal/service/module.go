package service

import (
	v1 "github.com/go-keel/keel-admin/admin_api/admin_app/v1"
	nbiz "github.com/go-keel/keel-admin/internal/biz"
	"github.com/go-keel/keel-admin/internal/server"
	"github.com/go-keel/keel/server/api"
)

// The business area's modules, one constructor each: everything a module hands the kernel (permission declarations,
// HTTP services, error mappings) in one server.Module. cmd/admin/di.go constructs the dependencies by hand and lists
// the modules in newBusiness.
//
// They live in the business area, not in internal/server: that is the kernel, and overwriting it as a whole would
// erase what the derived repo added.

// NoticeModule is the notice module. Example: delete after forking (this comment and the function, together with the
// whole notice module). The repo feeds the ResourceDefs' callbacks; with nil arguments (the registration test) only
// names and declarations are read.
func NoticeModule(notices *NoticeService, categories *NoticeCategoryService, repo nbiz.NoticeRepo) server.Module {
	return server.Module{
		Groups:    nbiz.NoticeGroups,
		Perms:     nbiz.NoticePerms,
		Bindings:  NoticeBindings,
		Resources: nbiz.NoticeResourceDefs(repo),
		HTTP: []server.HTTPService{
			{
				Name:     v1.NoticeService_ServiceDesc.ServiceName,
				Register: func(s *api.HTTPServer) { v1.RegisterNoticeServiceHTTPServer(s, notices) },
			},
			{
				Name:     v1.NoticeCategoryService_ServiceDesc.ServiceName,
				Register: func(s *api.HTTPServer) { v1.RegisterNoticeCategoryServiceHTTPServer(s, categories) },
			},
		},
		Errors: noticeErrors,
	}
}
