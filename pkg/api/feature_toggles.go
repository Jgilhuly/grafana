package api

import (
	"net/http"
	"sort"

	"github.com/grafana/grafana/pkg/api/response"
	ac "github.com/grafana/grafana/pkg/services/accesscontrol"
	contextmodel "github.com/grafana/grafana/pkg/services/contexthandler/model"
	"github.com/grafana/grafana/pkg/services/featuremgmt"
	"github.com/grafana/grafana/pkg/web"
)

type featureToggleDTO struct {
	Name            string `json:"name"`
	Description     string `json:"description"`
	Stage           string `json:"stage"`
	Enabled         bool   `json:"enabled"`
	RequiresRestart bool   `json:"requiresRestart"`
	FrontendOnly    bool   `json:"frontendOnly"`
	Writeable       bool   `json:"writeable"`
}

type updateFeatureToggleCommand struct {
	Enabled bool `json:"enabled"`
}

func (hs *HTTPServer) featureManager() (*featuremgmt.FeatureManager, bool) {
	fm, ok := hs.Features.(*featuremgmt.FeatureManager)
	return fm, ok
}

// GetFeatureToggles returns all registered feature flags and their current state.
func (hs *HTTPServer) GetFeatureToggles(c *contextmodel.ReqContext) response.Response {
	fm, ok := hs.featureManager()
	if !ok {
		return response.Error(http.StatusNotImplemented, "Feature flag management is unavailable", nil)
	}

	canWrite, _ := hs.AccessControl.Evaluate(c.Req.Context(), c.SignedInUser, ac.EvalPermission(ac.ActionFeatureManagementWrite))
	enabled := fm.GetEnabled(c.Req.Context())
	flags := fm.GetFlags()

	result := make([]featureToggleDTO, 0, len(flags))
	for _, flag := range flags {
		result = append(result, featureToggleDTO{
			Name:            flag.Name,
			Description:     flag.Description,
			Stage:           flag.Stage.String(),
			Enabled:         enabled[flag.Name],
			RequiresRestart: flag.RequiresRestart,
			FrontendOnly:    flag.FrontendOnly,
			Writeable:       canWrite,
		})
	}

	sort.Slice(result, func(i, j int) bool {
		return result[i].Name < result[j].Name
	})

	return response.JSON(http.StatusOK, result)
}

// UpdateFeatureToggle sets the runtime enabled state for a feature flag.
func (hs *HTTPServer) UpdateFeatureToggle(c *contextmodel.ReqContext) response.Response {
	fm, ok := hs.featureManager()
	if !ok {
		return response.Error(http.StatusNotImplemented, "Feature flag management is unavailable", nil)
	}

	name := web.Params(c.Req)[":name"]
	if name == "" {
		return response.Error(http.StatusBadRequest, "Feature flag name is required", nil)
	}

	cmd := updateFeatureToggleCommand{}
	if err := web.Bind(c.Req, &cmd); err != nil {
		return response.Error(http.StatusBadRequest, "Invalid request body", err)
	}

	if err := fm.SetEnabled(name, cmd.Enabled); err != nil {
		return response.Error(http.StatusBadRequest, err.Error(), err)
	}

	flag := featureToggleDTO{
		Name:      name,
		Enabled:   cmd.Enabled,
		Writeable: true,
	}
	for _, f := range fm.GetFlags() {
		if f.Name == name {
			flag.Description = f.Description
			flag.Stage = f.Stage.String()
			flag.RequiresRestart = f.RequiresRestart
			flag.FrontendOnly = f.FrontendOnly
			break
		}
	}

	return response.JSON(http.StatusOK, flag)
}
