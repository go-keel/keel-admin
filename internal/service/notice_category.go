// Example file: delete the whole file after forking

package service

import (
	"context"

	v1 "github.com/go-keel/keel-admin/admin_api/admin_app/v1"
	"github.com/go-keel/keel-admin/internal/biz"
	"github.com/go-keel/keel-admin/internal/core/perm"
	"google.golang.org/protobuf/types/known/emptypb"
)

// NoticeCategoryService implements api.admin_app.v1.NoticeCategoryService: notice categories, a service of their own
// so the audit log records them as NoticeCategory, not Notice (one service per audited entity). It shares the notice
// use case, module and permission codes.
type NoticeCategoryService struct {
	v1.UnsafeNoticeCategoryServiceServer
	uc *biz.NoticeUseCase
}

// NewNoticeCategoryService builds the notice category service handler.
func NewNoticeCategoryService(uc *biz.NoticeUseCase) *NoticeCategoryService {
	return &NoticeCategoryService{uc: uc}
}

// ListNoticeCategoryOptions is the category selector's option set (bound to ops:notice:view): the notice page's filter
// dropdown, submission form and category names of list rows all need it, so whoever can open the page can fetch it.
func (s *NoticeCategoryService) ListNoticeCategoryOptions(ctx context.Context, _ *v1.ListNoticeCategoryOptionsRequest) (*v1.ListNoticeCategoryOptionsReply, error) {
	actor, err := perm.Current(ctx)
	if err != nil {
		return nil, err
	}
	cs, err := s.uc.CategoryOptions(ctx, actor)
	if err != nil {
		return nil, err
	}
	items := make([]*v1.NoticeCategoryOption, 0, len(cs))
	for _, c := range cs {
		items = append(items, &v1.NoticeCategoryOption{Id: c.ID, Name: c.Name})
	}
	return &v1.ListNoticeCategoryOptionsReply{Items: items}, nil
}

// ListNoticeCategory is the category management list (bound to ops:notice:category), paged.
func (s *NoticeCategoryService) ListNoticeCategory(ctx context.Context, req *v1.ListNoticeCategoryRequest) (*v1.ListNoticeCategoryReply, error) {
	actor, err := perm.Current(ctx)
	if err != nil {
		return nil, err
	}
	cs, total, err := s.uc.ListCategories(ctx, actor, int(req.GetOffset()), int(req.GetLimit()))
	if err != nil {
		return nil, err
	}
	items := make([]*v1.NoticeCategoryListItem, 0, len(cs))
	for _, c := range cs {
		items = append(items, toCategoryListItem(c))
	}
	return &v1.ListNoticeCategoryReply{Items: items, Total: total}, nil
}

func (s *NoticeCategoryService) CreateNoticeCategory(ctx context.Context, req *v1.CreateNoticeCategoryRequest) (*v1.NoticeCategoryReply, error) {
	c, err := s.uc.CreateCategory(ctx, req.GetName())
	if err != nil {
		return nil, err
	}
	return toCategoryReply(c), nil
}

func (s *NoticeCategoryService) DeleteNoticeCategory(ctx context.Context, req *v1.DeleteNoticeCategoryRequest) (*emptypb.Empty, error) {
	actor, err := perm.Current(ctx)
	if err != nil {
		return nil, err
	}
	if err := s.uc.DeleteCategory(ctx, actor, req.GetId()); err != nil {
		return nil, err
	}
	return &emptypb.Empty{}, nil
}

func toCategoryReply(c *biz.NoticeCategory) *v1.NoticeCategoryReply {
	return &v1.NoticeCategoryReply{
		Id:        c.ID,
		Name:      c.Name,
		CreatedAt: c.CreatedAt,
	}
}

func toCategoryListItem(c *biz.NoticeCategory) *v1.NoticeCategoryListItem {
	return &v1.NoticeCategoryListItem{
		Id:        c.ID,
		Name:      c.Name,
		CreatedAt: c.CreatedAt,
	}
}
