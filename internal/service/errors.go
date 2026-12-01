package service

import (
	goi18n "github.com/nicksnyder/go-i18n/v2/i18n"

	v1 "github.com/go-keel/keel-admin/admin_api/admin_app/v1"
	"github.com/go-keel/keel-admin/internal/biz"
	"github.com/go-keel/keel/middleware/sentinel"
)

// Each module's sentinel error → reason mappings, set as its server.Module.Errors. A new domain error touches four
// places, listed in docs/admin/errors.md: error_reason.proto, the biz sentinel, the mapping in the module's errors
// function here, and the messages in every internal/i18n/app.<lang>.toml.

// Example: delete after forking
// noticeErrors appends the notice module's mappings to the kernel's sentinel group.
func noticeErrors(g *sentinel.Group) {
	g.OnMessage(biz.ErrNoticeNotFound, &goi18n.Message{ID: "ErrNoticeNotFound", Other: "Announcement not found."}, v1.ErrorNoticeNotFound)
	g.OnMessage(biz.ErrNoticeCategoryNotFound, &goi18n.Message{ID: "ErrNoticeCategoryNotFound", Other: "Announcement category not found."}, v1.ErrorNoticeCategoryNotFound)
	g.OnMessage(biz.ErrNoticeCategoryInUse, &goi18n.Message{ID: "ErrNoticeCategoryInUse", Other: "This category still has announcements, so it cannot be deleted."}, v1.ErrorNoticeCategoryInUse)
	g.OnMessage(biz.ErrNoticeCategoryExists, &goi18n.Message{ID: "ErrNoticeCategoryExists", Other: "An announcement category with this name already exists."}, v1.ErrorNoticeCategoryExists)
}
