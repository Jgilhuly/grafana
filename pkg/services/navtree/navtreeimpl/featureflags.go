package navtreeimpl

import (
	ac "github.com/grafana/grafana/pkg/services/accesscontrol"
	contextmodel "github.com/grafana/grafana/pkg/services/contexthandler/model"
	"github.com/grafana/grafana/pkg/services/navtree"
)

func (s *ServiceImpl) getFeatureFlagsNode(c *contextmodel.ReqContext) *navtree.NavLink {
	hasAccess := ac.HasAccess(s.accessControl, c)
	if !hasAccess(ac.EvalPermission(ac.ActionFeatureManagementRead)) {
		return nil
	}

	return &navtree.NavLink{
		Text:       "Feature flags",
		Id:         navtree.NavIDFeatureFlags,
		SubTitle:   "View and manage active feature flags",
		Icon:       "toggle-on",
		SortWeight: navtree.WeightFeatureFlags,
		Url:        s.cfg.AppSubURL + "/feature-flags",
	}
}
