package api

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"

	"github.com/grafana/grafana/pkg/services/accesscontrol"
	"github.com/grafana/grafana/pkg/services/featuremgmt"
	"github.com/grafana/grafana/pkg/web/webtest"
)

func TestAPI_FeatureToggles(t *testing.T) {
	t.Run("GET should return 403 without permission", func(t *testing.T) {
		server := SetupAPITestServer(t, func(hs *HTTPServer) {
			hs.Features = featuremgmt.WithManager("testFlag", false)
		})

		res, err := server.Send(webtest.RequestWithSignedInUser(
			server.NewGetRequest("/api/feature-toggles"),
			userWithPermissions(1, nil),
		))
		require.NoError(t, err)
		assert.Equal(t, http.StatusForbidden, res.StatusCode)
		require.NoError(t, res.Body.Close())
	})

	t.Run("GET should return flags with read permission", func(t *testing.T) {
		server := SetupAPITestServer(t, func(hs *HTTPServer) {
			hs.Features = featuremgmt.WithManager("testFlag", true)
		})

		res, err := server.Send(webtest.RequestWithSignedInUser(
			server.NewGetRequest("/api/feature-toggles"),
			userWithPermissions(1, []accesscontrol.Permission{{Action: accesscontrol.ActionFeatureManagementRead}}),
		))
		require.NoError(t, err)
		assert.Equal(t, http.StatusOK, res.StatusCode)

		body, err := io.ReadAll(res.Body)
		require.NoError(t, err)
		require.NoError(t, res.Body.Close())

		var flags []featureToggleDTO
		require.NoError(t, json.Unmarshal(body, &flags))
		require.Len(t, flags, 1)
		assert.Equal(t, "testFlag", flags[0].Name)
		assert.True(t, flags[0].Enabled)
		assert.False(t, flags[0].Writeable)
	})

	t.Run("PUT should update flag with write permission", func(t *testing.T) {
		manager := featuremgmt.WithManager("testFlag", false)
		server := SetupAPITestServer(t, func(hs *HTTPServer) {
			hs.Features = manager
		})

		res, err := server.SendJSON(webtest.RequestWithSignedInUser(
			server.NewRequest(http.MethodPut, "/api/feature-toggles/testFlag", strings.NewReader(`{"enabled": true}`)),
			userWithPermissions(1, []accesscontrol.Permission{{Action: accesscontrol.ActionFeatureManagementWrite}}),
		))
		require.NoError(t, err)
		assert.Equal(t, http.StatusOK, res.StatusCode)
		require.NoError(t, res.Body.Close())
		assert.True(t, manager.IsEnabledGlobally("testFlag"))
	})
}
